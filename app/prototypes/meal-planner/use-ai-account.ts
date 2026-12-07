"use client";

import { useEffect, useState } from "react";
import { startOpenRouterLogin, takeOpenRouterCallback } from "./openrouter-login";
import type { AiProvider } from "./types";

const ENDPOINT = "/api/meal-planner/connect";

async function call(init?: RequestInit, query = ""): Promise<AiProvider[]> {
  const response = await fetch(ENDPOINT + query, init);
  const body = (await response.json().catch(() => ({}))) as { providers?: AiProvider[]; error?: string };
  if (!response.ok) throw new Error(body.error ?? "Couldn't connect. Try again.");
  return Array.isArray(body.providers) ? body.providers : [];
}

const post = (body: object) =>
  call({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

type Initial = { providers: AiProvider[]; error: string | null };
let initial: Promise<Initial> | null = null;

/** Once per page load, so React's dev double-mount doesn't replay the one-time OpenRouter code. */
function initialLoad(): Promise<Initial> {
  initial ??= (async () => {
    const callback = takeOpenRouterCallback();
    try {
      if (callback && "code" in callback) {
        return { providers: await post({ provider: "openrouter", ...callback }), error: null };
      }
      return { providers: await call(), error: callback?.error ?? null };
    } catch (e) {
      const error = e instanceof Error ? e.message : "Couldn't connect. Try again.";
      return { providers: await call().catch(() => []), error };
    }
  })().finally(() => {
    initial = null;
  });
  return initial;
}

/**
 * The visitor's own AI accounts that pay for photo scans, in the order they were connected.
 * `undefined` while loading. Keys never reach the page; the server keeps them in an httpOnly cookie.
 */
export function useAiAccount() {
  const [providers, setProviders] = useState<AiProvider[] | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(task: () => Promise<AiProvider[]>) {
    setBusy(true);
    setError(null);
    try {
      setProviders(await task());
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't connect. Try again.");
      setProviders((p) => p ?? []);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    initialLoad().then(({ providers: p, error: e }) => {
      setProviders(p);
      setError(e);
    });
  }, []);

  return {
    providers,
    busy,
    error,
    signInWithOpenRouter: () =>
      startOpenRouterLogin().catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't start sign-in.")),
    connectKey: (provider: Exclude<AiProvider, "openrouter">, key: string) => run(() => post({ provider, key })),
    disconnect: (provider: AiProvider) => run(() => call({ method: "DELETE" }, `?provider=${provider}`)),
    clearError: () => setError(null),
    /** The scan route reports which accounts are still usable (it drops keys a provider rejected). */
    sync: (next: AiProvider[], message?: string) => {
      setProviders(next);
      if (message) setError(message);
    },
  };
}

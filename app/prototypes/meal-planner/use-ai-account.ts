"use client";

import { useEffect, useState } from "react";
import { startOpenRouterLogin, takeOpenRouterCallback } from "./openrouter-login";
import type { AiProvider } from "./types";

const ENDPOINT = "/api/meal-planner/connect";

async function call(init?: RequestInit): Promise<AiProvider | null> {
  const response = await fetch(ENDPOINT, init);
  const body = (await response.json().catch(() => ({}))) as { provider?: AiProvider | null; error?: string };
  if (!response.ok) throw new Error(body.error ?? "Couldn't connect. Try again.");
  return body.provider ?? null;
}

const post = (body: object) =>
  call({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

type Initial = { provider: AiProvider | null; error: string | null };
let initial: Promise<Initial> | null = null;

/** Once per page load, so React's dev double-mount doesn't replay the one-time OpenRouter code. */
function initialLoad(): Promise<Initial> {
  initial ??= (async () => {
    const callback = takeOpenRouterCallback();
    try {
      if (callback && "code" in callback) {
        return { provider: await post({ provider: "openrouter", ...callback }), error: null };
      }
      return { provider: await call(), error: callback?.error ?? null };
    } catch (e) {
      return { provider: null, error: e instanceof Error ? e.message : "Couldn't connect. Try again." };
    }
  })().finally(() => {
    initial = null;
  });
  return initial;
}

/**
 * Which of the visitor's own AI accounts pays for photo scans. `undefined` while loading.
 * The key itself never reaches the page; the server keeps it in an httpOnly cookie.
 */
export function useAiAccount() {
  const [provider, setProvider] = useState<AiProvider | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(task: () => Promise<AiProvider | null>) {
    setBusy(true);
    setError(null);
    try {
      setProvider(await task());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't connect. Try again.");
      setProvider((p) => p ?? null);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    initialLoad().then(({ provider: p, error: e }) => {
      setProvider(p);
      setError(e);
    });
  }, []);

  return {
    provider,
    busy,
    error,
    signInWithOpenRouter: () =>
      startOpenRouterLogin().catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't start sign-in.")),
    connectAnthropic: (key: string) => run(() => post({ provider: "anthropic", key })),
    disconnect: () => run(() => call({ method: "DELETE" })),
    clearError: () => setError(null),
    /** The server rejected the stored key mid-scan; show the connect options with this message. */
    lost: (message: string) => {
      setProvider(null);
      setError(message);
    },
  };
}

"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { collapse } from "@/lib/motion";
import { KEY_PROVIDERS, PROVIDERS } from "./ai-providers";
import type { AiProvider } from "./types";

type KeyProvider = Exclude<AiProvider, "openrouter">;

type AiConnectProps = {
  connected: AiProvider[];
  busy: boolean;
  onOpenRouter: () => void;
  /** Resolves true once the key is saved. */
  onKey: (provider: KeyProvider, key: string) => Promise<boolean>;
  onRemove: (provider: AiProvider) => void;
  onClose: () => void;
};

export function AiConnect({ connected, busy, onOpenRouter, onKey, onRemove, onClose }: AiConnectProps) {
  const [picked, setPicked] = useState<KeyProvider | null>(null);
  const [key, setKey] = useState("");
  const addable = KEY_PROVIDERS.filter((p) => !connected.includes(p)) as KeyProvider[];
  const info = picked ? PROVIDERS[picked].key : undefined;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm">
          Scans run on your own AI accounts, never this app&apos;s. Free allowances are always used up before anything
          is billed.
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="-mt-2 -mr-2 size-11 shrink-0 text-muted-foreground sm:size-8"
          onClick={onClose}
          aria-label="Close"
        >
          <X />
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {connected.map((p) => (
          <motion.div key={p} {...collapse}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm">
                {PROVIDERS[p].name}
                <Badge variant="outline">{PROVIDERS[p].free ? (PROVIDERS[p].paid ? "free, then paid" : "free") : "paid"}</Badge>
              </span>
              <Button
                variant="ghost"
                className="h-11 text-muted-foreground sm:h-8"
                onClick={() => onRemove(p)}
                disabled={busy}
              >
                Remove
              </Button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {!connected.includes("openrouter") && (
        <Button className="h-11 sm:h-8 sm:w-fit" onClick={onOpenRouter} disabled={busy}>
          Sign in with OpenRouter
        </Button>
      )}

      {addable.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">Or add an API key</p>
          <div className="flex flex-wrap gap-2">
            {addable.map((p) => (
              <Button
                key={p}
                variant={picked === p ? "secondary" : "outline"}
                className="h-11 sm:h-8"
                aria-pressed={picked === p}
                onClick={() => {
                  setPicked((current) => (current === p ? null : p));
                  setKey("");
                }}
                disabled={busy}
              >
                {PROVIDERS[p].name}
                {PROVIDERS[p].free && <span className="text-muted-foreground">free</span>}
              </Button>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence initial={false}>
        {picked && info && (
          <motion.div key={picked} {...collapse}>
            <form
              className="flex flex-col gap-2 pt-1"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!key.trim()) return;
                if (await onKey(picked, key.trim())) {
                  setPicked(null);
                  setKey("");
                }
              }}
            >
              <div className="flex gap-2">
                <Input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={info.placeholder}
                  aria-label={`${PROVIDERS[picked].name} API key`}
                  className="h-11 sm:h-8"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <Button type="submit" variant="secondary" className="h-11 sm:h-8" disabled={busy || !key.trim()}>
                  Connect
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {info.note}{" "}
                <a className="underline underline-offset-2" href={info.url} target="_blank" rel="noreferrer">
                  Get a key
                </a>
              </p>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-xs text-muted-foreground">
        ChatGPT, Claude, Gemini, Grok and Cursor subscriptions can&apos;t be used by websites like this one.
      </p>
    </div>
  );
}

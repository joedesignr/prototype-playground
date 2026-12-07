"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { collapse } from "@/lib/motion";

type AiConnectProps = {
  busy: boolean;
  onOpenRouter: () => void;
  onAnthropicKey: (key: string) => void;
  onClose: () => void;
};

export function AiConnect({ busy, onOpenRouter, onAnthropicKey, onClose }: AiConnectProps) {
  const [showKey, setShowKey] = useState(false);
  const [key, setKey] = useState("");

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm">
          Photo scanning runs on your own AI account, so your provider bills you for what you use. This app never
          charges you.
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
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="h-11 sm:h-8" onClick={onOpenRouter} disabled={busy}>
          Sign in with OpenRouter
        </Button>
        <Button
          variant="outline"
          className="h-11 sm:h-8"
          onClick={() => setShowKey((s) => !s)}
          aria-expanded={showKey}
          disabled={busy}
        >
          Use an Anthropic API key
        </Button>
      </div>
      <AnimatePresence initial={false}>
        {showKey && (
          <motion.div key="key" {...collapse}>
            <form
              className="flex flex-col gap-2 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (key.trim()) onAnthropicKey(key.trim());
              }}
            >
              <div className="flex gap-2">
                <Input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="sk-ant-…"
                  aria-label="Anthropic API key"
                  className="h-11 sm:h-8"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <Button type="submit" variant="secondary" className="h-11 sm:h-8" disabled={busy || !key.trim()}>
                  Connect
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Billed to your Anthropic Console account.{" "}
                <a
                  className="underline underline-offset-2"
                  href="https://console.anthropic.com/settings/keys"
                  target="_blank"
                  rel="noreferrer"
                >
                  Create a key
                </a>
              </p>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      <p className="text-xs text-muted-foreground">
        Claude and Cursor subscriptions can&apos;t be used by other apps.
      </p>
    </div>
  );
}

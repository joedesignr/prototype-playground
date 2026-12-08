"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { collapse } from "@/lib/motion";
import { AiConnect } from "./ai-connect";
import { billingResult } from "./ai-providers";
import { sanitizeSteps, type RecipeSteps } from "./recipe-steps";
import type { AiProvider, Billing } from "./types";
import { useAiAccount } from "./use-ai-account";

type RecipeMethodProps = { code: string; steps: RecipeSteps | undefined; onSteps: (steps: RecipeSteps) => void };

type StepsResponse = { steps?: unknown; billing?: Billing; providers?: AiProvider[]; error?: string };

function minutes(n: number): string {
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  return n % 60 ? `${h} h ${n % 60} min` : `${h} h`;
}

function StepList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm text-muted-foreground">{title}</h3>
      <ol className="flex flex-col gap-3">
        {items.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums">{i + 1}</span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function RecipeMethod({ code, steps, onSteps }: RecipeMethodProps) {
  const account = useAiAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [managing, setManaging] = useState(false);
  const connected = account.providers ?? [];
  const showPanel = account.providers !== undefined && managing;

  async function write() {
    setError(null);
    if (connected.length === 0) {
      setManaging(true);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/meal-planner/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: code }),
      });
      const body = (await response.json().catch(() => ({}))) as StepsResponse;
      if (Array.isArray(body.providers)) account.sync(body.providers);
      const next = sanitizeSteps(body.steps);
      if (!response.ok || !next) {
        setError(typeof body.error === "string" ? body.error : `The steps didn't finish (${response.status}). Try again.`);
        if (Array.isArray(body.providers) && body.providers.length === 0) setManaging(true);
        return;
      }
      setBilling(body.billing ?? null);
      onSteps(next);
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Method" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Method</h2>
        {steps && (steps.prepMinutes > 0 || steps.cookMinutes > 0) && (
          <p className="text-xs text-muted-foreground tabular-nums">
            Prep {minutes(steps.prepMinutes)}
            {steps.cookMinutes > 0 && ` · Cook ${minutes(steps.cookMinutes)}`}
          </p>
        )}
      </div>
      {steps ? (
        <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4">
          <StepList title="Prep" items={steps.prep} />
          <StepList title="Cook" items={steps.cook} />
          {steps.tips.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-sm text-muted-foreground">Tips</h3>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                {steps.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">
            The USDA lists what goes in, not how to cook it. Your AI account can write the steps from these exact
            ingredients, using free options first.
          </p>
          <Button
            variant="outline"
            className="h-11 w-full sm:h-8 sm:w-fit"
            onClick={write}
            disabled={busy || account.providers === undefined}
            aria-expanded={connected.length === 0 ? showPanel : undefined}
          >
            {busy ? <Spinner /> : <Sparkles />}
            {busy ? "Writing the steps…" : "Write the cooking steps"}
          </Button>
        </div>
      )}
      <AnimatePresence initial={false}>
        {billing && (
          <motion.div key="billing" {...collapse}>
            <p className="text-xs text-muted-foreground">{billingResult(billing, "steps")}</p>
          </motion.div>
        )}
        {showPanel && (
          <motion.div key="connect" {...collapse}>
            <AiConnect
              connected={connected}
              busy={account.busy}
              onOpenRouter={account.signInWithOpenRouter}
              onKey={account.connectKey}
              onRemove={account.disconnect}
              onClose={() => {
                setManaging(false);
                account.clearError();
              }}
            />
          </motion.div>
        )}
        {(error ?? account.error) && (
          <motion.div key="error" {...collapse}>
            <p className="text-sm text-destructive" role="alert">
              {error ?? account.error}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

"use client";

import { useState } from "react";
import { Check, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RecipeSteps } from "./recipe-steps";
import { shareUrl } from "./share-link";

type RecipeShareProps = { name: string; grams: number; servings: number; steps: RecipeSteps | undefined };

/** Native share sheet where there is one (phones), else copies the link. Steps ride along in the #fragment. */
export function RecipeShare({ name, grams, servings, steps }: RecipeShareProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  async function share() {
    setError(false);
    const page = new URL(window.location.href);
    page.searchParams.set("g", String(grams));
    if (servings > 1) page.searchParams.set("s", String(servings));
    else page.searchParams.delete("s");
    const url = await shareUrl(page.toString(), steps);
    if (navigator.share) {
      try {
        await navigator.share({ title: name, text: `${name}: recipe`, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(true);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <Button variant="outline" className="h-11 sm:h-8" onClick={share} aria-label={copied ? "Link copied" : `Share ${name}`}>
        {copied ? <Check /> : <Share />}
        <span aria-hidden>{copied ? "Copied" : "Share"}</span>
      </Button>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          Couldn&apos;t copy the link.
        </p>
      )}
    </div>
  );
}

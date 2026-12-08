"use client";

import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { collapse } from "@/lib/motion";
import { AiConnect } from "./ai-connect";
import { billingOrder, billingResult } from "./ai-providers";
import { MAX_PHOTOS } from "./pantry";
import { encodePhoto } from "./photo-encode";
import type { AiProvider, Billing, Pantry, ScanResult } from "./types";
import { useAiAccount } from "./use-ai-account";

type KitchenScanProps = {
  /** Today's pantry, or null when there are no photos from today. */
  pantry: Pantry | null;
  onScanned: (photos: number, foodIds: string[]) => void;
  onClear: () => void;
};

type ScanResponse = Partial<ScanResult> & { error?: string; providers?: AiProvider[] };

class ScanError extends Error {
  constructor(
    message: string,
    readonly providers: AiProvider[] | undefined,
  ) {
    super(message);
  }
}

async function scan(files: File[]): Promise<{ result: ScanResult; providers?: AiProvider[] }> {
  const photos = await Promise.all(files.map(encodePhoto));
  const response = await fetch("/api/meal-planner/pantry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ photos }),
  });
  const body = (await response.json().catch(() => ({}))) as ScanResponse;
  const providers = Array.isArray(body.providers) ? body.providers : undefined;
  if (!response.ok || !Array.isArray(body.foodIds)) {
    const fallback = response.ok
      ? "Couldn't read the photos. Try again."
      : `The scan didn't finish (${response.status}). Try again.`;
    throw new ScanError(typeof body.error === "string" ? body.error : fallback, providers);
  }
  return { result: { foodIds: body.foodIds, seen: body.seen ?? [], billing: body.billing }, providers };
}

export function KitchenScan({ pantry, onScanned, onClear }: KitchenScanProps) {
  const input = useRef<HTMLInputElement>(null);
  const account = useAiAccount();
  const [busy, setBusy] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastBilling, setLastBilling] = useState<Billing | null>(null);
  const [managing, setManaging] = useState(false);
  const connected = account.providers ?? [];
  const ready = connected.length > 0;
  const error = scanError ?? account.error;
  const showPanel = account.providers !== undefined && (managing || (!ready && account.error !== null));

  async function handleFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, MAX_PHOTOS);
    if (input.current) input.current.value = "";
    if (files.length === 0) return;
    setScanError(null);
    setLastBilling(null);
    setBusy(files.length);
    try {
      const { result, providers } = await scan(files);
      if (providers) account.sync(providers);
      setLastBilling(result.billing ?? null);
      onScanned(files.length, result.foodIds);
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : "Couldn't read the photos. Try again.";
      setScanError(message);
      if (e instanceof ScanError && e.providers) {
        account.sync(e.providers);
        if (e.providers.length === 0) setManaging(true);
      }
    } finally {
      setBusy(0);
    }
  }

  function start() {
    setScanError(null);
    if (ready) input.current?.click();
    else setManaging((m) => !m);
  }

  const found = pantry ? pantry.found.length : 0;

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => handleFiles(e.target.files)}
      />
      {busy > 0 ? (
        <p className="flex h-11 items-center gap-2 text-sm text-muted-foreground sm:h-8">
          <Spinner />
          Reading {busy === 1 ? "photo" : `${busy} photos`}…
        </p>
      ) : pantry ? (
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-muted-foreground">
            {found} ingredient{found === 1 ? "" : "s"} from {pantry.photos} photo{pantry.photos === 1 ? "" : "s"}
          </p>
          <div className="flex shrink-0 gap-1">
            {ready && (
              <Button variant="outline" className="h-11 sm:h-8" onClick={start} aria-label="Add kitchen photos">
                <Camera />
                <span className="hidden sm:inline">Add photo</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="size-11 text-muted-foreground sm:size-8"
              onClick={onClear}
              aria-label="Stop using kitchen photos"
            >
              <X />
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="outline"
          className="h-11 w-full justify-start sm:h-8 sm:w-fit"
          onClick={start}
          disabled={account.providers === undefined || account.busy}
          aria-expanded={ready ? undefined : showPanel}
        >
          <Camera />
          Plan from photos of your fridge or pantry
        </Button>
      )}
      <AnimatePresence initial={false}>
        {ready && busy === 0 && (
          <motion.div key="billing" {...collapse}>
            <div className="flex items-start justify-between gap-2 text-xs text-muted-foreground">
              <p className="py-1">
                {lastBilling && !showPanel ? billingResult(lastBilling) : billingOrder(connected)}
              </p>
              <Button
                variant="link"
                className="h-11 shrink-0 px-1 text-xs text-muted-foreground sm:h-6"
                onClick={() => {
                  account.clearError();
                  setManaging((m) => !m);
                }}
                aria-expanded={showPanel}
              >
                {showPanel ? "Done" : "Accounts"}
              </Button>
            </div>
          </motion.div>
        )}
        {showPanel && (
          <motion.div key="connect" {...collapse}>
            <div className="pt-1">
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
            </div>
          </motion.div>
        )}
        {error && (
          <motion.div key="error" {...collapse}>
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

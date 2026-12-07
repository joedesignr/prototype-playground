"use client";

import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { collapse } from "@/lib/motion";
import { MAX_PHOTOS } from "./pantry";
import { encodePhoto } from "./photo-encode";
import type { Pantry, ScanResult } from "./types";

type KitchenScanProps = {
  /** Today's pantry, or null when there are no photos from today. */
  pantry: Pantry | null;
  onScanned: (photos: number, foodIds: string[]) => void;
  onClear: () => void;
};

async function scan(files: File[]): Promise<ScanResult> {
  const photos = await Promise.all(files.map(encodePhoto));
  const response = await fetch("/api/meal-planner/pantry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ photos }),
  });
  const body = (await response.json().catch(() => ({}))) as Partial<ScanResult> & { error?: string };
  if (!response.ok || !Array.isArray(body.foodIds)) throw new Error(body.error ?? "Couldn't read the photos. Try again.");
  return { foodIds: body.foodIds, seen: body.seen ?? [] };
}

export function KitchenScan({ pantry, onScanned, onClear }: KitchenScanProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, MAX_PHOTOS);
    if (input.current) input.current.value = "";
    if (files.length === 0) return;
    setError(null);
    setBusy(files.length);
    try {
      const result = await scan(files);
      onScanned(files.length, result.foodIds);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't read the photos. Try again.");
    } finally {
      setBusy(0);
    }
  }

  const pick = () => input.current?.click();
  const found = pantry ? pantry.found.length : 0;

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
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
            <Button variant="outline" className="h-11 sm:h-8" onClick={pick} aria-label="Add kitchen photos">
              <Camera />
              <span className="hidden sm:inline">Add photo</span>
            </Button>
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
        <Button variant="outline" className="h-11 w-full justify-start sm:h-8 sm:w-fit" onClick={pick}>
          <Camera />
          Plan from photos of your fridge or pantry
        </Button>
      )}
      <AnimatePresence initial={false}>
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

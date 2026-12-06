"use client";

import { Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_BODIES, MIN_BODIES } from "./data";
import type { Ring } from "./types";

type RingRowProps = {
  ring: Ring;
  index: number;
  canRemove: boolean;
  onBodiesChange: (count: number) => void;
  onRemove: () => void;
};

const iconButton = "size-11 sm:size-8";

export function RingRow({ ring, index, canRemove, onBodiesChange, onRemove }: RingRowProps) {
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="flex-1 text-sm">Ring {index + 1}</span>
      <Button
        variant="ghost"
        size="icon"
        className={iconButton}
        aria-label={`Fewer bodies on ring ${index + 1}`}
        disabled={ring.bodies <= MIN_BODIES}
        onClick={() => onBodiesChange(ring.bodies - 1)}
      >
        <Minus />
      </Button>
      <span className="w-6 text-center text-sm tabular-nums" aria-live="polite">
        {ring.bodies}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className={iconButton}
        aria-label={`More bodies on ring ${index + 1}`}
        disabled={ring.bodies >= MAX_BODIES}
        onClick={() => onBodiesChange(ring.bodies + 1)}
      >
        <Plus />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className={`${iconButton} text-muted-foreground`}
        aria-label={`Remove ring ${index + 1}`}
        disabled={!canRemove}
        onClick={onRemove}
      >
        <X />
      </Button>
    </div>
  );
}

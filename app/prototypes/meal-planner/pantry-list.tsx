"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { collapse } from "@/lib/motion";
import { claims } from "./grocery-match";
import { KitchenScan } from "./kitchen-scan";
import { itemKey } from "./pantry";
import type { Pantry, ScanItem } from "./types";

type PantryListProps = {
  pantry: Pantry;
  onScanned: (photos: number, items: ScanItem[]) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
};

export function PantryList({ pantry, onScanned, onRemove, onClear }: PantryListProps) {
  const items = [...pantry.items].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section aria-label="Ingredients I have" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-medium">Ingredients I have</h2>
        {items.length > 0 && (
          <Button variant="ghost" className="h-11 text-muted-foreground sm:h-8" onClick={onClear}>
            Clear all
          </Button>
        )}
      </div>
      <KitchenScan count={items.length} photos={pantry.photos} onScanned={onScanned} />
      <div className="rounded-xl border border-border bg-card px-3 py-1">
        {items.length === 0 && (
          <p className="px-1 py-3 text-sm text-muted-foreground">
            Nothing yet. Scan your fridge, pantry or a grocery receipt, or tap the box on a meal ingredient you have.
          </p>
        )}
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.div key={itemKey(item)} {...collapse}>
              <div className="flex items-center gap-3 py-0.5 pl-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{item.name}</p>
                  {(item.source === "manual" || claims(item.name).size === 0) && (
                    <p className="text-xs text-muted-foreground">
                      {[item.source === "manual" && "Added by you", claims(item.name).size === 0 && "Not in any recipe"]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0 text-muted-foreground sm:size-8"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemove(itemKey(item))}
                >
                  <X />
                </Button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}

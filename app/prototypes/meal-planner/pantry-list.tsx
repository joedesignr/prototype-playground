"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { collapse } from "@/lib/motion";
import { BarcodeScanner, ProductSummary } from "./barcode-scanner";
import { claims } from "./grocery-match";
import { KitchenScan } from "./kitchen-scan";
import { itemKey } from "./pantry";
import type { Pantry, ScanItem } from "./types";

type PantryListProps = {
  pantry: Pantry;
  onScanned: (photos: number, items: ScanItem[]) => void;
  onAdd: (item: ScanItem) => void;
  onRemove: (key: string) => void;
  onClear: () => void;
};

export function PantryList({ pantry, onScanned, onAdd, onRemove, onClear }: PantryListProps) {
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
      <BarcodeScanner title="Add by barcode" label="Scan a barcode" alwaysLabeled className="h-11 w-fit sm:h-8">
        {(product, close) => {
          const item = { name: product.name, foodId: null };
          const have = pantry.items.some((existing) => itemKey(existing) === itemKey(item));
          return (
            <>
              <ProductSummary product={product} />
              <Button
                className="h-11 sm:h-9 sm:w-fit"
                disabled={have}
                onClick={() => {
                  onAdd(item);
                  close();
                }}
              >
                {have ? "Already in Ingredients I have" : "Add to Ingredients I have"}
              </Button>
            </>
          );
        }}
      </BarcodeScanner>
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

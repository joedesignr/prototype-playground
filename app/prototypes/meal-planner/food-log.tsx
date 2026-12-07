"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { collapse } from "@/lib/motion";
import { getFood } from "./catalog";
import { foodNutrients, formatPortion } from "./nutrition";
import type { LogEntry } from "./types";

type FoodLogProps = { entries: LogEntry[]; onRemove: (id: string) => void };

export function FoodLog({ entries, onRemove }: FoodLogProps) {
  return (
    <section aria-label="Eaten today" className="rounded-xl border border-border bg-card px-3 py-1">
      {entries.length === 0 && <p className="px-1 py-3 text-sm text-muted-foreground">Nothing logged yet today.</p>}
      <AnimatePresence initial={false}>
        {entries.map((entry) => {
          const food = getFood(entry.foodId);
          if (!food) return null;
          return (
            <motion.div key={entry.id} {...collapse}>
              <div className="flex items-center gap-3 py-1.5 pl-1">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{food.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatPortion(food, entry.grams)} ·{" "}
                    {new Date(entry.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {Math.round(foodNutrients(food, entry.grams).kcal)} kcal
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground sm:size-8"
                  aria-label={`Remove ${food.name}`}
                  onClick={() => onRemove(entry.id)}
                >
                  <X />
                </Button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </section>
  );
}

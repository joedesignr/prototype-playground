"use client";

import { AnimatePresence, motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { collapse } from "@/lib/motion";
import { KitchenScan } from "./kitchen-scan";
import { SuggestionCard, type Stock } from "./suggestion-card";
import type { Nutrients, Pantry, PlannedMeal, ScanItem, Supplement, Targets } from "./types";

type SuggestionsProps = {
  plan: PlannedMeal[];
  supplements: Supplement[];
  projected: Nutrients;
  targets: Targets;
  onLog: (meal: PlannedMeal) => void;
  onSwap: (slotLabel: string, mealId: string) => void;
  pantry: Pantry;
  /** Shopping-list markers, or undefined when nothing is on hand yet. */
  stock?: Omit<Stock, "onToggleHave"> & { onToggleHave: (slotLabel: string, mealId: string, foodId: string) => void };
  onScanned: (photos: number, items: ScanItem[]) => void;
  onShowPantry: () => void;
};

export function Suggestions({
  plan,
  supplements,
  projected,
  targets,
  onLog,
  onSwap,
  pantry,
  stock,
  onScanned,
  onShowPantry,
}: SuggestionsProps) {
  const anyToBuy =
    stock !== undefined &&
    plan.some((meal) =>
      meal.ingredients.some(({ food }) => !stock.scanned.has(food.id) && !stock.marked.has(food.id)),
    );

  return (
    <section aria-label="Suggestions" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Rest of today</h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          Ends at {Math.round(projected.kcal).toLocaleString()} / {targets.kcal.toLocaleString()} kcal · P{" "}
          {Math.round(projected.protein)}/{Math.round(targets.protein)}g
        </p>
      </div>
      <KitchenScan count={pantry.items.length} photos={pantry.photos} onScanned={onScanned} onShowList={onShowPantry} />
      <AnimatePresence initial={false}>
        {anyToBuy && (
          <motion.div key="hint" {...collapse}>
            <p className="text-xs text-muted-foreground">
              Not on hand: tap the cart to add it to your shopping list, or the box if you have it.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      {plan.length === 0 && (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {projected.kcal >= targets.kcal - 150 ? "Calorie budget reached for today." : "Past bedtime. Plan resumes tomorrow."}
        </p>
      )}
      <AnimatePresence initial={false}>
        {plan.map((meal) => (
          <motion.div key={meal.slot.label} {...collapse}>
            <SuggestionCard
              meal={meal}
              stock={
                stock
                  ? { ...stock, onToggleHave: (foodId) => stock.onToggleHave(meal.slot.label, meal.template.id, foodId) }
                  : undefined
              }
              onLog={() => onLog(meal)}
              onSwap={(id) => onSwap(meal.slot.label, id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {supplements.length > 0 && (
          <motion.div key="supplements" {...collapse}>
            <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
              <h3 className="text-sm font-medium">Supplements to close the gap</h3>
              <div className="flex flex-wrap gap-1.5">
                {supplements.map((s) => (
                  <Badge key={s.name} variant="outline">
                    {s.name} · {s.dose}
                  </Badge>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

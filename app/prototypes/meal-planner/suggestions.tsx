"use client";

import { ShoppingCart } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { collapse } from "@/lib/motion";
import { KitchenScan } from "./kitchen-scan";
import { SuggestionCard } from "./suggestion-card";
import type { Nutrients, Pantry, PlannedMeal, Supplement, Targets } from "./types";

type SuggestionsProps = {
  plan: PlannedMeal[];
  supplements: Supplement[];
  projected: Nutrients;
  targets: Targets;
  onLog: (meal: PlannedMeal) => void;
  onSwap: (slotLabel: string, mealId: string) => void;
  /** Today's kitchen photos, or null. */
  pantry: Pantry | null;
  onScanned: (photos: number, foodIds: string[]) => void;
  onClearPantry: () => void;
  onToggleHave: (slotLabel: string, mealId: string, foodId: string) => void;
};

export function Suggestions({
  plan,
  supplements,
  projected,
  targets,
  onLog,
  onSwap,
  pantry,
  onScanned,
  onClearPantry,
  onToggleHave,
}: SuggestionsProps) {
  const found = new Set(pantry?.found ?? []);
  const have = new Set(pantry?.have ?? []);
  const anyToBuy =
    pantry !== null &&
    plan.some((meal) => meal.ingredients.some(({ food }) => !found.has(food.id) && !have.has(food.id)));

  return (
    <section aria-label="Suggestions" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Rest of today</h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          Ends at {Math.round(projected.kcal).toLocaleString()} / {targets.kcal.toLocaleString()} kcal · P{" "}
          {Math.round(projected.protein)}/{Math.round(targets.protein)}g
        </p>
      </div>
      <KitchenScan pantry={pantry} onScanned={onScanned} onClear={onClearPantry} />
      <AnimatePresence initial={false}>
        {anyToBuy && (
          <motion.div key="hint" {...collapse}>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShoppingCart className="size-3.5 shrink-0" aria-hidden />
              Not in your photos. Tap it if you have it anyway.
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
                pantry
                  ? { found, have, onToggleHave: (foodId) => onToggleHave(meal.slot.label, meal.template.id, foodId) }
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

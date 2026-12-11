"use client";

import { Shuffle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { collapse } from "@/lib/motion";
import { KitchenScan } from "./kitchen-scan";
import { SuggestionCard, type Stock } from "./suggestion-card";
import { SwipeStack } from "./swipe-stack";
import type { Nutrients, Pantry, PlannedMeal, ScanItem, SuggestFrom, Supplement, Targets } from "./types";

type SuggestionsProps = {
  plan: PlannedMeal[];
  supplements: Supplement[];
  projected: Nutrients;
  targets: Targets;
  onLog: (meal: PlannedMeal) => void;
  onReplace: (meal: PlannedMeal) => void;
  from: SuggestFrom;
  onFromChange: (from: SuggestFrom) => void;
  /** Meal slots still ahead today, to tell "nothing on hand" apart from "day is done". */
  slotsLeft: number;
  pantry: Pantry;
  /** Shopping-list markers, or undefined when nothing is on hand yet. */
  stock?: Omit<Stock, "onToggleHave"> & { onToggleHave: (slotLabel: string, dishId: string, grocery: string) => void };
  onShuffle: () => void;
  onScanned: (photos: number, items: ScanItem[]) => void;
  onShowPantry: () => void;
};

export function Suggestions({
  plan,
  supplements,
  projected,
  targets,
  onLog,
  onReplace,
  from,
  onFromChange,
  slotsLeft,
  pantry,
  stock,
  onScanned,
  onShowPantry,
  onShuffle,
}: SuggestionsProps) {
  const anyToBuy =
    stock !== undefined && plan.some((meal) => meal.ingredients.some(({ name }) => stock.status(name) === "missing"));

  return (
    <section aria-label="Suggestions" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">Rest of today</h2>
        <p className="text-xs text-muted-foreground tabular-nums">
          Ends at {Math.round(projected.kcal).toLocaleString()} / {targets.kcal.toLocaleString()} kcal · P{" "}
          {Math.round(projected.protein)}/{Math.round(targets.protein)}g
        </p>
      </div>
      <div className="flex gap-2">
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        value={from}
        onValueChange={(value) => {
          if (value === "any" || value === "have") onFromChange(value);
        }}
        aria-label="Build suggestions from"
        className="min-w-0 flex-1"
      >
        <ToggleGroupItem value="any" className="h-11 flex-1 text-muted-foreground data-[state=on]:text-foreground sm:h-8">
          Any ingredients
        </ToggleGroupItem>
        <ToggleGroupItem value="have" className="h-11 flex-1 text-muted-foreground data-[state=on]:text-foreground sm:h-8">
          Only what I have
        </ToggleGroupItem>
      </ToggleGroup>
      <Button
        variant="outline"
        className="size-11 shrink-0 sm:h-8 sm:w-auto"
        aria-label="Shuffle suggestions"
        onClick={onShuffle}
      >
        <Shuffle />
        <span className="hidden sm:inline">Shuffle</span>
      </Button>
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
      {plan.length > 0 && (
        <p className="text-xs text-muted-foreground">Swipe a card either way for another option with similar nutrition.</p>
      )}
      {plan.length === 0 && (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {from === "have" && slotsLeft > 0
            ? "Nothing on your list makes a meal yet. Scan your kitchen or a receipt, or switch to Any ingredients."
            : projected.kcal >= targets.kcal - 150
              ? "Calorie budget reached for today."
              : "Past bedtime. Plan resumes tomorrow."}
        </p>
      )}
      <AnimatePresence initial={false}>
        {from === "have" && plan.length > 0 && plan.length < slotsLeft && (
          <motion.div key="short" {...collapse}>
            <p className="text-xs text-muted-foreground">
              Not enough on hand for every meal today. Switch to Any ingredients to fill the rest.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {plan.map((meal) => (
          <motion.div key={meal.slot.label} {...collapse}>
            <SwipeStack cardKey={meal.dish.id} label={meal.slot.label} onDiscard={() => onReplace(meal)}>
              <SuggestionCard
                meal={meal}
                stock={
                  stock
                    ? { ...stock, onToggleHave: (grocery) => stock.onToggleHave(meal.slot.label, meal.dish.id, grocery) }
                    : undefined
                }
                onLog={() => onLog(meal)}
              />
            </SwipeStack>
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

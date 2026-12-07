import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPortion } from "./nutrition";
import type { PlannedMeal } from "./types";

type SuggestionCardProps = {
  meal: PlannedMeal;
  onLog: () => void;
  onSwap: (mealId: string) => void;
};

export function SuggestionCard({ meal, onLog, onSwap }: SuggestionCardProps) {
  const n = meal.nutrients;
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{meal.slot.label}</p>
          <h3 className="font-medium">{meal.template.name}</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {Math.round(n.kcal)} kcal · P {Math.round(n.protein)}g · C {Math.round(n.carbs)}g · F {Math.round(n.fat)}g
          </p>
        </div>
        <Button variant="outline" className="h-11 shrink-0 sm:h-8" onClick={onLog} aria-label={`Log ${meal.template.name}`}>
          <Check />
          <span className="hidden sm:inline">Ate this</span>
        </Button>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {meal.ingredients.map(({ food, grams }) => (
          <li key={food.id} className="flex justify-between gap-3">
            <span className="truncate">{food.name}</span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{formatPortion(food, grams)}</span>
          </li>
        ))}
      </ul>
      {meal.alternatives.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Or</span>
          {meal.alternatives.map((alt) => (
            <Button
              key={alt.id}
              variant="secondary"
              size="sm"
              className="h-11 sm:h-7"
              onClick={() => onSwap(alt.id)}
            >
              {alt.name}
            </Button>
          ))}
        </div>
      )}
    </article>
  );
}

import { Check, PackageCheck, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPortion } from "./nutrition";
import type { PlannedMeal } from "./types";

type Stock = {
  /** Ingredient ids seen in today's photos. */
  found: Set<string>;
  /** Ingredient ids the user marked as on hand. */
  have: Set<string>;
  onToggleHave: (foodId: string) => void;
};

type SuggestionCardProps = {
  meal: PlannedMeal;
  /** Present only when there are kitchen photos from today. */
  stock?: Stock;
  onLog: () => void;
  onSwap: (mealId: string) => void;
};

export function SuggestionCard({ meal, stock, onLog, onSwap }: SuggestionCardProps) {
  const n = meal.nutrients;
  const toBuy = stock
    ? meal.ingredients.filter(({ food }) => !stock.found.has(food.id) && !stock.have.has(food.id)).length
    : 0;

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{meal.slot.label}</p>
          <h3 className="font-medium">{meal.template.name}</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {Math.round(n.kcal)} kcal · P {Math.round(n.protein)}g · C {Math.round(n.carbs)}g · F {Math.round(n.fat)}g
          </p>
          {stock && (
            <p className="mt-1 flex items-center gap-1 text-xs">
              {toBuy > 0 ? (
                <>
                  <ShoppingCart className="size-3.5" aria-hidden />
                  {toBuy} to buy
                </>
              ) : (
                <>
                  <PackageCheck className="size-3.5 text-muted-foreground" aria-hidden />
                  <span className="text-muted-foreground">All on hand</span>
                </>
              )}
            </p>
          )}
        </div>
        <Button variant="outline" className="h-11 shrink-0 sm:h-8" onClick={onLog} aria-label={`Log ${meal.template.name}`}>
          <Check />
          <span className="hidden sm:inline">Ate this</span>
        </Button>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {meal.ingredients.map(({ food, grams }) => {
          const inPhoto = stock?.found.has(food.id) ?? false;
          const marked = stock?.have.has(food.id) ?? false;
          return (
            <li key={food.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate">{food.name}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">{formatPortion(food, grams)}</span>
              {stock &&
                (inPhoto ? (
                  <span className="size-11 shrink-0 sm:size-7" aria-hidden />
                ) : (
                  <Button
                    variant={marked ? "ghost" : "outline"}
                    size="icon"
                    aria-pressed={marked}
                    data-stock={marked ? "have" : "buy"}
                    className={
                      marked
                        ? "size-11 shrink-0 text-muted-foreground sm:size-7"
                        : "size-11 shrink-0 border-dashed border-foreground/40 sm:size-7"
                    }
                    title={marked ? "You have this. Tap to undo." : "Not in your photos. Tap if you have it."}
                    aria-label={
                      marked
                        ? `${food.name}: marked as on hand. Undo`
                        : `${food.name}: not in your photos, needs a shopping trip. Mark as on hand`
                    }
                    onClick={() => stock.onToggleHave(food.id)}
                  >
                    {marked ? <PackageCheck /> : <ShoppingCart />}
                  </Button>
                ))}
            </li>
          );
        })}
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

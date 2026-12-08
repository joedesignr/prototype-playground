import { Check, ListChecks, PackageCheck, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPortion } from "./nutrition";
import type { PlannedMeal } from "./types";

export type Stock = {
  /** Ingredient ids from a scan. */
  scanned: Set<string>;
  /** Ingredient ids the user marked as on hand. */
  marked: Set<string>;
  /** Ingredient ids on the shopping list. */
  listed: Set<string>;
  onToggleHave: (foodId: string) => void;
  onToggleShopping: (foodId: string) => void;
};

const joinWithAnd = (items: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(items);

type SuggestionCardProps = {
  meal: PlannedMeal;
  /** Present only when there is something in Ingredients I have. */
  stock?: Stock;
  onLog: () => void;
  onSwap: (mealId: string) => void;
};

export function SuggestionCard({ meal, stock, onLog, onSwap }: SuggestionCardProps) {
  const n = meal.nutrients;
  const toBuy = stock
    ? meal.ingredients.filter(({ food }) => !stock.scanned.has(food.id) && !stock.marked.has(food.id)).length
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
          {meal.template.without && (
            <p className="text-xs text-muted-foreground">Without {joinWithAnd(meal.template.without)}</p>
          )}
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
          const scanned = stock?.scanned.has(food.id) ?? false;
          const marked = stock?.marked.has(food.id) ?? false;
          const listed = stock?.listed.has(food.id) ?? false;
          const missing = stock !== undefined && !scanned && !marked;
          return (
            <li key={food.id} className="flex items-center gap-3">
              <span
                className={
                  stock
                    ? "flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3"
                    : "flex min-w-0 flex-1 items-center gap-3"
                }
              >
                <span className="min-w-0 flex-1 truncate">{food.name}</span>
                <span
                  className={
                    stock
                      ? "shrink-0 text-xs text-muted-foreground tabular-nums sm:text-sm"
                      : "shrink-0 text-muted-foreground tabular-nums"
                  }
                >
                  {formatPortion(food, grams)}
                </span>
              </span>
              {stock && (
                <span className="flex shrink-0 gap-1">
                  {missing && (
                    <Button
                      variant={listed ? "secondary" : "outline"}
                      size="icon"
                      aria-pressed={listed}
                      data-stock={listed ? "listed" : "buy"}
                      className={
                        listed ? "size-11 sm:size-7" : "size-11 border-dashed border-foreground/40 sm:size-7"
                      }
                      title={listed ? "On your shopping list. Tap to remove." : "Add to your shopping list."}
                      aria-label={
                        listed
                          ? `${food.name}: on your shopping list. Remove from list`
                          : `${food.name}: not on hand. Add to shopping list`
                      }
                      onClick={() => stock.onToggleShopping(food.id)}
                    >
                      {listed ? <ListChecks /> : <ShoppingCart />}
                    </Button>
                  )}
                  {scanned ? (
                    <span className="size-11 sm:size-7" aria-hidden />
                  ) : (
                    <Button
                      variant={marked ? "secondary" : "ghost"}
                      size="icon"
                      aria-pressed={marked}
                      data-stock={marked ? "have" : "not-have"}
                      className={marked ? "size-11 sm:size-7" : "size-11 text-muted-foreground sm:size-7"}
                      title={marked ? "You have this. Tap to undo." : "Tap if you have it."}
                      aria-label={marked ? `${food.name}: marked as on hand. Undo` : `${food.name}: I have this`}
                      onClick={() => stock.onToggleHave(food.id)}
                    >
                      <PackageCheck />
                    </Button>
                  )}
                </span>
              )}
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

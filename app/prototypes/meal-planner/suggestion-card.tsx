import Link from "next/link";
import { Check, ChevronRight, ListChecks, PackageCheck, RefreshCw, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPortion } from "./nutrition";
import { displayName } from "./pantry";
import { recipeHref } from "./recipes";
import type { PlannedMeal } from "./types";

export type Stock = {
  /** "scanned" came from a photo; "marked" the user tapped the box; "missing" isn't on hand. */
  status: (grocery: string) => "scanned" | "marked" | "missing";
  listed: (grocery: string) => boolean;
  onToggleHave: (grocery: string) => void;
  onToggleShopping: (grocery: string) => void;
};

const joinWithAnd = (items: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(items);

type SuggestionCardProps = {
  meal: PlannedMeal;
  /** Present only when there is something in Ingredients I have. */
  stock?: Stock;
  onLog: () => void;
  onSwap: (dishId: string) => void;
  onReplace: () => void;
};

export function SuggestionCard({ meal, stock, onLog, onSwap, onReplace }: SuggestionCardProps) {
  const n = meal.nutrients;
  // The chevron stays on the line with the last word instead of wrapping alone.
  const split = meal.dish.name.lastIndexOf(" ") + 1;
  const head = meal.dish.name.slice(0, split);
  const last = meal.dish.name.slice(split);
  const toBuy = stock ? meal.ingredients.filter(({ name }) => stock.status(name) === "missing").length : 0;

  return (
    <article className="relative flex flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors has-[a[data-card-link]:hover]:border-foreground/30 has-[a[data-card-link]:active]:bg-muted/50 has-[a[data-card-link]:focus-visible]:ring-2 has-[a[data-card-link]:focus-visible]:ring-ring">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{meal.slot.label}</p>
          <h3 className="font-medium">
            <Link
              href={recipeHref(meal.dish, meal.grams)}
              data-card-link
              className="outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']"
            >
              {head}
              <span className="whitespace-nowrap">
                {last}
                <ChevronRight className="ml-0.5 inline size-4 align-[-0.15em] text-muted-foreground" aria-hidden />
              </span>
            </Link>
          </h3>
          <p className="text-xs text-muted-foreground tabular-nums">{formatPortion(meal.dish.food, meal.grams)}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {Math.round(n.kcal)} kcal · P {Math.round(n.protein)}g · C {Math.round(n.carbs)}g · F {Math.round(n.fat)}g
          </p>
          {meal.without.length > 0 && (
            <p className="text-xs text-muted-foreground">Without {joinWithAnd(meal.without)}</p>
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
        <div className="relative z-10 flex shrink-0 gap-1.5">
          <Button
            variant="ghost"
            className="size-11 text-muted-foreground sm:h-8 sm:w-auto"
            onClick={onReplace}
            aria-label={`Replace ${meal.dish.name}`}
            title="Swap for a dish with similar calories and macros"
          >
            <RefreshCw />
            <span className="hidden sm:inline">Replace</span>
          </Button>
          <Button variant="outline" className="size-11 sm:h-8 sm:w-auto" onClick={onLog} aria-label={`Log ${meal.dish.name}`}>
            <Check />
            <span className="hidden sm:inline">Ate this</span>
          </Button>
        </div>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {meal.ingredients.map(({ name, grams }) => {
          const status = stock?.status(name);
          const listed = stock?.listed(name) ?? false;
          const label = displayName(name);
          return (
            <li key={name} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">{grams} g</span>
              {stock && (
                <span className="relative z-10 flex shrink-0 gap-1">
                  {status === "missing" && (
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
                        listed ? `${label}: on your shopping list. Remove from list` : `${label}: not on hand. Add to shopping list`
                      }
                      onClick={() => stock.onToggleShopping(name)}
                    >
                      {listed ? <ListChecks /> : <ShoppingCart />}
                    </Button>
                  )}
                  {status === "scanned" ? (
                    <span className="size-11 sm:size-7" aria-hidden />
                  ) : (
                    <Button
                      variant={status === "marked" ? "secondary" : "ghost"}
                      size="icon"
                      aria-pressed={status === "marked"}
                      data-stock={status === "marked" ? "have" : "not-have"}
                      className={status === "marked" ? "size-11 sm:size-7" : "size-11 text-muted-foreground sm:size-7"}
                      title={status === "marked" ? "You have this. Tap to undo." : "Tap if you have it."}
                      aria-label={status === "marked" ? `${label}: marked as on hand. Undo` : `${label}: I have this`}
                      onClick={() => stock.onToggleHave(name)}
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
      {meal.basics.length > 0 && (
        <p className="text-xs text-muted-foreground">Plus {joinWithAnd(meal.basics)}</p>
      )}
      {meal.alternatives.length > 0 && (
        <div className="relative z-10 flex flex-wrap items-center gap-1.5 self-start">
          <span className="text-xs text-muted-foreground">Or</span>
          {meal.alternatives.map((alt) => (
            <Button
              key={alt.id}
              variant="secondary"
              size="sm"
              className="h-auto min-h-11 max-w-full whitespace-normal py-1 text-left sm:min-h-7"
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

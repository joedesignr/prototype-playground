"use client";

import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { displayName } from "./pantry";
import type { RecipeIngredient } from "./recipe-details";

type RecipeIngredientsProps = {
  ingredients: RecipeIngredient[];
  servings: number;
  /** How many servings the USDA batch recipe makes. */
  batchServings: number;
};

function grams(n: number): string {
  if (n < 1) return "<1 g";
  if (n < 20) return `${Math.round(n)} g`;
  return `${Math.round(n / 5) * 5} g`;
}

export function RecipeIngredients({ ingredients, servings, batchServings }: RecipeIngredientsProps) {
  const [scale, setScale] = useState<"servings" | "batch">("servings");
  const canShowBatch = batchServings >= 1.5;
  const batch = canShowBatch && scale === "batch";
  const main = ingredients.filter((i) => !i.basic);
  const basics = ingredients.filter((i) => i.basic);

  const row = (item: RecipeIngredient) => (
    <li key={`${item.description}-${item.batchGrams}`} className="flex items-baseline gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p>{displayName(item.name)}</p>
        <p className="text-xs text-muted-foreground">{item.description}</p>
      </div>
      <span className="shrink-0 text-right text-sm tabular-nums">
        {batch ? item.measure || grams(item.batchGrams) : grams(item.grams * servings)}
      </span>
    </li>
  );

  return (
    <section aria-label="Ingredients" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">Ingredients</h2>
        {canShowBatch && (
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={0}
            value={scale}
            onValueChange={(value) => {
              if (value === "servings" || value === "batch") setScale(value);
            }}
            aria-label="Ingredient amounts"
          >
            <ToggleGroupItem value="servings" className="h-11 px-3 text-muted-foreground data-[state=on]:text-foreground sm:h-8">
              {servings === 1 ? "1 serving" : `${servings} servings`}
            </ToggleGroupItem>
            <ToggleGroupItem value="batch" className="h-11 px-3 text-muted-foreground data-[state=on]:text-foreground sm:h-8">
              USDA batch
            </ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>
      {batch && (
        <p className="text-xs text-muted-foreground">
          The original USDA recipe, which makes about {Math.round(batchServings)} servings.
        </p>
      )}
      <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">{main.map(row)}</ul>
      {basics.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm text-muted-foreground">Cupboard basics</h3>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">{basics.map(row)}</ul>
        </div>
      )}
    </section>
  );
}

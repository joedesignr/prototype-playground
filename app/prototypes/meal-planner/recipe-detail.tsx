"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Minus, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { SLUG } from "./data";
import { foodNutrients, formatPortion } from "./nutrition";
import type { RecipeDetails } from "./recipe-details";
import { RecipeIngredients } from "./recipe-ingredients";
import { RecipeMethod } from "./recipe-method";
import { RecipeNutrition } from "./recipe-nutrition";
import { RecipeShare } from "./recipe-share";
import { cacheSteps, sanitizeCache, type RecipeSteps, type StepsCache } from "./recipe-steps";
import { decodeSteps } from "./share-link";
import type { Dish } from "./types";

const MAX_SERVINGS = 12;
const KIND_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" } as const;

type RecipeDetailProps = { dish: Dish; grams: number; servings: number; details: RecipeDetails };

export function RecipeDetail({ dish, grams, servings: initialServings, details }: RecipeDetailProps) {
  const [servings, setServings] = useState(initialServings);
  const [cache, setCache] = usePersistentState<StepsCache>(SLUG, "recipe-steps", {}, sanitizeCache);
  const [shared, setShared] = useState<RecipeSteps | undefined>(undefined);
  const steps = shared ?? cache[dish.id];
  const saveSteps = (next: RecipeSteps) => setCache((c) => cacheSteps(c, dish.id, next));

  useEffect(() => {
    decodeSteps(window.location.hash).then((fromLink) => {
      if (fromLink) setShared(fromLink);
    });
  }, []);

  const n = foodNutrients(dish.food, grams);
  const batchServings = details.yieldGrams / grams;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-16 pt-2 text-base">
      <Button asChild variant="ghost" size="sm" className="-ml-3 h-11 w-fit px-3 text-muted-foreground sm:h-8">
        <Link href="/prototypes/meal-planner">
          <ArrowLeft />
          Meal Planner
        </Link>
      </Button>

      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{dish.kinds.map((k) => KIND_LABEL[k]).join(" · ")}</p>
            <h1 className="text-xl font-medium text-balance">{dish.name}</h1>
          </div>
          <RecipeShare name={dish.name} grams={grams} servings={servings} steps={steps} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground tabular-nums">
          <span>{formatPortion(dish.food, grams)} per serving</span>
          <span aria-hidden>·</span>
          <span>
            {Math.round(n.kcal)} kcal · P {Math.round(n.protein)}g · C {Math.round(n.carbs)}g · F {Math.round(n.fat)}g
          </span>
          {dish.diet !== "any" && (
            <Badge variant="outline" className="capitalize">
              {dish.diet}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm">Servings</span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="size-11 sm:size-8"
              aria-label="Fewer servings"
              disabled={servings <= 1}
              onClick={() => setServings((s) => Math.max(1, s - 1))}
            >
              <Minus />
            </Button>
            <span className="w-8 text-center tabular-nums" aria-live="polite">
              {servings}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="size-11 sm:size-8"
              aria-label="More servings"
              disabled={servings >= MAX_SERVINGS}
              onClick={() => setServings((s) => Math.min(MAX_SERVINGS, s + 1))}
            >
              <Plus />
            </Button>
          </div>
        </div>
      </header>

      <RecipeIngredients ingredients={details.ingredients} servings={servings} batchServings={batchServings} />
      <RecipeMethod code={dish.id.replace(/^dish-/, "")} steps={steps} onSteps={saveSteps} />
      <RecipeNutrition nutrients={n} />

      <p className="text-xs text-muted-foreground">
        Ingredients and nutrients: USDA FoodData Central, Food and Nutrient Database for Dietary Studies 2021–2023.
        Cooking steps are written by AI from that ingredient list; cook meat, fish and eggs until done.
      </p>
    </main>
  );
}

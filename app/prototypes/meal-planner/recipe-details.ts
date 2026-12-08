import { formatPortion, foodNutrients } from "./nutrition";
import details from "./recipe-details.json";
import { DISH_BY_ID, RECIPES_CITATION, recipeHref } from "./recipes";
import type { Dish, Nutrients } from "./types";

/** [name, USDA description, grams in the USDA batch, household measure or "", basic 0/1] */
type Row = [string, string, number, string, number];

const file = details as unknown as Record<string, [number, Row[]]>;

export type RecipeIngredient = {
  name: string;
  description: string;
  /** Grams in one portion of the finished dish. */
  grams: number;
  /** The USDA recipe's own amount for the whole batch ("1½ lb"), or "" when it was given in grams. */
  measure: string;
  batchGrams: number;
  basic: boolean;
};

export type RecipeDetails = {
  ingredients: RecipeIngredient[];
  /** Finished weight of the USDA batch, after cooking gains or loses water. */
  yieldGrams: number;
};

/** The USDA batch recipe scaled to one portion of `grams`. Server only: the file is ~640 KB. */
export function recipeDetails(code: string, grams: number): RecipeDetails | undefined {
  const entry = file[code];
  if (!entry) return undefined;
  const [moisture, rows] = entry;
  const raw = rows.reduce((sum, row) => sum + row[2], 0);
  const yieldGrams = Math.max(raw * (1 + moisture / 100), 1);
  const factor = grams / yieldGrams;
  return {
    yieldGrams: Math.round(yieldGrams),
    ingredients: rows
      .map(([name, description, batchGrams, measure, basic]) => ({
        name,
        description,
        grams: batchGrams * factor,
        measure,
        batchGrams,
        basic: basic === 1,
      }))
      .sort((a, b) => Number(a.basic) - Number(b.basic) || b.grams - a.grams),
  };
}

/** Everything the recipe page shows. The page and GET /api/meal-planner/recipe/[id] both read this. */
export type Recipe = { dish: Dish; grams: number; servings: number; details: RecipeDetails; nutrients: Nutrients };

type Query = Record<string, string | string[] | undefined>;

function number(value: string | string[] | null | undefined, min: number, max: number): number | undefined {
  const n = Math.round(Number(Array.isArray(value) ? value[0] : value));
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export const findDish = (code: string) => (/^\d{1,10}$/.test(code) ? DISH_BY_ID.get(`dish-${code}`) : undefined);

/** A dish by FNDDS food code at portion `g` (grams per serving) and `s` servings, or undefined if unknown. */
export function loadRecipe(code: string, query: Query): Recipe | undefined {
  const dish = findDish(code);
  if (!dish) return undefined;
  const grams = number(query.g, 20, 2000) ?? dish.food.serving;
  const recipe = recipeDetails(code, grams);
  if (!recipe) return undefined;
  return { dish, grams, servings: number(query.s, 1, 12) ?? 1, details: recipe, nutrients: foodNutrients(dish.food, grams) };
}

/** The JSON shape a native client gets: plain fields, per-serving amounts, no React-only data. */
export function recipeJson({ dish, grams, servings, details: recipe, nutrients }: Recipe) {
  const code = dish.id.replace(/^dish-/, "");
  return {
    id: code,
    name: dish.name,
    kinds: dish.kinds,
    diet: dish.diet,
    url: recipeHref(dish, grams),
    portion: { grams, label: formatPortion(dish.food, grams) },
    servings,
    nutrientsPerServing: Object.fromEntries(Object.entries(nutrients).map(([k, v]) => [k, Math.round(v * 1000) / 1000])),
    yieldGrams: recipe.yieldGrams,
    batchServings: Math.round((recipe.yieldGrams / grams) * 10) / 10,
    ingredients: recipe.ingredients.map((i) => ({
      name: i.name,
      description: i.description,
      gramsPerServing: Math.round(i.grams * 10) / 10,
      batchMeasure: i.measure || null,
      batchGrams: i.batchGrams,
      basic: i.basic,
    })),
    steps: { endpoint: "/api/meal-planner/recipe", method: "POST", body: { id: code } },
    citation: RECIPES_CITATION,
  };
}

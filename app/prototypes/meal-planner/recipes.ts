import data from "./recipes.json";
import { NUTRIENT_KEYS, type Diet, type Dish, type Food, type MealKind, type NutrientKey } from "./types";

/** [foodCode, name, kinds bitmask, diet rank, portion grams, portion unit, ...12 nutrients, omega3, [[grocery, ‰ share]]] */
type DishRow = [number, string, number, number, number, string, ...(number | number[][])[]];

const file = data as unknown as {
  citation: string;
  groceries: [string, number][];
  families: Record<string, string[]>;
  dishes: DishRow[];
};

export const RECIPES_CITATION = file.citation;

/** Grocery names used by any dish, with whether it's a kitchen basic (salt, oil, flour…). */
export const GROCERIES = file.groceries.map(([name, basic]) => ({ name, basic: basic === 1 }));

/** Family name → members. A dish that needs "cheese" is covered by any member. */
export const FAMILIES: Record<string, string[]> = file.families;

const KIND_BITS: [MealKind, number][] = [
  ["breakfast", 1],
  ["lunch", 2],
  ["dinner", 4],
  ["snack", 8],
];
const DIETS: Diet[] = ["vegan", "vegetarian", "any"];

function toDish(row: DishRow): Dish {
  const [code, name, kinds, diet, grams, unit] = row;
  const values = row.slice(6, 6 + NUTRIENT_KEYS.length) as number[];
  const items = row[6 + NUTRIENT_KEYS.length] as number[][];
  const per100: Partial<Record<NutrientKey, number>> = {};
  NUTRIENT_KEYS.forEach((key, index) => {
    if (values[index]) per100[key] = values[index];
  });
  const id = `dish-${code}`;
  return {
    id,
    name,
    kinds: KIND_BITS.filter(([, bit]) => kinds & bit).map(([kind]) => kind),
    diet: DIETS[diet] ?? "any",
    food: { id, name, aliases: [], serving: grams, unit, diet: DIETS[diet] ?? "any", per100 },
    ingredients: items.map(([index, share]) => ({
      name: GROCERIES[index].name,
      share: share / 1000,
      basic: GROCERIES[index].basic,
    })),
  };
}

export const DISHES: Dish[] = file.dishes.map(toDish);

export const DISH_BY_ID = new Map(DISHES.map((dish) => [dish.id, dish]));

export const DISHES_BY_KIND: Record<MealKind, Dish[]> = {
  breakfast: DISHES.filter((d) => d.kinds.includes("breakfast")),
  lunch: DISHES.filter((d) => d.kinds.includes("lunch")),
  dinner: DISHES.filter((d) => d.kinds.includes("dinner")),
  snack: DISHES.filter((d) => d.kinds.includes("snack")),
};

/** The recipe page for a dish, opened at the planned portion. */
export function recipeHref(dish: Dish, grams?: number): string {
  const code = dish.id.replace(/^dish-/, "");
  return `/prototypes/meal-planner/recipe/${code}${grams ? `?g=${grams}` : ""}`;
}

export function dishFood(id: string): Food | undefined {
  return DISH_BY_ID.get(id)?.food;
}

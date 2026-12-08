import { FOOD_BY_ID } from "./foods";
import { MEALS } from "./meals";
import { groceryName } from "./pantry";
import type { MealKind, MealTemplate } from "./types";

type Role = "protein" | "base" | "produce" | "extra";
type Part = { role: Role; kinds: MealKind[]; grams: number };

const B: MealKind = "breakfast";
const L: MealKind = "lunch";
const D: MealKind = "dinner";
const S: MealKind = "snack";

/** How each curated food can go on a plate built from what's on hand, with a base portion. */
const PARTS: Record<string, Part> = {
  egg: { role: "protein", kinds: [B, L], grams: 100 },
  "greek-yogurt": { role: "protein", kinds: [B, S], grams: 170 },
  "cottage-cheese": { role: "protein", kinds: [B, S], grams: 150 },
  tofu: { role: "protein", kinds: [B, L, D], grams: 150 },
  turkey: { role: "protein", kinds: [B, L], grams: 84 },
  chicken: { role: "protein", kinds: [L, D], grams: 120 },
  salmon: { role: "protein", kinds: [L, D], grams: 140 },
  tuna: { role: "protein", kinds: [L, D], grams: 142 },
  beef: { role: "protein", kinds: [L, D], grams: 113 },
  lentils: { role: "protein", kinds: [L, D], grams: 150 },
  "black-beans": { role: "protein", kinds: [L, D], grams: 130 },
  chickpeas: { role: "protein", kinds: [L, D], grams: 120 },

  oats: { role: "base", kinds: [B], grams: 234 },
  granola: { role: "base", kinds: [B], grams: 40 },
  toast: { role: "base", kinds: [B, L], grams: 64 },
  tortilla: { role: "base", kinds: [B, L], grams: 45 },
  rice: { role: "base", kinds: [L, D], grams: 150 },
  "white-rice": { role: "base", kinds: [L, D], grams: 150 },
  quinoa: { role: "base", kinds: [L, D], grams: 150 },
  pasta: { role: "base", kinds: [L, D], grams: 140 },
  potato: { role: "base", kinds: [B, L, D], grams: 173 },
  "sweet-potato": { role: "base", kinds: [L, D], grams: 150 },

  banana: { role: "produce", kinds: [B, S], grams: 118 },
  apple: { role: "produce", kinds: [B, S], grams: 182 },
  orange: { role: "produce", kinds: [B, S], grams: 131 },
  blueberries: { role: "produce", kinds: [B, S], grams: 100 },
  strawberries: { role: "produce", kinds: [B, S], grams: 120 },
  spinach: { role: "produce", kinds: [B, L, D], grams: 40 },
  tomato: { role: "produce", kinds: [B, L, D], grams: 100 },
  avocado: { role: "produce", kinds: [B, L], grams: 60 },
  broccoli: { role: "produce", kinds: [L, D], grams: 120 },
  salad: { role: "produce", kinds: [L, D], grams: 60 },
  "bell-pepper": { role: "produce", kinds: [L, D, S], grams: 90 },
  carrots: { role: "produce", kinds: [L, D, S], grams: 85 },

  almonds: { role: "extra", kinds: [S], grams: 28 },
  walnuts: { role: "extra", kinds: [S], grams: 28 },
  "pumpkin-seeds": { role: "extra", kinds: [S], grams: 20 },
  "peanut-butter": { role: "extra", kinds: [S], grams: 16 },
  hummus: { role: "extra", kinds: [S], grams: 60 },
  cheddar: { role: "extra", kinds: [S], grams: 28 },
  "dark-chocolate": { role: "extra", kinds: [S], grams: 14 },
  milk: { role: "extra", kinds: [S], grams: 244 },
  "soy-milk": { role: "extra", kinds: [S], grams: 243 },
};

const VEGGIES = new Set(["bell-pepper", "carrots"]);
const VEGGIE_SIDES = new Set(["hummus", "cheddar"]);
const FRUIT_SIDES = new Set([
  "almonds",
  "walnuts",
  "pumpkin-seeds",
  "peanut-butter",
  "cheddar",
  "dark-chocolate",
  "milk",
  "soy-milk",
  "greek-yogurt",
  "cottage-cheese",
]);
/** Snacks that stand on their own. */
const SOLO = new Set([
  "almonds",
  "walnuts",
  "pumpkin-seeds",
  "dark-chocolate",
  "greek-yogurt",
  "cottage-cheese",
  "banana",
  "apple",
  "orange",
]);
/** Leafy add-ins that can be left out even when they're a big share of a light recipe. */
const GREENS = new Set(["spinach", "salad"]);
const isGreen = (foodId: string) => GREENS.has(foodId);

/** Score added to plates and trimmed recipes so a complete recipe wins when the fit is close. */
export const BUILT_PENALTY = 0.15;
export const DROPPED_PENALTY = 0.1;

function shortName(foodId: string): string {
  return groceryName(FOOD_BY_ID.get(foodId)!.name);
}

function joinNames(names: string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} & ${names.at(-1)}`;
}

function lowerFirst(name: string): string {
  if (/^Greek\b/.test(name)) return name;
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** Most of a recipe's calories a missing ingredient can carry and still be left out. */
const MINOR_SHARE = 0.2;

/**
 * A recipe cooked with only what's on hand. Missing ingredients are dropped when each is a minor
 * part (a garnish, the oil) and at least half the recipe remains; otherwise it can't be made.
 */
export function trimRecipe(meal: MealTemplate, available: Set<string>): MealTemplate | null {
  const kept = meal.ingredients.filter((i) => available.has(i.foodId));
  if (kept.length === meal.ingredients.length) return meal;
  if (kept.length * 2 < meal.ingredients.length) return null;
  const kcal = (i: { foodId: string; grams: number }) => ((FOOD_BY_ID.get(i.foodId)!.per100.kcal ?? 0) * i.grams) / 100;
  const total = meal.ingredients.reduce((sum, i) => sum + kcal(i), 0);
  const missing = meal.ingredients.filter((i) => !available.has(i.foodId));
  if (missing.some((i) => kcal(i) > total * MINOR_SHARE && !isGreen(i.foodId))) return null;
  return {
    ...meal,
    ingredients: kept,
    without: meal.ingredients.filter((i) => !available.has(i.foodId)).map((i) => lowerFirst(shortName(i.foodId))),
  };
}

function plate(kind: MealKind, foodIds: string[]): MealTemplate {
  return {
    id: `kitchen:${kind}:${foodIds.join("+")}`,
    name: joinNames(foodIds.map((id, index) => (index === 0 ? shortName(id) : lowerFirst(shortName(id))))),
    kind,
    ingredients: foodIds.map((foodId) => ({ foodId, grams: PARTS[foodId].grams })),
    built: true,
  };
}

/** Simple plates from what's on hand: a protein, a base and produce for meals; a pair for snacks. */
export function buildPlates(kind: MealKind, available: Set<string>): MealTemplate[] {
  const pick = (role: Role) => [...available].filter((id) => PARTS[id]?.role === role && PARTS[id].kinds.includes(kind));
  const optional = (ids: string[]) => (ids.length > 0 ? ids : [null]);

  if (kind === "snack") {
    const sides = [...pick("extra"), ...pick("protein")];
    const pairs = pick("produce").flatMap((p) =>
      sides.filter((s) => (VEGGIES.has(p) ? VEGGIE_SIDES : FRUIT_SIDES).has(s)).map((s) => plate(kind, [p, s])),
    );
    const solos = [...sides, ...pick("produce")].filter((id) => SOLO.has(id));
    return [...solos.map((id) => plate(kind, [id])), ...pairs];
  }

  const plates: MealTemplate[] = [];
  for (const protein of optional(pick("protein")))
    for (const base of optional(pick("base")))
      for (const produce of optional(pick("produce"))) {
        const ids = [protein, base, produce].filter((id): id is string => id !== null);
        if (ids.length >= 2 && (protein !== null || kind === "breakfast")) plates.push(plate(kind, ids));
      }
  return plates;
}

/** Every meal that can be made for this slot from what's on hand. */
export function kitchenMeals(kind: MealKind, available: Set<string>): MealTemplate[] {
  const recipes = MEALS.filter((m) => m.kind === kind).flatMap((m) => trimRecipe(m, available) ?? []);
  const inRecipe = (p: MealTemplate) =>
    recipes.some((r) => p.ingredients.every((i) => r.ingredients.some((ri) => ri.foodId === i.foodId)));
  return [...recipes, ...buildPlates(kind, available).filter((p) => !inRecipe(p))];
}

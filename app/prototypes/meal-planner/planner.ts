import { MICRO_KEYS, MICRO_TARGETS, SUPPLEMENTS } from "./data";
import { FOOD_BY_ID } from "./foods";
import { MEALS } from "./meals";
import { add, sumItems, zero } from "./nutrition";
import type { Diet, MealTemplate, Nutrients, PlannedMeal, Slot, Supplement, Targets } from "./types";

const ALL_SLOTS: (Slot & { end: number })[] = [
  { kind: "breakfast", label: "Breakfast", share: 0.25, end: 10.5 },
  { kind: "lunch", label: "Lunch", share: 0.3, end: 14.5 },
  { kind: "snack", label: "Afternoon snack", share: 0.1, end: 17 },
  { kind: "dinner", label: "Dinner", share: 0.35, end: 21 },
];

const MIN_SLOT_KCAL = 150;
const SCALES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];

const DIET_RANK: Record<Diet, number> = { vegan: 0, vegetarian: 1, any: 2 };

function fitsDiet(meal: MealTemplate, diet: Diet): boolean {
  return meal.ingredients.every((i) => DIET_RANK[FOOD_BY_ID.get(i.foodId)!.diet] <= DIET_RANK[diet]);
}

/** Meal slots still ahead today, dropping small ones when little budget is left. */
export function remainingSlots(hour: number, sleep: number, kcalLeft: number): Slot[] {
  if (hour >= sleep) return [];
  let slots: Slot[] = [
    ...ALL_SLOTS.filter((s) => s.end > hour),
    { kind: "snack", label: "Evening snack", share: 0.1 },
  ];
  const maxSlots = Math.floor(kcalLeft / MIN_SLOT_KCAL);
  while (slots.length > maxSlots && slots.length > 0) {
    const smallest = slots.reduce((a, b) => (b.share < a.share ? b : a));
    slots = slots.filter((s) => s !== smallest);
  }
  return slots;
}

function ingredientsAt(meal: MealTemplate, scale: number) {
  return meal.ingredients.map((i) => ({
    food: FOOD_BY_ID.get(i.foodId)!,
    grams: Math.max(5, Math.round((i.grams * scale) / 5) * 5),
  }));
}

/**
 * Score cost per ingredient that isn't on hand. Larger than the typical gap between a good and a
 * great nutritional fit, so a meal you can cook now beats a slightly better one that needs a store run.
 */
const MISSING_PENALTY = 1;

export function missingCount(meal: MealTemplate, available: Set<string>): number {
  return meal.ingredients.filter((i) => !available.has(i.foodId)).length;
}

/** Lower is better: miss on the slot's calorie/macro share, minus micronutrient gaps it closes. */
function score(n: Nutrients, remaining: Nutrients, fraction: number): number {
  let s = 0;
  const kcalTarget = Math.max(remaining.kcal * fraction, 1);
  s += 3 * ((n.kcal - kcalTarget) / kcalTarget) ** 2;
  for (const k of ["protein", "carbs", "fat"] as const) {
    const t = Math.max(remaining[k] * fraction, 5);
    s += ((n[k] - t) / t) ** 2;
  }
  for (const k of MICRO_KEYS) {
    const gap = Math.max(remaining[k], 0);
    if (gap > 0) s -= (0.4 * Math.min(n[k], gap)) / MICRO_TARGETS[k];
  }
  return s;
}

export function planDay(
  targets: Targets,
  consumed: Nutrients,
  hour: number,
  sleep: number,
  diet: Diet,
  pins: Record<string, string> = {},
  available?: Set<string>,
): PlannedMeal[] {
  let remaining = add(targets, consumed, -1);
  const slots = remainingSlots(hour, sleep, remaining.kcal);
  const used = new Set<string>();
  const plan: PlannedMeal[] = [];

  slots.forEach((slot, index) => {
    const shareLeft = slots.slice(index).reduce((sum, s) => sum + s.share, 0);
    const fraction = slot.share / shareLeft;

    const ranked = MEALS.filter((m) => m.kind === slot.kind && fitsDiet(m, diet) && !used.has(m.id))
      .map((meal) => {
        const shopping = available ? missingCount(meal, available) * MISSING_PENALTY : 0;
        let best = { scale: 1, score: Infinity, nutrients: zero(), ingredients: ingredientsAt(meal, 1) };
        for (const scale of SCALES) {
          const ingredients = ingredientsAt(meal, scale);
          const nutrients = sumItems(ingredients);
          const s = score(nutrients, remaining, fraction) + shopping;
          if (s < best.score) best = { scale, score: s, nutrients, ingredients };
        }
        return { meal, ...best };
      })
      .sort((a, b) => a.score - b.score);
    const pinned = ranked.findIndex((r) => r.meal.id === pins[slot.label]);
    if (pinned > 0) ranked.unshift(...ranked.splice(pinned, 1));

    const pick = ranked[0];
    if (!pick) return;
    used.add(pick.meal.id);
    remaining = add(remaining, pick.nutrients, -1);
    plan.push({
      slot,
      template: pick.meal,
      scale: pick.scale,
      ingredients: pick.ingredients,
      nutrients: pick.nutrients,
      alternatives: ranked.slice(1, 3).map((r) => r.meal),
    });
  });

  return plan;
}

/** Supplements for micronutrients still under 70% after food. */
export function suggestSupplements(projected: Nutrients): Supplement[] {
  return MICRO_KEYS.filter((k) => projected[k] < MICRO_TARGETS[k] * 0.7)
    .map((k) => SUPPLEMENTS[k])
    .filter((s): s is Supplement => Boolean(s));
}

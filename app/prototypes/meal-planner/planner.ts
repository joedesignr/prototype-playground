import { MICRO_KEYS, MICRO_TARGETS, SUPPLEMENTS } from "./data";
import { add, foodNutrients } from "./nutrition";
import { DISH_BY_ID, DISHES_BY_KIND } from "./recipes";
import type { Diet, Dish, MealKind, Nutrients, PlannedMeal, Slot, Supplement, Targets } from "./types";

const ALL_SLOTS: (Slot & { end: number })[] = [
  { kind: "breakfast", label: "Breakfast", share: 0.25, end: 10.5 },
  { kind: "lunch", label: "Lunch", share: 0.3, end: 14.5 },
  { kind: "snack", label: "Afternoon snack", share: 0.1, end: 17 },
  { kind: "dinner", label: "Dinner", share: 0.35, end: 21 },
];

const MIN_SLOT_KCAL = 150;
/** Multiples of the dish's household portion, kept between these gram limits. */
const SCALES = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5];
const MIN_GRAMS = 30;
const MAX_GRAMS: Record<MealKind, number> = { breakfast: 450, lunch: 550, dinner: 600, snack: 250 };
/** Most calories one meal of each kind aims for, however much of the day's budget is left. */
const SLOT_MAX_KCAL: Record<MealKind, number> = { breakfast: 800, lunch: 1000, dinner: 1200, snack: 350 };

const DIET_RANK: Record<Diet, number> = { vegan: 0, vegetarian: 1, any: 2 };

/** Score added per recipe grocery left out in "Only what I have". */
const DROPPED_PENALTY = 0.1;
/** Score added to a dish that's nearly the same as one already planned today. */
const REPEAT_PENALTY = 0.6;
/**
 * Dishes scoring within this much of the best are treated as equally good, and the seed (the date,
 * plus Shuffle) picks among up to VARIETY_POOL of them. Rotates meals day to day without poor fits.
 */
const VARIETY_TOLERANCE = 0.25;
const VARIETY_POOL = 15;
/** Replace looks this far down the goal ranking for the dish closest in nutrients to the one replaced. */
const REPLACE_POOL = 80;

/** A missing grocery can be left out if it's at most this share of the dish, up to this total. */
const MINOR_SHARE = 0.12;
const MINOR_TOTAL = 0.2;
const MAX_LEFT_OUT = 2;

/** Snacks need at least this many groceries (not counting basics), so a slab of cheese isn't a snack. */
const MIN_SNACK_GROCERIES = 2;
/** Single foods that are still a normal snack. */
const SINGLE_SNACKS = new Set(["Banana, raw"]);

/**
 * "Any ingredients" with things on hand: among the PANTRY_POOL best fits for the goals, dishes with
 * at least PANTRY_FAVOR of their groceries on hand come first. If none qualify, the most covered come first.
 */
const PANTRY_POOL = 80;
const PANTRY_FAVOR = 0.2;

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

/**
 * Groceries to leave out so the dish can be made from what's on hand, or null if it can't: the
 * main grocery must be there, and anything missing must be a minor part (an onion, a garnish).
 */
export function cookable(dish: Dish, onHand: (grocery: string) => boolean): string[] | null {
  const needed = dish.ingredients.filter((i) => !i.basic);
  if (needed.length === 0) return [];
  const missing = needed.filter((i) => !onHand(i.name));
  if (missing.length === 0) return [];
  if (missing.includes(needed[0]) || missing.length > MAX_LEFT_OUT) return null;
  if (missing.some((i) => i.share > MINOR_SHARE)) return null;
  if (missing.reduce((sum, i) => sum + i.share, 0) > MINOR_TOTAL) return null;
  return missing.map((i) => i.name);
}

const groceries = (dish: Dish) => dish.ingredients.filter((i) => !i.basic);

export function snackable(dish: Dish): boolean {
  return SINGLE_SNACKS.has(dish.name) || groceries(dish).length >= MIN_SNACK_GROCERIES;
}

/** Share of a dish's groceries (by count, basics excluded) that are on hand. */
export function coverage(dish: Dish, onHand: (grocery: string) => boolean): number {
  const needed = groceries(dish);
  return needed.length === 0 ? 0 : needed.filter((i) => onHand(i.name)).length / needed.length;
}

/** Stable pseudo-random number in [0, 1) for a string. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function mainGroceries(dish: Dish): string[] {
  return dish.ingredients
    .filter((i) => !i.basic)
    .slice(0, 2)
    .map((i) => i.name);
}

const firstWord = (dish: Dish) => dish.name.toLowerCase().split(/[\s,]+/)[0];

/** In snack slots every sandwich counts as one option (PB, PB&J, almond butter, Nutella…). */
const SANDWICH = /sandwich|peanut butter and jelly/i;
const isSandwich = (dish: Dish) => SANDWICH.test(dish.name);

/**
 * Near copies share their two main groceries or their first word ("Yogurt, soy" / "Yogurt, Greek").
 * With `snack`, any two sandwiches are near copies too.
 */
function distinct(a: Dish, b: Dish, snack = false): boolean {
  if (snack && isSandwich(a) && isSandwich(b)) return false;
  const am = mainGroceries(a);
  const bm = mainGroceries(b);
  const sameMain = am.length > 0 && am.length === bm.length && am.every((g) => bm.includes(g));
  return !sameMain && firstWord(a) !== firstWord(b);
}

/** Per-gram nutrients of each dish, read once so scoring ~2,000 dishes allocates nothing. */
const PER_GRAM = new Map<string, { kcal: number; protein: number; carbs: number; fat: number; micros: number[] }>();
function perGram(dish: Dish) {
  let entry = PER_GRAM.get(dish.id);
  if (!entry) {
    const p = dish.food.per100;
    entry = {
      kcal: (p.kcal ?? 0) / 100,
      protein: (p.protein ?? 0) / 100,
      carbs: (p.carbs ?? 0) / 100,
      fat: (p.fat ?? 0) / 100,
      micros: MICRO_KEYS.map((k) => (p[k] ?? 0) / 100),
    };
    PER_GRAM.set(dish.id, entry);
  }
  return entry;
}

/** Lower is better: miss on the slot's calorie/macro share, minus micronutrient gaps it closes. */
function score(dish: Dish, grams: number, remaining: Nutrients, fraction: number): number {
  const n = perGram(dish);
  let s = 0;
  const kcalTarget = Math.max(remaining.kcal * fraction, 1);
  s += 3 * ((n.kcal * grams - kcalTarget) / kcalTarget) ** 2;
  for (const k of ["protein", "carbs", "fat"] as const) {
    const t = Math.max(remaining[k] * fraction, 5);
    s += ((n[k] * grams - t) / t) ** 2;
  }
  MICRO_KEYS.forEach((k, i) => {
    const gap = Math.max(remaining[k], 0);
    if (gap > 0) s -= (0.4 * Math.min(n.micros[i] * grams, gap)) / MICRO_TARGETS[k];
  });
  return s;
}

function portions(dish: Dish, kind: MealKind): number[] {
  const max = MAX_GRAMS[kind];
  const grams = SCALES.map((s) => Math.round((dish.food.serving * s) / 5) * 5).filter(
    (g) => g >= MIN_GRAMS && g <= max,
  );
  return grams.length > 0 ? [...new Set(grams)] : [Math.min(Math.max(dish.food.serving, MIN_GRAMS), max)];
}

/** How far a portion's calories and macros are from another meal's (0 = identical). */
function unlike(dish: Dish, grams: number, like: Nutrients): number {
  const n = perGram(dish);
  let d = 2 * ((n.kcal * grams - like.kcal) / Math.max(like.kcal, 50)) ** 2;
  for (const k of ["protein", "carbs", "fat"] as const) d += ((n[k] * grams - like[k]) / Math.max(like[k], 5)) ** 2;
  return d;
}

/** A Replace tap: dishes already replaced in the slot, and the nutrients the new pick should resemble. */
export type Replacement = { skip: string[]; like: Nutrients };

export type PlanOptions = {
  pins?: Record<string, string>;
  replaced?: Record<string, Replacement>;
  /** When set, only dishes that can be made from groceries this accepts. */
  onHand?: (grocery: string) => boolean;
  /** "Any ingredients": favor dishes whose groceries this accepts (see PANTRY_FAVOR). */
  favor?: (grocery: string) => boolean;
  /** Changes which near-equal dishes win: the date, plus a counter for Shuffle. */
  seed?: string;
};

export function planDay(
  targets: Targets,
  consumed: Nutrients,
  hour: number,
  sleep: number,
  diet: Diet,
  { pins = {}, replaced = {}, onHand, favor, seed = "" }: PlanOptions = {},
): PlannedMeal[] {
  let remaining = add(targets, consumed, -1);
  const slots = remainingSlots(hour, sleep, remaining.kcal);
  const used = new Set<string>();
  const plan: PlannedMeal[] = [];

  slots.forEach((slot, index) => {
    const shareLeft = slots.slice(index).reduce((sum, s) => sum + s.share, 0);
    const share = slot.share / shareLeft;
    // A late snack shouldn't try to eat the whole day's leftover budget.
    const fraction = Math.min(share, SLOT_MAX_KCAL[slot.kind] / Math.max(remaining.kcal, 1));

    const replacement = replaced[slot.label];
    const skip = new Set(replacement?.skip);
    const snack = slot.kind === "snack";
    // Swiping away one sandwich snack skips them all in that slot for the day.
    const skipSandwiches = snack && [...skip].some((id) => {
      const dish = DISH_BY_ID.get(id);
      return dish !== undefined && isSandwich(dish);
    });
    const ranked = DISHES_BY_KIND[slot.kind].flatMap((dish) => {
      if (DIET_RANK[dish.diet] > DIET_RANK[diet] || used.has(dish.id) || skip.has(dish.id)) return [];
      if (snack && (!snackable(dish) || (skipSandwiches && isSandwich(dish)))) return [];
      const without = onHand ? cookable(dish, onHand) : [];
      if (without === null) return [];
      const extra =
        without.length * DROPPED_PENALTY + (plan.some((p) => !distinct(p.dish, dish, snack)) ? REPEAT_PENALTY : 0);
      let best = { grams: dish.food.serving, score: Infinity };
      for (const grams of portions(dish, slot.kind)) {
        const s = score(dish, grams, remaining, fraction) + extra;
        if (s < best.score) best = { grams, score: s };
      }
      return [{ dish, without, ...best, rank: 0 }];
    });
    ranked.sort((a, b) => a.score - b.score);
    if (favor) {
      // rank: 0 favored, then 1 − coverage (most covered first), and 2 outside the best fits.
      ranked.forEach((r, i) => {
        const share = coverage(r.dish, favor);
        r.rank = i >= PANTRY_POOL ? 2 : share >= PANTRY_FAVOR ? 0 : 1 - share;
      });
      ranked.sort((a, b) => a.rank - b.rank || a.score - b.score);
    }
    const top = ranked[0];

    const pinned = ranked.findIndex((r) => r.dish.id === pins[slot.label]);
    if (pinned >= 0) {
      ranked.unshift(...ranked.splice(pinned, 1));
    } else if (replacement && ranked.length > 1) {
      const last = DISH_BY_ID.get(replacement.skip[replacement.skip.length - 1]);
      let chosen = ranked[0];
      let closest = Infinity;
      const candidates = ranked.slice(0, REPLACE_POOL).filter((r) => !last || distinct(last, r.dish, snack));
      // A swipe keeps to favored dishes while any are left.
      const favored = candidates.filter((r) => r.rank === 0);
      for (const r of top.rank === 0 && favored.length > 0 ? favored : candidates) {
        for (const grams of portions(r.dish, slot.kind)) {
          const d = unlike(r.dish, grams, replacement.like);
          if (d < closest) {
            closest = d;
            chosen = r;
            chosen.grams = grams;
          }
        }
      }
      ranked.splice(ranked.indexOf(chosen), 1);
      ranked.unshift(chosen);
    } else if (ranked.length > 1) {
      const pool: typeof ranked = [];
      for (const r of ranked) {
        if (pool.length === VARIETY_POOL) break;
        if (r.rank !== top.rank || r.score > top.score + VARIETY_TOLERANCE) continue;
        if (pool.every((p) => distinct(p.dish, r.dish, snack))) pool.push(r);
      }
      const chosen = pool[Math.floor(hash(`${seed}:${slot.label}`) * pool.length)];
      ranked.splice(ranked.indexOf(chosen), 1);
      ranked.unshift(chosen);
    }

    const pick = ranked[0];
    if (!pick) return;
    const nutrients = foodNutrients(pick.dish.food, pick.grams);
    used.add(pick.dish.id);
    remaining = add(remaining, nutrients, -1);
    const leftOut = new Set(pick.without);
    plan.push({
      slot,
      dish: pick.dish,
      grams: pick.grams,
      ingredients: pick.dish.ingredients
        .filter((i) => !i.basic && !leftOut.has(i.name))
        .map((i) => ({ name: i.name, grams: Math.max(1, Math.round(i.share * pick.grams)) })),
      basics: pick.dish.ingredients.filter((i) => i.basic).map((i) => i.name),
      without: pick.without,
      nutrients,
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

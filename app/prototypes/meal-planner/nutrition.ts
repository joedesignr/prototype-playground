import { sanitizeFood } from "./barcode";
import { getFood } from "./catalog";
import { MICRO_TARGETS } from "./data";
import { NUTRIENT_KEYS, type Food, type LogEntry, type Nutrients, type Targets } from "./types";

export function zero(): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as Nutrients;
}

export function add(a: Nutrients, b: Nutrients, sign = 1): Nutrients {
  const out = zero();
  for (const k of NUTRIENT_KEYS) out[k] = a[k] + sign * b[k];
  return out;
}

export function foodNutrients(food: Food, grams: number): Nutrients {
  const out = zero();
  for (const k of NUTRIENT_KEYS) out[k] = ((food.per100[k] ?? 0) * grams) / 100;
  return out;
}

export function sumItems(items: { food: Food; grams: number }[]): Nutrients {
  return items.reduce((acc, i) => add(acc, foodNutrients(i.food, i.grams)), zero());
}

/** Bundled foods resolve by ID; scanned products carry their own nutrition. */
export function entryFood(entry: LogEntry): Food | undefined {
  return getFood(entry.foodId) ?? entry.food;
}

export function sumLog(entries: LogEntry[]): Nutrients {
  return entries.reduce((acc, e) => {
    const food = entryFood(e);
    return food ? add(acc, foodNutrients(food, e.grams)) : acc;
  }, zero());
}

export function buildTargets(calories: number, proteinPct: number, carbsPct: number): Targets {
  const fatPct = Math.max(10, 100 - proteinPct - carbsPct);
  const total = proteinPct + carbsPct + fatPct;
  return {
    kcal: calories,
    protein: (calories * proteinPct) / total / 4,
    carbs: (calories * carbsPct) / total / 4,
    fat: (calories * fatPct) / total / 9,
    ...MICRO_TARGETS,
  };
}

/** Fraction of the waking day that has passed, 0–1. */
export function dayFraction(hour: number, wake: number, sleep: number): number {
  if (sleep <= wake) return 1;
  return Math.min(1, Math.max(0, (hour - wake) / (sleep - wake)));
}

export type Pace = "ahead" | "behind" | "on";

export function pace(consumed: number, expected: number, target: number): Pace {
  const diff = consumed - expected;
  if (diff > target * 0.1) return "ahead";
  if (diff < -target * 0.1) return "behind";
  return "on";
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function sanitizeLog(stored: unknown): LogEntry[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  return stored.flatMap((e): LogEntry[] => {
    if (typeof e !== "object" || e === null) return [];
    const { id, at, grams, foodId } = e as Record<string, unknown>;
    if (typeof id !== "string" || typeof at !== "string" || typeof foodId !== "string") return [];
    if (typeof grams !== "number" || !(grams > 0)) return [];
    if (getFood(foodId)) return [{ id, at, grams, foodId }];
    const food = sanitizeFood((e as Record<string, unknown>).food);
    return food && food.id === foodId ? [{ id, at, grams, foodId, food }] : [];
  });
}

export function formatPortion(food: Food, grams: number): string {
  if (food.unit === "g") return `${Math.round(grams)} g`;
  const roundedGrams = Math.round(grams / 5) * 5;
  const servings = grams / food.serving;
  const rounded = Math.round(servings * 4) / 4;
  // Units like "3 oz" or "½ cup" already include a quantity.
  if (/^[\d½¼]/.test(food.unit)) {
    if (Math.abs(rounded - 1) < 0.01) return `${roundedGrams} g · ${food.unit}`;
    const times = rounded === 0 ? "a little" : `${fraction(rounded)} ×`;
    return `${roundedGrams} g · ${times} ${food.unit}`;
  }
  const label = rounded === 0 ? "a little" : `${fraction(rounded)} ${food.unit}`;
  return `${roundedGrams} g · ${label}`;
}

function fraction(n: number): string {
  const whole = Math.floor(n);
  const part = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[n - whole] ?? "";
  if (whole === 0) return part;
  return `${whole}${part}`;
}

export function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

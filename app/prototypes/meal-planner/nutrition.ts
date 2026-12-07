import { MICRO_TARGETS } from "./data";
import { FOOD_BY_ID } from "./foods";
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

export function sumLog(entries: LogEntry[]): Nutrients {
  return entries.reduce((acc, e) => {
    const food = FOOD_BY_ID.get(e.foodId);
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
  return stored.filter(
    (e): e is LogEntry =>
      typeof e === "object" &&
      e !== null &&
      typeof e.id === "string" &&
      typeof e.at === "string" &&
      typeof e.grams === "number" &&
      e.grams > 0 &&
      FOOD_BY_ID.has(e.foodId),
  );
}

export function formatPortion(food: Food, grams: number): string {
  const servings = grams / food.serving;
  const rounded = Math.round(servings * 4) / 4;
  const label = rounded === 0 ? "a little" : `${fraction(rounded)} ${food.unit}`;
  return `${Math.round(grams / 5) * 5} g · ${label}`;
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

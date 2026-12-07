import { FOOD_BY_ID, FOODS } from "./foods";
import type { ScanResult } from "./types";

/** The ingredient list the model maps photos onto: every curated food used by meal suggestions. */
export function ingredientList(): string {
  return FOODS.map((food) => `${food.id}: ${food.name}`).join("\n");
}

/**
 * Pulls `{ items: [{ name, foodId }] }` out of model text. Tolerates prose or code fences around the
 * JSON, drops ids that are not curated foods, and returns undefined when no valid object is found.
 */
export function parseScanOutput(text: string): ScanResult | undefined {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const items = (parsed as { items?: unknown }).items;
  if (!Array.isArray(items)) return undefined;

  const foodIds = new Set<string>();
  const seen: string[] = [];
  for (const item of items) {
    if (typeof item !== "object" || item === null) continue;
    const { name, foodId } = item as { name?: unknown; foodId?: unknown };
    if (typeof name === "string" && name.trim()) seen.push(name.trim().slice(0, 60));
    if (typeof foodId === "string" && FOOD_BY_ID.has(foodId)) foodIds.add(foodId);
  }
  return { foodIds: [...foodIds], seen: seen.slice(0, 80) };
}

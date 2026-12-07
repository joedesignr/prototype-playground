import { FOOD_BY_ID, FOODS } from "./foods";
import type { ScanResult } from "./types";

/** The ingredient list the model maps photos onto: every curated food used by meal suggestions. */
export function ingredientList(): string {
  return FOODS.map((food) => `${food.id}: ${food.name}`).join("\n");
}

function readItems(raw: string): ScanResult | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return undefined;
    }
  }
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const items = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown }).items;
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

/**
 * Pulls `{ items: [{ name, foodId }] }` out of model text. Tolerates prose, code fences, or a
 * thought that contains braces before the JSON. Drops ids that are not curated foods, and returns
 * undefined when no valid object is found.
 */
export function parseScanOutput(text: string): ScanResult | undefined {
  const trimmed = text.trim();
  const direct = readItems(trimmed);
  if (direct) return direct;

  const starts: number[] = [];
  for (let i = 0; i < trimmed.length && starts.length < 20; i++) {
    if (trimmed[i] === "{") starts.push(i);
  }
  const ends: number[] = [];
  for (let i = trimmed.length - 1; i >= 0 && ends.length < 20; i--) {
    if (trimmed[i] === "}") ends.push(i);
  }
  for (const start of starts) {
    for (const end of ends) {
      if (end <= start) continue;
      const parsed = readItems(trimmed.slice(start, end + 1));
      if (parsed) return parsed;
    }
  }
  return undefined;
}

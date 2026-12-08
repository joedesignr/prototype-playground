import { FOOD_BY_ID } from "./foods";
import { groceryKey, makeMatcher } from "./grocery-match";
import type { Pantry, PantryItem, ScanItem } from "./types";

export const MAX_PHOTOS = 4;
export const EMPTY_PANTRY: Pantry = { photos: 0, items: [] };

/** Same ingredient if it links to the same curated food, otherwise the same name. */
export function itemKey(item: { name: string; foodId: string | null }): string {
  return item.foodId ?? `name:${groceryKey(item.name)}`;
}

/** "Sweet potato (baked)" is a nutrition entry; on a list it's "Sweet potato". */
export function groceryName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, "").trim() || name;
}

export function displayName(name: string): string {
  const trimmed = name.trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/** Whether a recipe grocery is covered by something in Ingredients I have. */
export function onHandMatcher(pantry: Pantry): (grocery: string) => boolean {
  return makeMatcher(pantry.items.map((item) => item.name));
}

export function addScan(pantry: Pantry, photos: number, items: ScanItem[]): Pantry {
  const keys = new Set(pantry.items.map(itemKey));
  const added: PantryItem[] = [];
  for (const item of items) {
    const key = itemKey(item);
    if (keys.has(key)) continue;
    keys.add(key);
    added.push({ name: displayName(item.name), foodId: item.foodId, source: "scan" });
  }
  return { photos: pantry.photos + photos, items: [...pantry.items, ...added] };
}

function markedItem(pantry: Pantry, grocery: string): PantryItem | undefined {
  const key = groceryKey(grocery);
  return pantry.items.find((item) => item.source === "manual" && groceryKey(item.name) === key);
}

export function isMarked(pantry: Pantry, grocery: string): boolean {
  return markedItem(pantry, grocery) !== undefined;
}

/** Marks a recipe grocery as on hand, or removes it if the user marked it earlier. */
export function toggleHave(pantry: Pantry, grocery: string): Pantry {
  const existing = markedItem(pantry, grocery);
  if (existing) return { ...pantry, items: pantry.items.filter((item) => item !== existing) };
  return { ...pantry, items: [...pantry.items, { name: displayName(grocery), foodId: null, source: "manual" }] };
}

export function addItem(pantry: Pantry, item: ScanItem): Pantry {
  if (pantry.items.some((existing) => itemKey(existing) === itemKey(item))) return pantry;
  return { ...pantry, items: [...pantry.items, { name: displayName(item.name), foodId: item.foodId, source: "manual" }] };
}

export function removeItem(pantry: Pantry, key: string): Pantry {
  const items = pantry.items.filter((item) => itemKey(item) !== key);
  return { photos: items.length === 0 ? 0 : pantry.photos, items };
}

function readItem(value: unknown): PantryItem | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { name, foodId, source } = value as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim()) return undefined;
  const id = typeof foodId === "string" && FOOD_BY_ID.has(foodId) ? foodId : null;
  return { name: name.trim().slice(0, 60), foodId: id, source: source === "manual" ? "manual" : "scan" };
}

function legacyItems(ids: unknown, source: PantryItem["source"]): PantryItem[] {
  if (!Array.isArray(ids)) return [];
  return ids.flatMap((id) => {
    const food = typeof id === "string" ? FOOD_BY_ID.get(id) : undefined;
    return food ? [{ name: groceryName(food.name), foodId: food.id, source }] : [];
  });
}

/** Accepts the current shape and the old one-day `{ date, photos, found, have }`. */
export function sanitizePantry(stored: unknown): Pantry | undefined {
  if (stored === null) return EMPTY_PANTRY;
  if (typeof stored !== "object") return undefined;
  const value = stored as Record<string, unknown>;
  const photos = typeof value.photos === "number" ? Math.max(0, Math.floor(value.photos)) : 0;
  const raw = Array.isArray(value.items)
    ? value.items.flatMap((item) => readItem(item) ?? [])
    : [...legacyItems(value.found, "scan"), ...legacyItems(value.have, "manual")];
  const seen = new Set<string>();
  const items = raw.filter((item) => {
    const key = itemKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { photos: items.length === 0 ? 0 : photos, items: items.slice(0, 300) };
}

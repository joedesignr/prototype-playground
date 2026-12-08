import { FOOD_BY_ID } from "./foods";
import { groceryKey } from "./grocery-match";
import { displayName, itemKey, onHandMatcher } from "./pantry";
import type { PlannedMeal, Pantry, ScanItem, ShoppingItem } from "./types";

/** The name the user's Shortcuts app must have. Kept short so it's easy to type. */
export const SHORTCUT_NAME = "Meal Planner Groceries";

export function onList(list: ShoppingItem[], key: string): boolean {
  return list.some((item) => itemKey(item) === key);
}

export function toggleShopping(list: ShoppingItem[], item: ScanItem): ShoppingItem[] {
  const key = itemKey(item);
  if (onList(list, key)) return list.filter((existing) => itemKey(existing) !== key);
  return [...list, { name: displayName(item.name), foodId: item.foodId, sent: false }];
}

export function addShopping(list: ShoppingItem[], items: ScanItem[]): ShoppingItem[] {
  let next = list;
  for (const item of items) if (!onList(next, itemKey(item))) next = toggleShopping(next, item);
  return next;
}

export function removeShopping(list: ShoppingItem[], key: string): ShoppingItem[] {
  return list.filter((item) => itemKey(item) !== key);
}

/** Drops anything now on hand, so a receipt scan after shopping clears what was bought. */
export function withoutOnHand(list: ShoppingItem[], pantry: Pantry): ShoppingItem[] {
  const have = new Set(pantry.items.map(itemKey));
  const onHand = onHandMatcher(pantry);
  const next = list.filter((item) => !have.has(itemKey(item)) && !onHand(item.name));
  return next.length === list.length ? list : next;
}

/** Groceries in today's planned meals that aren't on hand, once each. Basics are assumed. */
export function missingFromPlan(plan: PlannedMeal[], pantry: Pantry): ScanItem[] {
  const onHand = onHandMatcher(pantry);
  const out = new Map<string, ScanItem>();
  for (const meal of plan) {
    for (const { name } of meal.ingredients) {
      const key = groceryKey(name);
      if (!onHand(name) && !out.has(key)) out.set(key, { name: displayName(name), foodId: null });
    }
  }
  return [...out.values()];
}

export function isListed(list: ShoppingItem[], grocery: string): boolean {
  const key = groceryKey(grocery);
  return list.some((item) => groceryKey(item.name) === key);
}

export function listText(items: ShoppingItem[]): string {
  return items.map((item) => item.name).join("\n");
}

/**
 * Runs the user's shortcut. The list goes on the clipboard first: "Get Clipboard" works in a
 * shortcut with no input settings, which "Shortcut Input" does not.
 */
export function shortcutUrl(): string {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=clipboard`;
}

export function sanitizeShopping(stored: unknown): ShoppingItem[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  const seen = new Set<string>();
  const out: ShoppingItem[] = [];
  for (const value of stored) {
    if (typeof value !== "object" || value === null) continue;
    const { name, foodId, sent } = value as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim()) continue;
    const item: ShoppingItem = {
      name: name.trim().slice(0, 60),
      foodId: typeof foodId === "string" && FOOD_BY_ID.has(foodId) ? foodId : null,
      sent: sent === true,
    };
    const key = itemKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.slice(0, 200);
}

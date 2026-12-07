import { FOOD_BY_ID } from "./foods";
import type { Pantry } from "./types";

export const MAX_PHOTOS = 4;

/** Ids of everything on hand today, or undefined when there are no photos from today. */
export function availableToday(pantry: Pantry | null, today: string): Set<string> | undefined {
  if (!pantry || pantry.date !== today || pantry.photos === 0) return undefined;
  return new Set([...pantry.found, ...pantry.have]);
}

/** Adds a scan to today's pantry, starting fresh if the stored one is from another day. */
export function addScan(pantry: Pantry | null, today: string, photos: number, foodIds: string[]): Pantry {
  const base = pantry && pantry.date === today ? pantry : { date: today, photos: 0, found: [], have: [] };
  return {
    ...base,
    photos: base.photos + photos,
    found: [...new Set([...base.found, ...foodIds])],
  };
}

export function toggleHave(pantry: Pantry, foodId: string): Pantry {
  const have = pantry.have.includes(foodId)
    ? pantry.have.filter((id) => id !== foodId)
    : [...pantry.have, foodId];
  return { ...pantry, have };
}

function knownIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && FOOD_BY_ID.has(id)))];
}

export function sanitizePantry(stored: unknown): Pantry | null | undefined {
  if (stored === null) return null;
  if (typeof stored !== "object") return undefined;
  const value = stored as Record<string, unknown>;
  if (typeof value.date !== "string" || typeof value.photos !== "number") return undefined;
  return {
    date: value.date,
    photos: Math.max(0, Math.floor(value.photos)),
    found: knownIds(value.found),
    have: knownIds(value.have),
  };
}

import type { Replacement } from "./planner";
import { NUTRIENT_KEYS, type Nutrients } from "./types";

/**
 * What the user changed about today's plan: Shuffle count, cards pinned while marking ingredients, cards swiped away.
 * Stored so opening a recipe and coming back keeps the same plan; a new day starts fresh.
 */
export type PlanChoices = {
  date: string;
  shuffles: number;
  pins: Record<string, string>;
  replaced: Record<string, Replacement>;
};

export const emptyChoices = (date: string): PlanChoices => ({ date, shuffles: 0, pins: {}, replaced: {} });

const MAX_SKIPPED = 30;

function sanitizeNutrients(value: unknown): Nutrients | undefined {
  if (!value || typeof value !== "object") return undefined;
  const out = {} as Nutrients;
  for (const key of NUTRIENT_KEYS) {
    const n = (value as Record<string, unknown>)[key];
    out[key] = typeof n === "number" && Number.isFinite(n) ? n : 0;
  }
  return out;
}

export function sanitizeChoices(stored: unknown): PlanChoices | undefined {
  if (!stored || typeof stored !== "object") return undefined;
  const { date, shuffles, pins, replaced } = stored as Record<string, unknown>;
  if (typeof date !== "string") return undefined;
  const choices = emptyChoices(date);
  if (typeof shuffles === "number" && Number.isInteger(shuffles) && shuffles >= 0) choices.shuffles = shuffles;
  if (pins && typeof pins === "object") {
    for (const [slot, id] of Object.entries(pins)) if (typeof id === "string") choices.pins[slot] = id;
  }
  if (replaced && typeof replaced === "object") {
    for (const [slot, value] of Object.entries(replaced)) {
      const { skip, like } = (value ?? {}) as Record<string, unknown>;
      const nutrients = sanitizeNutrients(like);
      if (!Array.isArray(skip) || !nutrients) continue;
      const ids = skip.filter((id): id is string => typeof id === "string").slice(-MAX_SKIPPED);
      if (ids.length > 0) choices.replaced[slot] = { skip: ids, like: nutrients };
    }
  }
  return choices;
}

export function withoutPin(pins: Record<string, string>, slot: string): Record<string, string> {
  const next = { ...pins };
  delete next[slot];
  return next;
}

/** Skips the card's dish and asks for the closest match to its calories and macros. */
export function replaceIn(choices: PlanChoices, slot: string, dishId: string, like: Nutrients): PlanChoices {
  const previous = choices.replaced[slot]?.skip ?? [];
  return {
    ...choices,
    pins: withoutPin(choices.pins, slot),
    replaced: { ...choices.replaced, [slot]: { skip: [...previous, dishId].slice(-MAX_SKIPPED), like } },
  };
}

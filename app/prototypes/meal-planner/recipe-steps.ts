/** Cooking method written by a model for one dish. Quantities live in the ingredient list, not here. */
export type RecipeSteps = {
  prepMinutes: number;
  cookMinutes: number;
  prep: string[];
  cook: string[];
  tips: string[];
};

const MAX_STEPS = 12;
const MAX_STEP_CHARS = 400;

const minutes = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), 24 * 60) : 0;

const lines = (value: unknown) =>
  Array.isArray(value)
    ? value
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim().replace(/^\d+[.)]\s*/, "").slice(0, MAX_STEP_CHARS))
        .slice(0, MAX_STEPS)
    : [];

export function sanitizeSteps(value: unknown): RecipeSteps | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const steps = {
    prepMinutes: minutes(v.prepMinutes),
    cookMinutes: minutes(v.cookMinutes),
    prep: lines(v.prep),
    cook: lines(v.cook),
    tips: lines(v.tips).slice(0, 3),
  };
  return steps.prep.length + steps.cook.length > 0 ? steps : undefined;
}

/** Model text → steps: the whole text as JSON first, else each `{…}` block from the first brace. */
export function parseSteps(text: string): RecipeSteps | undefined {
  const tryParse = (chunk: string) => {
    try {
      return sanitizeSteps(JSON.parse(chunk));
    } catch {
      return undefined;
    }
  };
  const whole = tryParse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (whole) return whole;
  const start = text.indexOf("{");
  for (let end = text.lastIndexOf("}"); start >= 0 && end > start; end = text.lastIndexOf("}", end - 1)) {
    const found = tryParse(text.slice(start, end + 1));
    if (found) return found;
  }
  return undefined;
}

/** Stored steps by dish id, newest last, capped so storage stays small. */
export type StepsCache = Record<string, RecipeSteps>;
const MAX_CACHED = 40;

export function sanitizeCache(stored: unknown): StepsCache | undefined {
  if (!stored || typeof stored !== "object") return undefined;
  const out: StepsCache = {};
  for (const [id, value] of Object.entries(stored).slice(-MAX_CACHED)) {
    const steps = sanitizeSteps(value);
    if (steps) out[id] = steps;
  }
  return out;
}

export function cacheSteps(cache: StepsCache, id: string, steps: RecipeSteps): StepsCache {
  const rest = Object.entries(cache).filter(([key]) => key !== id);
  return Object.fromEntries([...rest, [id, steps]].slice(-MAX_CACHED));
}

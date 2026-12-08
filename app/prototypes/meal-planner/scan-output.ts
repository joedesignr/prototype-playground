import { FOOD_BY_ID, FOODS } from "./foods";
import type { ScanItem, ScanResult } from "./types";

const MAX_ITEMS = 120;

/** The ingredient list the model maps photos onto: every curated food used by meal suggestions. */
export function ingredientList(): string {
  return FOODS.map((food) => `${food.id}: ${food.name}`).join("\n");
}

const MENTIONS = FOODS.flatMap((food) =>
  [food.name, ...food.aliases, food.id.replaceAll("-", " ")].map((label) => ({
    id: food.id,
    label: label.toLowerCase(),
  })),
).sort((a, b) => b.label.length - a.label.length);

/** Curated foods named in text, longest name first, so "cottage cheese" doesn't also count as cheddar. */
function mentions(text: string): { id: string; label: string }[] {
  const lower = text.toLowerCase();
  const taken: { start: number; end: number }[] = [];
  const found = new Map<string, string>();
  for (const { id, label } of MENTIONS) {
    if (label.length < 3 || found.has(id)) continue;
    const pattern = new RegExp(`(^|[^a-z0-9])(${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=[^a-z0-9]|$)`, "g");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(lower))) {
      const start = match.index + match[1].length;
      const end = start + label.length;
      if (taken.some((span) => start >= span.start && end <= span.end)) continue;
      taken.push({ start, end });
      found.set(id, label);
      break;
    }
  }
  return [...found].map(([id, label]) => ({ id, label }));
}

function result(items: ScanItem[]): ScanResult {
  const kept = items.slice(0, MAX_ITEMS);
  return {
    items: kept,
    seen: kept.map((item) => item.name),
    foodIds: [...new Set(kept.flatMap((item) => (item.foodId ? [item.foodId] : [])))],
  };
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
  const record = parsed as { items?: unknown; ingredients?: unknown; foods?: unknown };
  const list = Array.isArray(parsed) ? parsed : (record.items ?? record.ingredients ?? record.foods);
  if (!Array.isArray(list)) return undefined;

  const items: ScanItem[] = [];
  for (const entry of list) {
    let name = "";
    let chosen = "";
    if (typeof entry === "string") name = entry;
    else if (typeof entry === "object" && entry !== null) {
      const { name: n, foodId, id } = entry as { name?: unknown; foodId?: unknown; id?: unknown };
      if (typeof n === "string") name = n;
      chosen = typeof foodId === "string" && foodId ? foodId : typeof id === "string" ? id : "";
    }
    name = name.trim().slice(0, 60);
    if (!name) continue;
    const foodId = FOOD_BY_ID.has(chosen) ? chosen : (mentions(name)[0]?.id ?? null);
    items.push({ name, foodId });
  }
  return result(items);
}

/** Foods named in prose, when the model never returned the JSON list. */
function fromProse(text: string): ScanResult | undefined {
  const found = mentions(text);
  // A reasoning dump of the whole ingredient list matches almost everything.
  if (found.length === 0 || found.length > 12) return undefined;
  return result(found.map(({ id, label }) => ({ name: label, foodId: id })));
}

/**
 * Pulls `{ items: [{ name, foodId }] }` out of model text. Tolerates prose, code fences, or a
 * thought that contains braces before the JSON. Unknown ids fall back to matching the name, and
 * items with no curated match are kept with `foodId: null`.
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
  return fromProse(trimmed);
}

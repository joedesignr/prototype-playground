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
  const record = parsed as { items?: unknown; ingredients?: unknown; foods?: unknown };
  const items = Array.isArray(parsed) ? parsed : (record.items ?? record.ingredients ?? record.foods);
  if (!Array.isArray(items)) return undefined;

  const foodIds = new Set<string>();
  const seen: string[] = [];
  for (const item of items) {
    if (typeof item === "string" && item.trim()) {
      seen.push(item.trim().slice(0, 60));
      continue;
    }
    if (typeof item !== "object" || item === null) continue;
    const { name, foodId, id } = item as { name?: unknown; foodId?: unknown; id?: unknown };
    if (typeof name === "string" && name.trim()) seen.push(name.trim().slice(0, 60));
    const chosen = typeof foodId === "string" && foodId ? foodId : typeof id === "string" ? id : "";
    if (FOOD_BY_ID.has(chosen)) foodIds.add(chosen);
  }
  if (foodIds.size === 0 && seen.length > 0) {
    const matched = matchFoodMentions(seen.join("\n"));
    for (const id of matched?.foodIds ?? []) foodIds.add(id);
  }
  return { foodIds: [...foodIds], seen: seen.slice(0, 80) };
}

const MENTIONS = FOODS.flatMap((food) =>
  [food.name, ...food.aliases, food.id.replaceAll("-", " ")].map((label) => ({
    id: food.id,
    label: label.toLowerCase(),
  })),
).sort((a, b) => b.label.length - a.label.length);

/** Foods named in prose, when the model never returned the JSON list. Longer names win. */
function matchFoodMentions(text: string): ScanResult | undefined {
  const lower = text.toLowerCase();
  const taken: { start: number; end: number }[] = [];
  const found = new Set<string>();
  const seen: string[] = [];
  for (const { id, label } of MENTIONS) {
    if (label.length < 3 || found.has(id)) continue;
    const pattern = new RegExp(`(^|[^a-z0-9])(${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=[^a-z0-9]|$)`, "g");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(lower))) {
      const start = match.index + match[1].length;
      const end = start + label.length;
      if (taken.some((span) => start >= span.start && end <= span.end)) continue;
      taken.push({ start, end });
      found.add(id);
      seen.push(label);
      break;
    }
  }
  // A reasoning dump of the whole ingredient list matches almost everything.
  if (found.size === 0 || found.size > 12) return undefined;
  return { foodIds: [...found], seen: seen.slice(0, 80) };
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
  return matchFoodMentions(trimmed);
}

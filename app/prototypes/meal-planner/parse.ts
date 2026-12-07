import { phraseCovered, searchCatalog } from "./catalog";
import { FOODS } from "./foods";
import type { Food, ParseResult } from "./types";

const WORD_NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, half: 0.5 };

const ALIASES = FOODS.flatMap((food) => food.aliases.map((alias) => ({ alias, food }))).sort(
  (a, b) => b.alias.length - a.alias.length,
);

function curatedMatch(text: string): { food: Food; alias: string } | undefined {
  return ALIASES.find(({ alias }) => new RegExp(`\\b${alias}\\b`).test(text));
}

/**
 * Curated foods win when their alias covers every word ("chicken breast").
 * A longer phrase ("almond milk") falls through to the USDA catalog.
 */
function matchFood(text: string): Food | undefined {
  const curated = curatedMatch(text);
  const catalog = searchCatalog(text);
  if (!curated) return catalog;
  if (!catalog) return curated.food;
  return phraseCovered(curated.alias, text) ? curated.food : catalog;
}

const ITEM = /^(\d+(?:\.\d+)?|\d+\/\d+|a|an|one|two|three|four|half)?\s*(g|grams?|oz|ounces?|cups?|tbsp|tablespoons?|tsp|slices?|servings?|pieces?|handfuls?|bowls?|glass(?:es)?)?\b\s*(?:of\s+)?(.*)$/;

function toNumber(raw: string | undefined): number {
  if (!raw) return 1;
  if (raw in WORD_NUMBERS) return WORD_NUMBERS[raw];
  if (raw.includes("/")) {
    const [n, d] = raw.split("/").map(Number);
    return d ? n / d : 1;
  }
  return Number(raw) || 1;
}

function toGrams(food: Food, qty: number, unit: string | undefined): number {
  if (!unit) return qty * food.serving;
  if (unit.startsWith("g")) return qty;
  if (unit.startsWith("o")) return qty * 28.35;
  if (unit.startsWith("tbsp") || unit.startsWith("tablespoon")) return qty * 15;
  if (unit === "tsp") return qty * 5;
  return qty * food.serving;
}

/** "2 eggs, 150g chicken and a cup of rice" → foods with gram weights. */
export function parseMeal(input: string): ParseResult {
  const parts = input
    .toLowerCase()
    .split(/,|\n|\+|;|\band\b|\bwith\b/)
    .map((p) => p.trim())
    .filter(Boolean);

  const result: ParseResult = { items: [], unknown: [] };
  for (const text of parts) {
    const m = text.match(ITEM);
    const rest = m?.[3] ?? text;
    const food = matchFood(rest) ?? matchFood(text);
    if (!food) {
      result.unknown.push(text);
      continue;
    }
    const grams = toGrams(food, toNumber(m?.[1]), m?.[2]);
    result.items.push({ food, grams: Math.max(1, Math.round(grams)), text });
  }
  return result;
}

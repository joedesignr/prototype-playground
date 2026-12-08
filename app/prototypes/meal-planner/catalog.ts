import data from "./catalog.json";
import { FOOD_BY_ID } from "./foods";
import { DISHES } from "./recipes";
import { NUTRIENT_KEYS, type Food, type NutrientKey } from "./types";

/** [fdcId, shortName, description, grams, unit, ...nutrients in NUTRIENT_KEYS order] */
type CatalogRow = [
  number,
  string,
  string,
  number,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

const file = data as { citation: string; rows: CatalogRow[] };

export const CATALOG_CITATION = file.citation;

const STOP = new Set(["a", "an", "the", "of", "and", "with", "or", "in", "to", "style"]);

const COOKED = ["cooked", "roasted", "broiled", "baked", "boiled", "grilled", "fried", "steamed", "poached", "braised"];

/** Words that describe preparation, not a different food. Extra words outside this set cost more. */
const PREP_WORDS = new Set([
  ...COOKED,
  "drained",
  "salt",
  "without",
  "with",
  "heat",
  "dry",
  "moist",
  "fat",
  "lean",
  "only",
  "plain",
  "unsweetened",
  "sweetened",
  "refrigerated",
  "shelf",
  "stable",
  "fresh",
  "frozen",
  "raw",
  "domestic",
  "trimmed",
  "separable",
  "skin",
  "boneless",
  "meat",
  "added",
  "water",
  "solids",
  "liquids",
]);

const FLAVOR_PENALTY: Record<string, number> = {
  sweetened: 14,
  vanilla: 10,
  chocolate: 10,
  flavored: 8,
  salted: 6,
  honey: 6,
  nugget: 36,
  breaded: 36,
  stick: 36,
  imitation: 36,
  canned: 28,
  surimi: 36,
  chinese: 30,
  japanese: 30,
  korean: 30,
  thai: 30,
  mexican: 30,
  italian: 30,
  indian: 30,
  hawaiian: 30,
  neck: 12,
};

type Indexed = { food: Food; words: string[]; set: Set<string> };

function forms(token: string): string[] {
  if (token.endsWith("ies") && token.length > 4) return [token, token.slice(0, -3) + "y"];
  if (token.endsWith("es") && token.length > 4) return [token, token.slice(0, -2)];
  if (token.endsWith("s") && !token.endsWith("ss") && token.length > 3) return [token, token.slice(0, -1)];
  return [token];
}

export function foodTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((token) => token.length > 1 && !STOP.has(token));
}

function covers(token: string, set: Set<string>): boolean {
  return forms(token).some((form) => set.has(form));
}

/** Every word in `text` appears in `alias`, allowing a simple plural. */
export function phraseCovered(alias: string, text: string): boolean {
  const set = new Set(foodTokens(alias).flatMap(forms));
  const tokens = foodTokens(text);
  return tokens.length > 0 && tokens.every((token) => covers(token, set));
}

function toFood(row: CatalogRow): Food {
  const per100: Partial<Record<NutrientKey, number>> = {};
  NUTRIENT_KEYS.forEach((key, index) => {
    const value = row[index + 5] as number;
    if (value) per100[key] = value;
  });
  return {
    id: `fdc-${row[0]}`,
    name: row[1],
    aliases: [],
    serving: row[3],
    unit: row[4],
    diet: "any",
    per100,
  };
}

const INDEX: Indexed[] = [
  ...file.rows.map((row) => ({ food: toFood(row), words: foodTokens(row[2]) })),
  ...DISHES.map((dish) => ({ food: dish.food, words: foodTokens(dish.name) })),
].map((entry) => ({ ...entry, set: new Set(entry.words.flatMap(forms)) }));

const BY_ID = new Map(INDEX.map((entry) => [entry.food.id, entry.food]));

export function getFood(id: string): Food | undefined {
  return FOOD_BY_ID.get(id) ?? BY_ID.get(id);
}

/** Best Foundation / SR Legacy food or FNDDS dish whose name contains every word of the query. */
export function searchCatalog(query: string): Food | undefined {
  const tokens = foodTokens(query);
  if (tokens.length === 0 || tokens.join(" ").length < 3) return undefined;
  const phrase = tokens.join(" ");
  const querySet = new Set(tokens.flatMap(forms));
  let best: { food: Food; score: number } | undefined;

  for (const entry of INDEX) {
    if (!tokens.every((token) => covers(token, entry.set))) continue;
    // "olive" must name the food, not show up as a later ingredient ("mayonnaise ... olive oil").
    const head = new Set(entry.words.slice(0, 2).flatMap(forms));
    if (!covers(tokens[0], head)) continue;
    let score = 180;
    for (const word of entry.words) {
      if (querySet.has(word) || covers(word, querySet)) continue;
      score -= PREP_WORDS.has(word) ? 2 : 10;
    }
    if (entry.words.join(" ").includes(phrase)) score += 40;
    if (entry.words[0] && covers(tokens[0], new Set(forms(entry.words[0])))) score += 15;
    if (entry.set.has("raw") && !querySet.has("raw")) score -= 30;
    if (COOKED.some((word) => entry.set.has(word)) && !COOKED.some((word) => querySet.has(word))) score += 10;
    if (entry.words.includes("babyfood") && !querySet.has("babyfood")) score -= 60;
    if (
      (entry.words.includes("restaurant") || (entry.words.includes("fast") && entry.words.includes("foods"))) &&
      !querySet.has("restaurant") &&
      !querySet.has("fast")
    ) {
      score -= 24;
    }
    if (entry.set.has("variety") && !querySet.has("variety")) score -= 12;
    for (const [flavor, penalty] of Object.entries(FLAVOR_PENALTY)) {
      if (entry.set.has(flavor) && !querySet.has(flavor)) score -= penalty;
    }
    if (!best || score > best.score) best = { food: entry.food, score };
  }

  return best && best.score >= 120 ? best.food : undefined;
}

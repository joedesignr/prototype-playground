import { FAMILIES, GROCERIES } from "./recipes";

function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && /(oes|ches|shes|xes|sses)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Lowercase, accent-free, singular words: "Jalapeños" → ["jalapeno"]. */
export function groceryWords(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map(singular);
}

export const groceryKey = (text: string) => groceryWords(text).join(" ");

function hasPhrase(words: string[], phrase: string[]): boolean {
  if (phrase.length === 0 || phrase.length > words.length) return false;
  for (let i = 0; i + phrase.length <= words.length; i++) {
    if (phrase.every((word, j) => words[i + j] === word)) return true;
  }
  return false;
}

/** Everyday words for groceries the recipes name differently. */
const SYNONYMS: Record<string, string[]> = {
  spaghetti: ["pasta"],
  penne: ["pasta"],
  macaroni: ["pasta"],
  linguine: ["pasta"],
  fettuccine: ["pasta"],
  rigatoni: ["pasta"],
  rotini: ["pasta"],
  scallion: ["green", "onion"],
  garbanzo: ["chickpea"],
  romaine: ["lettuce"],
  cilantro: ["coriander", "leaf"],
  prawn: ["shrimp"],
  yoghurt: ["yogurt"],
  capsicum: ["bell", "pepper"],
  courgette: ["zucchini"],
  aubergine: ["eggplant"],
};

const KNOWN = [...new Set([...GROCERIES.map((g) => g.name), ...Object.keys(FAMILIES)])].map((name) => ({
  key: groceryKey(name),
  words: groceryWords(name),
}));

const FAMILY_OF = new Map<string, string>();
const MEMBERS = new Map<string, string[]>();
for (const [family, members] of Object.entries(FAMILIES)) {
  MEMBERS.set(groceryKey(family), members.map(groceryKey));
  for (const member of members) FAMILY_OF.set(groceryKey(member), groceryKey(family));
}

/**
 * Recipe groceries a kitchen item stands for. "Chicken thighs" claims "chicken thighs" (and the
 * "chicken" family), not plain "chicken"; "peanut butter" never claims "butter". A name that
 * contains no known grocery falls back to groceries that contain it ("cheddar" → "cheddar cheese").
 */
export function claims(name: string): Set<string> {
  const words = groceryWords(name).flatMap((word) => SYNONYMS[word] ?? [word]);
  const found = KNOWN.filter((g) => hasPhrase(words, g.words));
  const kept = found.filter(
    (g) => !found.some((other) => other.words.length > g.words.length && hasPhrase(other.words, g.words)),
  );
  let keys = kept.map((g) => g.key);
  if (keys.length === 0) {
    keys = KNOWN.filter(
      (g) => hasPhrase(g.words, words) || (g.words.at(-1) === "cheese" && hasPhrase(words, g.words.slice(0, -1))),
    ).map((g) => g.key);
  }
  const out = new Set(keys);
  for (const key of keys) {
    const family = FAMILY_OF.get(key);
    if (family) out.add(family);
    for (const member of MEMBERS.get(key) ?? []) out.add(member);
  }
  return out;
}

/** Whether a recipe grocery is covered by any of these kitchen items. */
export function makeMatcher(names: string[]): (grocery: string) => boolean {
  const covered = new Set<string>();
  for (const name of names) {
    covered.add(groceryKey(name));
    for (const key of claims(name)) covered.add(key);
  }
  return (grocery) => covered.has(groceryKey(grocery));
}

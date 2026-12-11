import { NUTRIENT_KEYS, type Food, type NutrientKey, type Product } from "./types";

/** Open Food Facts: free, open (ODbL) product database. Called straight from the device. */
export const OFF_ORIGIN = "https://world.openfoodfacts.org";
const FIELDS = "code,product_name,product_name_en,generic_name,brands,serving_quantity,nutriments";

/** EAN-8, UPC-A, EAN-13 and GTIN-14 are all digits; anything else isn't a food barcode. */
export function cleanBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  return [8, 12, 13, 14].includes(digits.length) ? digits : null;
}

export function productUrl(code: string): string {
  return `${OFF_ORIGIN}/api/v2/product/${code}.json?fields=${FIELDS}`;
}

export const productFoodId = (code: string) => `off-${code}`;

/** Open Food Facts `_100g` field, and the factor to our unit (it reports vitamins and minerals in grams). */
const OFF_NUTRIENTS: Record<Exclude<NutrientKey, "kcal">, [string, number]> = {
  protein: ["proteins_100g", 1],
  carbs: ["carbohydrates_100g", 1],
  fat: ["fat_100g", 1],
  fiber: ["fiber_100g", 1],
  vitC: ["vitamin-c_100g", 1000],
  vitD: ["vitamin-d_100g", 1_000_000],
  calcium: ["calcium_100g", 1000],
  iron: ["iron_100g", 1000],
  potassium: ["potassium_100g", 1000],
  magnesium: ["magnesium_100g", 1000],
  b12: ["vitamin-b12_100g", 1_000_000],
  omega3: ["omega-3-fat_100g", 1],
};

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined);
const text = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

function per100(nutriments: Record<string, unknown>): Food["per100"] | null {
  const kj = num(nutriments["energy_100g"]);
  const kcal = num(nutriments["energy-kcal_100g"]) ?? (kj === undefined ? undefined : kj / 4.184);
  if (kcal === undefined) return null;
  const out: Food["per100"] = { kcal: Math.round(kcal * 10) / 10 };
  for (const [key, [field, factor]] of Object.entries(OFF_NUTRIENTS)) {
    const value = num(nutriments[field]);
    if (value) out[key as NutrientKey] = Math.round(value * factor * 100) / 100;
  }
  return out;
}

/** The `product` part of an Open Food Facts v2 response, or null when there's no usable name. */
export function fromOpenFoodFacts(code: string, body: unknown): Product | null {
  if (typeof body !== "object" || body === null) return null;
  const { status, product } = body as { status?: unknown; product?: unknown };
  if (status !== 1 || typeof product !== "object" || product === null) return null;
  const p = product as Record<string, unknown>;
  const name = (text(p.product_name) || text(p.product_name_en) || text(p.generic_name)).slice(0, 80);
  if (!name) return null;
  const brand = text(p.brands).split(",")[0].trim().slice(0, 40);
  const nutrition =
    typeof p.nutriments === "object" && p.nutriments !== null ? per100(p.nutriments as Record<string, unknown>) : null;
  const serving = num(p.serving_quantity);
  const food: Food | null = nutrition && {
    id: productFoodId(code),
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name} (${brand})` : name,
    aliases: [],
    serving: serving && serving > 0 && serving <= 2000 ? Math.round(serving) : 100,
    // No serving size on the label: amounts are plain grams.
    unit: serving && serving > 0 && serving <= 2000 ? "serving" : "g",
    diet: "any",
    per100: nutrition,
  };
  return { code, name, brand, food };
}

export function sanitizeFood(value: unknown): Food | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const f = value as Record<string, unknown>;
  if (typeof f.id !== "string" || !f.id.startsWith("off-") || typeof f.name !== "string" || !f.name.trim()) return undefined;
  const serving = num(f.serving);
  if (!serving || typeof f.unit !== "string" || typeof f.per100 !== "object" || f.per100 === null) return undefined;
  const raw = f.per100 as Record<string, unknown>;
  const nutrients: Food["per100"] = {};
  for (const key of NUTRIENT_KEYS) {
    const value = num(raw[key]);
    if (value !== undefined) nutrients[key] = value;
  }
  if (nutrients.kcal === undefined) return undefined;
  return { id: f.id, name: f.name.slice(0, 130), aliases: [], serving, unit: f.unit.slice(0, 20), diet: "any", per100: nutrients };
}

export function sanitizeProduct(value: unknown): Product | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const p = value as Record<string, unknown>;
  if (typeof p.code !== "string" || !cleanBarcode(p.code) || typeof p.name !== "string" || !p.name.trim()) return undefined;
  const food = p.food === null ? null : sanitizeFood(p.food);
  if (food === undefined) return undefined;
  return { code: p.code, name: p.name.slice(0, 80), brand: typeof p.brand === "string" ? p.brand.slice(0, 40) : "", food };
}

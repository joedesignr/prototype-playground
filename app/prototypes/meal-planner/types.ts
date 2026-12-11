export const NUTRIENT_KEYS = [
  "kcal",
  "protein",
  "carbs",
  "fat",
  "fiber",
  "vitC",
  "vitD",
  "calcium",
  "iron",
  "potassium",
  "magnesium",
  "b12",
  "omega3",
] as const;

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type MicroKey = Exclude<NutrientKey, "kcal" | "protein" | "carbs" | "fat">;
export type Nutrients = Record<NutrientKey, number>;

export type Diet = "any" | "vegetarian" | "vegan";

export type Food = {
  id: string;
  name: string;
  aliases: string[];
  /** Grams in one default serving, and how that serving reads. */
  serving: number;
  unit: string;
  diet: Diet;
  /** Per 100 g. Missing nutrients are 0. */
  per100: Partial<Nutrients>;
};

export type LogEntry = {
  id: string;
  foodId: string;
  grams: number;
  /** ISO timestamp the entry was logged. */
  at: string;
  /** Nutrition snapshot for foods outside the bundled database (scanned barcodes). */
  food?: Food;
};

/** A packaged product found by barcode. `food` is null when it has no nutrition facts. */
export type Product = { code: string; name: string; brand: string; food: Food | null };

export type ParsedItem = { food: Food; grams: number; text: string };
export type ParseResult = { items: ParsedItem[]; unknown: string[] };

export type MealKind = "breakfast" | "lunch" | "dinner" | "snack";

/** A grocery in a dish and its share of the dish's ingredient weight. Basics are salt, oil, flour… */
export type DishIngredient = { name: string; share: number; basic: boolean };

/** A USDA FNDDS dish. `food` carries its cooked nutrients per 100 g and household portion. */
export type Dish = {
  id: string;
  name: string;
  kinds: MealKind[];
  diet: Diet;
  food: Food;
  ingredients: DishIngredient[];
};

/** "any": closest fit to today's goals. "have": only ingredients in Ingredients I have. */
export type SuggestFrom = "any" | "have";

export type Slot = { kind: MealKind; label: string; share: number };

export type PlannedMeal = {
  slot: Slot;
  dish: Dish;
  grams: number;
  /** Non-basic groceries with approximate grams in this portion. */
  ingredients: { name: string; grams: number }[];
  /** Basics the dish also uses (assumed on hand). */
  basics: string[];
  /** Groceries left out because they aren't on hand ("Only what I have"). */
  without: string[];
  nutrients: Nutrients;
};

export type Supplement = { name: string; dose: string; covers: MicroKey };

/** One ingredient on hand. Matched to recipe groceries by name; `foodId` is the scan's curated match. */
export type PantryItem = {
  name: string;
  foodId: string | null;
  /** "scan" came from a photo or receipt; "manual" was marked on hand by the user. */
  source: "scan" | "manual";
};

/** Ingredients I have. Kept across days until the user removes them. */
export type Pantry = { photos: number; items: PantryItem[] };

export type ShoppingItem = {
  name: string;
  foodId: string | null;
  /** Already sent to Reminders, so it isn't sent twice. */
  sent: boolean;
};

export type ScanItem = { name: string; foodId: string | null };
export type ScanResult = { foodIds: string[]; seen: string[]; items: ScanItem[]; billing?: Billing };

export type Targets = Nutrients;
export type AiProvider = "gemini" | "openrouter" | "anthropic" | "openai" | "xai";
export type Billing = { provider: AiProvider; free: boolean; fellBack: boolean };

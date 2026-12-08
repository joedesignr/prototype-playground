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
};

export type ParsedItem = { food: Food; grams: number; text: string };
export type ParseResult = { items: ParsedItem[]; unknown: string[] };

export type MealKind = "breakfast" | "lunch" | "dinner" | "snack";

export type MealTemplate = {
  id: string;
  name: string;
  kind: MealKind;
  ingredients: { foodId: string; grams: number }[];
  /** Recipe ingredients left out because they aren't on hand. */
  without?: string[];
  /** Put together from what's on hand rather than a fixed recipe. */
  built?: boolean;
};

/** "any": closest fit to today's goals. "have": only ingredients in Ingredients I have. */
export type SuggestFrom = "any" | "have";

export type Slot = { kind: MealKind; label: string; share: number };

export type PlannedMeal = {
  slot: Slot;
  template: MealTemplate;
  scale: number;
  ingredients: { food: Food; grams: number }[];
  nutrients: Nutrients;
  alternatives: MealTemplate[];
};

export type Supplement = { name: string; dose: string; covers: MicroKey };

/** One ingredient on hand. `foodId` links it to a curated food the planner can cook with. */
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

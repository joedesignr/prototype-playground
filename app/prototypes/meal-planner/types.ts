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
};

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

/** What today's kitchen photos showed, plus ingredients the user says they have anyway. */
export type Pantry = {
  /** Local date key the photos were taken; other days are ignored. */
  date: string;
  photos: number;
  /** Curated food ids seen in the photos. */
  found: string[];
  /** Curated food ids the user marked as on hand but not pictured. */
  have: string[];
};

export type ScanResult = { foodIds: string[]; seen: string[]; billing?: Billing };

export type Targets = Nutrients;
export type AiProvider = "gemini" | "openrouter" | "anthropic" | "openai" | "xai";
export type Billing = { provider: AiProvider; free: boolean; fellBack: boolean };

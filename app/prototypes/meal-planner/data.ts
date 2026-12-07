import { defineControls } from "@/components/control-panel";
import type { MicroKey, NutrientKey, Supplement } from "./types";

export const SLUG = "meal-planner";

export const NUTRIENT_INFO: Record<NutrientKey, { label: string; unit: string }> = {
  kcal: { label: "Calories", unit: "kcal" },
  protein: { label: "Protein", unit: "g" },
  carbs: { label: "Carbs", unit: "g" },
  fat: { label: "Fat", unit: "g" },
  fiber: { label: "Fiber", unit: "g" },
  vitC: { label: "Vitamin C", unit: "mg" },
  vitD: { label: "Vitamin D", unit: "mcg" },
  calcium: { label: "Calcium", unit: "mg" },
  iron: { label: "Iron", unit: "mg" },
  potassium: { label: "Potassium", unit: "mg" },
  magnesium: { label: "Magnesium", unit: "mg" },
  b12: { label: "Vitamin B12", unit: "mcg" },
  omega3: { label: "Omega-3", unit: "g" },
};

/** FDA Daily Values (adult). */
export const MICRO_TARGETS: Record<MicroKey, number> = {
  fiber: 28,
  vitC: 90,
  vitD: 20,
  calcium: 1300,
  iron: 18,
  potassium: 4700,
  magnesium: 420,
  b12: 2.4,
  omega3: 1.6,
};

export const MICRO_KEYS = Object.keys(MICRO_TARGETS) as MicroKey[];

/** Common over-the-counter doses, used when food alone can't close a gap. */
export const SUPPLEMENTS: Partial<Record<MicroKey, Supplement>> = {
  vitD: { name: "Vitamin D3", dose: "1,000 IU (25 mcg)", covers: "vitD" },
  omega3: { name: "Fish or algae oil", dose: "1 g EPA+DHA", covers: "omega3" },
  b12: { name: "Vitamin B12", dose: "250 mcg", covers: "b12" },
  magnesium: { name: "Magnesium glycinate", dose: "200 mg", covers: "magnesium" },
  iron: { name: "Iron", dose: "18 mg", covers: "iron" },
  calcium: { name: "Calcium citrate", dose: "500 mg", covers: "calcium" },
  fiber: { name: "Psyllium husk", dose: "1 tsp (5 g)", covers: "fiber" },
};

export const EXAMPLES = ["2 eggs, 1 slice toast, latte", "150g chicken, 1 cup rice, broccoli", "apple and 2 tbsp peanut butter"];

export const CONTROLS = defineControls({
  calories: { type: "slider", label: "Daily calories", min: 1200, max: 4000, step: 50, default: 2200, unit: " kcal" },
  protein: { type: "slider", label: "Protein", min: 10, max: 40, step: 1, default: 30, unit: "%" },
  carbs: { type: "slider", label: "Carbs", min: 20, max: 60, step: 1, default: 40, unit: "%" },
  wake: { type: "slider", label: "Wake up", min: 4, max: 11, step: 1, default: 7, unit: ":00" },
  sleep: { type: "slider", label: "Bedtime", min: 19, max: 24, step: 1, default: 23, unit: ":00" },
  diet: {
    type: "select",
    label: "Diet",
    options: [
      { value: "any", label: "No restriction" },
      { value: "vegetarian", label: "Vegetarian" },
      { value: "vegan", label: "Vegan" },
    ],
    default: "any",
  },
  supplements: { type: "toggle", label: "Suggest supplements", default: true },
});

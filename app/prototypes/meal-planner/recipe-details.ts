import details from "./recipe-details.json";

/** [name, USDA description, grams in the USDA batch, household measure or "", basic 0/1] */
type Row = [string, string, number, string, number];

const file = details as unknown as Record<string, [number, Row[]]>;

export type RecipeIngredient = {
  name: string;
  description: string;
  /** Grams in one portion of the finished dish. */
  grams: number;
  /** The USDA recipe's own amount for the whole batch ("1½ lb"), or "" when it was given in grams. */
  measure: string;
  batchGrams: number;
  basic: boolean;
};

export type RecipeDetails = {
  ingredients: RecipeIngredient[];
  /** Finished weight of the USDA batch, after cooking gains or loses water. */
  yieldGrams: number;
};

/** The USDA batch recipe scaled to one portion of `grams`. Server only: the file is ~640 KB. */
export function recipeDetails(code: string, grams: number): RecipeDetails | undefined {
  const entry = file[code];
  if (!entry) return undefined;
  const [moisture, rows] = entry;
  const raw = rows.reduce((sum, row) => sum + row[2], 0);
  const yieldGrams = Math.max(raw * (1 + moisture / 100), 1);
  const factor = grams / yieldGrams;
  return {
    yieldGrams: Math.round(yieldGrams),
    ingredients: rows
      .map(([name, description, batchGrams, measure, basic]) => ({
        name,
        description,
        grams: batchGrams * factor,
        measure,
        batchGrams,
        basic: basic === 1,
      }))
      .sort((a, b) => Number(a.basic) - Number(b.basic) || b.grams - a.grams),
  };
}

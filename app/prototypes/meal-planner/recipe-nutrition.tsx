import { MICRO_KEYS, MICRO_TARGETS, NUTRIENT_INFO } from "./data";
import type { Nutrients } from "./types";

function fmt(n: number) {
  return n >= 100 ? Math.round(n).toLocaleString() : n >= 10 ? n.toFixed(0) : n.toFixed(1);
}

const MAIN = ["kcal", "protein", "carbs", "fat", "fiber"] as const;

/** Per serving: calories, macros and fiber, then each tracked micronutrient as % of its Daily Value. */
export function RecipeNutrition({ nutrients }: { nutrients: Nutrients }) {
  return (
    <section aria-label="Nutrition per serving" className="flex flex-col gap-3">
      <h2 className="font-medium">Nutrition per serving</h2>
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {MAIN.map((key) => (
            <div key={key}>
              <dt className="text-xs text-muted-foreground">{NUTRIENT_INFO[key].label}</dt>
              <dd className="tabular-nums">
                {fmt(nutrients[key])} <span className="text-xs text-muted-foreground">{NUTRIENT_INFO[key].unit}</span>
              </dd>
            </div>
          ))}
        </dl>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {MICRO_KEYS.filter((key) => key !== "fiber").map((key) => (
            <div key={key} className="flex justify-between gap-3">
              <dt>{NUTRIENT_INFO[key].label}</dt>
              <dd className="text-muted-foreground tabular-nums">
                {fmt(nutrients[key])} {NUTRIENT_INFO[key].unit} · {Math.round((nutrients[key] / MICRO_TARGETS[key]) * 100)}%
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

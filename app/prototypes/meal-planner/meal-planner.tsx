"use client";

import { useEffect, useMemo, useState } from "react";
import { ControlPanel, ControlsLayout, useControls } from "@/components/control-panel";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { DailySummary } from "./daily-summary";
import { CONTROLS, SLUG } from "./data";
import { FoodLog } from "./food-log";
import { MealInput } from "./meal-input";
import { MicronutrientList } from "./micronutrient-list";
import { add, buildTargets, dayFraction, localDateKey, sanitizeLog, sumLog, zero } from "./nutrition";
import { addScan, availableToday, sanitizePantry, toggleHave } from "./pantry";
import { planDay, suggestSupplements } from "./planner";
import { Suggestions } from "./suggestions";
import type { Diet, LogEntry, Pantry, ParsedItem } from "./types";

function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function MealPlanner() {
  const controls = useControls(SLUG, CONTROLS);
  const v = controls.values;
  const [log, setLog] = usePersistentState<LogEntry[]>(SLUG, "log", [], sanitizeLog);
  const [storedPantry, setPantry] = usePersistentState<Pantry | null>(SLUG, "pantry", null, sanitizePantry);
  const [pins, setPins] = useState<Record<string, string>>({});
  const now = useNow();

  const hour = now ? now.getHours() + now.getMinutes() / 60 : 12;
  const today = now ? localDateKey(now) : "";
  const entries = useMemo(() => log.filter((e) => localDateKey(new Date(e.at)) === today), [log, today]);

  const targets = useMemo(() => buildTargets(v.calories, v.protein, v.carbs), [v.calories, v.protein, v.carbs]);
  const consumed = useMemo(() => sumLog(entries), [entries]);
  const available = useMemo(() => availableToday(storedPantry, today), [storedPantry, today]);
  const pantry = available ? storedPantry : null;
  const plan = useMemo(
    () => planDay(targets, consumed, hour, v.sleep, v.diet as Diet, pins, available),
    [targets, consumed, hour, v.sleep, v.diet, pins, available],
  );
  const projected = useMemo(() => plan.reduce((acc, m) => add(acc, m.nutrients), add(zero(), consumed)), [plan, consumed]);
  const supplements = v.supplements ? suggestSupplements(projected) : [];

  function logItems(items: ParsedItem[] | { food: ParsedItem["food"]; grams: number }[]) {
    const at = new Date().toISOString();
    setLog((current) => [
      ...current.filter((e) => Date.now() - new Date(e.at).getTime() < 7 * 86_400_000),
      ...items.map((i) => ({ id: crypto.randomUUID(), foodId: i.food.id, grams: i.grams, at })),
    ]);
  }

  return (
    <ControlsLayout panel={<ControlPanel controls={controls} />}>
      <div className="flex flex-col gap-6">
        <h1 className="text-lg font-medium">Meal Planner</h1>
        <MealInput onAdd={logItems} />
        <DailySummary consumed={consumed} targets={targets} hour={hour} fraction={dayFraction(hour, v.wake, v.sleep)} />
        <Suggestions
          plan={plan}
          supplements={supplements}
          projected={projected}
          targets={targets}
          onLog={(meal) => logItems(meal.ingredients)}
          onSwap={(slot, id) => setPins((p) => ({ ...p, [slot]: id }))}
          pantry={pantry}
          onScanned={(photos, foodIds) => {
            setPins({});
            setPantry((current) => addScan(current, today, photos, foodIds));
          }}
          onClearPantry={() => {
            setPins({});
            setPantry(null);
          }}
          onToggleHave={(slot, mealId, foodId) => {
            // Keep this meal in its slot so marking an ingredient doesn't swap the card out from under the tap.
            setPins((p) => ({ ...p, [slot]: mealId }));
            setPantry((current) => (current ? toggleHave(current, foodId) : current));
          }}
        />
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Vitamins & minerals</h2>
          <MicronutrientList consumed={consumed} targets={targets} />
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Eaten today</h2>
          <FoodLog entries={entries} onRemove={(id) => setLog((c) => c.filter((e) => e.id !== id))} />
        </section>
        <p className="text-xs text-muted-foreground">
          Nutrients: USDA FoodData Central, Foundation Foods (October 2026) and SR Legacy.
        </p>
      </div>
    </ControlsLayout>
  );
}

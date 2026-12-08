"use client";

import { useEffect, useMemo, useState } from "react";
import { ControlPanel, ControlsLayout, useControls } from "@/components/control-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { DailySummary } from "./daily-summary";
import { CONTROLS, SLUG } from "./data";
import { FoodLog } from "./food-log";
import { FOOD_BY_ID } from "./foods";
import { MealInput } from "./meal-input";
import { MicronutrientList } from "./micronutrient-list";
import { add, buildTargets, dayFraction, localDateKey, sanitizeLog, sumLog, zero } from "./nutrition";
import {
  addItem,
  addScan,
  availableIds,
  EMPTY_PANTRY,
  groceryName,
  hasFood,
  itemKey,
  removeItem,
  sanitizePantry,
  toggleHave,
} from "./pantry";
import { PantryList } from "./pantry-list";
import { planDay, remainingSlots, suggestSupplements } from "./planner";
import { addShopping, missingFromPlan, onList, removeShopping, sanitizeShopping, toggleShopping, withoutOnHand } from "./shopping";
import { ShoppingList } from "./shopping-list";
import { Suggestions } from "./suggestions";
import type { Diet, LogEntry, Pantry, ParsedItem, ScanItem, ShoppingItem, SuggestFrom } from "./types";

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

const sanitizeFlag = (stored: unknown) => (typeof stored === "boolean" ? stored : undefined);
const sanitizeFrom = (stored: unknown) => (stored === "any" || stored === "have" ? stored : undefined);

export function MealPlanner() {
  const controls = useControls(SLUG, CONTROLS);
  const v = controls.values;
  const [log, setLog] = usePersistentState<LogEntry[]>(SLUG, "log", [], sanitizeLog);
  const [pantry, setPantry] = usePersistentState<Pantry>(SLUG, "pantry", EMPTY_PANTRY, sanitizePantry);
  const [shopping, setShopping] = usePersistentState<ShoppingItem[]>(SLUG, "shopping", [], sanitizeShopping);
  const [remindersReady, setRemindersReady] = usePersistentState(SLUG, "reminders-ready", false, sanitizeFlag);
  const [from, setFrom] = usePersistentState<SuggestFrom>(SLUG, "suggest-from", "any", sanitizeFrom);
  const [pins, setPins] = useState<Record<string, string>>({});
  const [tab, setTab] = useState("today");
  const now = useNow();

  const hour = now ? now.getHours() + now.getMinutes() / 60 : 12;
  const today = now ? localDateKey(now) : "";
  const entries = useMemo(() => log.filter((e) => localDateKey(new Date(e.at)) === today), [log, today]);

  const targets = useMemo(() => buildTargets(v.calories, v.protein, v.carbs), [v.calories, v.protein, v.carbs]);
  const consumed = useMemo(() => sumLog(entries), [entries]);
  const onlyFrom = useMemo(() => (from === "have" ? (availableIds(pantry) ?? new Set<string>()) : undefined), [from, pantry]);
  const plan = useMemo(
    () => planDay(targets, consumed, hour, v.sleep, v.diet as Diet, pins, onlyFrom),
    [targets, consumed, hour, v.sleep, v.diet, pins, onlyFrom],
  );
  const slotsLeft = remainingSlots(hour, v.sleep, targets.kcal - consumed.kcal).length;
  const projected = useMemo(() => plan.reduce((acc, m) => add(acc, m.nutrients), add(zero(), consumed)), [plan, consumed]);
  const supplements = v.supplements ? suggestSupplements(projected) : [];
  const missing = missingFromPlan(plan, pantry).filter((item) => !onList(shopping, itemKey(item)));

  function logItems(items: ParsedItem[] | { food: ParsedItem["food"]; grams: number }[]) {
    const at = new Date().toISOString();
    setLog((current) => [
      ...current.filter((e) => Date.now() - new Date(e.at).getTime() < 7 * 86_400_000),
      ...items.map((i) => ({ id: crypto.randomUUID(), foodId: i.food.id, grams: i.grams, at })),
    ]);
  }

  function scanned(photos: number, items: ScanItem[]) {
    const next = addScan(pantry, photos, items);
    setPins({});
    setPantry(next);
    setShopping((list) => withoutOnHand(list, next));
  }

  function idsBy(source: "scan" | "manual") {
    return new Set(pantry.items.flatMap((item) => (item.foodId && item.source === source ? [item.foodId] : [])));
  }

  const stock =
    pantry.items.length > 0
      ? {
          scanned: idsBy("scan"),
          marked: idsBy("manual"),
          listed: new Set(shopping.flatMap((item) => (item.foodId ? [item.foodId] : []))),
          onToggleHave: (slot: string, mealId: string, foodId: string) => {
            // Keep this meal in its slot so marking an ingredient doesn't swap the card out from under the tap.
            setPins((p) => ({ ...p, [slot]: mealId }));
            if (!hasFood(pantry, foodId)) setShopping((list) => removeShopping(list, foodId));
            setPantry((current) => toggleHave(current, foodId));
          },
          onToggleShopping: (foodId: string) => {
            const food = FOOD_BY_ID.get(foodId);
            if (food) setShopping((list) => toggleShopping(list, { name: groceryName(food.name), foodId }));
          },
        }
      : undefined;

  return (
    <ControlsLayout panel={<ControlPanel controls={controls} />}>
      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-medium">Meal Planner</h1>
          <TabsList className="w-full group-data-horizontal/tabs:h-11 sm:group-data-horizontal/tabs:h-8">
            <TabsTrigger value="today">Today</TabsTrigger>
            <TabsTrigger value="pantry">Ingredients I have</TabsTrigger>
            <TabsTrigger value="shopping">Shopping list</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="today" className="flex flex-col gap-6 text-base">
          <MealInput onAdd={logItems} />
          <DailySummary consumed={consumed} targets={targets} hour={hour} fraction={dayFraction(hour, v.wake, v.sleep)} />
          <Suggestions
            plan={plan}
            supplements={supplements}
            projected={projected}
            targets={targets}
            onLog={(meal) => logItems(meal.ingredients)}
            onSwap={(slot, id) => setPins((p) => ({ ...p, [slot]: id }))}
            from={from}
            onFromChange={(next) => {
              setPins({});
              setFrom(next);
            }}
            slotsLeft={slotsLeft}
            pantry={pantry}
            stock={stock}
            onScanned={scanned}
            onShowPantry={() => setTab("pantry")}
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
        </TabsContent>
        <TabsContent value="pantry" className="text-base">
          <PantryList
            pantry={pantry}
            onScanned={scanned}
            onRemove={(key) => {
              setPins({});
              setPantry((current) => removeItem(current, key));
            }}
            onClear={() => {
              setPins({});
              setPantry(EMPTY_PANTRY);
            }}
          />
        </TabsContent>
        <TabsContent value="shopping" className="text-base">
          <ShoppingList
            list={shopping}
            missing={missing}
            remindersReady={remindersReady}
            onReadyChange={setRemindersReady}
            onAdd={(items) => setShopping((list) => addShopping(list, items))}
            onRemove={(key) => setShopping((list) => removeShopping(list, key))}
            onGot={(item) => {
              setPins({});
              setPantry((current) => addItem(current, item));
              setShopping((list) => removeShopping(list, itemKey(item)));
            }}
            onSent={(keys) =>
              setShopping((list) => list.map((item) => (keys.includes(itemKey(item)) ? { ...item, sent: true } : item)))
            }
          />
        </TabsContent>
      </Tabs>
    </ControlsLayout>
  );
}

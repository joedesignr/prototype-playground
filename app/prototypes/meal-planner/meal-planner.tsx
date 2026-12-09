"use client";

import { useEffect, useMemo, useState } from "react";
import { useControls } from "@/components/control-panel";
import { Settings } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { getFood } from "./catalog";
import { DailySummary } from "./daily-summary";
import { CONTROLS, SLUG } from "./data";
import { FoodLog } from "./food-log";
import { MealInput } from "./meal-input";
import { MicronutrientList } from "./micronutrient-list";
import { add, buildTargets, dayFraction, localDateKey, sanitizeLog, sumLog, zero } from "./nutrition";
import {
  addItem,
  addScan,
  displayName,
  EMPTY_PANTRY,
  isMarked,
  itemKey,
  onHandMatcher,
  removeItem,
  sanitizePantry,
  toggleHave,
} from "./pantry";
import { PantryList } from "./pantry-list";
import { emptyChoices, replaceIn, sanitizeChoices, type PlanChoices } from "./plan-choices";
import { planDay, remainingSlots, suggestSupplements } from "./planner";
import {
  addShopping,
  isListed,
  missingFromPlan,
  onList,
  removeShopping,
  sanitizeShopping,
  toggleShopping,
  withoutOnHand,
} from "./shopping";
import { SettingsPanel } from "./settings-panel";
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
  const [storedChoices, setChoices] = usePersistentState<PlanChoices>(SLUG, "plan-choices", emptyChoices(""), sanitizeChoices);
  const [tab, setTab] = useState("today");
  const now = useNow();

  const hour = now ? now.getHours() + now.getMinutes() / 60 : 12;
  const today = now ? localDateKey(now) : "";
  const choices = storedChoices.date === today ? storedChoices : emptyChoices(today);
  const { pins, replaced, shuffles } = choices;
  const updateChoices = (change: (current: PlanChoices) => PlanChoices) =>
    setChoices((stored) => change(stored.date === today ? stored : emptyChoices(today)));
  const clearPins = () => updateChoices((c) => ({ ...c, pins: {} }));
  const entries = useMemo(() => log.filter((e) => localDateKey(new Date(e.at)) === today), [log, today]);

  const targets = useMemo(() => buildTargets(v.calories, v.protein, v.carbs), [v.calories, v.protein, v.carbs]);
  const consumed = useMemo(() => sumLog(entries), [entries]);
  const onHand = useMemo(() => onHandMatcher(pantry), [pantry]);
  const seed = `${today}:${shuffles}`;
  const plan = useMemo(
    () =>
      planDay(targets, consumed, hour, v.sleep, v.diet as Diet, {
        pins,
        replaced,
        onHand: from === "have" ? onHand : undefined,
        favor: from === "any" && pantry.items.length > 0 ? onHand : undefined,
        seed,
      }),
    [targets, consumed, hour, v.sleep, v.diet, pins, replaced, from, onHand, pantry.items.length, seed],
  );
  const slotsLeft = remainingSlots(hour, v.sleep, targets.kcal - consumed.kcal).length;
  const projected = useMemo(() => plan.reduce((acc, m) => add(acc, m.nutrients), add(zero(), consumed)), [plan, consumed]);
  const supplements = v.supplements ? suggestSupplements(projected) : [];
  const missing = missingFromPlan(plan, pantry).filter((item) => !onList(shopping, itemKey(item)));

  function logItems(items: ParsedItem[] | { food: ParsedItem["food"]; grams: number }[]) {
    const at = new Date().toISOString();
    setLog((current) => [
      ...current.filter((e) => Date.now() - new Date(e.at).getTime() < 7 * 86_400_000),
      ...items.map((i) => ({
        id: crypto.randomUUID(),
        foodId: i.food.id,
        grams: i.grams,
        at,
        ...(getFood(i.food.id) ? {} : { food: i.food }),
      })),
    ]);
  }

  function scanned(photos: number, items: ScanItem[]) {
    const next = addScan(pantry, photos, items);
    clearPins();
    setPantry(next);
    setShopping((list) => withoutOnHand(list, next));
  }

  const stock =
    pantry.items.length > 0
      ? {
          status: (grocery: string) =>
            isMarked(pantry, grocery) ? ("marked" as const) : onHand(grocery) ? ("scanned" as const) : ("missing" as const),
          listed: (grocery: string) => isListed(shopping, grocery),
          onToggleHave: (slot: string, dishId: string, grocery: string) => {
            // Keep this dish in its slot so marking an ingredient doesn't swap the card out from under the tap.
            updateChoices((c) => ({ ...c, pins: { ...c.pins, [slot]: dishId } }));
            if (!isMarked(pantry, grocery)) setShopping((list) => removeShopping(list, itemKey({ name: grocery, foodId: null })));
            setPantry((current) => toggleHave(current, grocery));
          },
          onToggleShopping: (grocery: string) =>
            setShopping((list) => toggleShopping(list, { name: displayName(grocery), foodId: null })),
        }
      : undefined;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-16 sm:px-6">
      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-lg font-medium">Meal Planner</h1>
          <TabsList className="w-full group-data-horizontal/tabs:h-11 sm:group-data-horizontal/tabs:h-8">
            <TabsTrigger value="today">Today</TabsTrigger>
            <TabsTrigger value="pantry">Ingredients I have</TabsTrigger>
            <TabsTrigger value="shopping">Shopping list</TabsTrigger>
            <TabsTrigger value="settings" aria-label="Settings" className="max-w-11 sm:max-w-none">
              <Settings />
              <span className="hidden sm:inline">Settings</span>
            </TabsTrigger>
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
            onLog={(meal) => logItems([{ food: meal.dish.food, grams: meal.grams }])}
            onReplace={(meal) => updateChoices((c) => replaceIn(c, meal.slot.label, meal.dish.id, meal.nutrients))}
            from={from}
            onFromChange={(next) => {
              updateChoices((c) => ({ ...c, pins: {}, replaced: {} }));
              setFrom(next);
            }}
            slotsLeft={slotsLeft}
            pantry={pantry}
            stock={stock}
            onScanned={scanned}
            onShowPantry={() => setTab("pantry")}
            onShuffle={() => updateChoices((c) => ({ ...emptyChoices(c.date), shuffles: c.shuffles + 1 }))}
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
            Nutrients: USDA FoodData Central, Foundation Foods (October 2026) and SR Legacy. Barcodes:{" "}
            <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Open Food Facts
            </a>{" "}
            (ODbL).
          </p>
        </TabsContent>
        <TabsContent value="pantry" className="text-base">
          <PantryList
            pantry={pantry}
            onScanned={scanned}
            onAdd={(item) => {
              clearPins();
              setPantry((current) => addItem(current, item));
              setShopping((list) => removeShopping(list, itemKey(item)));
            }}
            onRemove={(key) => {
              clearPins();
              setPantry((current) => removeItem(current, key));
            }}
            onClear={() => {
              clearPins();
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
              clearPins();
              setPantry((current) => addItem(current, item));
              setShopping((list) => removeShopping(list, itemKey(item)));
            }}
            onSent={(keys) =>
              setShopping((list) => list.map((item) => (keys.includes(itemKey(item)) ? { ...item, sent: true } : item)))
            }
          />
        </TabsContent>
        <TabsContent value="settings" className="text-base">
          <SettingsPanel controls={controls} />
        </TabsContent>
      </Tabs>
    </main>
  );
}

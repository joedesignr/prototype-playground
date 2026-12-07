# Meal Planner: How It Works

## What It Does

You type what you ate in plain text ("2 eggs, toast and a latte"). It works out calories, macros and nine vitamins/minerals, shows whether you're ahead of or behind pace for this time of day, and plans portioned real meals, snacks and supplements for the rest of the day that land closest to your targets.

## Architecture

```
 text ──► parse.ts ──► curated alias, else catalog.json (8,104 USDA foods)
                         │
                         ▼
                    [{ food, grams }] ──► log (localStorage pp:meal-planner:log)
                                               │ today's entries
                                               ▼
 controls (calories, macro %, wake/bed, diet) ──► buildTargets ──► targets
                                               │
            sumLog(entries) ──► consumed ──────┼──► DailySummary (pace vs. clock)
                                               │──► MicronutrientList
                                               ▼
        planner.ts: remainingSlots(now) ──► for each slot, every meal × portion scale
                    scored against remaining budget ──► best + 2 alternatives
                                               │
                    projected = consumed + plan ──► suggestSupplements (< 70% DV)
```

## Frontend

- **Input**: comma/"and"/"with"-separated items. Quantity may be a number, fraction or word ("a", "half"), with optional unit (`g`, `oz`, `cup`, `tbsp`, `tsp`, `slice`, …). Grams/oz are used directly, tbsp = 15 g, tsp = 5 g, any other unit or none = that many default servings. Each piece is matched to the curated list by longest alias when that alias covers every word ("chicken breast", "sweet potato"). Otherwise it searches the USDA catalog ("lamb chop", "almond milk"). A live preview shows the match and grams; pieces that match neither are struck through and ignored.
- **Food data**: 48 curated foods in `foods.ts` still drive meal suggestions, with approximate per-100 g values. Anything else comes from `catalog.json`: 8,104 foods trimmed from USDA FoodData Central Foundation Foods (October 2026, 407 foods) and SR Legacy (April 2018). Branded products are not included. Each row keeps a short name, the full description (used for search), one household portion, and the nutrients this app tracks. Foundation wins when the same description is in both sets. `build-catalog.py` re-downloads the archives and rewrites the file; the raw archives are not committed. Citation: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.
- **Targets**: calories and protein/carb % from the control panel; fat takes the rest (min 10%). Micronutrient targets are FDA Daily Values (`data.ts`).
- **Pace**: fraction of the waking day elapsed (wake → bedtime) × calorie target is the expected intake now. More than 10% of the target off counts as ahead/behind. A tick on the calorie bar marks that expected point. The clock updates every minute.
- **Planner** (`planner.ts`): slots still ahead (breakfast before 10:30, lunch before 14:30, afternoon snack before 17:00, dinner before 21:00, evening snack before bedtime), each with a calorie share. Slots are dropped (smallest first) if fewer than 150 kcal each would remain. For each slot in order, every meal template that fits the diet is tried at 0.5–2.5× portion; the score is the squared miss on the slot's share of remaining calories (weighted 3×) and protein/carbs/fat, minus a bonus for closing micronutrient gaps. The best is planned and subtracted from the budget before the next slot. Ingredient grams round to 5 g and show a household measure.
- **Alternatives**: tapping one pins it to that slot (session only) and the later slots re-plan around it.
- **Ate this**: logs the suggestion's exact portions.
- **Supplements**: after food, any micronutrient projected under 70% of its DV gets a common OTC dose (toggle in controls).
- **Storage**: log entries `{ id, foodId, grams, at }` in `usePersistentState`, sanitized on load (unknown curated or catalog ids dropped). Catalog ids look like `fdc-172583`. Only today's entries count; entries older than 7 days are pruned on the next log.
- **Responsive**: single column; panel beside it on `lg:`, bottom sheet below. Icon-only buttons with 44px targets on mobile.
- **Motion**: preview, log rows, suggestion cards and supplements open/close with `collapse`.

## API

None. Runs fully client-side.

## AI Usage

None. Parsing and planning are deterministic.

## Key Dependencies

- `components/control-panel`: goals and schedule, Reset, Randomize
- shadcn/ui: `Input`, `Button`, `Badge`, `Progress`
- `motion`, `lucide-react`

## Component Tree

```
MealPlannerPage (page.tsx)
└── MealPlanner
    ├── ControlsLayout / ControlPanel
    ├── MealInput
    ├── DailySummary
    ├── Suggestions
    │   └── SuggestionCard ×n
    ├── MicronutrientList
    └── FoodLog
```

## Error Handling

- Unrecognized text is shown struck through and never logged; Log is disabled until something matches.
- Stored log entries with bad shapes or unknown food IDs are dropped on load.
- Over budget or past bedtime: no meals are planned and a one-line message explains why.

## File Structure

```
meal-planner/
├── page.tsx               entry
├── meal-planner.tsx       state, clock, wiring
├── meal-input.tsx         text input + parse preview
├── daily-summary.tsx      calories, pace, macros
├── micronutrient-list.tsx vitamins & minerals
├── food-log.tsx           today's entries
├── suggestions.tsx        plan + supplements
├── suggestion-card.tsx    one planned meal
├── parse.ts               text → foods/grams
├── catalog.ts             USDA search and food lookup
├── catalog.json           trimmed Foundation + SR Legacy foods
├── build-catalog.py       re-downloads USDA archives and rewrites catalog.json
├── planner.ts             slot planning, supplements
├── nutrition.ts           sums, targets, pace, formatting
├── foods.ts               curated foods used by meal suggestions
├── meals.ts               meal templates
├── data.ts                slug, DVs, supplements, control schema
├── types.ts
├── metadata.json
└── HOW_IT_WORKS.md
```

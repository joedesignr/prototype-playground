# Meal Planner: How It Works

## What It Does

You type what you ate in plain text ("2 eggs, toast and a latte"). It works out calories, macros and nine vitamins/minerals, shows whether you're ahead of or behind pace for this time of day, and plans portioned real meals, snacks and supplements for the rest of the day that land closest to your targets. Optionally, photos of your fridge, freezer or pantry steer the plan toward what you already have, and anything missing is marked as a shopping trip.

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

 connect: OpenRouter sign-in (PKCE) or Anthropic key ──► POST /api/meal-planner/connect
                                 ──► encrypted httpOnly cookie pp_meal_ai (the user's own key)

 kitchen photos ──► photo-encode.ts (1280px JPEG) ──► POST /api/meal-planner/pantry
                                                          │ reads the cookie, calls Claude on the
                                                          │ user's account + curated food list
                                                          ▼
                   { foodIds } ──► pantry (localStorage pp:meal-planner:pantry, today only)
                                      │ found ∪ marked "have"
                                      ▼
                   planner.ts: +1 score per ingredient not on hand ──► SuggestionCard markers
```

## Frontend

- **Input**: comma/"and"/"with"-separated items. Quantity may be a number, fraction or word ("a", "half"), with optional unit (`g`, `oz`, `cup`, `tbsp`, `tsp`, `slice`, …). Grams/oz are used directly, tbsp = 15 g, tsp = 5 g, any other unit or none = that many default servings. Each piece is matched to the curated list by longest alias when that alias covers every word ("chicken breast", "sweet potato"). Otherwise it searches the USDA catalog ("lamb chop", "almond milk"). A live preview shows the match and grams; pieces that match neither are struck through and ignored.
- **Food data**: 48 curated foods in `foods.ts` still drive meal suggestions, with approximate per-100 g values. Anything else comes from `catalog.json`: 8,104 foods trimmed from USDA FoodData Central Foundation Foods (October 2026, 407 foods) and SR Legacy (April 2018). Branded products are not included. Each row keeps a short name, the full description (used for search), one household portion, and the nutrients this app tracks. Foundation wins when the same description is in both sets. `build-catalog.py` re-downloads the archives and rewrites the file; the raw archives are not committed. Citation: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.
- **Targets**: calories and protein/carb % from the control panel; fat takes the rest (min 10%). Micronutrient targets are FDA Daily Values (`data.ts`).
- **Pace**: fraction of the waking day elapsed (wake → bedtime) × calorie target is the expected intake now. More than 10% of the target off counts as ahead/behind. A tick on the calorie bar marks that expected point. The clock updates every minute.
- **Planner** (`planner.ts`): slots still ahead (breakfast before 10:30, lunch before 14:30, afternoon snack before 17:00, dinner before 21:00, evening snack before bedtime), each with a calorie share. Slots are dropped (smallest first) if fewer than 150 kcal each would remain. For each slot in order, every meal template that fits the diet is tried at 0.5–2.5× portion; the score is the squared miss on the slot's share of remaining calories (weighted 3×) and protein/carbs/fat, minus a bonus for closing micronutrient gaps. The best is planned and subtracted from the budget before the next slot. Ingredient grams round to 5 g and show a household measure.
- **Who pays**: every scan runs on the visitor's own AI account, never the site owner's. The first tap on "Plan from photos of your fridge or pantry" opens a connect panel with two options. **Sign in with OpenRouter** uses OpenRouter's OAuth PKCE flow: it redirects to openrouter.ai, the user approves, and OpenRouter creates a key on their account (billed to their OpenRouter credits). **Use an Anthropic API key** takes a pasted Console key (billed to their Anthropic account), which the server checks with a free models call before keeping it. Claude.ai and Cursor subscriptions can't be used: Anthropic's terms forbid third-party apps from offering Claude.ai login or routing requests through Pro/Max plans, and Cursor has no billing hand-off for outside apps. Once connected, a muted line says which account is billed, with **Disconnect** (it forgets the key here; OpenRouter keys can also be deleted at openrouter.ai/keys). If the provider later rejects the key, the cookie is cleared and the connect panel reopens with the reason.
- **Kitchen photos**: once connected, "Plan from photos of your fridge or pantry" opens the camera or photo library (up to 4 photos per scan). Photos are downscaled in the browser and sent to the API, which returns the curated food IDs it saw. Scans from the same day merge; "Add photo" adds more, X stops using them. Photos themselves are never stored.
- **Shopping markers**: while today's photos exist, the planner adds a score penalty of 1 per ingredient not on hand (as much as missing the slot's calories and every macro by ~40%), so it prefers meals you can make unless a store run fits the targets much better. Higher penalties were tried and mostly traded accuracy for barely fewer shopping items. Every ingredient not found in a photo gets a dashed cart button, and the card header shows "N to buy" or "All on hand". Tapping the cart marks the ingredient as on hand (it wasn't pictured); tapping again undoes it. Marking pins the slot's current meal so the card doesn't swap under your finger, and later slots re-plan.
- **Alternatives**: tapping one pins it to that slot (session only) and the later slots re-plan around it.
- **Ate this**: logs the suggestion's exact portions.
- **Supplements**: after food, any micronutrient projected under 70% of its DV gets a common OTC dose (toggle in controls).
- **Storage**: log entries `{ id, foodId, grams, at }` in `usePersistentState`, sanitized on load (unknown curated or catalog ids dropped). Catalog ids look like `fdc-172583`. Only today's entries count; entries older than 7 days are pruned on the next log. The pantry is `{ date, photos, found, have }` (food IDs), sanitized on load and ignored once the date isn't today. The AI key is never in page storage: the server keeps `{ provider, key }` AES-GCM encrypted (key derived from `SITE_PASSWORD`) in an httpOnly, `SameSite=Strict` cookie scoped to `/api/meal-planner`, for 90 days. The PKCE verifier and state sit in `sessionStorage` only during the redirect to OpenRouter.
- **Responsive**: single column; panel beside it on `lg:`, bottom sheet below. Icon-only buttons with 44px targets on mobile.
- **Motion**: preview, log rows, suggestion cards and supplements open/close with `collapse`.

## API

All routes are behind the site password.

`GET /api/meal-planner/connect` → `{ provider: "openrouter" | "anthropic" | null }`. Never returns the key.

`POST /api/meal-planner/connect`

- Request: `{ provider: "openrouter", code, codeVerifier }` (exchanged at `openrouter.ai/api/v1/auth/keys`) or `{ provider: "anthropic", key: "sk-ant-…" }`.
- Response 200 `{ provider }` and sets the cookie. 400 malformed body, expired/cancelled OpenRouter code, or rejected Anthropic key; 502 provider unreachable; 500 `SITE_PASSWORD` missing in production.

`DELETE /api/meal-planner/connect` clears the cookie.

`POST /api/meal-planner/pantry`

- Request: `{ photos: [{ mediaType: "image/jpeg" | "image/png" | "image/webp", data: "<base64>" }] }`, 1–4 photos, each under ~3 MB.
- Response 200: `{ foodIds: string[], seen: string[] }`. `foodIds` are curated IDs from `foods.ts`; `seen` is every item the model named, mapped or not.
- Errors (`{ error }`): 400 bad body or photos; 401 `{ reconnect: true }` when no account is connected or the provider rejected the key (cookie cleared); 402 the user's account is out of credits; 429 the provider is rate limiting their key; 502 model call failed or returned unusable output; 500 otherwise.

## AI Usage

Parsing and planning are deterministic. Only the kitchen-photo scan calls a model.

- **Model**: Claude Sonnet 5.5, as `claude-sonnet-5-5` on Anthropic or `anthropic/claude-sonnet-5.5` on OpenRouter. It has strong vision for reading labels and identifying produce, and it's faster and cheaper than Opus for a list-the-items task, which matters now that users pay per scan.
- **Call** (`app/api/meal-planner/vision.ts`): Anthropic via `@anthropic-ai/sdk` `messages.create`; OpenRouter via `fetch` to its OpenAI-compatible `/chat/completions` with the photos as `image_url` data URLs. Both use `max_tokens: 2000` and default temperature, with the user's key from the cookie.
- **System prompt**: list only food that's visible or clearly labeled, never guess what's hidden; map each item to the closest ID on the given list or an obvious substitute (chicken thighs → chicken, sourdough → toast), else `null`; one entry per ingredient; reply with JSON only: `{"items":[{"name","foodId"}]}`.
- **User prompt**: the photos as base64 image blocks (data URLs on OpenRouter), then `Ingredient list (id: name):` with one line per curated food.
- **Parsing** (`scan-output.ts`): takes the first `{` to the last `}`, `try`/`catch` parse, checks the `items` shape, keeps only known IDs.

## Key Dependencies

- `components/control-panel`: goals and schedule, Reset, Randomize
- shadcn/ui: `Input`, `Button`, `Badge`, `Progress`, `Spinner`
- `@anthropic-ai/sdk` (server only): scans and key checks with a user's Anthropic key
- OpenRouter OAuth PKCE + `/chat/completions` (plain `fetch`): scans with a user's OpenRouter account
- `motion`, `lucide-react`

## Component Tree

```
MealPlannerPage (page.tsx)
└── MealPlanner
    ├── ControlsLayout / ControlPanel
    ├── MealInput
    ├── DailySummary
    ├── Suggestions
    │   ├── KitchenScan
    │   │   └── AiConnect
    │   └── SuggestionCard ×n (shopping markers)
    ├── MicronutrientList
    └── FoodLog
```

## Error Handling

- Unrecognized text is shown struck through and never logged; Log is disabled until something matches.
- Stored log entries with bad shapes or unknown food IDs are dropped on load.
- Connect errors (bad key, cancelled or forged OpenRouter callback with a mismatched `state`) show in red under the panel.
- Photo scan errors (no account, rejected key, no credits, model failure, bad photos) show the server's message in red under the scan button; the plan keeps working without photos.
- Model output that isn't valid JSON or names unknown IDs is dropped (502 if nothing usable).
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
├── suggestion-card.tsx    one planned meal, shopping markers
├── kitchen-scan.tsx       photo picker + scan status + billing line
├── ai-connect.tsx         connect panel (OpenRouter sign-in, Anthropic key)
├── use-ai-account.ts      connection state, OpenRouter callback, connect/disconnect
├── openrouter-login.ts    PKCE verifier/challenge, redirect and callback
├── photo-encode.ts        downscale photo → base64 JPEG
├── pantry.ts              today's on-hand ingredients
├── scan-output.ts         model prompt list + defensive JSON parse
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

API: `app/api/meal-planner/pantry/route.ts` (scan), `connect/route.ts` (account), `ai-account.ts` (encrypted cookie), `vision.ts` (provider calls).

Local testing: `ANTHROPIC_BASE_URL` and `OPENROUTER_BASE_URL` point the provider calls at a mock server.

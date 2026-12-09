# Meal Planner: How It Works

## What It Does

You type what you ate in plain text ("2 eggs, toast and a latte"). It works out calories, macros and nine vitamins/minerals, shows whether you're ahead of or behind pace for this time of day, and plans portioned real dishes (about 1,900 from the USDA's survey food database), snacks and supplements for the rest of the day that land closest to your targets. Optionally, photos of your fridge, freezer, pantry or a grocery receipt fill **Ingredients I have**, and a toggle plans either from any ingredients (closest to your goals) or only from what you have (no store run). Missing meal ingredients go on a **Shopping list** that can be sent to Apple Reminders. A barcode scanner (camera or typed number) looks packaged products up in Open Food Facts to log them, add them to Ingredients I have, or put them on the Shopping list. Each suggestion is the top of an endless card stack: swipe it away in either direction for a nutritionally similar dish. Tapping a card opens a recipe page (ingredients, method, nutrition) that can be shared by link.

## Architecture

```
 text ──► parse.ts ──► curated alias, else catalog.json (8,104 USDA foods)
                         │
                         ▼
                    [{ food, grams }] ──► log (localStorage pp:meal-planner:log)
                                               │ today's entries
                                               ▼
 Settings tab (calories, macro %, wake/bed, diet) ──► buildTargets ──► targets
                                               │
            sumLog(entries) ──► consumed ──────┼──► DailySummary (pace vs. clock)
                                               │──► MicronutrientList
                                               ▼
        planner.ts: remainingSlots(now) ──► for each slot, every candidate × portion scale
                    scored against remaining budget ──► best dish per slot
                    candidates: recipes.json (≈1,900 USDA FNDDS dishes, each broken into grocery ingredients)
                                "Only what I have" keeps dishes cookable from on-hand groceries (grocery-match.ts)
                    seeded pick among near-best dishes (seed = date + Shuffle count)
                                               │
                    projected = consumed + plan ──► suggestSupplements (< 70% DV)
                    plan choices (Shuffle count, pins, swiped-away dishes) ──► pp:meal-planner:plan-choices (today only)

 card tap ──► /prototypes/meal-planner/recipe/<foodCode>?g=<grams>&s=<servings>
              server: recipe-details.json (USDA batch recipe) scaled to the portion
              "Write the cooking steps" ──► POST /api/meal-planner/recipe ──► scanFreeFirst (text only)
              steps ──► pp:meal-planner:recipe-steps; Share ──► link with steps deflated in #steps=…

 connect: OpenRouter sign-in (PKCE) or a Gemini / OpenAI / Anthropic / xAI key
          ──► POST /api/meal-planner/connect ──► encrypted httpOnly cookie pp_meal_ai (user's own keys)

 kitchen photos ──► photo-encode.ts (1280px JPEG) ──► POST /api/meal-planner/pantry
                                                          │ scanFreeFirst: Gemini free tier → OpenRouter
                                                          │ free model → paid accounts in connect order
                                                          ▼
                   { items: [{ name, foodId }] } ──► Ingredients I have (pp:meal-planner:pantry, kept until removed)
                                      │ item names → grocery matcher
                                      ▼
                   "Only what I have" candidates; SuggestionCard markers in "Any ingredients"
                                      │ cart tap / "Add N missing"
                                      ▼
                   Shopping list (pp:meal-planner:shopping) ──► clipboard + shortcuts://run-shortcut
                                      │                          ──► user's shortcut ──► Reminders
                                      └── a later scan or "Got it" moves items back to Ingredients I have

 barcode (camera: BarcodeDetector ponyfill / typed digits) ──► products.ts lookupProduct(code)
        saved on this device? (pp:meal-planner:products) ──yes──► product
        │ no
        ▼
   GET world.openfoodfacts.org/api/v2/product/<code>.json   (straight from the browser: free, no key, no server)
        │ barcode.ts fromOpenFoodFacts → { code, name, brand, food: per-100 g nutrients | null }
        ▼
   saved on this device ──► Log it (entry keeps a nutrition snapshot) │ Add to Ingredients I have │ Add to shopping list
```

## Frontend

- **Input**: comma/"and"/"with"-separated items. Quantity may be a number, fraction or word ("a", "half"), with optional unit (`g`, `oz`, `cup`, `tbsp`, `tsp`, `slice`, …). Grams/oz are used directly, tbsp = 15 g, tsp = 5 g, any other unit or none = that many default servings. Each piece is matched to the curated list by longest alias when that alias covers every word ("chicken breast", "sweet potato"). Otherwise it searches the USDA catalog ("lamb chop", "almond milk"). A live preview shows the match and grams; pieces that match neither are struck through and ignored.
- **Barcodes** (`barcode-scanner.tsx`, one sheet used in three places): a Scan barcode button next to the meal input (icon on phones), and Scan a barcode on Ingredients I have and on Shopping list. The sheet opens the rear camera (`getUserMedia`, `facingMode: environment`) and checks a frame every 250 ms for EAN-13, EAN-8, UPC-A or UPC-E with the `barcode-detector` ponyfill (ZXing compiled to WebAssembly, so it works in iPhone Safari, which has no native `BarcodeDetector`; the `.wasm` loads from jsDelivr on first use). The first readable code stops the camera and is looked up. A number field below the camera takes typed digits (spaces and dashes ignored) for when the camera is unavailable or the code is damaged. Closing the sheet stops the camera.
  - **Lookup** (`products.ts`): the product is read from this device first (`pp:meal-planner:products`, the last 300 scanned products), so a repeat scan is instant, works offline and makes no request. Otherwise the browser calls Open Food Facts directly (it allows any origin). No API key, no server route, no cost per scan to the site.
  - **Normalizing** (`barcode.ts`, pure): name is `product_name` (or the English or generic name), brand is the first of `brands`. Nutrients come from the `_100g` fields; kcal falls back to kJ ÷ 4.184; vitamins and minerals arrive in grams and are converted to mg or µg. `serving_quantity` (grams or ml) becomes one serving; without it, amounts are plain grams. No kcal means `food: null`: the product can go on lists but can't be logged.
  - **Log**: amount in servings (default 1) or grams (default 100), with live kcal and macros, then Log it. The log entry stores the product's nutrition snapshot (see Storage), so it never needs the network again.
  - **Ingredients I have / Shopping list**: shows the product, then Add (disabled with "Already in Ingredients I have" / "Already on the list" if its name is there). Pantry items use the product name without brand, so "Medium Cheddar Cheese" still covers recipes that use cheddar. Adding to Ingredients I have also takes it off the shopping list.
- **Food data**: 48 curated foods in `foods.ts` give common foods short aliases and serve as the scan's ID list. Anything else comes from `catalog.json`: 8,104 foods trimmed from USDA FoodData Central Foundation Foods (October 2026, 407 foods) and SR Legacy (April 2018). Branded products are not included. Each row keeps a short name, the full description (used for search), one household portion, and the nutrients this app tracks. Foundation wins when the same description is in both sets. `build-catalog.py` re-downloads the archives and rewrites the file; the raw archives are not committed. Citation: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.
- **Dish database** (`recipes.json`, built by `build-recipes.py`): the USDA Food and Nutrient Database for Dietary Studies (FNDDS 2021–2023) lists the foods Americans report eating, each with its ingredient recipe in grams and full nutrients. The script keeps about 1,900 of them (mixed dishes, sandwiches, burritos, soups, salads, egg dishes, cereals, yogurts, fruit, nuts and other snacks) and drops baby foods, candy, school and fast-food items, vague "not specified" entries, organ meats, near-duplicate variants ("made with oil / butter / margarine" keeps one), and anything under a minimum calorie size or density for its slot. Each dish keeps its slots (from its WWEIA food category), diet (vegan / vegetarian / any, from its ingredients), a household portion close to a normal serving, per-100 g nutrients, and its ingredients as grocery names with their weight share. Nested FNDDS ingredients are expanded. USDA ingredient descriptions become plain grocery names ("Cheese, cheddar" → cheddar cheese, six oil types → oil); about 380 groceries in all. Kitchen basics (oil, salt, spices, butter, sugar, flour, cornstarch, baking powder, vinegar) are assumed on hand: they show as "Plus …" under a card and never go on the shopping list. When a dish lists several cuts or types of one thing as alternatives (chicken breast, thigh, drumstick), they merge into a family ("chicken") that any member satisfies. Names are shortened ("Chicken or turkey" → "Chicken"). Public domain. Citation: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. Food and Nutrient Database for Dietary Studies (FNDDS) 2021-2023, October 2024. fdc.nal.usda.gov.
- **Grocery matching** (`grocery-match.ts`): an item in Ingredients I have counts for a grocery when its words (lowercase, singular, accents removed, a few synonyms like spaghetti → pasta, scallion → green onion) contain the grocery's name. When an item contains two known names, only the longer counts, so "Peanut butter" never counts as butter, while "Chicken thighs" counts as chicken thighs and the chicken family. An item that names no grocery but is contained in one counts too ("Cheddar" → cheddar cheese).
- **Targets**: calories and protein/carb % from Settings; fat takes the rest (min 10%). Micronutrient targets are FDA Daily Values (`data.ts`).
- **Pace**: fraction of the waking day elapsed (wake → bedtime) × calorie target is the expected intake now. More than 10% of the target off counts as ahead/behind. A tick on the calorie bar marks that expected point. The clock updates every minute.
- **Planner** (`planner.ts`): slots still ahead (breakfast before 10:30, lunch before 14:30, afternoon snack before 17:00, dinner before 21:00, evening snack before bedtime), each with a calorie share. Slots are dropped (smallest first) if fewer than 150 kcal each would remain. For each slot in order, every dish of that kind that fits the diet is tried at 0.5–2.5× its household portion (capped at 450 / 550 / 600 / 250 g for breakfast / lunch / dinner / snack); the score is the squared miss on the slot's share of remaining calories (weighted 3×) and protein/carbs/fat, minus a bonus for closing micronutrient gaps. A slot never aims above 800 / 1,000 / 1,200 / 350 kcal, so a late snack doesn't try to eat the whole day's leftover budget. Per-gram values are cached, so a plan takes about 10–40 ms. **Variety**: instead of always the single best dish, the planner picks, by a seed of today's date plus the Shuffle count, among up to 15 distinct dishes scoring within 0.25 of the best, so suggestions change every day while still fitting the goals. A dish similar to one already planned today (same main grocery or same first word) scores +0.6. The plan is subtracted from the budget before the next slot. Ingredient grams round to 5 g. **Shuffle** (next to the toggle) re-rolls the day and clears pinned alternatives.
- **Who pays**: every scan runs on the visitor's own AI accounts, never the site owner's. The first tap on "Plan from photos of your fridge or pantry" opens an accounts panel. **Sign in with OpenRouter** uses OpenRouter's OAuth PKCE flow: it redirects to openrouter.ai, the user approves, and OpenRouter creates a key on their account. **Or add an API key** offers Google Gemini (marked free), OpenAI, Anthropic and xAI; the server checks each pasted key with a free models-list call before keeping it. Several accounts can be connected at once; each shows a free / free-then-paid / paid badge and a Remove button. Subscriptions (ChatGPT Plus, Claude Pro, Gemini, SuperGrok, Cursor) can't be used by a hosted site: Anthropic and Google forbid it, xAI only allows named partner apps, OpenAI's "Sign in with ChatGPT" plan usage is for open-source and locally run apps (hosted apps need OpenAI's approval and the redirect must be `127.0.0.1`), and Cursor has no billing hand-off.
- **Free first** (`scanFreeFirst` in `providers.ts`): each scan tries free allowances before anything that costs money. (1) Gemini's free tier: on a 429 whose quota is per-minute with a retry delay of 10 s or less, it waits and retries once; a per-day quota (or a longer wait) counts as used up. (2) An OpenRouter free model, only if `GET /api/v1/key` reports `free_model_daily_requests.remaining > 0`; a 429 then means the 20-per-minute cap, which gets one short retry. (3) Paid accounts in the order they were connected (OpenRouter Claude, Anthropic, OpenAI, xAI); a paid account that fails (out of credits, rate limited, rejected key) falls through to the next. A free option that errors or returns unreadable output also falls through, since it can't serve the scan. Gemini is only free while the user's Google project has no billing; the panel says so. The line under the scan button shows the order ("Free first (Google Gemini), then billed to OpenAI.") and, after a scan, what happened ("Scanned free with Google Gemini." or "Free limits reached, so this scan was billed to OpenAI."). **Accounts** reopens the panel.
- **Tabs**: Today (log, plan, nutrients), Ingredients I have, Shopping list, and Settings (a gear icon on phones, labeled from `sm:` up, so all four fit at 375px). Session only; the page opens on Today.
- **Settings** (`settings-panel.tsx`): **Goals and schedule** is the shared control panel (`useControls` + `ControlPanel`: daily calories, protein %, carbs %, wake up, bedtime, diet, suggest supplements, with Randomize and Reset), saved per browser as before. **Appearance** is a Dark / Light switch that sets the site-wide theme (`next-themes`, the same setting as the header's theme menu; if that menu is on System, the switch shows whichever theme System resolved to). New settings go in their own section on this tab. There is no controls drawer or side panel any more.
- **Kitchen photos**: once connected, "Scan your fridge, pantry or a receipt" opens the camera or photo library (up to 4 photos per scan, on Today or Ingredients I have). A line under it explains that a grocery receipt catches every item and more photos find more. The file input accepts only JPEG, PNG and WebP, so current iOS converts a HEIC camera photo to JPEG before the page sees it. The browser downscales to a 1280px JPEG (resized while decoding, with an `<img>` fallback for HEIC) and the API returns every item it named, each with a curated food ID or `null`. Scans merge into Ingredients I have; "N ingredients from M photos" on Today opens that tab. Photos themselves are never stored.
- **Ingredients I have**: every scanned item, including ones the planner can't cook with (sriracha, kombucha), alphabetically, plus anything marked on hand from a meal card ("Added by you"). Items stay across days until removed with X or Clear all. An item that doesn't match any dish ingredient is labeled "Not in any recipe".
- **Build suggestions from** (toggle above the scan button, remembered as `suggest-from`; switching clears pins and swiped-away dishes):
  - **Any ingredients** (default): every dish, scored on fit to the remaining calories, macros and micronutrients. When Ingredients I have isn't empty, the 80 best fits are re-ranked by what's on hand (`coverage`: share of the dish's groceries, by count, basics excluded): dishes with at least 20% on hand come first, in goal order; if none reach 20%, the most covered come first. Dishes outside the 80 best fits always come after. Variety (Shuffle and the daily rotation) picks only among dishes in the same tier as the top one, and a swipe stays among favored dishes while any are left.
  - **Only what I have** (`cookable` in `planner.ts`): a dish counts when its main ingredient (largest share) is on hand and the missing ones are minor: each under 12% of the dish's weight, together under 20%, at most two. Those are shown as "Without …" and score +0.1 each. Basics are always on hand. The ingredient list is the real limit: the more you scan, the more dishes qualify. If nothing can be made, a message suggests scanning or switching modes; if only some slots can be filled, a line says so. Left-out ingredients don't reduce the dish's listed nutrients.
  - In both modes, a meal nearly the same as one already planned today scores +0.6.
- **Snacks** (afternoon and evening) need at least two groceries, not counting basics, so single foods like a slab of cheese, salted cashews or pie filling aren't suggested. Raw banana is the one exception (`SINGLE_SNACKS` in `planner.ts`). That leaves 93 of the 334 FNDDS snacks: yogurt with fruit, nut-butter sandwiches, smoothies, trail mix, fruit salads, cottage cheese with fruit. With "Only what I have", a snack slot can come up empty when none of them can be made. In snack slots every sandwich (peanut butter, PB&J, almond butter, Nutella, jelly) counts as one option: the daily rotation and Shuffle hold at most one, a second sandwich snack the same day scores the near-copy +0.6, and swiping away a sandwich skips all sandwiches in that slot until Shuffle.
- **Shopping markers**: while Ingredients I have isn't empty, each meal ingredient not on hand gets a dashed cart button (add to or remove from the shopping list) and a box button (I have this, which removes it from the shopping list). Scanned ingredients show neither. The card header shows "N to buy" or "All on hand". Marking pins the slot's current meal so the card doesn't swap under your finger, and later slots re-plan. With markers, the portion sits under the name on phones so names aren't cut off.
- **Shopping list**: items added from meal cards, or all at once with "Add N missing from today's meals". Names are grocery names, capitalized ("Cheddar cheese"). Check moves an item to Ingredients I have; X removes it. A scan that finds an item also takes it off the list, so scanning the receipt after shopping clears what was bought.
- **Reminders**: browsers can't write to Reminders, so "Send N to Reminders" copies the unsent items (one per line) and opens `shortcuts://run-shortcut?name=Meal%20Planner%20Groceries&input=clipboard`. The first send shows the five-step recipe for that shortcut (Get Clipboard → Split Text by New Lines → Repeat with Each → Add New Reminder with Repeat Item to the user's list); "I made it. Send now" remembers that and sends. Sent items are labeled and not sent again; once all are sent the button becomes "Send all again". **Copy list** copies everything; pasting it into a new reminder makes one reminder per line, with no shortcut needed.
- **Swipe stacks** (`swipe-stack.tsx`): each meal card sits on a stack (two card edges peek out below it). Dragging it sideways tilts it; letting go past 90 px, or flicking faster than 500 px/s, flies it off the screen in that direction (left and right mean the same thing) and the next card rises from the stack. A shorter drag springs back, and a drag never opens the recipe (the click after a drag is swallowed; the title link has `draggable={false}` so the browser's link drag doesn't cancel the swipe). Vertical swipes scroll the page (`touch-pan-y`). Arrow Left/Right on a focused card, or a focus-visible "Show another …" button for screen readers, do the same. With reduced motion the card swaps without flying. Each swipe skips that card's dish for the rest of the day and picks, from the 80 dishes that best fit the remaining goals, the one whose portion is closest in calories (weighted 2×), protein, carbs and fat to the dish replaced, at whichever portion size matches best. The next dish must be distinct from the dish it replaces (not the same main groceries or first word). Other cards stay; later slots re-plan around it. Shuffle and switching modes bring back swiped-away dishes.
- **Plan choices** (Shuffle count, pins from shopping markers, swiped-away dishes) are stored under `plan-choices` with today's date, so opening a recipe and coming back, or reloading, keeps the same plan. A new day starts fresh.
- **Recipe page** (`recipe/[id]/page.tsx`, server-rendered; tap anywhere on a card that isn't a button; the title is a link stretched over the card): slot kinds, name, portion, kcal and macros per serving, diet badge, a Servings stepper (1–12), **Ingredients**, **Method**, **Nutrition per serving** (macros, fiber, and each tracked micronutrient with % Daily Value), and the USDA source. Unknown ids 404.
  - **Ingredients** come from the FNDDS batch recipe itself (`recipe-details.json`, built with `recipes.json`): each top-level ingredient with a plain name, the full USDA description, grams in the batch, and the USDA's own household measure when it gave one ("1½ lb", "2 cups", "3 tbsp"). The batch's finished weight is its raw ingredient weight adjusted by FNDDS's moisture change while cooking; ingredient grams are scaled to the planned portion × servings. When the batch makes at least 1.5 servings, a toggle shows the original batch amounts. Kitchen basics are listed separately under "Cupboard basics".
  - **Method**: FNDDS has no cooking instructions, so "Write the cooking steps" asks the user's own AI account (free first, same order as scans). Steps are kept per dish (last 40) and shown with prep and cook times, numbered Prep and Cook lists, and up to 2 tips. Without an account, the button opens the accounts panel.
  - **Share**: opens the phone's share sheet (`navigator.share`), or copies the link where there is none ("Copied"). The link keeps the portion (`g`) and servings (`s`); written steps ride along in the `#steps=` fragment (JSON, deflate-raw, base64url, ~500 characters), so whoever opens it sees the same method without an AI account. The fragment never reaches the server. Recipients need the site password, like every private prototype page.
- **Ate this**: logs the dish as one entry at the planned grams, with the dish's own USDA nutrients. Dish names are also in the text search, so typing "pad thai" or "chili with meat" logs the dish.
- **Supplements**: after food, any micronutrient projected under 70% of its DV gets a common OTC dose (toggle in Settings).
- **Storage**: log entries `{ id, foodId, grams, at, food? }` in `usePersistentState`, sanitized on load (unknown curated or catalog ids dropped). Catalog ids look like `fdc-172583`; dish ids look like `dish-58106230`; barcode products look like `off-3017624010701` and carry `food` (name, serving, unit, per-100 g nutrients), kept only when it validates and its id matches. Scanned products are `[{ code, name, brand, food | null }]` under `products`, read and written at lookup time (not React state) so the three scanners never overwrite each other. Only today's entries count; entries older than 7 days are pruned on the next log. Ingredients I have is `{ photos, items: [{ name, foodId | null, source: "scan" | "manual" }] }`, deduplicated by food ID (or grocery name when unmatched; marking an ingredient on hand adds a `manual` item named after the grocery), capped at 300; the old one-day `{ date, photos, found, have }` shape is converted on load. The shopping list is `[{ name, foodId | null, sent }]` under `shopping`, capped at 200, `reminders-ready` remembers the shortcut setup, and `suggest-from` is `"any"` or `"have"`. `plan-choices` is `{ date, shuffles, pins: { slot: dishId }, replaced: { slot: { skip: dishId[], like: Nutrients } } }` (ignored once the date passes), and `recipe-steps` is `{ dishId: { prepMinutes, cookMinutes, prep[], cook[], tips[] } }`, capped at 40. AI keys are never in page storage: the server keeps `[{ provider, key }]` (one per provider, in connect order) AES-GCM encrypted (key derived from `SITE_PASSWORD`) in an httpOnly, `SameSite=Strict` cookie scoped to `/api/meal-planner`, for 90 days. The PKCE verifier and state sit in `sessionStorage` only during the redirect to OpenRouter.
- **Responsive**: one centered column (`max-w-2xl`) at every width; settings live in the Settings tab rather than a side panel or bottom sheet. Icon-only buttons with 44px targets on mobile.
- **Motion**: preview, log rows, suggestion cards and supplements open/close with `collapse`.

## API

All routes are behind the site password.

`GET /api/meal-planner/connect` → `{ providers: ("gemini" | "openrouter" | "anthropic" | "openai" | "xai")[] }` in connect order. Never returns keys.

`POST /api/meal-planner/connect`

- Request: `{ provider: "openrouter", code, codeVerifier }` (exchanged at `openrouter.ai/api/v1/auth/keys`) or `{ provider: "gemini" | "anthropic" | "openai" | "xai", key }`. Adding a provider that is already connected replaces its key.
- Response 200 `{ providers }` and sets the cookie. 400 malformed body, expired/cancelled OpenRouter code, or a key the provider rejected; 502 provider unreachable; 500 `SITE_PASSWORD` missing in production.

`POST /api/meal-planner/recipe`

- Request: `{ id: "<FNDDS food code>" }`. The server builds the prompt from its own copy of the dish, so no free text from the page reaches the model.
- Response 200: `{ steps: { prepMinutes, cookMinutes, prep: string[], cook: string[], tips: string[] }, billing, providers }`.
- Errors (`{ error, providers? }`): 400 bad body or unknown id; 401 no account (`reconnect: true`) or every key rejected; 402 out of credits; 429 free limits used up or rate limited; 502 model failed or returned unusable steps; 500 otherwise.

`GET /api/meal-planner/recipe/<id>?g=<grams per serving>&s=<servings>`: the recipe page as JSON, for a future native app.

- Same id, query and defaults as the page, built by the same `loadRecipe` in `recipe-details.ts`.
- Response 200: `{ id, name, kinds, diet, url, portion: { grams, label }, servings, nutrientsPerServing, yieldGrams, batchServings, ingredients: [{ name, description, gramsPerServing, batchMeasure | null, batchGrams, basic }], steps: { endpoint, method, body }, citation }`. Steps aren't stored on the server; `steps` says how to request them.
- 404 `{ error }` for an unknown id; 500 otherwise.
- **Rule:** the recipe page and this endpoint must stay in step. Any new recipe field, section or recipe-style page gets the matching JSON in the same change (see "Native-app readiness" in AGENTS.md).

`DELETE /api/meal-planner/connect?provider=<id>` forgets one account; without `provider` it forgets all. Returns `{ providers }`.

`POST /api/meal-planner/pantry`

- Request: `{ photos: [{ mediaType: "image/jpeg" | "image/png" | "image/webp", data: "<base64>" }] }`, 1–4 photos, each under ~3 MB.
- Response 200: `{ items: [{ name, foodId | null }], foodIds: string[], seen: string[], billing: { provider, free, fellBack }, providers }`. `items` is every item the model named (up to 120), each with its curated ID from `foods.ts` or `null`. `foodIds` and `seen` are the same data flattened. `billing` says which account served the scan, whether it was free, and whether free limits were used up first.
- Errors (`{ error, providers }`): 400 bad body or photos; 401 (`reconnect: true` when no usable account is left) when nothing is connected or every key was rejected; keys a provider rejects are removed from the cookie on any response; 402 out of credits; 429 free limits used up with no paid account, or rate limited; 502 model call failed or returned unusable output (the message says when Google blocked the photo, cut the scan off, or rejected the request); 500 otherwise.

## AI Usage

Parsing and planning are deterministic. Only the kitchen-photo scan and the recipe page's cooking steps call a model.

- **Models** (`MODELS` in `app/api/meal-planner/providers.ts`), picked for strong image understanding at a low per-scan price:
  - Gemini: `gemini-3.8-flash`, then `gemini-3.6-flash`, then `gemini-3.5-flash-lite` if the newer model is busy or over its free limit. All three are on the free tier and read images.
  - OpenRouter free: `google/gemma-4-31b-it:free`, a free vision model.
  - OpenRouter paid: `anthropic/claude-sonnet-5.5`. Anthropic: `claude-sonnet-5-5`. Sonnet reads labels and produce well and is cheaper than Opus.
  - OpenAI: `gpt-6.2-sol`, the same input price as Sonnet. xAI: `grok-4.7`, xAI's recommended general model, with image input.
- **Calls**: Anthropic via `@anthropic-ai/sdk` `messages.create` (`max_tokens: 2000`). OpenRouter via `fetch` to `/chat/completions` with `image_url` data URLs (`max_tokens: 2000`). OpenAI and xAI via `fetch` to the Responses API (`/responses`) with a system message and `input_image` data URLs. Text is read from `output_text` or from message content, and a provider error message is shown when the call fails. Gemini via `fetch` to `models/<model>:generateContent` with `systemInstruction`, `inlineData` images, `responseMimeType: "application/json"`, `responseJsonSchema` for `{ items: [{ name, foodId }] }`, and `thinkingConfig.thinkingLevel: "LOW"` (`MINIMAL` is rejected by 3.8 Flash). `responseSchema` is not a Developer API field, and `maxOutputTokens` is left unset because that cap includes thinking tokens. Visible text is preferred over thought parts. If the schema or the thinking level is rejected or the answer is empty, the same photo is tried again with that constraint removed, still in JSON mode. A 503, a "high demand" error, a 404, or a used-up free limit moves the same photo to the next Gemini model. If the text is not the JSON list, food names in it are matched to the curated ids. All use default temperature and the user's key from the cookie.
- **System prompt**: photos are a fridge, freezer, pantry or grocery receipt; be thorough (a full fridge often holds 30+ items; include condiments, drinks, spreads and labeled leftovers); list only what's visible or clearly labeled and never guess what's hidden; on a receipt, list each food line and expand abbreviations (ORG BNNA → bananas), skipping bags, tax, totals and non-food; map each item to the closest ID on the given list or an obvious substitute (chicken thighs → chicken, sourdough → toast), else an empty string, but still list it; one entry per item; reply with JSON only: `{"items":[{"name","foodId"}]}`.
- **Cooking steps** (`app/api/meal-planner/recipe/route.ts`): the same `scanFreeFirst` order and models with no photos, a `responseJsonSchema` for the steps on Gemini, and `parseSteps` (whole text, else brace pairs; `try`/`catch`; lists trimmed to 12 steps of 400 characters, times clamped). System prompt: write home-cooking instructions for one dish from its exact USDA ingredient list; use only listed ingredients plus water; cook "already cooked" ingredients in prep; never repeat quantities (the page shows and scales them); prep vs cook lists with heat, °F and °C, times and doneness cues; assembly-only dishes get cookMinutes 0; at most 8 steps each, at most 2 tips; JSON only. User prompt: dish name, batch weight and rough servings, then each USDA ingredient description with its household measure or grams.
- **User prompt**: the photos (base64 blocks, data URLs or inline data, per provider), then `Ingredient list (id: name):` with one line per curated food.
- **Parsing** (`scan-output.ts`): parses the whole text first, otherwise tries brace pairs until one is `{ items }` or a bare array, `try`/`catch` parse, checks the shape. An unknown or empty ID falls back to matching the item's name against curated names and aliases (longest first); items with no match are kept with `foodId: null`. Prose with no JSON is matched the same way, unless it names more than 12 foods (a dump of the ingredient list).

## Key Dependencies

- `components/control-panel`: goals and schedule, Reset, Randomize
- shadcn/ui: `Input`, `Button`, `Badge`, `Progress`, `Spinner`, `Tabs`, `ToggleGroup`
- Apple Shortcuts URL scheme (`shortcuts://run-shortcut`) and the Clipboard API for sending to Reminders
- `@anthropic-ai/sdk` (server only): scans and key checks with a user's Anthropic key
- `barcode-detector` (ponyfill of the Barcode Detection API, ZXing WebAssembly via `zxing-wasm`): camera barcode reading in every browser
- [Open Food Facts](https://world.openfoodfacts.org) API v2 (client `fetch`, open data under ODbL, credited under Today): barcode products
- Plain `fetch` (server only): OpenRouter OAuth PKCE, `/key` and `/chat/completions`; OpenAI and xAI Responses API; Gemini `generateContent`
- `motion`, `lucide-react`

## Component Tree

```
MealPlannerPage (page.tsx)
└── MealPlanner
    └── Tabs
        ├── Today
        │   ├── MealInput
        │   │   └── BarcodeScanner → BarcodeCamera, BarcodeLogForm
        │   ├── DailySummary
        │   ├── Suggestions
        │   │   ├── ToggleGroup (Any ingredients / Only what I have)
        │   │   ├── KitchenScan
        │   │   │   └── AiConnect
        │   │   └── SwipeStack ×n
        │   │       └── SuggestionCard (link to recipe, Ate this, cart and box markers)
        │   ├── MicronutrientList
        │   └── FoodLog
        ├── Ingredients I have: PantryList
        │   ├── KitchenScan
        │   └── BarcodeScanner → BarcodeCamera, ProductSummary
        ├── Shopping list: ShoppingList
        │   ├── BarcodeScanner → BarcodeCamera, ProductSummary
        │   └── RemindersSetup
        └── Settings: SettingsPanel
            ├── ControlPanel (goals and schedule)
            └── ToggleGroup (Dark / Light)

RecipePage (recipe/[id]/page.tsx, server)
└── RecipeDetail
    ├── RecipeShare
    ├── RecipeIngredients (servings / USDA batch toggle)
    ├── RecipeMethod
    │   └── AiConnect
    └── RecipeNutrition
```

## Error Handling

- Unrecognized text is shown struck through and never logged; Log is disabled until something matches.
- Stored log entries with bad shapes or unknown food IDs are dropped on load.
- Barcodes: no camera or permission denied shows "Camera unavailable. Type the number under the barcode instead." A code Open Food Facts doesn't have shows "<code> isn't in Open Food Facts yet." with Scan again; a network failure or non-OK status shows "Couldn't reach Open Food Facts" with Try again. A product without nutrition facts can be added to lists but not logged. Unreadable camera frames are skipped.
- Connect errors (a key the provider rejects, cancelled or forged OpenRouter callback with a mismatched `state`) show in red under the panel.
- Photo scan errors (no account, free limit used up with no paid account, rejected key, no credits, model failure, bad photos) show the server's message in red under the scan button; the plan keeps working without photos.
- In `build-recipes.py`, a USDA ingredient with no grocery mapping falls back to the first part of its description ("Kale, raw" → kale), so nothing is dropped. Check new names after a rebuild.
- Model output that isn't valid JSON or names unknown IDs is dropped (502 if nothing usable).
- Over budget or past bedtime: no meals are planned and a one-line message explains why.
- Recipe steps errors show in red under Method; the ingredients and nutrition still show. A shared link with a damaged `#steps=` fragment is ignored.
- Share falls back to copying when the share sheet is missing or fails; if copying fails too, a red line says so.
- "Only what I have" with nothing usable on hand: a message suggests scanning or switching to Any ingredients instead of an empty plan.

## File Structure

```
meal-planner/
├── page.tsx               entry
├── meal-planner.tsx       state, clock, wiring
├── meal-input.tsx         text input + parse preview
├── daily-summary.tsx      calories, pace, macros
├── micronutrient-list.tsx vitamins & minerals
├── food-log.tsx           today's entries
├── barcode-scanner.tsx    Scan button + sheet: camera, typed number, result; ProductSummary
├── barcode-camera.tsx     rear camera stream + ZXing detection loop
├── barcode-log-form.tsx   servings / grams for a scanned product, Log it
├── barcode.ts             Open Food Facts URL, normalize product, sanitize stored foods (pure)
├── products.ts            on-device product store + lookupProduct
├── suggestions.tsx        plan + supplements
├── suggestion-card.tsx    one planned meal, shopping markers
├── swipe-stack.tsx        endless swipe-away stack per meal slot
├── kitchen-scan.tsx       photo picker, receipt tip, scan status, billing line
├── pantry-list.tsx        Ingredients I have tab
├── settings-panel.tsx     Settings tab: goals and schedule, appearance
├── shopping-list.tsx      Shopping list tab, send to Reminders, copy
├── reminders-setup.tsx    one-time Shortcuts recipe
├── shopping.ts            shopping list logic, shortcut URL
├── plan-choices.ts        today's Shuffle count, pins and swiped-away dishes (stored)
├── recipe/[id]/page.tsx   recipe page route (server)
├── recipe-detail.tsx      recipe page: header, servings, sections
├── recipe-ingredients.tsx ingredient amounts, servings / USDA batch toggle
├── recipe-method.tsx      AI-written steps, accounts panel
├── recipe-nutrition.tsx   per-serving nutrients and % DV
├── recipe-share.tsx       share sheet or copy link
├── recipe-steps.ts        steps type, defensive parse, cache
├── share-link.ts          steps ⇄ #fragment (deflate-raw, base64url)
├── recipe-details.ts      loadRecipe + recipeJson, shared by the page and the JSON route (server only)
├── recipe-details.json    FNDDS batch recipes: ingredients, measures, moisture change
├── ai-connect.tsx         accounts panel (connected list, OpenRouter sign-in, API keys)
├── ai-providers.ts        provider names, key links, free/paid flags, billing copy
├── use-ai-account.ts      connected providers, OpenRouter callback, connect/remove
├── openrouter-login.ts    PKCE verifier/challenge, redirect and callback
├── photo-encode.ts        downscale photo → base64 JPEG
├── pantry.ts              Ingredients I have: merge, mark, remove, migrate old shape
├── scan-output.ts         model prompt list + defensive JSON parse
├── parse.ts               text → foods/grams
├── catalog.ts             USDA search and food lookup
├── catalog.json           trimmed Foundation + SR Legacy foods
├── build-catalog.py       re-downloads USDA archives and rewrites catalog.json
├── planner.ts             slot planning, snack rule, on-hand coverage, cookable check, variety, supplements
├── recipes.json           ≈1,900 USDA FNDDS dishes with grocery ingredients
├── recipes.ts             typed dishes, groceries, families
├── build-recipes.py       downloads FNDDS and rewrites recipes.json and recipe-details.json
├── grocery-match.ts       kitchen item names → groceries they cover
├── nutrition.ts           sums, targets, pace, formatting
├── foods.ts               curated foods: aliases and scan IDs
├── data.ts                slug, DVs, supplements, control schema
├── types.ts
├── metadata.json
└── HOW_IT_WORKS.md
```

API: `app/api/meal-planner/pantry/route.ts` (scan), `recipe/route.ts` (cooking steps), `recipe/[id]/route.ts` (recipe JSON), `connect/route.ts` (account), `ai-account.ts` (encrypted cookie), `providers.ts` (models, provider calls, key checks, free-first order).

Local testing: `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL`, `GEMINI_BASE_URL`, `OPENAI_BASE_URL` and `XAI_BASE_URL` point the provider calls at a mock server.

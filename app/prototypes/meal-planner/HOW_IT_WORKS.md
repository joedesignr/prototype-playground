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

 connect: OpenRouter sign-in (PKCE) or a Gemini / OpenAI / Anthropic / xAI key
          ──► POST /api/meal-planner/connect ──► encrypted httpOnly cookie pp_meal_ai (user's own keys)

 kitchen photos ──► photo-encode.ts (1280px JPEG) ──► POST /api/meal-planner/pantry
                                                          │ scanFreeFirst: Gemini free tier → OpenRouter
                                                          │ free model → paid accounts in connect order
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
- **Who pays**: every scan runs on the visitor's own AI accounts, never the site owner's. The first tap on "Plan from photos of your fridge or pantry" opens an accounts panel. **Sign in with OpenRouter** uses OpenRouter's OAuth PKCE flow: it redirects to openrouter.ai, the user approves, and OpenRouter creates a key on their account. **Or add an API key** offers Google Gemini (marked free), OpenAI, Anthropic and xAI; the server checks each pasted key with a free models-list call before keeping it. Several accounts can be connected at once; each shows a free / free-then-paid / paid badge and a Remove button. Subscriptions (ChatGPT Plus, Claude Pro, Gemini, SuperGrok, Cursor) can't be used by a hosted site: Anthropic and Google forbid it, xAI only allows named partner apps, OpenAI's "Sign in with ChatGPT" plan usage is for open-source and locally run apps (hosted apps need OpenAI's approval and the redirect must be `127.0.0.1`), and Cursor has no billing hand-off.
- **Free first** (`scanFreeFirst` in `providers.ts`): each scan tries free allowances before anything that costs money. (1) Gemini's free tier: on a 429 whose quota is per-minute with a retry delay of 10 s or less, it waits and retries once; a per-day quota (or a longer wait) counts as used up. (2) An OpenRouter free model, only if `GET /api/v1/key` reports `free_model_daily_requests.remaining > 0`; a 429 then means the 20-per-minute cap, which gets one short retry. (3) Paid accounts in the order they were connected (OpenRouter Claude, Anthropic, OpenAI, xAI); a paid account that fails (out of credits, rate limited, rejected key) falls through to the next. A free option that errors or returns unreadable output also falls through, since it can't serve the scan. Gemini is only free while the user's Google project has no billing; the panel says so. The line under the scan button shows the order ("Free first (Google Gemini), then billed to OpenAI.") and, after a scan, what happened ("Scanned free with Google Gemini." or "Free limits reached, so this scan was billed to OpenAI."). **Accounts** reopens the panel.
- **Kitchen photos**: once connected, "Plan from photos of your fridge or pantry" opens the camera or photo library (up to 4 photos per scan). The file input accepts only JPEG, PNG and WebP, so current iOS converts a HEIC camera photo to JPEG before the page sees it. The browser downscales to a 1280px JPEG (resized while decoding, with an `<img>` fallback for HEIC) and the API returns the curated food IDs it saw. Scans from the same day merge; "Add photo" adds more, X stops using them. Photos themselves are never stored.
- **Shopping markers**: while today's photos exist, the planner adds a score penalty of 1 per ingredient not on hand (as much as missing the slot's calories and every macro by ~40%), so it prefers meals you can make unless a store run fits the targets much better. Higher penalties were tried and mostly traded accuracy for barely fewer shopping items. Every ingredient not found in a photo gets a dashed cart button, and the card header shows "N to buy" or "All on hand". Tapping the cart marks the ingredient as on hand (it wasn't pictured); tapping again undoes it. Marking pins the slot's current meal so the card doesn't swap under your finger, and later slots re-plan.
- **Alternatives**: tapping one pins it to that slot (session only) and the later slots re-plan around it.
- **Ate this**: logs the suggestion's exact portions.
- **Supplements**: after food, any micronutrient projected under 70% of its DV gets a common OTC dose (toggle in controls).
- **Storage**: log entries `{ id, foodId, grams, at }` in `usePersistentState`, sanitized on load (unknown curated or catalog ids dropped). Catalog ids look like `fdc-172583`. Only today's entries count; entries older than 7 days are pruned on the next log. The pantry is `{ date, photos, found, have }` (food IDs), sanitized on load and ignored once the date isn't today. AI keys are never in page storage: the server keeps `[{ provider, key }]` (one per provider, in connect order) AES-GCM encrypted (key derived from `SITE_PASSWORD`) in an httpOnly, `SameSite=Strict` cookie scoped to `/api/meal-planner`, for 90 days. The PKCE verifier and state sit in `sessionStorage` only during the redirect to OpenRouter.
- **Responsive**: single column; panel beside it on `lg:`, bottom sheet below. Icon-only buttons with 44px targets on mobile.
- **Motion**: preview, log rows, suggestion cards and supplements open/close with `collapse`.

## API

All routes are behind the site password.

`GET /api/meal-planner/connect` → `{ providers: ("gemini" | "openrouter" | "anthropic" | "openai" | "xai")[] }` in connect order. Never returns keys.

`POST /api/meal-planner/connect`

- Request: `{ provider: "openrouter", code, codeVerifier }` (exchanged at `openrouter.ai/api/v1/auth/keys`) or `{ provider: "gemini" | "anthropic" | "openai" | "xai", key }`. Adding a provider that is already connected replaces its key.
- Response 200 `{ providers }` and sets the cookie. 400 malformed body, expired/cancelled OpenRouter code, or a key the provider rejected; 502 provider unreachable; 500 `SITE_PASSWORD` missing in production.

`DELETE /api/meal-planner/connect?provider=<id>` forgets one account; without `provider` it forgets all. Returns `{ providers }`.

`POST /api/meal-planner/pantry`

- Request: `{ photos: [{ mediaType: "image/jpeg" | "image/png" | "image/webp", data: "<base64>" }] }`, 1–4 photos, each under ~3 MB.
- Response 200: `{ foodIds: string[], seen: string[], billing: { provider, free, fellBack }, providers }`. `billing` says which account served the scan, whether it was free, and whether free limits were used up first. `foodIds` are curated IDs from `foods.ts`; `seen` is every item the model named, mapped or not.
- Errors (`{ error, providers }`): 400 bad body or photos; 401 (`reconnect: true` when no usable account is left) when nothing is connected or every key was rejected; keys a provider rejects are removed from the cookie on any response; 402 out of credits; 429 free limits used up with no paid account, or rate limited; 502 model call failed or returned unusable output (the message says when Google blocked the photo, cut the scan off, or rejected the request); 500 otherwise.

## AI Usage

Parsing and planning are deterministic. Only the kitchen-photo scan calls a model.

- **Models** (`MODELS` in `app/api/meal-planner/providers.ts`), picked for strong image understanding at a low per-scan price:
  - Gemini: `gemini-3.8-flash`, then `gemini-3.6-flash`, then `gemini-3.5-flash-lite` if the newer model is busy or over its free limit. All three are on the free tier and read images.
  - OpenRouter free: `google/gemma-4-31b-it:free`, a free vision model.
  - OpenRouter paid: `anthropic/claude-sonnet-5.5`. Anthropic: `claude-sonnet-5-5`. Sonnet reads labels and produce well and is cheaper than Opus.
  - OpenAI: `gpt-6.2-sol`, the same input price as Sonnet. xAI: `grok-4.7`, xAI's recommended general model, with image input.
- **Calls**: Anthropic via `@anthropic-ai/sdk` `messages.create` (`max_tokens: 2000`). OpenRouter via `fetch` to `/chat/completions` with `image_url` data URLs (`max_tokens: 2000`). OpenAI and xAI via `fetch` to the Responses API (`/responses`) with a system message and `input_image` data URLs. Text is read from `output_text` or from message content, and a provider error message is shown when the call fails. Gemini via `fetch` to `models/<model>:generateContent` with `systemInstruction`, `inlineData` images, `responseMimeType: "application/json"`, `responseJsonSchema` for `{ items: [{ name, foodId }] }`, and `thinkingConfig.thinkingLevel: "LOW"` (`MINIMAL` is rejected by 3.8 Flash). `responseSchema` is not a Developer API field, and `maxOutputTokens` is left unset because that cap includes thinking tokens. Visible text is preferred over thought parts. If the schema or the thinking level is rejected or the answer is empty, the same photo is tried again with that constraint removed, still in JSON mode. A 503, a "high demand" error, a 404, or a used-up free limit moves the same photo to the next Gemini model. If the text is not the JSON list, food names in it are matched to the curated ids. All use default temperature and the user's key from the cookie.
- **System prompt**: list only food that's visible or clearly labeled, never guess what's hidden; map each item to the closest ID on the given list or an obvious substitute (chicken thighs → chicken, sourdough → toast), else `null`; one entry per ingredient; reply with JSON only: `{"items":[{"name","foodId"}]}`.
- **User prompt**: the photos (base64 blocks, data URLs or inline data, per provider), then `Ingredient list (id: name):` with one line per curated food.
- **Parsing** (`scan-output.ts`): parses the whole text first, otherwise tries brace pairs until one is `{ items }` or a bare array, `try`/`catch` parse, checks the shape, keeps only known IDs. A thought that mentions `{braces}` no longer swallows the JSON after it.

## Key Dependencies

- `components/control-panel`: goals and schedule, Reset, Randomize
- shadcn/ui: `Input`, `Button`, `Badge`, `Progress`, `Spinner`
- `@anthropic-ai/sdk` (server only): scans and key checks with a user's Anthropic key
- Plain `fetch` (server only): OpenRouter OAuth PKCE, `/key` and `/chat/completions`; OpenAI and xAI Responses API; Gemini `generateContent`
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
- Connect errors (a key the provider rejects, cancelled or forged OpenRouter callback with a mismatched `state`) show in red under the panel.
- Photo scan errors (no account, free limit used up with no paid account, rejected key, no credits, model failure, bad photos) show the server's message in red under the scan button; the plan keeps working without photos.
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
├── ai-connect.tsx         accounts panel (connected list, OpenRouter sign-in, API keys)
├── ai-providers.ts        provider names, key links, free/paid flags, billing copy
├── use-ai-account.ts      connected providers, OpenRouter callback, connect/remove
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

API: `app/api/meal-planner/pantry/route.ts` (scan), `connect/route.ts` (account), `ai-account.ts` (encrypted cookie), `providers.ts` (models, provider calls, key checks, free-first order).

Local testing: `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL`, `GEMINI_BASE_URL`, `OPENAI_BASE_URL` and `XAI_BASE_URL` point the provider calls at a mock server.

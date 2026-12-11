<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Prototype Playground: rules for agents

This repo is one Next.js app holding many small, self-contained prototypes (apps, games, simulations, tools). The owner asks for new prototypes from their phone and opens the result from a pull request preview. Your job is to make each prototype fast, consistent, and hard to break.

**Read this whole file before you change anything.** Every rule here is non-negotiable unless the owner explicitly overrides it for a specific task.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server at http://localhost:3000 (no password gate in dev) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Regenerates the registry and route types, then `tsc --noEmit` |
| `npm run build` | Production build (runs `npm run registry` first) |
| `npm run check` | lint + typecheck + build. Run before every PR. |
| `npm run thumbnails -- <slug> [<slug>…]` | Light/dark thumbnails for one or several prototypes |
| `npm run thumbnails -- --missing` | Only prototypes missing a thumbnail. No args = all. `--skip-build` reuses `.next`. |
| `npm run og -- <slug>` | Open Graph image + video for a **public** prototype |
| `npm run registry` | Regenerates the public-prototype registry (automatic before dev/build) |

If Playwright has no browser yet: `npx playwright install chromium`.

Cursor cloud agents use `.cursor/environment.json`: its `install` runs `npm ci` and `npx playwright install --with-deps chromium`, so a new chat starts with dependencies and the thumbnail browser ready. If `package.json` changed on your branch, rerun `npm install`.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `SITE_PASSWORD` | Yes, in production and preview | Password for the site gate. Never hardcode it, never commit it, never print it. |
| `NEXT_PUBLIC_SITE_URL` | No | Absolute origin for Open Graph URLs. On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` is used automatically. |
| `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL`, `GEMINI_BASE_URL`, `OPENAI_BASE_URL`, `XAI_BASE_URL` | No | Local testing only: send meal-planner AI calls to a mock. Its visitors pay with their own AI accounts, so there is no site-wide key. |

Local development needs no env vars. Copy `.env.example` to `.env.local` only if you want to test the gate with `npm run build && npm start`.

## How the playground is wired

```
app/
├── page.tsx                     gallery (search, tags, hidden toggle, static thumbnails)
├── layout.tsx                   root layout + Providers (theme, motion, tooltips)
├── login/                       password form
├── api/auth/route.ts            POST password → httpOnly cookie; DELETE signs out
├── api/<slug>/…                 API routes for a prototype (only if it needs one)
├── prototypes/
│   ├── layout.tsx               back link + theme toggle (marked data-playground-chrome)
│   ├── [slug]/page.tsx          404 for unknown slugs; real prototypes are static folders
│   └── <slug>/                  ONE FOLDER PER PROTOTYPE
└── p/[slug]/                    public route; only builds prototypes with "public": true
components/ui/                   shadcn/ui (all installed; vendored, don't hand-edit)
components/control-panel/        schema-driven control panel library
components/gallery/              gallery UI
hooks/use-persistent-state.ts    useState + namespaced localStorage
lib/prototypes.ts                discovers prototypes, validates metadata.json
lib/storage.ts                   safe localStorage helpers
lib/motion.ts                    EASE_OUT, DURATION, collapse (height open/close)
proxy.ts                         password gate (Next 16 renamed middleware → proxy)
public/thumbnails/               <slug>-light.jpg, <slug>-dark.jpg
public/share/<slug>/             og.png + og.mp4 for public prototypes
scripts/                         thumbnails.ts, og.ts, generate-registry.ts
```

Generated files (`lib/public-slugs.generated.ts`, `app/p/[slug]/registry.generated.ts`) are committed. Never edit them by hand; run `npm run registry`.

## Create a new prototype (start to pull request)

1. **Branch**: `git checkout -b <descriptive-branch-name>` from an up-to-date `main`.
2. **Folder**: `app/prototypes/<slug>/`, where `<slug>` is lowercase kebab-case (`a-z`, `0-9`, `-`). Other names are ignored by the gallery.
3. **Files** (see `app/prototypes/orbits/` for a complete example that follows every rule):
   - `page.tsx`: thin (~60 lines max) entry. Export `metadata = { title }` and a default component. No `layout.tsx` in a prototype folder; the public route renders only `page.tsx`.
   - `metadata.json`: see [Metadata](#metadata).
   - `HOW_IT_WORKS.md`: see [Documentation](#documentation).
   - `types.ts`, `data.ts`, pure logic files, one file per meaningful component. See [Self-contained and decomposed](#self-contained-and-decomposed).
4. **Build it** following every rule in [Rules for every prototype](#rules-for-every-prototype).
5. **Verify** in a browser at ~375px and at desktop width, in light and dark. Check that animations actually run.
6. **Check**: `npm run check` must pass (lint, typecheck, production build).
7. **Thumbnails**: `npm run thumbnails -- <slug> --skip-build` (after the build in step 6). Open both images and confirm they show the prototype in its intended state.
8. **Commit** code, metadata, docs and thumbnails together. Push, and open a pull request against `main`.
9. **Post the preview link**: wait for the Vercel preview deployment on the PR (bot comment or `gh pr checks <n>` / `gh pr view <n> --comments`) and give the owner `<preview-url>/prototypes/<slug>` so they can open it from their phone.

Never build a "new prototype" button, form, or create API inside the app. Prototypes are only created by agents, in code.

## Edit an existing prototype

- Bump `updatedAt` in `metadata.json` to the current ISO timestamp on **every** edit.
- Update `HOW_IT_WORKS.md` in the same commit if anything it describes changed.
- Any visual change: regenerate that prototype's thumbnails in the same commit. Global style change (globals.css, shared components, layout): regenerate all with `npm run thumbnails`.
- Then follow steps 6–9 above.

## Make a prototype public

Only when the owner explicitly asks for that specific prototype. Never make anything public on your own initiative.

1. Set `"public": true` in its `metadata.json` and bump `updatedAt`.
2. `npm run og -- <slug>` captures `public/share/<slug>/og.png` (1200×630) and `og.mp4`. Look at both. **Every public prototype must have og:image and og:video**; CI and Vercel builds fail without them.
3. If it has API routes, they must live under `app/api/<slug>/` (the gate lets `/api/<slug>/…` through only for public slugs). Static assets it needs must live under `public/share/<slug>/` (everything else in `public/` is behind the password).
4. `npm run check`, then share `<url>/p/<slug>`. The private URL `/prototypes/<slug>` stays behind the password.

Unknown and private slugs on `/p/…` return a plain 404 (never a login redirect), so private names don't leak. Don't break that.

## Rules for every prototype

### Metadata

Every prototype has a `metadata.json`:

```json
{
  "title": "My Prototype",
  "description": "What it does",
  "tags": ["tag1"],
  "createdAt": "YYYY-MM-DD",
  "updatedAt": "2026-01-31T18:20:00.000Z",
  "hidden": false,
  "public": false
}
```

- Bump `updatedAt` on every edit so the gallery stays sorted (newest first).
- `hidden: true` hides it from the gallery unless "Show hidden" is on. It's still reachable by URL.
- `public` defaults to false. See [Make a prototype public](#make-a-prototype-public).
- The build fails with a clear message if required fields are missing or invalid.

### Documentation

Every prototype has a `HOW_IT_WORKS.md`, kept current on every change, with these sections:

- **What It Does**: 1–2 sentences.
- **Architecture**: ASCII data-flow diagram.
- **Frontend / API**: bullet points on state, shortcuts, responsive behavior, request/response shapes.
- **AI Usage** (if any model is called): model ID, why that model, how it's called, key parameters, system prompt summary, user prompt shape.
- **Key Dependencies**, **Component Tree**, **Error Handling**, **File Structure**.

### Self-contained and decomposed

- A prototype lives entirely in its own folder (plus optional `app/api/<slug>/`). It never imports from another prototype. Shared code belongs in `components/`, `hooks/` or `lib/`, and only when it's genuinely generic.
- Never write one giant file. Keep `page.tsx` thin (~60 lines) and split out:
  - `types.ts`: shared types
  - `data.ts`: mock data, constants, config, control schema
  - pure logic files (`search.ts`, `utils.ts`, `<topic>-math.ts`): no React, testable on their own
  - one file per meaningful UI component, named descriptively (`ring-list.tsx`, not `components.tsx`)

### Design system

- Always use the shared components in `components/ui/` and the design tokens: `bg-background`, `text-foreground`, `bg-card`, `text-card-foreground`, `bg-muted`, `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `bg-secondary`, `border-border`, `ring-ring`, `text-destructive`, `fill-foreground`, `stroke-border`, `chart-1…5`.
- Never hardcode colors: no `bg-black`, `text-white`, `bg-zinc-900`, hex/rgb/oklch values, or inline `style={{ color }}`.
- **Check the actual component source in `components/ui/` before assuming a prop exists.** These are the shadcn `radix-nova` versions and differ from older docs. Known gotchas:
  - Components import `cn` from the `cn` package (`lib/utils.ts` re-exports it).
  - `NativeSelect` puts `className` on its wrapper `<div>`; size the inner select with `[&_select]:h-11`.
  - Default `Button` heights are 24–36px; see [Mobile first](#mobile-first).
- Add missing shadcn components with `npx shadcn@latest add <name>`; don't hand-edit files in `components/ui/` (they're vendored and excluded from lint).

### Clean and minimal by default

- Start with a single centered column (`mx-auto max-w-2xl`). No sidebars, split panels, or tab-heavy layouts unless asked. (The control panel beside the subject is the one standard exception.)
- Build only what was asked for. No extra dashboards, charts, stats, or views.
- Fewer elements is better. Every element must justify its existence. Plain badges (`variant="outline"` / `"secondary"`) over colorful ones. No decorative icons.
- Minimal interface copy. Cut captions that restate labels and hints nobody needed.

### Control panels

- Anything with tunable parameters (speed, color, size, count) gets a control panel, not scattered inputs.
- Use `components/control-panel`: define a schema with `defineControls` in `data.ts`, call `useControls(<slug>, SCHEMA)`, render `<ControlsLayout panel={<ControlPanel controls={controls} />}>`. You get typed values, persistence, Reset and **Randomize** for free. Supported control types: `slider`, `toggle`, `select` (add new types to the library, not to the prototype).
- Every control panel has Randomize next to Reset. Mark a control `randomize: false` if randomizing it makes no sense.
- `ControlsLayout` puts the panel beside the subject from `lg:` up and in a bottom sheet below that, so it never covers what it controls. Don't build your own panel layout.
- Exception: a tabbed, app-style prototype may host the same `ControlPanel` in a **Settings** tab instead of `ControlsLayout`, when the owner asks for it (Meal Planner does). Keep Randomize and Reset, and put other app-wide settings (such as the theme) in that tab as their own sections.

### Mobile first

- Everything must work at ~375px wide. Test it.
- Tap targets at least 44×44px: use `h-11` / `size-11` below `sm:` and the compact size from `sm:` up (e.g. `className="size-11 sm:size-8"`). A coarse-pointer CSS rule enforces a 44px minimum on shared buttons as a safety net; don't rely on it.
- Icon-only buttons on mobile with an `aria-label`; text labels from `sm:` up (`<span className="hidden sm:inline">Label</span>`).
- No hover-only interactions. Every hover state needs a visible touch equivalent (`active:` / `aria-pressed` / always-visible control).
- Code blocks wrap (global CSS does this for `pre`/`code`); never introduce horizontal scrolling.
- Modals and lightboxes need visible prev/next buttons or swipe on mobile, not just keyboard shortcuts.
- Fixed bottom UI respects `env(safe-area-inset-bottom)`.

### Light and dark mode

- Design dark-first (dark is the default theme); light mode must also work, via tokens.
- Never hardcode a `dark` class on a page or element. The theme is global (`next-themes`, class on `<html>`).
- Use `useTheme()` / `resolvedTheme` only when behavior, not just color, must change by theme (e.g. canvas or WebGL colors). Otherwise tokens handle it. For canvas, read token values with `getComputedStyle(document.documentElement).getPropertyValue("--foreground")` and re-read when `resolvedTheme` changes.

### Motion

- Rows or sections the user adds or removes animate their height open and closed. Nothing pops in and makes the page jump. Use `<AnimatePresence initial={false}>` + `<motion.div {...collapse}>` from `lib/motion.ts`, with padding on an inner element so height can reach 0.
- Smooth deceleration curves only (`EASE_OUT` in `lib/motion.ts`). No springs with overshoot, no bounce.
- Respect `prefers-reduced-motion`. `MotionConfig reducedMotion="user"` covers `motion` animations; for your own loops (`requestAnimationFrame`, canvas) check `useReducedMotion()` and pause or simplify.
- Verify animations actually run: check computed styles or sample the animated value mid-transition in the browser. Animation utility classes can silently do nothing if their CSS isn't imported.

### AI-backed prototypes

- Call models server-side from `app/api/<slug>/…/route.ts`; never expose keys to the client. Keys come from env vars; document each new one in README.md and in [Environment variables](#environment-variables).
- If a model generates UI or layout, put explicit layout constraints in the system prompt (max columns, no wide tables, mobile width). Defensive CSS is a backup, not the fix.
- Parse JSON from model output defensively: extract the first `{…}` block, `try`/`catch` the parse, validate the shape.
- Always wrap API routes in `try`/`catch` and return proper status codes (400 bad input, 401/403, 502 upstream model failure, 500 otherwise) with a JSON `{ error }` body.

### Native-app readiness

Some prototypes may become native apps (iOS), so the data behind their pages must also be reachable as JSON.

- **Meal Planner recipes:** every recipe page (`/prototypes/meal-planner/recipe/<id>`) has a JSON twin at `GET /api/meal-planner/recipe/<id>` with the same query (`g`, `s`). Both are built from `loadRecipe` in `recipe-details.ts`. When you add a recipe field, section or a new recipe-style page, add it to `recipeJson` (or a new route under `app/api/meal-planner/`) **in the same change**, and document the shape in its `HOW_IT_WORKS.md`. Never compute recipe data only inside a React component.
- **Meal Planner data architecture (keep it cheap to run at any price, including a one-time purchase):**
  - Food and dish data ship with the app (`catalog.json`, `recipes.json`, from public-domain USDA data). Never move search or planning to a server.
  - Barcodes go from the device straight to Open Food Facts (`barcode.ts`, `products.ts`): free, no key, no server route. Scanned products are saved on the device and read from there first. Credit Open Food Facts (ODbL) wherever its data shows.
  - The log, Ingredients I have, the shopping list and scanned products live on the device (`usePersistentState`; in an iOS app, SwiftData/Core Data with CloudKit sync, which costs the developer nothing). Log entries for foods outside the bundled data carry their own nutrition snapshot, so they never depend on a lookup.
  - Only AI features (photo scans, recipe steps) have a per-use cost, and they run on the user's own AI account.
  - In an iOS app the scanner maps to VisionKit's `DataScannerViewController` (or AVFoundation), and `fromOpenFoodFacts` is the normalization to port.
- In general, a page that shows server-side data reads it through one plain function, and a JSON route under `app/api/<slug>/` calls the same function. Keep links stable and ID-based so they can later work as universal links.

### Storage

- Never touch `localStorage` directly. Use `lib/storage.ts` (`readStorage` / `writeStorage`, all wrapped in try/catch) or `usePersistentState(<slug>, name, initial, sanitize)`.
- Load on mount, never during server render (`usePersistentState` does this).
- Namespace keys per prototype by passing the slug (keys become `pp:<slug>:<name>`).
- Sanitize stored data on load; old shapes must not crash the prototype.

### Thumbnails

- New prototype or any visual change: regenerate that prototype's thumbnails in the same commit.
- Global style change: regenerate all (`npm run thumbnails`).
- Open and check the captured images before committing. A stale or broken thumbnail is worse than none (missing thumbnails show a "No preview yet" tile).
- The capture script hides anything marked `data-playground-chrome`. Mark floating UI that shouldn't appear in thumbnails the same way.
- Never use live iframes or embeds in the gallery.

## Workflow rules

- Work on a branch, push, and open a pull request against `main` when done. The PR triggers a build check and a Vercel preview deployment.
- End every task by posting the preview link (`<preview-url>/prototypes/<slug>`) so the owner can open the prototype straight from their phone. Previews are behind the same password gate.
- Before finishing, run `npm run check` (lint, type-check, production build). Don't open a PR with failures.
- When something goes wrong and gets fixed, add the lesson to [Lessons learned](#lessons-learned) below so it doesn't happen again. This file should grow over time.

## Suggested libraries

Add these only when a prototype needs them. Install new dependencies at the repo root (`npm install <pkg>`), and list them in the prototype's `HOW_IT_WORKS.md`.

| Need | Suggestions |
|---|---|
| 3D / WebGL | three.js, React Three Fiber |
| Physics | Rapier, Matter.js |
| Charts | Recharts (installed), or plain SVG for sparklines |
| Maps | MapLibre GL |
| Text layout / typography effects | `@chenglou/pretext` |
| Audio / synths | Web Audio API, Tone.js |
| AI | Anthropic SDK (or the provider's SDK), server-side only |
| Generated UI from JSON | json-render or similar |
| Animation | `motion` (installed) |
| Browser automation | Playwright (installed: thumbnails, visual checks, demo videos) |
| Native app wrapper | Capacitor, if a prototype graduates to the App Store |

## Lessons learned

Add an entry whenever a mistake gets fixed: what happened, and the rule that prevents it.

- **Next.js 16 renamed `middleware.ts` to `proxy.ts`** (exported function `proxy`). Read `node_modules/next/dist/docs/` before using a Next API from memory.
- **`cacheComponents` is intentionally off** in `next.config.ts`. With it on, `dynamicParams = false` is unsupported, an empty `generateStaticParams` fails the build, and unknown `/p/<slug>` paths would render at request time instead of hard-404ing.
- **Open Graph video URLs are not resolved against `metadataBase`** (images are). Wrap them in `absoluteUrl()` from `lib/site.ts`.
- **Prototype metadata, thumbnails and share assets are read at build time.** After capturing OG assets or thumbnails, rebuild before checking the rendered HTML.
- **Don't use `next/image` optimization for thumbnails.** `/_next/image` is outside the password gate; the gallery uses `unoptimized` so thumbnails stay private.
- **shadcn's `Button` defaults are 32px tall**, below the 44px tap target. Size touch targets explicitly.
- **Visitors can't pay with an AI subscription on a hosted site.** Anthropic and Google forbid third-party use of Claude.ai / Gemini consumer logins, xAI's SuperGrok sign-in is limited to named partner apps, OpenAI's "Sign in with ChatGPT" plan usage covers open-source and locally run apps (hosted apps need OpenAI's approval and a `127.0.0.1` redirect), and Cursor has no billing hand-off. When the owner shouldn't pay for visitors' AI usage, use OpenRouter OAuth PKCE or pasted provider API keys, and spend free allowances first (Gemini free tier, OpenRouter `:free` models; OpenRouter's `GET /api/v1/key` reports free requests left). Keep visitors' keys server-side in an encrypted httpOnly cookie, never in `localStorage` (see `app/api/meal-planner/ai-account.ts`).
- **The Anthropic SDK sends the key as `Authorization: Bearer`**, not `x-api-key`. A mock server for local tests must accept both.
- **iPhone photos and Gemini JSON mode both showed up as "Couldn't read the photos."** `accept="image/*"` lets current iOS hand the page a HEIC file, and `String.fromCharCode(...bytes)` on that photo can blow the stack. Restrict the input to JPEG, PNG and WebP so iOS transcodes, and base64-encode in small chunks. On the Gemini Developer API the schema field is `responseJsonSchema` (there is no `responseSchema`). Keep `responseMimeType: "application/json"` even when the schema is rejected, use `thinkingLevel: "LOW"` (`MINIMAL` is rejected by Gemini 3.8 Flash), and do not set `maxOutputTokens` (it includes thinking tokens). When a model returns high demand, 503, 404, or a used-up free limit, try the next free vision model (`gemini-3.6-flash`, then `gemini-3.5-flash-lite`). Show the provider's own error text instead of the generic photo line, and match food names when the answer is not the JSON list.
- **A fridge photo with ~40 items showed "9 ingredients".** The scan counted only items that mapped to the planner's curated foods and dropped the rest of what the model named. Keep every item the model returns (with `foodId: null` when unmatched), show them all, and tell the model to be thorough, since vision models list only the obvious items unless asked.
- **A browser test read a saved setting as lost after reload.** `usePersistentState` renders the default first and loads storage in an effect, so the server-rendered control is visible before the saved value applies. Wait briefly (or for the expected state) after a reload before asserting persisted values. A single-select `ToggleGroup` renders `role="radiogroup"` with `radio` items, not `group`.
- **Web pages can't write to Apple Reminders.** Copy the list (one item per line) and open `shortcuts://run-shortcut?name=<name>&input=clipboard`, with one-time steps for a shortcut that runs Get Clipboard → Split Text → Repeat with Each → Add New Reminder. Pasting multi-line text into a new reminder also makes one reminder per line, which needs no setup.
- **A hand-written recipe list made suggestions repeat and left "only what I have" with almost nothing to suggest** (23 recipes in the meal planner). When a prototype suggests real-world items, build from a large free dataset (for meals: USDA FNDDS, public domain, about 1,900 usable dishes with gram-level ingredients) using a committed build script. Normalize the dataset's ingredients to the names users type, and treat kitchen basics as always on hand, so the user's own list is the limit.
- **A card-wide link made Playwright's `click()` on text inside the card time out** ("subtree intercepts pointer events"). That's the stretched-link pattern working: the title's `<a>` has an `after:absolute after:inset-0` overlay, and buttons inside the card are lifted above it with `relative z-10`. In tests, tap the card body with `page.mouse.click(x, y)`, and check that every inner button still works.
- **Shared links to private prototypes still hit the password gate.** To carry generated content (AI-written steps) to the person you share with, put it in the URL `#fragment` (compressed, base64url). The fragment never reaches the server or the gate's logs, and the page decodes it on load.
- **Swiping a card did nothing when the press started on its link.** Browsers start a native link drag on `<a>`, which sends `pointercancel` and kills a `motion` `drag`. Give links inside draggable cards `draggable={false}`, swallow the click that follows a drag (`onClickCapture` + `preventDefault`), and don't combine `dragConstraints`/`dragElastic` with your own `animate()` fling (they fight). Test swipes with `page.mouse.down/move/up` starting on the link.
- **Camera features can be tested without a camera.** Launch Chromium with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-video-capture=<file>.y4m` and grant the `camera` permission on the context. A y4m file is just a header plus raw YUV frames, so a barcode test video can be generated in a few lines of Python. Leave out the file flag to get Chrome's moving test pattern (no barcode) when a test types the code instead, or the camera may finish the scan first.
- **Thumbnails came out without a new button.** A `next-server` left over from an earlier session still answered on the capture port and served an old build. Before `npm run thumbnails`/`og`, check `ps aux | grep next-server` and stop strays, then confirm the new UI is in the images.

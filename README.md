# Prototype Playground

A personal playground: one Next.js app holding many small, self-contained prototypes. New prototypes are created by coding agents, which follow the rules in [AGENTS.md](./AGENTS.md) (also loaded via [CLAUDE.md](./CLAUDE.md)).

Stack: Next.js 16 (App Router) + TypeScript, Tailwind CSS 4, shadcn/ui (every component installed), `next-themes` (dark by default), `motion`, Playwright for thumbnails.

## Getting started

```bash
npm install
npx playwright install chromium   # only needed for thumbnails / OG capture
npm run dev                        # http://localhost:3000, no password in dev
```

Cursor cloud agents run the same setup from [`.cursor/environment.json`](./.cursor/environment.json). In the Cloud Agents "Set up Environment" dialog, point the environment at that file.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `SITE_PASSWORD` | **Yes** in production and preview deployments | Password for the site-wide gate. Without it, nobody can sign in. |
| `NEXT_PUBLIC_SITE_URL` | No | Absolute origin used in Open Graph tags. Defaults to Vercel's `VERCEL_PROJECT_PRODUCTION_URL`, then `http://localhost:3000`. |
| `ANTHROPIC_BASE_URL`, `OPENROUTER_BASE_URL`, `GEMINI_BASE_URL`, `OPENAI_BASE_URL`, `XAI_BASE_URL` | No | Local testing only: point the Meal Planner's AI calls at a mock server. Visitors connect their own AI accounts; the site has no AI key of its own. |

See `.env.example`. Local development needs none of them.

## Scripts

| Command | |
|---|---|
| `npm run dev` / `build` / `start` | Usual Next.js commands (`build` regenerates the public registry first) |
| `npm run lint`, `npm run typecheck` | ESLint, TypeScript |
| `npm run check` | lint + typecheck + production build |
| `npm run thumbnails` | Light/dark thumbnails for all prototypes. Pass slugs for one or several, `--missing` for only missing ones, `--skip-build` to reuse `.next`. |
| `npm run og -- <slug>` | Open Graph image + video for a public prototype |

## How it works

- **Gallery** (`/`): every prototype in `app/prototypes/<slug>/`, newest first, with search, tag filters, a "Show hidden" toggle and static light/dark thumbnails swapped by CSS.
- **Privacy**: in production `proxy.ts` puts the whole site behind `SITE_PASSWORD` (`/login` → `POST /api/auth` → httpOnly cookie). Prototypes are private by default; `"public": true` in `metadata.json` serves one at `/p/<slug>` with OG image and video. Unknown or private slugs on `/p/` return 404.
- **Example**: `app/prototypes/orbits/` follows every rule and is the template to copy.

## Deploying on Vercel

1. Import this repository in Vercel (framework preset: Next.js; `vercel.json` sets the install and build commands).
2. In Project → Settings → Environment Variables, add `SITE_PASSWORD` for **Production and Preview**.
3. Every pull request then gets a preview deployment, behind the same password.
4. Optional: Vercel's own Deployment Protection (Vercel Authentication) is on for previews by default. Turn it off under Settings → Deployment Protection if you only want the site password, e.g. to open previews from your phone without a Vercel login.

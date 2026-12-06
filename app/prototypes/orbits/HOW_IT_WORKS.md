# Orbits — How It Works

## What It Does

Bodies circle a center on concentric rings. You add and remove rings, set how many bodies each carries, and tune speed, size, trails, spacing and direction from a control panel.

## Architecture

```
            localStorage (pp:orbits:controls, pp:orbits:rings)
                 │  load on mount          ▲ save on change
                 ▼                         │
 ┌──────────────────────── OrbitsPlayground ────────────────────────┐
 │  useControls(SLUG, CONTROLS) ──► values ─┐                        │
 │  usePersistentState("rings") ──► rings ──┼──► OrbitScene (SVG)    │
 │                                          │      └ rAF loop rotates │
 │  ControlPanel ◄── set / reset / randomize│        one <g> per ring │
 │  RingList ──► addRing / removeRing / setBodies (rings.ts)         │
 └──────────────────────────────────────────────────────────────────┘
```

## Frontend

- **State**: control values come from the shared `useControls` hook (schema in `data.ts`); rings are an array of `{ id, bodies }` in `usePersistentState`. Both persist to namespaced localStorage and load after mount.
- **Rendering**: React renders every body and its trail ghosts once per change. A `requestAnimationFrame` loop only writes one `rotate()` transform per ring, and keeps each ring's angle in a ref so speed changes never jump.
- **Motion**: ring rows open and close their height with `collapse` from `lib/motion.ts`; rings fade in and out of the scene; the viewBox animates to fit the outer ring. All use the shared ease-out curve. With `prefers-reduced-motion`, orbiting stops and motion's `MotionConfig reducedMotion="user"` skips the transitions.
- **Theme**: all colors are token classes (`fill-foreground`, `stroke-border`, `fill-muted-foreground`), so light and dark need no theme logic.
- **Responsive**: single centered column. Control panel sits beside the scene from `lg:` up and moves to a bottom sheet below that. Row buttons are 44px on mobile and icon-only.
- **Shortcuts**: none.

## API

None. Runs fully client-side.

## AI Usage

None.

## Key Dependencies

- `motion` — `AnimatePresence` for row height and ring fade, animated SVG `viewBox`
- `lucide-react` — Minus, Plus, X, SlidersHorizontal, Shuffle, RotateCcw icons
- `components/control-panel` — schema-driven panel, persistence, Reset, Randomize
- shadcn/ui — `Button`, `Slider`, `Switch`, `NativeSelect`, `Drawer`

## Component Tree

```
OrbitsPage (page.tsx, server)
└── OrbitsPlayground
    └── ControlsLayout
        ├── OrbitScene
        ├── RingList
        │   └── RingRow ×n
        └── ControlPanel (aside on desktop, Drawer on mobile)
```

## Error Handling

- localStorage reads and writes are wrapped in try/catch (`lib/storage.ts`); failures fall back to in-memory state.
- Stored values are sanitized on load: `sanitizeValues` clamps controls to the schema, `sanitizeRings` drops malformed rings and clamps body counts.
- Ring operations enforce limits (1–6 rings, 1–12 bodies); buttons disable at the limits.

## File Structure

```
app/prototypes/orbits/
├── page.tsx               thin server entry
├── metadata.json
├── HOW_IT_WORKS.md
├── types.ts               Ring, OrbitSettings, Direction
├── data.ts                slug, limits, default rings, control schema
├── orbit-math.ts          pure geometry: radius, velocity, trails, viewBox
├── rings.ts               pure ring list operations + sanitize
├── orbits-playground.tsx  wires state to layout
├── orbit-scene.tsx        SVG scene + animation loop
├── ring-list.tsx          animated list + Add ring
└── ring-row.tsx           one ring's controls
```

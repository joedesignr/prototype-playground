import { defineControls } from "@/components/control-panel";
import type { Ring } from "./types";

/** localStorage namespace; matches the folder name. */
export const SLUG = "orbits";

export const MAX_RINGS = 6;
export const MIN_BODIES = 1;
export const MAX_BODIES = 12;

/** SVG units. The scene's viewBox is centered on 0,0. */
export const INNER_RADIUS = 30;
export const MIN_VIEW_RADIUS = 80;

export const DEFAULT_RINGS: Ring[] = [
  { id: "ring-1", bodies: 1 },
  { id: "ring-2", bodies: 3 },
  { id: "ring-3", bodies: 5 },
];

export const CONTROLS = defineControls({
  speed: { type: "slider", label: "Speed", min: 0.1, max: 3, step: 0.1, default: 1, unit: "×" },
  size: { type: "slider", label: "Body size", min: 2, max: 12, step: 1, default: 5 },
  trail: { type: "slider", label: "Trail", min: 0, max: 8, step: 1, default: 4 },
  spacing: { type: "slider", label: "Ring spacing", min: 18, max: 34, step: 1, default: 28 },
  direction: {
    type: "select",
    label: "Direction",
    options: [
      { value: "alternate", label: "Alternate" },
      { value: "clockwise", label: "Clockwise" },
      { value: "counter", label: "Counterclockwise" },
    ],
    default: "alternate",
  },
  showPaths: { type: "toggle", label: "Show paths", default: true },
});

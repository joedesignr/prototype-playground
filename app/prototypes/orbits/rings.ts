import { DEFAULT_RINGS, MAX_BODIES, MAX_RINGS, MIN_BODIES } from "./data";
import type { Ring } from "./types";

function clampBodies(count: number) {
  return Math.min(MAX_BODIES, Math.max(MIN_BODIES, Math.round(count)));
}

export function addRing(rings: Ring[], id: string): Ring[] {
  if (rings.length >= MAX_RINGS) return rings;
  const bodies = clampBodies((rings.at(-1)?.bodies ?? 0) + 2);
  return [...rings, { id, bodies }];
}

export function removeRing(rings: Ring[], id: string): Ring[] {
  return rings.length <= 1 ? rings : rings.filter((ring) => ring.id !== id);
}

export function setBodies(rings: Ring[], id: string, count: number): Ring[] {
  return rings.map((ring) => (ring.id === id ? { ...ring, bodies: clampBodies(count) } : ring));
}

/** Accepts stored rings only if they still have the expected shape. */
export function sanitizeRings(stored: unknown): Ring[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  const rings = stored
    .filter(
      (r): r is Ring =>
        !!r && typeof r === "object" && typeof r.id === "string" && typeof r.bodies === "number",
    )
    .slice(0, MAX_RINGS)
    .map((r) => ({ id: r.id, bodies: clampBodies(r.bodies) }));
  return rings.length > 0 ? rings : DEFAULT_RINGS;
}

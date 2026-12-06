import { INNER_RADIUS, MIN_VIEW_RADIUS } from "./data";
import type { Direction } from "./types";

export type Point = { x: number; y: number };

export function ringRadius(index: number, spacing: number): number {
  return INNER_RADIUS + index * spacing;
}

/** Half-size of the square viewBox that fits the outermost ring plus a margin. */
export function viewRadius(ringCount: number, spacing: number, size: number): number {
  return Math.max(MIN_VIEW_RADIUS, ringRadius(Math.max(0, ringCount - 1), spacing) + size + 16);
}

/** +1 is clockwise in SVG (y points down). */
export function directionSign(index: number, direction: Direction): 1 | -1 {
  if (direction === "clockwise") return 1;
  if (direction === "counter") return -1;
  return index % 2 === 0 ? 1 : -1;
}

/** Radians per second. Outer rings move slower, loosely like real orbits. */
export function angularVelocity(index: number, speed: number, direction: Direction): number {
  return (directionSign(index, direction) * speed * 1.2) / Math.sqrt(index + 1);
}

export function bodyAngles(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2);
}

export function polar(radius: number, angle: number): Point {
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

export type Ghost = { angle: number; opacity: number };

/** Fading copies trailing behind each body, opposite to its direction of travel. */
export function trailGhosts(trail: number, size: number, radius: number, sign: 1 | -1): Ghost[] {
  const gap = (size * 1.4) / radius;
  return Array.from({ length: trail }, (_, i) => ({
    angle: -sign * gap * (i + 1),
    opacity: 0.45 * (1 - (i + 1) / (trail + 1)),
  }));
}

export function wrapAngle(angle: number): number {
  const full = Math.PI * 2;
  return ((angle % full) + full) % full;
}

import type { PitchCalibration } from "./types";

const EARTH_RADIUS_M = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;

/** Regulation FIFA goal is 7.32m wide × 2.44m high. */
export function goalDimensions(goalScalePct: number) {
  const factor = Math.max(0.5, Math.min(1.1, goalScalePct / 100));
  return {
    widthM: Number((7.32 * factor).toFixed(2)),
    heightM: Number((2.44 * factor).toFixed(2)),
  };
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG_TO_RAD) * Math.cos(lat2 * DEG_TO_RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Projects a GPS coordinate onto normalized pitch coordinates (x: 0..1 length, y: 0..1 width)
 * using the calibrated corner origin (own goal left corner) and heading toward opponent goal.
 */
export function projectLatLngToPitch(
  lat: number,
  lng: number,
  calibration: PitchCalibration,
  pitchLength: number,
  pitchWidth: number,
): { x: number; y: number } {
  const dNorth = (lat - calibration.originLat) * DEG_TO_RAD * EARTH_RADIUS_M;
  const dEast =
    (lng - calibration.originLng) *
    DEG_TO_RAD *
    EARTH_RADIUS_M *
    Math.cos(calibration.originLat * DEG_TO_RAD);

  const theta = calibration.bearingDeg * DEG_TO_RAD;
  // Unit vector along pitch length (own goal -> opponent goal)
  const alongX = dNorth * Math.cos(theta) + dEast * Math.sin(theta);
  // Unit vector across pitch width (left touchline -> right touchline, 90 deg clockwise)
  const acrossY = -dNorth * Math.sin(theta) + dEast * Math.cos(theta);

  return {
    x: clamp01(alongX / pitchLength),
    y: clamp01(acrossY / pitchWidth),
  };
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Auto-aligns an uncalibrated lat/lng GPS track onto the horizontal 8v8 pitch by finding its
 * principal spread axis via 2D covariance eigenvectors, then fitting within [0.04, 0.96].
 */
export function fitGpsTrackToPitch(
  coords: { lat: number; lng: number }[],
  pitchLength: number,
  pitchWidth: number,
): { x: number; y: number }[] {
  if (coords.length === 0) return [];
  const meanLat = coords.reduce((s, c) => s + c.lat, 0) / coords.length;
  const meanLng = coords.reduce((s, c) => s + c.lng, 0) / coords.length;
  const cosLat = Math.cos(meanLat * DEG_TO_RAD);

  const meters = coords.map((c) => ({
    e: (c.lng - meanLng) * DEG_TO_RAD * EARTH_RADIUS_M * cosLat,
    n: (c.lat - meanLat) * DEG_TO_RAD * EARTH_RADIUS_M,
  }));

  let sEE = 0;
  let sNN = 0;
  let sEN = 0;
  for (const p of meters) {
    sEE += p.e * p.e;
    sNN += p.n * p.n;
    sEN += p.e * p.n;
  }

  // Principal axis angle in the east-north plane
  const angle = 0.5 * Math.atan2(2 * sEN, sEE - sNN);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  const rotated = meters.map((p) => ({
    u: p.e * cosA + p.n * sinA,
    v: -p.e * sinA + p.n * cosA,
  }));

  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of rotated) {
    if (p.u < minU) minU = p.u;
    if (p.u > maxU) maxU = p.u;
    if (p.v < minV) minV = p.v;
    if (p.v > maxV) maxV = p.v;
  }

  const spanU = Math.max(maxU - minU, 1);
  const spanV = Math.max(maxV - minV, 1);
  // Use whichever is wider relative to the actual pitch bounds so players don't get stretched across an empty half.
  const denomX = Math.max(spanU, pitchLength * 0.72);
  const denomY = Math.max(spanV, pitchWidth * 0.72);
  const midU = (minU + maxU) / 2;
  const midV = (minV + maxV) / 2;

  return rotated.map((p) => ({
    x: clamp01(0.5 + (p.u - midU) / (denomX * 1.08)),
    y: clamp01(0.5 + (p.v - midV) / (denomY * 1.08)),
  }));
}

export function pointDistanceMeters(
  a: { x: number; y: number },
  b: { x: number; y: number },
  pitchLength: number,
  pitchWidth: number,
): number {
  const dx = (b.x - a.x) * pitchLength;
  const dy = (b.y - a.y) * pitchWidth;
  return Math.hypot(dx, dy);
}

/** Formats seconds as MM:SS. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

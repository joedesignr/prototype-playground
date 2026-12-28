import { clamp01, pointDistanceMeters } from "./pitch-math";
import type { MatchEvent, MatchSession, Position, TelemetryPoint } from "./types";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type MatchBlueprint = {
  id: string;
  seed: number;
  date: string;
  opponent: string;
  score: string;
  position: Position;
  deviceLabel: string;
  halfMinutes: number;
  preMatchRecovery: number;
  preMatchHrv: number;
  /** Positive biases right flank (y > 0.5), negative biases left. */
  flankBias: number;
  /** Fraction of 1st-half sprint intensity retained in 2nd half (e.g. 0.68 = heavy fade). */
  secondHalfRetention: number;
  /** Base HR offset to reflect readiness / strain. */
  hrBaseOffset: number;
  /** How often the player occupies central Zone 14 (0..1). */
  zone14Affinity: number;
  events: Omit<MatchEvent, "id">[];
};

function generatePoints(spec: MatchBlueprint): TelemetryPoint[] {
  const rand = mulberry32(spec.seed);
  const totalSec = spec.halfMinutes * 2 * 60;
  const stepSec = 6;
  const halfSec = spec.halfMinutes * 60;
  const pitchLength = 68;
  const pitchWidth = 52;

  const points: TelemetryPoint[] = [];
  let x = 0.45;
  let y = 0.5 + spec.flankBias * 0.25;
  let hr = 118 + spec.hrBaseOffset;
  let prevSpeed = 1.5;

  // Periodic burst state for realistic 8v8 transitions on a 68m horizontal half-pitch.
  let burstRemaining = 0;
  let burstTargetX = 0.5;
  let burstTargetY = 0.5;

  for (let t = 0; t < totalSec; t += stepSec) {
    const isSecondHalf = t >= halfSec;
    const halfProgress = isSecondHalf ? (t - halfSec) / halfSec : t / halfSec;
    const fatigueFactor = isSecondHalf
      ? 1 - (1 - spec.secondHalfRetention) * (0.45 + 0.55 * halfProgress)
      : 1 - 0.06 * halfProgress;

    // Brief halftime standing recovery around halfSec
    const nearHalftime = Math.abs(t - halfSec) <= 18;
    if (nearHalftime) {
      hr = Math.max(106, hr - 9);
      points.push({
        t,
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
        hr: Math.round(hr),
        speed: 0.4,
        accel: 0,
        rr: Math.round(60_000 / hr),
      });
      prevSpeed = 0.4;
      continue;
    }

    if (burstRemaining <= 0 && rand() < 0.14 * fatigueFactor) {
      burstRemaining = 2 + Math.floor(rand() * 2);
      const attacking = rand() < 0.56;
      burstTargetX = attacking
        ? clamp01(0.68 + rand() * 0.24)
        : clamp01(0.14 + rand() * 0.26);
      const useZone14 = rand() < spec.zone14Affinity;
      burstTargetY = useZone14
        ? clamp01(0.38 + rand() * 0.24)
        : clamp01(0.5 + spec.flankBias * 0.34 + (rand() - 0.5) * 0.44);
    }

    const possessionWave = Math.sin(t / 46 + spec.seed) * 0.24 + Math.cos(t / 19) * 0.08;
    const homeX = spec.position === "defender" ? 0.34 : spec.position === "forward" ? 0.66 : 0.51;
    const targetX =
      burstRemaining > 0
        ? burstTargetX
        : clamp01(homeX + possessionWave + (rand() - 0.5) * 0.18 - (isSecondHalf ? (1 - spec.secondHalfRetention) * 0.08 : 0));

    const targetY =
      burstRemaining > 0
        ? burstTargetY
        : clamp01(0.5 + spec.flankBias * 0.24 + Math.sin(t / 29) * 0.22 + (rand() - 0.5) * 0.34);

    const maxStepM = (burstRemaining > 0 ? 37 * fatigueFactor : 16.5 * fatigueFactor);
    const dxM = (targetX - x) * pitchLength;
    const dyM = (targetY - y) * pitchWidth;
    const rawDist = Math.hypot(dxM, dyM);
    const scale = rawDist > maxStepM && rawDist > 0 ? maxStepM / rawDist : 1;

    const nextX = clamp01(x + (dxM * scale) / pitchLength);
    const nextY = clamp01(y + (dyM * scale) / pitchWidth);
    const actualDist = pointDistanceMeters({ x, y }, { x: nextX, y: nextY }, pitchLength, pitchWidth);
    const speed = Math.min(8.4, actualDist / stepSec);
    const accel = (speed - prevSpeed) / stepSec;

    // Cardiac drift in 2nd half + realistic HR inertia behind running speed
    const driftBpm = isSecondHalf ? (1 - spec.secondHalfRetention) * 24 * halfProgress : 0;
    const targetHr = Math.min(
      192,
      Math.max(122, 138 + spec.hrBaseOffset + speed * 8.4 + driftBpm + (rand() - 0.5) * 6),
    );
    const recoveryAlpha = targetHr < hr ? 0.16 * (spec.preMatchRecovery / 70) : 0.34;
    hr = hr + (targetHr - hr) * Math.min(0.45, Math.max(0.08, recoveryAlpha));

    points.push({
      t,
      x: Number(nextX.toFixed(4)),
      y: Number(nextY.toFixed(4)),
      hr: Math.round(hr),
      speed: Number(speed.toFixed(2)),
      accel: Number(accel.toFixed(2)),
      rr: Math.round(60_000 / hr + (rand() - 0.5) * 14),
    });

    x = nextX;
    y = nextY;
    prevSpeed = speed;
    if (burstRemaining > 0) burstRemaining -= 1;
  }

  return points;
}

const BLUEPRINTS: MatchBlueprint[] = [
  {
    id: "sample-red-barn",
    seed: 8081,
    date: "2026-12-20",
    opponent: "Red Barn FC",
    score: "W 4–3",
    position: "midfielder",
    deviceLabel: "WHOOP Bicep + Apple Watch GPX",
    halfMinutes: 30,
    preMatchRecovery: 74,
    preMatchHrv: 68,
    flankBias: 0.62,
    secondHalfRetention: 0.68,
    hrBaseOffset: 2,
    zone14Affinity: 0.22,
    events: [
      { t: 410, x: 0.78, y: 0.68, kind: "key_pass" },
      { t: 740, x: 0.83, y: 0.58, kind: "goal" },
      { t: 1090, x: 0.71, y: 0.79, kind: "shot_off" },
      { t: 1480, x: 0.34, y: 0.62, kind: "tackle" },
      { t: 2180, x: 0.69, y: 0.76, kind: "shot_on" },
      { t: 2560, x: 0.38, y: 0.55, kind: "turnover" },
      { t: 2940, x: 0.31, y: 0.64, kind: "turnover" },
      { t: 3290, x: 0.74, y: 0.82, kind: "shot_off" },
    ],
  },
  {
    id: "sample-sunday-rovers",
    seed: 8082,
    date: "2026-12-13",
    opponent: "Sunday Rovers",
    score: "L 2–4",
    position: "midfielder",
    deviceLabel: "Polar H10 + STATSports Apex",
    halfMinutes: 30,
    preMatchRecovery: 46,
    preMatchHrv: 49,
    flankBias: 0.38,
    secondHalfRetention: 0.62,
    hrBaseOffset: 9,
    zone14Affinity: 0.18,
    events: [
      { t: 320, x: 0.64, y: 0.81, kind: "shot_off" },
      { t: 880, x: 0.79, y: 0.66, kind: "shot_on" },
      { t: 1320, x: 0.33, y: 0.48, kind: "turnover" },
      { t: 2040, x: 0.66, y: 0.78, kind: "shot_off" },
      { t: 2490, x: 0.41, y: 0.63, kind: "turnover" },
      { t: 2880, x: 0.28, y: 0.44, kind: "turnover" },
      { t: 3180, x: 0.81, y: 0.54, kind: "goal" },
    ],
  },
  {
    id: "sample-parkside",
    seed: 8083,
    date: "2026-12-06",
    opponent: "Parkside United",
    score: "D 2–2",
    position: "midfielder",
    deviceLabel: "WHOOP Bicep + Apple Watch GPX",
    halfMinutes: 30,
    preMatchRecovery: 83,
    preMatchHrv: 79,
    flankBias: 0.14,
    secondHalfRetention: 0.88,
    hrBaseOffset: -3,
    zone14Affinity: 0.44,
    events: [
      { t: 510, x: 0.74, y: 0.47, kind: "shot_on" },
      { t: 980, x: 0.77, y: 0.51, kind: "goal" },
      { t: 1390, x: 0.39, y: 0.42, kind: "tackle" },
      { t: 2150, x: 0.73, y: 0.49, kind: "key_pass" },
      { t: 2740, x: 0.34, y: 0.53, kind: "tackle" },
      { t: 3190, x: 0.75, y: 0.46, kind: "shot_on" },
    ],
  },
];

export const SAMPLE_MATCHES: MatchSession[] = BLUEPRINTS.map((spec) => ({
  id: spec.id,
  date: spec.date,
  opponent: spec.opponent,
  score: spec.score,
  position: spec.position,
  source: "sample",
  deviceLabel: spec.deviceLabel,
  halfMinutes: spec.halfMinutes,
  preMatchRecovery: spec.preMatchRecovery,
  preMatchHrv: spec.preMatchHrv,
  points: generatePoints(spec),
  events: spec.events.map((e, index) => ({ ...e, id: `${spec.id}-ev-${index}` })),
}));

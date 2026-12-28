import { goalDimensions, pointDistanceMeters } from "./pitch-math";
import type {
  EventKind,
  HrZoneStat,
  MatchAnalysis,
  MatchSession,
  PitchConfig,
  SeasonTrend,
  SplitBucket,
  SprintVector,
  StrengthFinding,
  WeaknessFinding,
} from "./types";

const HEAT_COLS = 12;
const HEAT_ROWS = 9;
/** 5.0 m/s (~18 km/h) captures explosive 10–25m bursts on a 68m horizontal half-pitch. */
const SPRINT_THRESHOLD_MS = 5.0;

function hrZoneIndex(hr: number, maxHr: number, restingHr: number): 0 | 1 | 2 | 3 | 4 {
  const reserve = Math.max(40, maxHr - restingHr);
  const pct = (hr - restingHr) / reserve;
  if (pct < 0.6) return 0;
  if (pct < 0.7) return 1;
  if (pct < 0.8) return 2;
  if (pct < 0.9) return 3;
  return 4;
}

function zoneMeta(maxHr: number, restingHr: number) {
  const r = Math.max(40, maxHr - restingHr);
  const b = (p: number) => Math.round(restingHr + r * p);
  return [
    { zone: 1 as const, label: "Z1 Recovery", rangeBpm: `<${b(0.6)}` },
    { zone: 2 as const, label: "Z2 Aerobic", rangeBpm: `${b(0.6)}–${b(0.7)}` },
    { zone: 3 as const, label: "Z3 Tempo", rangeBpm: `${b(0.7)}–${b(0.8)}` },
    { zone: 4 as const, label: "Z4 Threshold", rangeBpm: `${b(0.8)}–${b(0.9)}` },
    { zone: 5 as const, label: "Z5 Max", rangeBpm: `${b(0.9)}+` },
  ];
}

export function analyzeMatch(session: MatchSession, config: PitchConfig): MatchAnalysis {
  const pts = session.points;
  const halfSec = (session.halfMinutes || config.halfMinutes) * 60;
  const { pitchLength, pitchWidth, maxHr, restingHr, goalScale, preferredFoot } = config;
  const goal = goalDimensions(goalScale);

  const heatmap = Array.from({ length: HEAT_ROWS }, () => Array<number>(HEAT_COLS).fill(0));
  const zoneSec = [0, 0, 0, 0, 0];
  const eventCounts: Record<EventKind, number> = {
    goal: 0,
    shot_on: 0,
    shot_off: 0,
    key_pass: 0,
    tackle: 0,
    turnover: 0,
  };
  for (const ev of session.events) {
    eventCounts[ev.kind] += 1;
  }

  if (pts.length < 2) {
    return {
      durationMin: 0,
      distanceKm: 0,
      metersPerMin: 0,
      topSpeedKmh: 0,
      sprintCount: 0,
      sprintDistanceM: 0,
      accelCount: 0,
      decelCount: 0,
      avgHr: 0,
      peakHr: 0,
      strain: 0,
      hrRecovery60s: 0,
      firstHalfDistM: 0,
      secondHalfDistM: 0,
      secondHalfFadePct: 0,
      firstHalfSprints: 0,
      secondHalfSprints: 0,
      cardiacDriftPct: 0,
      flanks: { leftPct: 33, centerPct: 34, rightPct: 33 },
      thirds: { defPct: 33, midPct: 34, attPct: 33 },
      zone14AttackPct: 0,
      zone14DefPct: 0,
      halfCentroids: { first: { x: 0.5, y: 0.5 }, second: { x: 0.5, y: 0.5 } },
      heatmap,
      maxHeat: 1,
      sprintVectors: [],
      splits: [],
      hrZones: zoneMeta(maxHr, restingHr).map((m) => ({ ...m, minutes: 0, pct: 0 })),
      eventCounts,
      weaknesses: [],
      strengths: [],
      drills: [],
    };
  }

  let totalDistM = 0;
  let firstHalfDistM = 0;
  let secondHalfDistM = 0;
  let firstHalfTime = 0;
  let secondHalfTime = 0;
  let firstHalfHrWeighted = 0;
  let secondHalfHrWeighted = 0;

  let topSpeedMs = 0;
  let hrSum = 0;
  let peakHr = 0;
  let accelCount = 0;
  let decelCount = 0;

  let leftCount = 0;
  let centerCount = 0;
  let rightCount = 0;
  let defCount = 0;
  let midCount = 0;
  let attCount = 0;
  let zone14AttCount = 0;
  let zone14DefCount = 0;

  let h1X = 0;
  let h1Y = 0;
  let h1N = 0;
  let h2X = 0;
  let h2Y = 0;
  let h2N = 0;

  const sprintVectors: SprintVector[] = [];
  let sprintDistanceM = 0;
  let inSprint = false;
  let sprintStartIdx = 0;
  let sprintPeakMs = 0;
  let sprintAccDist = 0;

  const splitMap = new Map<
    number,
    { hrSum: number; hrCount: number; distM: number; sprints: number; half: 1 | 2 }
  >();

  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const isSecond = p.t >= halfSec;

    // Heatmap
    const col = Math.min(HEAT_COLS - 1, Math.max(0, Math.floor(p.x * HEAT_COLS)));
    const row = Math.min(HEAT_ROWS - 1, Math.max(0, Math.floor(p.y * HEAT_ROWS)));
    heatmap[row][col] += 1;

    // Spatial zones
    if (p.y < 0.33) leftCount += 1;
    else if (p.y > 0.67) rightCount += 1;
    else centerCount += 1;

    if (p.x < 0.33) defCount += 1;
    else if (p.x > 0.67) attCount += 1;
    else midCount += 1;

    // Zone 14: central shooting pocket ~15-26m from goal on a 68m pitch (x: 0.62..0.80 attacking, 0.20..0.38 defending)
    const inCentralLane = p.y >= 0.3 && p.y <= 0.7;
    if (inCentralLane && p.x >= 0.62 && p.x <= 0.82) zone14AttCount += 1;
    if (inCentralLane && p.x >= 0.18 && p.x <= 0.38) zone14DefCount += 1;

    if (isSecond) {
      h2X += p.x;
      h2Y += p.y;
      h2N += 1;
    } else {
      h1X += p.x;
      h1Y += p.y;
      h1N += 1;
    }

    hrSum += p.hr;
    if (p.hr > peakHr) peakHr = p.hr;
    if (p.speed > topSpeedMs) topSpeedMs = p.speed;

    const bucketMin = Math.floor(p.t / 300) * 5;
    let bucket = splitMap.get(bucketMin);
    if (!bucket) {
      bucket = { hrSum: 0, hrCount: 0, distM: 0, sprints: 0, half: isSecond ? 2 : 1 };
      splitMap.set(bucketMin, bucket);
    }
    bucket.hrSum += p.hr;
    bucket.hrCount += 1;

    if (i > 0) {
      const prev = pts[i - 1];
      const dt = Math.max(0.5, Math.min(30, p.t - prev.t));
      const d = Math.min(
        dt * 10.5,
        pointDistanceMeters(prev, p, pitchLength, pitchWidth),
      );
      totalDistM += d;
      bucket.distM += d;

      const z = hrZoneIndex(p.hr, maxHr, restingHr);
      zoneSec[z] += dt;

      if (isSecond) {
        secondHalfDistM += d;
        secondHalfTime += dt;
        secondHalfHrWeighted += p.hr * dt;
      } else {
        firstHalfDistM += d;
        firstHalfTime += dt;
        firstHalfHrWeighted += p.hr * dt;
      }

      const instSpeed = p.speed > 0 ? p.speed : d / dt;
      const prevSpeed = prev.speed > 0 ? prev.speed : 0;
      const accel = p.accel ?? (instSpeed - prevSpeed) / dt;
      if (accel >= 0.45 && instSpeed >= 4.2) accelCount += 1;
      if (accel <= -0.55 && prevSpeed >= 4.2) decelCount += 1;

      if (instSpeed >= SPRINT_THRESHOLD_MS) {
        if (!inSprint) {
          inSprint = true;
          sprintStartIdx = i - 1;
          sprintPeakMs = instSpeed;
          sprintAccDist = d;
        } else {
          sprintPeakMs = Math.max(sprintPeakMs, instSpeed);
          sprintAccDist += d;
        }
      } else if (inSprint) {
        if (sprintAccDist >= 10) {
          const start = pts[sprintStartIdx];
          const end = pts[i - 1];
          const vecHalf: 1 | 2 = start.t >= halfSec ? 2 : 1;
          sprintVectors.push({
            t: start.t,
            fromX: start.x,
            fromY: start.y,
            toX: end.x,
            toY: end.y,
            peakSpeedKmh: Number((sprintPeakMs * 3.6).toFixed(1)),
            distanceM: Math.round(sprintAccDist),
            half: vecHalf,
          });
          sprintDistanceM += sprintAccDist;
          const bStart = splitMap.get(Math.floor(start.t / 300) * 5);
          if (bStart) bStart.sprints += 1;
        }
        inSprint = false;
      }
    }
  }

  // Close trailing sprint
  if (inSprint && sprintAccDist >= 10) {
    const start = pts[sprintStartIdx];
    const end = pts[pts.length - 1];
    sprintVectors.push({
      t: start.t,
      fromX: start.x,
      fromY: start.y,
      toX: end.x,
      toY: end.y,
      peakSpeedKmh: Number((sprintPeakMs * 3.6).toFixed(1)),
      distanceM: Math.round(sprintAccDist),
      half: start.t >= halfSec ? 2 : 1,
    });
    sprintDistanceM += sprintAccDist;
  }

  const durationSec = Math.max(1, pts[pts.length - 1].t - pts[0].t);
  const durationMin = durationSec / 60;
  const distanceKm = totalDistM / 1000;
  const metersPerMin = totalDistM / Math.max(1, durationMin);
  const avgHr = Math.round(hrSum / pts.length);

  // Edwards TRIMP mapped onto a familiar 0–21 strain scale
  const trimp =
    (zoneSec[0] / 60) * 1 +
    (zoneSec[1] / 60) * 2 +
    (zoneSec[2] / 60) * 3 +
    (zoneSec[3] / 60) * 4 +
    (zoneSec[4] / 60) * 5;
  const strain = Number(Math.min(21, Math.log1p(trimp / 14) * 6.8).toFixed(1));

  // Estimate 60s HR recovery after top HR peaks when speed drops
  const hrDrops: number[] = [];
  for (let i = 0; i < pts.length; i += 1) {
    if (pts[i].hr >= avgHr + 10) {
      const targetT = pts[i].t + 60;
      const later = pts.find((q) => q.t >= targetT);
      if (later && later.speed < 2.2) {
        const drop = pts[i].hr - later.hr;
        if (drop > 2) hrDrops.push(drop);
      }
    }
  }
  const hrRecovery60s =
    hrDrops.length > 0
      ? Math.round(hrDrops.reduce((a, b) => a + b, 0) / hrDrops.length)
      : Math.max(10, Math.round((peakHr - avgHr) * 0.72));

  const firstHalfSprints = sprintVectors.filter((v) => v.half === 1).length;
  const secondHalfSprints = sprintVectors.filter((v) => v.half === 2).length;

  const h1Pace = firstHalfTime > 30 ? firstHalfDistM / (firstHalfTime / 60) : 0;
  const h2Pace = secondHalfTime > 30 ? secondHalfDistM / (secondHalfTime / 60) : h1Pace;
  const secondHalfFadePct =
    h1Pace > 0 ? Math.round(((h1Pace - h2Pace) / h1Pace) * 100) : 0;

  const h1AvgHr = firstHalfTime > 30 ? firstHalfHrWeighted / firstHalfTime : avgHr;
  const h2AvgHr = secondHalfTime > 30 ? secondHalfHrWeighted / secondHalfTime : avgHr;
  const h1Eff = h1AvgHr > 0 ? h1Pace / h1AvgHr : 0;
  const h2Eff = h2AvgHr > 0 ? h2Pace / h2AvgHr : h1Eff;
  const cardiacDriftPct = h1Eff > 0 ? Math.round(((h1Eff - h2Eff) / h1Eff) * 100) : 0;

  const totalZoneSec = Math.max(1, zoneSec.reduce((a, b) => a + b, 0));
  const hrZones: HrZoneStat[] = zoneMeta(maxHr, restingHr).map((m, idx) => ({
    ...m,
    minutes: Number((zoneSec[idx] / 60).toFixed(1)),
    pct: Math.round((zoneSec[idx] / totalZoneSec) * 100),
  }));

  const splits: SplitBucket[] = Array.from(splitMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([minuteStart, b]) => ({
      label: `${minuteStart}m`,
      minuteStart,
      avgHr: Math.round(b.hrSum / Math.max(1, b.hrCount)),
      distanceM: Math.round(b.distM),
      sprints: b.sprints,
      half: b.half,
    }));

  const n = pts.length;
  const flanks = {
    leftPct: Math.round((leftCount / n) * 100),
    centerPct: Math.round((centerCount / n) * 100),
    rightPct: Math.round((rightCount / n) * 100),
  };
  const thirds = {
    defPct: Math.round((defCount / n) * 100),
    midPct: Math.round((midCount / n) * 100),
    attPct: Math.round((attCount / n) * 100),
  };
  const zone14AttackPct = Math.round((zone14AttCount / n) * 100);
  const zone14DefPct = Math.round((zone14DefCount / n) * 100);

  let maxHeat = 1;
  for (const row of heatmap) {
    for (const v of row) {
      if (v > maxHeat) maxHeat = v;
    }
  }

  // Synthesize concrete weaknesses tailored to horizontal half-pitch 8v8 with ~90%-size goals
  const weaknesses: WeaknessFinding[] = [];
  const strengths: StrengthFinding[] = [];

  const sprintDropPct =
    firstHalfSprints >= 3
      ? Math.round(((firstHalfSprints - secondHalfSprints) / firstHalfSprints) * 100)
      : 0;

  if (secondHalfFadePct >= 14 || sprintDropPct >= 28) {
    weaknesses.push({
      id: "second-half-fade",
      title: "2nd-half sprint & work-rate fade",
      severity: secondHalfFadePct >= 20 || sprintDropPct >= 38 ? "high" : "medium",
      category: "conditioning",
      metric: `-${Math.max(secondHalfFadePct, 0)}% pace · ${firstHalfSprints}→${secondHalfSprints} sprints`,
      detail: `On a ${pitchLength}m horizontal half-pitch, box-to-box transitions never slow down. Your output fell in the 2nd half (${Math.round(firstHalfDistM)}m → ${Math.round(secondHalfDistM)}m), leaving late runners free.`,
      drill: "Repeated-sprint shuttles: 2 sets of 8 × 25m hard bursts on 20s rolling clock (mimics 8v8 transition length).",
    });
  } else if (secondHalfTime > 300) {
    strengths.push({
      id: "steady-engine",
      title: "Sustained 2nd-half engine",
      metric: `${secondHalfFadePct <= 0 ? "+" : "-"}${Math.abs(secondHalfFadePct)}% pace delta`,
      detail: "You held nearly identical work rate across both halves without late-game collapse.",
    });
  }

  const dominantSide = flanks.rightPct >= flanks.leftPct ? "right" : "left";
  const dominantPct = Math.max(flanks.rightPct, flanks.leftPct);
  const weakPct = Math.min(flanks.rightPct, flanks.leftPct);
  if (dominantPct >= 44 || weakPct <= 18) {
    const footNote =
      preferredFoot !== "both"
        ? ` Likely leaning onto your ${preferredFoot} foot.`
        : "";
    weaknesses.push({
      id: "flank-bias",
      title: `${dominantSide === "right" ? "Right" : "Left"}-channel predictability`,
      severity: dominantPct >= 50 || weakPct <= 14 ? "high" : "medium",
      category: "positioning",
      metric: `L ${flanks.leftPct}% · C ${flanks.centerPct}% · R ${flanks.rightPct}%`,
      detail: `You spent ${dominantPct}% of the match on the ${dominantSide} flank and only ${weakPct}% on the opposite channel.${footNote} On a wide ${pitchWidth}m half-pitch, defenders can shade you toward the touchline.`,
      drill: `2-touch switch drill: receive on your ${dominantSide} side, open hips on the first touch, and drive diagonal into the opposite half-space.`,
    });
  } else {
    strengths.push({
      id: "balanced-width",
      title: "Balanced horizontal width",
      metric: `L ${flanks.leftPct}% · C ${flanks.centerPct}% · R ${flanks.rightPct}%`,
      detail: "Even channel coverage keeps 8v8 defenders guessing on both sides of the pitch.",
    });
  }

  if (zone14AttackPct < 11 && config.position !== "defender") {
    weaknesses.push({
      id: "zone14-underused",
      title: `Under-using Zone 14 on ${goal.widthM}m goals`,
      severity: "medium",
      category: "finishing",
      metric: `${zone14AttackPct}% time in central pocket`,
      detail: `With ${goalScale}% regulation goals (${goal.widthM}m × ${goal.heightM}m) on a ${pitchLength}m pitch, central shots from 16–24m are high-percentage looks. Most of your attacking movement stayed wide.`,
      drill: "Zone 14 arrival reps: 12 × quick lay-off at 20m central, 1-touch set into low driven finish to either corner.",
    });
  }

  if (zone14DefPct < 9 && (config.position === "midfielder" || config.position === "defender")) {
    weaknesses.push({
      id: "zone14-exposed",
      title: "Central shooting lane left open defensively",
      severity: "high",
      category: "positioning",
      metric: `${zone14DefPct}% screening own Zone 14`,
      detail: `Because ${goal.widthM}m goals punish long-range shots on a short half-pitch, failing to screen the 16–24m central lane concedes easy top-of-the-box strikes on transition.`,
      drill: "Recovery sprint cue: on every turnover, sprint straight to your own penalty D before fanning out to the ball.",
    });
  }

  if (hrRecovery60s < 16 || cardiacDriftPct >= 18 || (session.preMatchRecovery !== undefined && session.preMatchRecovery < 55)) {
    const recNote =
      session.preMatchRecovery !== undefined && session.preMatchRecovery < 55
        ? ` Pre-match readiness was ${session.preMatchRecovery}% (HRV ${session.preMatchHrv ?? "—"} ms).`
        : "";
    weaknesses.push({
      id: "hr-recovery",
      title: "Slow HR recovery & cardiac drift",
      severity: cardiacDriftPct >= 22 || (session.preMatchRecovery ?? 100) < 50 ? "high" : "watch",
      category: "recovery",
      metric: `-${hrRecovery60s} bpm/60s · ${cardiacDriftPct}% drift`,
      detail: `Your heart rate stayed elevated between 8v8 bursts while running speed fell (Z4+Z5: ${hrZones[3].pct + hrZones[4].pct}% of match).${recNote}`,
      drill: "Aerobic base + tempo intervals: 2× weekly 30 min Zone 2 jog plus 4 × 4 min Zone 4 intervals with 2 min easy float.",
    });
  }

  const shotsTotal = eventCounts.goal + eventCounts.shot_on + eventCounts.shot_off;
  const wideShots = session.events.filter(
    (e) => (e.kind === "shot_off" || e.kind === "shot_on") && (e.y < 0.25 || e.y > 0.75),
  ).length;
  if (shotsTotal >= 3 && (eventCounts.shot_off >= 2 || wideShots >= 2)) {
    weaknesses.push({
      id: "shot-selection",
      title: "Low-angle shot selection",
      severity: "watch",
      category: "finishing",
      metric: `${eventCounts.goal}G / ${shotsTotal} shots (${wideShots} wide)`,
      detail: `Taking shots from outside the post line wastes the ${goal.widthM}m goal width. One extra cut-back or square pass opens the entire frame.`,
      drill: "Cut-inside finishing: receive wide, take one aggressive touch inside the 18m width, shoot across the keeper.",
    });
  }

  const ownHalfTurnovers = session.events.filter((e) => e.kind === "turnover" && e.x < 0.5).length;
  if (ownHalfTurnovers >= 2) {
    weaknesses.push({
      id: "own-half-turnovers",
      title: "Costly own-half turnovers",
      severity: "high",
      category: "positioning",
      metric: `${ownHalfTurnovers} turnovers in own half`,
      detail: `On a ${pitchLength}m pitch, losing possession in your own half puts the opponent 1 pass from a clear look at a ${goal.widthM}m goal.`,
      drill: "Pre-receive scan habit: check both shoulders before the ball arrives; default to a 1-touch bounce pass when pressed from behind.",
    });
  }

  if (zone14AttackPct >= 14) {
    strengths.push({
      id: "zone14-threat",
      title: "Strong Zone 14 presence",
      metric: `${zone14AttackPct}% central attacking pocket`,
      detail: `Consistently arriving in the prime 16–24m central lane to threaten the ${goal.widthM}m goal.`,
    });
  }

  if (sprintVectors.length >= 10) {
    strengths.push({
      id: "explosive-bursts",
      title: "High transition burst volume",
      metric: `${sprintVectors.length} bursts · ${(topSpeedMs * 3.6).toFixed(1)} km/h peak`,
      detail: "Strong short-distance acceleration output suited to rapid 8v8 transitions.",
    });
  }

  // Sort high -> medium -> watch
  const order = { high: 0, medium: 1, watch: 2 };
  weaknesses.sort((a, b) => order[a.severity] - order[b.severity]);

  const drills = weaknesses.slice(0, 3).map((w) => ({
    title: w.title,
    focus: w.category,
    prescription: w.drill,
  }));

  if (drills.length === 0) {
    drills.push({
      title: "Maintain 8v8 sharpness",
      focus: "conditioning",
      prescription: "6 × 20m flying starts with 40s jog recovery + 15 min Zone 14 finishing from 18–22m.",
    });
  }

  return {
    durationMin: Number(durationMin.toFixed(1)),
    distanceKm: Number(distanceKm.toFixed(2)),
    metersPerMin: Math.round(metersPerMin),
    topSpeedKmh: Number((topSpeedMs * 3.6).toFixed(1)),
    sprintCount: sprintVectors.length,
    sprintDistanceM: Math.round(sprintDistanceM),
    accelCount,
    decelCount,
    avgHr,
    peakHr,
    strain,
    hrRecovery60s,
    firstHalfDistM: Math.round(firstHalfDistM),
    secondHalfDistM: Math.round(secondHalfDistM),
    secondHalfFadePct,
    firstHalfSprints,
    secondHalfSprints,
    cardiacDriftPct,
    flanks,
    thirds,
    zone14AttackPct,
    zone14DefPct,
    halfCentroids: {
      first: {
        x: h1N > 0 ? h1X / h1N : 0.5,
        y: h1N > 0 ? h1Y / h1N : 0.5,
      },
      second: {
        x: h2N > 0 ? h2X / h2N : 0.5,
        y: h2N > 0 ? h2Y / h2N : 0.5,
      },
    },
    heatmap,
    maxHeat,
    sprintVectors,
    splits,
    hrZones,
    eventCounts,
    weaknesses,
    strengths,
    drills,
  };
}

export function analyzeSeasonTrend(
  sessions: MatchSession[],
  activeId: string,
  config: PitchConfig,
): SeasonTrend | null {
  if (sessions.length < 2) return null;
  const analyses = sessions.map((s) => ({ id: s.id, a: analyzeMatch(s, config) }));
  const current = analyses.find((x) => x.id === activeId)?.a ?? analyses[0].a;
  const others = analyses.filter((x) => x.id !== activeId).map((x) => x.a);
  if (others.length === 0) return null;

  const avg = (list: number[]) => list.reduce((s, v) => s + v, 0) / list.length;
  const avgDist = avg(others.map((o) => o.distanceKm));
  const avgFade = avg(others.map((o) => o.secondHalfFadePct));
  const avgSprints = avg(others.map((o) => o.sprintCount));
  const avgStrain = avg(others.map((o) => o.strain));

  return {
    matchCount: sessions.length,
    avgDistanceKm: Number(avgDist.toFixed(2)),
    avgFadePct: Math.round(avgFade),
    avgSprints: Math.round(avgSprints),
    avgStrain: Number(avgStrain.toFixed(1)),
    distanceDeltaKm: Number((current.distanceKm - avgDist).toFixed(2)),
    fadeDeltaPct: Math.round(current.secondHalfFadePct - avgFade),
  };
}

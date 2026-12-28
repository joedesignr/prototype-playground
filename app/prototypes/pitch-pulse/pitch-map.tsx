"use client";

import { motion, useReducedMotion } from "motion/react";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { goalDimensions } from "./pitch-math";
import type {
  MatchAnalysis,
  MatchEvent,
  PitchConfig,
  PitchLayer,
  TelemetryPoint,
} from "./types";

type PitchMapProps = {
  config: PitchConfig;
  layer: PitchLayer;
  analysis: MatchAnalysis;
  events: MatchEvent[];
  livePoints?: TelemetryPoint[];
  isRecording?: boolean;
};

/**
 * Horizontal half-pitch SVG (e.g. 68m × 52m with ~90%-regulation goals).
 * All colors come from design tokens so dark and light modes stay crisp without theme branches.
 */
export function PitchMap({
  config,
  layer,
  analysis,
  events,
  livePoints,
  isRecording = false,
}: PitchMapProps) {
  const reducedMotion = useReducedMotion();
  const L = config.pitchLength;
  const W = config.pitchWidth;
  const pad = 5;
  const goal = goalDimensions(config.goalScale);
  const goalDepth = 2.1;
  const goalTop = (W - goal.widthM) / 2;

  // Scaled 8v8 penalty area (~12m deep × ~24m wide) and 6-yard area
  const boxDepth = Math.min(13, L * 0.19);
  const boxWidth = Math.min(28, W * 0.48);
  const boxTop = (W - boxWidth) / 2;
  const sixDepth = 4.5;
  const sixWidth = goal.widthM + 6;
  const sixTop = (W - sixWidth) / 2;

  const cols = analysis.heatmap[0]?.length ?? 12;
  const rows = analysis.heatmap.length || 9;
  const cellW = L / cols;
  const cellH = W / rows;

  const showLive = Boolean(isRecording && livePoints && livePoints.length > 0);
  const trail = showLive && livePoints ? livePoints.slice(-36) : [];
  const current = trail.length > 0 ? trail[trail.length - 1] : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl border border-border bg-card p-2 sm:p-3">
        <svg
          viewBox={`${-pad} ${-pad} ${L + pad * 2} ${W + pad * 2}`}
          className="block h-auto w-full"
          role="img"
          aria-label={`Horizontal ${L} by ${W} meter 8v8 soccer pitch with ${goal.widthM} meter goals`}
        >
          <defs>
            <marker
              id="pp-arrow"
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="4.5"
              markerHeight="4.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" className="fill-foreground" />
            </marker>
          </defs>

          {/* Subtle pitch turf stripes */}
          {Array.from({ length: 8 }).map((_, i) => (
            <rect
              key={i}
              x={(i * L) / 8}
              y={0}
              width={L / 8}
              height={W}
              className={i % 2 === 0 ? "fill-muted/45" : "fill-muted/20"}
            />
          ))}

          {/* Optional ghost markings from the full-size 11v11 pitch rotated horizontally */}
          {config.showGhostLines && (
            <g className="fill-none stroke-muted-foreground/25" strokeDasharray="1.4 1.4" strokeWidth={0.35}>
              {/* 11v11 center circle arc protruding from top touchline (the full-pitch halfway line) */}
              <path d={`M ${L / 2 - 9.15} 0 A 9.15 9.15 0 0 0 ${L / 2 + 9.15} 0`} />
              {/* 11v11 penalty box resting along the bottom touchline */}
              <rect x={(L - 40.3) / 2} y={W - 16.5} width={40.3} height={16.5} />
              <rect x={(L - 18.3) / 2} y={W - 5.5} width={18.3} height={5.5} />
            </g>
          )}

          {/* Heatmap layer */}
          {!showLive && layer === "heatmap" && (
            <g>
              {analysis.heatmap.map((rowVals, r) =>
                rowVals.map((val, c) => {
                  if (val <= 0) return null;
                  const intensity = val / analysis.maxHeat;
                  return (
                    <rect
                      key={`${r}-${c}`}
                      x={c * cellW + 0.2}
                      y={r * cellH + 0.2}
                      width={cellW - 0.4}
                      height={cellH - 0.4}
                      rx={1.1}
                      className="fill-foreground"
                      opacity={0.07 + intensity * 0.56}
                    />
                  );
                }),
              )}
              {/* Zone 14 attacking shooting pocket indicator */}
              <rect
                x={L * 0.62}
                y={W * 0.3}
                width={L * 0.2}
                height={W * 0.4}
                rx={0.8}
                className="fill-none stroke-foreground/45"
                strokeDasharray="1.2 1"
                strokeWidth={0.35}
              />
            </g>
          )}

          {/* 8v8 pitch lines */}
          <g className="fill-none stroke-border" strokeWidth={0.45}>
            <rect x={0} y={0} width={L} height={W} />
            <line x1={L / 2} y1={0} x2={L / 2} y2={W} />
            <circle cx={L / 2} cy={W / 2} r={6.5} />
            {/* Left (own) box & 6-yd */}
            <rect x={0} y={boxTop} width={boxDepth} height={boxWidth} />
            <rect x={0} y={sixTop} width={sixDepth} height={sixWidth} />
            {/* Right (opponent) box & 6-yd */}
            <rect x={L - boxDepth} y={boxTop} width={boxDepth} height={boxWidth} />
            <rect x={L - sixDepth} y={sixTop} width={sixDepth} height={sixWidth} />
          </g>
          <circle cx={L / 2} cy={W / 2} r={0.55} className="fill-muted-foreground" />

          {/* 90%-regulation goals on both ends */}
          <g className="fill-muted/70 stroke-foreground" strokeWidth={0.55}>
            <rect x={-goalDepth} y={goalTop} width={goalDepth} height={goal.widthM} />
            <rect x={L} y={goalTop} width={goalDepth} height={goal.widthM} />
          </g>

          {/* Sprint vectors layer */}
          {!showLive && layer === "sprints" && (
            <g>
              {analysis.sprintVectors.map((v, i) => (
                <line
                  key={`${v.t}-${i}`}
                  x1={v.fromX * L}
                  y1={v.fromY * W}
                  x2={v.toX * L}
                  y2={v.toY * W}
                  className={v.half === 1 ? "stroke-foreground" : "stroke-muted-foreground"}
                  strokeWidth={0.55}
                  strokeDasharray={v.half === 2 ? "1.3 0.9" : undefined}
                  markerEnd="url(#pp-arrow)"
                  opacity={0.85}
                />
              ))}
            </g>
          )}

          {/* Match events layer */}
          {!showLive && layer === "events" && (
            <g>
              {events.map((ev) => {
                const cx = ev.x * L;
                const cy = ev.y * W;
                if (ev.kind === "goal") {
                  return (
                    <g key={ev.id}>
                      <circle cx={cx} cy={cy} r={2.2} className="fill-foreground/20 stroke-foreground" strokeWidth={0.55} />
                      <circle cx={cx} cy={cy} r={1.0} className="fill-foreground" />
                    </g>
                  );
                }
                if (ev.kind === "turnover") {
                  return (
                    <g key={ev.id} className="stroke-destructive" strokeWidth={0.65}>
                      <line x1={cx - 1.2} y1={cy - 1.2} x2={cx + 1.2} y2={cy + 1.2} />
                      <line x1={cx + 1.2} y1={cy - 1.2} x2={cx - 1.2} y2={cy + 1.2} />
                    </g>
                  );
                }
                if (ev.kind === "key_pass") {
                  return (
                    <polygon
                      key={ev.id}
                      points={`${cx},${cy - 1.5} ${cx + 1.5},${cy} ${cx},${cy + 1.5} ${cx - 1.5},${cy}`}
                      className="fill-foreground"
                    />
                  );
                }
                if (ev.kind === "tackle") {
                  return (
                    <rect
                      key={ev.id}
                      x={cx - 1.1}
                      y={cy - 1.1}
                      width={2.2}
                      height={2.2}
                      className="fill-muted-foreground stroke-background"
                      strokeWidth={0.35}
                    />
                  );
                }
                return (
                  <circle
                    key={ev.id}
                    cx={cx}
                    cy={cy}
                    r={1.3}
                    className={
                      ev.kind === "shot_on"
                        ? "fill-foreground stroke-background"
                        : "fill-background stroke-foreground"
                    }
                    strokeWidth={0.5}
                  />
                );
              })}
            </g>
          )}

          {/* 1st vs 2nd half average position shift layer */}
          {!showLive && layer === "halves" && (
            <g>
              <line
                x1={analysis.halfCentroids.first.x * L}
                y1={analysis.halfCentroids.first.y * W}
                x2={analysis.halfCentroids.second.x * L}
                y2={analysis.halfCentroids.second.y * W}
                className="stroke-foreground"
                strokeWidth={0.6}
                strokeDasharray="1.4 1"
                markerEnd="url(#pp-arrow)"
              />
              <circle
                cx={analysis.halfCentroids.first.x * L}
                cy={analysis.halfCentroids.first.y * W}
                r={2.5}
                className="fill-foreground"
              />
              <text
                x={analysis.halfCentroids.first.x * L}
                y={analysis.halfCentroids.first.y * W + 0.9}
                textAnchor="middle"
                fontSize={2.4}
                className="fill-background font-semibold"
              >
                1H
              </text>
              <circle
                cx={analysis.halfCentroids.second.x * L}
                cy={analysis.halfCentroids.second.y * W}
                r={2.5}
                className="fill-background stroke-foreground"
                strokeWidth={0.6}
              />
              <text
                x={analysis.halfCentroids.second.x * L}
                y={analysis.halfCentroids.second.y * W + 0.9}
                textAnchor="middle"
                fontSize={2.4}
                className="fill-foreground font-semibold"
              >
                2H
              </text>
            </g>
          )}

          {/* Live trail + animated player dot */}
          {showLive && trail.length > 1 && (
            <polyline
              fill="none"
              points={trail.map((p) => `${(p.x * L).toFixed(2)},${(p.y * W).toFixed(2)}`).join(" ")}
              className="stroke-foreground/65"
              strokeWidth={0.65}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {showLive && current && (
            <g>
              {!reducedMotion && (
                <motion.circle
                  cx={current.x * L}
                  cy={current.y * W}
                  initial={{ r: 1.5, opacity: 0.7 }}
                  animate={{ r: 4.2, opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: EASE_OUT }}
                  className="fill-foreground"
                />
              )}
              <motion.circle
                animate={{ cx: current.x * L, cy: current.y * W }}
                transition={{ duration: DURATION.base, ease: EASE_OUT }}
                r={1.7}
                className="fill-foreground stroke-background"
                strokeWidth={0.5}
              />
            </g>
          )}

          {/* Direction labels */}
          <text x={1.2} y={-1.6} fontSize={2.3} className="fill-muted-foreground">
            Own goal ({goal.widthM}m)
          </text>
          <text x={L - 1.2} y={-1.6} textAnchor="end" fontSize={2.3} className="fill-muted-foreground">
            Attacking goal →
          </text>
          {config.showGhostLines && (
            <text x={L / 2} y={W + 3.4} textAnchor="middle" fontSize={2.1} className="fill-muted-foreground/80">
              {L}m × {W}m horizontal half-pitch · dashed = full-pitch lines
            </text>
          )}
        </svg>
      </div>

      {/* Compact contextual legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
        {showLive ? (
          <span>Live trail (last 36s) · pulse marks current position</span>
        ) : layer === "heatmap" ? (
          <span>Density cells · dashed box = Zone 14 ({goal.widthM}m goal shooting pocket)</span>
        ) : layer === "sprints" ? (
          <span>Solid arrows = 1st half · dashed arrows = 2nd half (≥18 km/h bursts)</span>
        ) : layer === "events" ? (
          <span>Ring = Goal · Dot = Shot · Diamond = Key pass · Square = Tackle · × = Turnover</span>
        ) : (
          <span>1H → 2H average position shift across halves</span>
        )}
        <span className="tabular-nums">
          Goals: {config.goalScale}% ({goal.widthM}×{goal.heightM}m)
        </span>
      </div>
    </div>
  );
}

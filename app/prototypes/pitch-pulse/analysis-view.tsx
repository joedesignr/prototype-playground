"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { collapse } from "@/lib/motion";
import { PerformanceCharts } from "./performance-charts";
import { PitchMap } from "./pitch-map";
import type {
  MatchAnalysis,
  MatchSession,
  PitchConfig,
  PitchLayer,
  SeasonTrend,
} from "./types";

type AnalysisViewProps = {
  sessions: MatchSession[];
  activeSession: MatchSession;
  onSelectSession: (id: string) => void;
  analysis: MatchAnalysis;
  trend: SeasonTrend | null;
  config: PitchConfig;
  layer: PitchLayer;
  onLayerChange: (layer: PitchLayer) => void;
};

function severityVariant(severity: "high" | "medium" | "watch") {
  if (severity === "high") return "destructive" as const;
  if (severity === "medium") return "secondary" as const;
  return "outline" as const;
}

function severityLabel(severity: "high" | "medium" | "watch") {
  if (severity === "high") return "Priority";
  if (severity === "medium") return "Focus";
  return "Watch";
}

export function AnalysisView({
  sessions,
  activeSession,
  onSelectSession,
  analysis,
  trend,
  config,
  layer,
  onLayerChange,
}: AnalysisViewProps) {
  const [openId, setOpenId] = useState<string | null>(analysis.weaknesses[0]?.id ?? null);

  return (
    <div className="flex flex-col gap-6">
      {/* Match selector & context */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <NativeSelect
            value={activeSession.id}
            onChange={(e) => onSelectSession(e.target.value)}
            aria-label="Analyzed match"
            className="w-full sm:max-w-xs [&_select]:h-11 sm:[&_select]:h-9"
          >
            {sessions.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {s.date} · vs {s.opponent} ({s.score})
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{activeSession.deviceLabel}</Badge>
            {activeSession.preMatchRecovery !== undefined && (
              <Badge variant="secondary" className="tabular-nums">
                Recovery {activeSession.preMatchRecovery}%
                {activeSession.preMatchHrv ? ` · HRV ${activeSession.preMatchHrv}ms` : ""}
              </Badge>
            )}
          </div>
        </div>

        {trend && (
          <p className="text-xs text-muted-foreground tabular-nums">
            vs {trend.matchCount - 1}-match baseline: distance{" "}
            <span className="text-foreground">
              {trend.distanceDeltaKm >= 0 ? `+${trend.distanceDeltaKm}` : trend.distanceDeltaKm} km
            </span>
            , 2nd-half fade{" "}
            <span className="text-foreground">
              {trend.fadeDeltaPct >= 0 ? `+${trend.fadeDeltaPct}` : trend.fadeDeltaPct}%
            </span>{" "}
            (season avg {trend.avgDistanceKm} km, {trend.avgSprints} sprints).
          </p>
        )}
      </div>

      {/* Key KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">Distance</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{analysis.distanceKm} km</p>
          <p className="text-xs text-muted-foreground tabular-nums">{analysis.metersPerMin} m/min</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">8v8 Sprints</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{analysis.sprintCount}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            Top {analysis.topSpeedKmh} km/h
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">Strain / HR</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{analysis.strain}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {analysis.avgHr} avg · {analysis.peakHr} max
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">2nd-half fade</p>
          <p
            className={`mt-1 text-xl font-semibold tabular-nums ${
              analysis.secondHalfFadePct >= 18 ? "text-destructive" : ""
            }`}
          >
            {analysis.secondHalfFadePct > 0 ? `-${analysis.secondHalfFadePct}%` : `+${Math.abs(analysis.secondHalfFadePct)}%`}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            HR rec -{analysis.hrRecovery60s} bpm/m
          </p>
        </div>
      </section>

      {/* Synthesized weaknesses */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-medium">Weaknesses to fix</h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {analysis.weaknesses.length} detected
          </span>
        </div>

        {analysis.weaknesses.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
            No major weaknesses flagged in this session. Record a full 60-minute match or import a
            GPX/TCX file for deeper diagnosis.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {analysis.weaknesses.map((w) => {
              const isOpen = openId === w.id;
              return (
                <div key={w.id} className="rounded-xl border border-border bg-card">
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : w.id)}
                    aria-expanded={isOpen}
                    className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={severityVariant(w.severity)}>{severityLabel(w.severity)}</Badge>
                        <span className="text-sm font-medium">{w.title}</span>
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">{w.metric}</span>
                    </div>
                    <ChevronDown
                      className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div {...collapse}>
                        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm">
                          <p className="text-muted-foreground">{w.detail}</p>
                          <div className="rounded-lg bg-muted/60 p-3 text-xs">
                            <span className="font-medium text-foreground">Targeted drill: </span>
                            <span className="text-muted-foreground">{w.drill}</span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Spatial pitch breakdown */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Spatial pitch profile</h2>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={0}
            value={layer}
            onValueChange={(v) => {
              if (v === "heatmap" || v === "sprints" || v === "events" || v === "halves") {
                onLayerChange(v);
              }
            }}
            aria-label="Analysis pitch layer"
            className="w-full sm:w-auto"
          >
            <ToggleGroupItem value="heatmap" className="h-11 flex-1 px-3 text-xs sm:h-8 sm:flex-none">
              Heatmap
            </ToggleGroupItem>
            <ToggleGroupItem value="sprints" className="h-11 flex-1 px-3 text-xs sm:h-8 sm:flex-none">
              Sprints
            </ToggleGroupItem>
            <ToggleGroupItem value="events" className="h-11 flex-1 px-3 text-xs sm:h-8 sm:flex-none">
              Events
            </ToggleGroupItem>
            <ToggleGroupItem value="halves" className="h-11 flex-1 px-3 text-xs sm:h-8 sm:flex-none">
              1H/2H
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <PitchMap
          config={config}
          layer={layer}
          analysis={analysis}
          events={activeSession.events}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Flank balance (L / C / R)</span>
              <span className="tabular-nums text-foreground">
                {analysis.flanks.leftPct}% / {analysis.flanks.centerPct}% / {analysis.flanks.rightPct}%
              </span>
            </div>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted">
              <div className="bg-muted-foreground/50" style={{ width: `${analysis.flanks.leftPct}%` }} />
              <div className="bg-foreground/75" style={{ width: `${analysis.flanks.centerPct}%` }} />
              <div className="bg-foreground" style={{ width: `${analysis.flanks.rightPct}%` }} />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-3">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Vertical thirds (Def / Mid / Att)</span>
              <span className="tabular-nums text-foreground">
                {analysis.thirds.defPct}% / {analysis.thirds.midPct}% / {analysis.thirds.attPct}%
              </span>
            </div>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted">
              <div className="bg-muted-foreground/50" style={{ width: `${analysis.thirds.defPct}%` }} />
              <div className="bg-foreground/75" style={{ width: `${analysis.thirds.midPct}%` }} />
              <div className="bg-foreground" style={{ width: `${analysis.thirds.attPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      {/* Pacing & HR charts */}
      <PerformanceCharts
        splits={analysis.splits}
        hrZones={analysis.hrZones}
        halfMinutes={activeSession.halfMinutes}
      />

      {/* Strengths + weekly drill plan */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-medium">Strengths</h3>
          {analysis.strengths.length > 0 ? (
            <ul className="flex flex-col gap-2.5 text-sm">
              {analysis.strengths.map((s) => (
                <li key={s.id} className="flex flex-col gap-0.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">{s.title}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{s.metric}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{s.detail}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Tag match events or record a full match to surface consistent strengths.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-medium">Next-week training plan</h3>
          <ol className="flex flex-col gap-2.5 text-sm">
            {analysis.drills.map((d, idx) => (
              <li key={d.title} className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground tabular-nums">
                    0{idx + 1}
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {d.focus}
                  </span>
                </div>
                <p className="text-xs text-foreground">{d.prescription}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}

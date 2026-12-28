"use client";

import { AnimatePresence, motion } from "motion/react";
import { Pause, Play, Radio, Square, Wifi } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { collapse } from "@/lib/motion";
import { EVENT_LABELS } from "./data";
import { formatClock } from "./pitch-math";
import { PitchMap } from "./pitch-map";
import type {
  EventKind,
  MatchAnalysis,
  MatchEvent,
  MatchSession,
  PitchConfig,
  PitchLayer,
  TelemetryPoint,
} from "./types";

type LiveRecorderProps = {
  sessions: MatchSession[];
  activeSession: MatchSession;
  analysis: MatchAnalysis;
  config: PitchConfig;
  layer: PitchLayer;
  onLayerChange: (layer: PitchLayer) => void;
  onSelectSession: (id: string) => void;
  isRecording: boolean;
  isPaused: boolean;
  simMode: boolean;
  onSimModeChange: (sim: boolean) => void;
  liveOpponent: string;
  onLiveOpponentChange: (val: string) => void;
  livePoints: TelemetryPoint[];
  liveEvents: MatchEvent[];
  elapsedSec: number;
  bleDeviceName: string | null;
  liveBleHr: number | null;
  gpsAccuracyM: number | null;
  onStart: () => void;
  onTogglePause: () => void;
  onFinish: () => void;
  onTagEvent: (kind: EventKind) => void;
  onOpenDevices: () => void;
  onOpenAnalysis: () => void;
};

const QUICK_EVENTS: EventKind[] = ["goal", "shot_on", "shot_off", "key_pass", "tackle", "turnover"];

export function LiveRecorder({
  sessions,
  activeSession,
  analysis,
  config,
  layer,
  onLayerChange,
  onSelectSession,
  isRecording,
  isPaused,
  simMode,
  onSimModeChange,
  liveOpponent,
  onLiveOpponentChange,
  livePoints,
  liveEvents,
  elapsedSec,
  bleDeviceName,
  liveBleHr,
  gpsAccuracyM,
  onStart,
  onTogglePause,
  onFinish,
  onTagEvent,
  onOpenDevices,
  onOpenAnalysis,
}: LiveRecorderProps) {
  const latestPoint = livePoints.length > 0 ? livePoints[livePoints.length - 1] : null;
  const shownHr = isRecording ? (liveBleHr ?? latestPoint?.hr ?? 0) : analysis.avgHr;
  const shownSpeed = isRecording
    ? Number(((latestPoint?.speed ?? 0) * 3.6).toFixed(1))
    : analysis.topSpeedKmh;

  return (
    <div className="flex flex-col gap-5">
      {/* Match selector & live sensor badges */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <NativeSelect
          value={activeSession.id}
          onChange={(e) => onSelectSession(e.target.value)}
          disabled={isRecording}
          aria-label="Select match"
          className="w-full sm:max-w-xs [&_select]:h-11 sm:[&_select]:h-9"
        >
          {sessions.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {s.date} · vs {s.opponent} ({s.score})
            </NativeSelectOption>
          ))}
        </NativeSelect>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenDevices}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs text-muted-foreground transition-colors hover:text-foreground sm:h-8"
          >
            <Wifi className="size-3.5" />
            <span>{bleDeviceName ? `${bleDeviceName}` : "Connect HR / GPS"}</span>
          </button>
          {gpsAccuracyM !== null && (
            <Badge variant="outline" className="tabular-nums">
              GPS ±{gpsAccuracyM}m
            </Badge>
          )}
        </div>
      </div>

      {/* Live / selected telemetry strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">{isRecording ? "Live HR" : "Avg HR"}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {shownHr > 0 ? shownHr : "—"}
            <span className="ml-1 text-xs font-normal text-muted-foreground">bpm</span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">{isRecording ? "Speed" : "Top speed"}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {shownSpeed}
            <span className="ml-1 text-xs font-normal text-muted-foreground">km/h</span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">Distance</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {analysis.distanceKm.toFixed(2)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">km</span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-xs text-muted-foreground">
            {isRecording ? "Clock" : "8v8 Sprints"}
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {isRecording ? formatClock(elapsedSec) : analysis.sprintCount}
          </p>
        </div>
      </section>

      {/* Pitch canvas */}
      <PitchMap
        config={config}
        layer={layer}
        analysis={analysis}
        events={isRecording ? liveEvents : activeSession.events}
        livePoints={livePoints}
        isRecording={isRecording}
      />

      {/* Layer toggle when inspecting a saved match */}
      {!isRecording && (
        <div className="flex flex-wrap items-center justify-between gap-3">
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
            aria-label="Pitch layer"
            className="w-full sm:w-auto"
          >
            <ToggleGroupItem value="heatmap" className="h-11 flex-1 px-3 sm:h-8 sm:flex-none">
              Heatmap
            </ToggleGroupItem>
            <ToggleGroupItem value="sprints" className="h-11 flex-1 px-3 sm:h-8 sm:flex-none">
              Sprints
            </ToggleGroupItem>
            <ToggleGroupItem value="events" className="h-11 flex-1 px-3 sm:h-8 sm:flex-none">
              Events
            </ToggleGroupItem>
            <ToggleGroupItem value="halves" className="h-11 flex-1 px-3 sm:h-8 sm:flex-none">
              1H/2H
            </ToggleGroupItem>
          </ToggleGroup>

          <Button
            variant="outline"
            onClick={onOpenAnalysis}
            className="h-11 w-full sm:h-8 sm:w-auto"
          >
            Weakness analysis ({analysis.weaknesses.length})
          </Button>
        </div>
      )}

      {/* Live recording controls */}
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium">Live match recorder</h2>
            {isRecording && (
              <Badge variant="outline" className="gap-1 tabular-nums">
                <Radio className="size-3" />
                {isPaused ? "Paused" : "Recording"}
              </Badge>
            )}
          </div>
          {!isRecording && (
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={0}
              value={simMode ? "sim" : "sensors"}
              onValueChange={(v) => {
                if (v === "sim") onSimModeChange(true);
                if (v === "sensors") onSimModeChange(false);
              }}
              aria-label="Recording source"
            >
              <ToggleGroupItem value="sensors" className="h-11 px-3 text-xs sm:h-7">
                Live sensors
              </ToggleGroupItem>
              <ToggleGroupItem value="sim" className="h-11 px-3 text-xs sm:h-7">
                Demo sim
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>

        {!isRecording ? (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={liveOpponent}
              onChange={(e) => onLiveOpponentChange(e.target.value)}
              placeholder="Opponent name (e.g. Oakridge FC)"
              aria-label="Opponent name"
              className="h-11 sm:h-9"
            />
            <Button onClick={onStart} className="h-11 shrink-0 px-5 sm:h-9">
              <Play />
              <span>{simMode ? "Start demo match" : "Start live match"}</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <Button variant="outline" onClick={onTogglePause} className="h-11 flex-1 sm:h-9">
                {isPaused ? <Play /> : <Pause />}
                <span>{isPaused ? "Resume" : "Half-time / Pause"}</span>
              </Button>
              <Button onClick={onFinish} className="h-11 flex-1 sm:h-9">
                <Square />
                <span>Finish & analyze</span>
              </Button>
            </div>
          </div>
        )}

        <AnimatePresence initial={false}>
          {isRecording && (
            <motion.div {...collapse}>
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>1-tap sideline / match event tagger</span>
                  <span className="tabular-nums">{liveEvents.length} tagged</span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {QUICK_EVENTS.map((kind) => (
                    <Button
                      key={kind}
                      variant="outline"
                      onClick={() => onTagEvent(kind)}
                      className="h-11 px-2 text-xs sm:h-9"
                    >
                      {EVENT_LABELS[kind]}
                    </Button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}

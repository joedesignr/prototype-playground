"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Settings } from "lucide-react";
import { useControls } from "@/components/control-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { analyzeMatch, analyzeSeasonTrend } from "./analysis";
import { AnalysisView } from "./analysis-view";
import { CONTROLS, DEFAULT_CALIBRATION, SLUG } from "./data";
import { DevicesPanel } from "./devices-panel";
import { LiveRecorder } from "./live-recorder";
import { parseWorkoutFile, sanitizeCalibration, sanitizeSessions } from "./parsers";
import { pointDistanceMeters, projectLatLngToPitch } from "./pitch-math";
import { SAMPLE_MATCHES } from "./sample-matches";
import {
  connectBleHeartRate,
  LiveSimEngine,
  requestWakeLock,
  startGpsWatch,
  type BleConnection,
} from "./sensors";
import { SettingsPanel } from "./settings-panel";
import type {
  EventKind,
  MatchEvent,
  MatchSession,
  PitchCalibration,
  PitchConfig,
  PitchLayer,
  TelemetryPoint,
} from "./types";

export function PitchPulse() {
  const controls = useControls(SLUG, CONTROLS);
  const config: PitchConfig = controls.values;

  const [sessions, setSessions] = usePersistentState<MatchSession[]>(
    SLUG,
    "sessions",
    SAMPLE_MATCHES,
    sanitizeSessions,
  );
  const [calibration, setCalibration] = usePersistentState<PitchCalibration>(
    SLUG,
    "calibration",
    DEFAULT_CALIBRATION,
    sanitizeCalibration,
  );

  const [tab, setTab] = useState("match");
  const [activeId, setActiveId] = useState<string>(SAMPLE_MATCHES[0].id);
  const [layer, setLayer] = useState<PitchLayer>("heatmap");

  // Live sensor state
  const bleRef = useRef<BleConnection | null>(null);
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const [bleBatteryPct, setBleBatteryPct] = useState<number | undefined>(undefined);
  const [liveBleHr, setLiveBleHr] = useState<number | null>(null);
  const [liveBleRr, setLiveBleRr] = useState<number | null>(null);
  const [bleError, setBleError] = useState<string | null>(null);

  const gpsStopRef = useRef<(() => void) | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);
  const [gpsLatLng, setGpsLatLng] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Live match recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [simMode, setSimMode] = useState(true);
  const [liveOpponent, setLiveOpponent] = useState("Oakridge FC");
  const [livePoints, setLivePoints] = useState<TelemetryPoint[]>([]);
  const [liveEvents, setLiveEvents] = useState<MatchEvent[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);

  const simEngineRef = useRef<LiveSimEngine>(new LiveSimEngine());
  const wakeLockReleaseRef = useRef<(() => void) | null>(null);
  const latestSensorsRef = useRef({
    hr: null as number | null,
    rr: null as number | null,
    gps: null as { lat: number; lng: number } | null,
    calibration,
    config,
  });

  useEffect(() => {
    latestSensorsRef.current = {
      hr: liveBleHr,
      rr: liveBleRr,
      gps: gpsLatLng,
      calibration,
      config,
    };
  }, [liveBleHr, liveBleRr, gpsLatLng, calibration, config]);

  // Clean up hardware watchers on unmount
  useEffect(() => {
    return () => {
      bleRef.current?.disconnect();
      gpsStopRef.current?.();
      wakeLockReleaseRef.current?.();
    };
  }, []);

  // 1 Hz live recording loop
  useEffect(() => {
    if (!isRecording || isPaused) return;
    const id = setInterval(() => {
      setElapsedSec((prevT) => {
        const nextT = prevT + 1;
        const { hr, rr, gps, calibration: cal, config: cfg } = latestSensorsRef.current;

        setLivePoints((pts) => {
          if (simMode || !gps) {
            const stepped = simEngineRef.current.step(
              nextT,
              cfg.position,
              cfg.pitchLength,
              cfg.pitchWidth,
            );
            const point: TelemetryPoint = {
              ...stepped,
              hr: hr ?? stepped.hr,
              rr: rr ?? stepped.rr,
            };
            return [...pts, point];
          }

          const projected = projectLatLngToPitch(
            gps.lat,
            gps.lng,
            cal,
            cfg.pitchLength,
            cfg.pitchWidth,
          );
          const prev = pts[pts.length - 1];
          const dt = prev ? Math.max(1, nextT - prev.t) : 1;
          const distM = prev
            ? pointDistanceMeters(prev, projected, cfg.pitchLength, cfg.pitchWidth)
            : 0;
          const speed = Math.min(10.2, distM / dt);
          const fallbackHr = Math.round(
            Math.min(cfg.maxHr, cfg.restingHr + 68 + speed * 9),
          );
          return [
            ...pts,
            {
              t: nextT,
              x: Number(projected.x.toFixed(4)),
              y: Number(projected.y.toFixed(4)),
              hr: hr ?? fallbackHr,
              speed: Number(speed.toFixed(2)),
              rr: rr ?? undefined,
            },
          ];
        });

        return nextT;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [isRecording, isPaused, simMode]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) ?? sessions[0] ?? SAMPLE_MATCHES[0],
    [sessions, activeId],
  );

  const recordingPreviewSession: MatchSession = useMemo(
    () => ({
      id: "live-preview",
      date: new Date().toISOString().slice(0, 10),
      opponent: liveOpponent.trim() || "Sunday Match",
      score: "Live",
      position: config.position,
      source: simMode ? "simulated" : "live",
      deviceLabel: bleDeviceName
        ? `${bleDeviceName}${gpsActive ? " + GPS" : ""}`
        : simMode
          ? "Live Demo Sim"
          : "Phone GPS",
      halfMinutes: config.halfMinutes,
      points: livePoints,
      events: liveEvents,
    }),
    [liveOpponent, config.position, config.halfMinutes, simMode, bleDeviceName, gpsActive, livePoints, liveEvents],
  );

  const displayedSession = isRecording ? recordingPreviewSession : activeSession;
  const analysis = useMemo(
    () => analyzeMatch(displayedSession, config),
    [displayedSession, config],
  );
  const seasonTrend = useMemo(
    () => analyzeSeasonTrend(sessions, activeSession.id, config),
    [sessions, activeSession.id, config],
  );

  async function handleConnectBle() {
    setBleError(null);
    try {
      const conn = await connectBleHeartRate(
        (sample) => {
          setLiveBleHr(sample.hr);
          if (sample.rrMs) setLiveBleRr(sample.rrMs);
        },
        () => {
          bleRef.current = null;
          setBleDeviceName(null);
          setLiveBleHr(null);
          setLiveBleRr(null);
        },
      );
      bleRef.current = conn;
      setBleDeviceName(conn.deviceName);
      setBleBatteryPct(conn.batteryPct);
    } catch (err) {
      setBleError(err instanceof Error ? err.message : "Could not pair Bluetooth sensor.");
    }
  }

  function handleDisconnectBle() {
    bleRef.current?.disconnect();
    bleRef.current = null;
    setBleDeviceName(null);
    setBleBatteryPct(undefined);
    setLiveBleHr(null);
    setLiveBleRr(null);
  }

  function handleToggleGps() {
    if (gpsActive) {
      gpsStopRef.current?.();
      gpsStopRef.current = null;
      setGpsActive(false);
      setGpsAccuracyM(null);
      return;
    }
    setGpsError(null);
    const stop = startGpsWatch(
      (fix) => {
        setGpsLatLng({ lat: fix.lat, lng: fix.lng });
        setGpsAccuracyM(fix.accuracyM);
        setSimMode(false);
      },
      (msg) => {
        setGpsError(msg);
        setGpsActive(false);
      },
    );
    gpsStopRef.current = stop;
    setGpsActive(true);
  }

  async function handleStartRecording() {
    simEngineRef.current = new LiveSimEngine();
    setLivePoints([]);
    setLiveEvents([]);
    setElapsedSec(0);
    setIsPaused(false);
    setIsRecording(true);
    if (!simMode && !gpsActive) {
      handleToggleGps();
    }
    wakeLockReleaseRef.current = await requestWakeLock();
  }

  function handleFinishRecording() {
    wakeLockReleaseRef.current?.();
    wakeLockReleaseRef.current = null;
    setIsRecording(false);
    setIsPaused(false);

    if (livePoints.length >= 2) {
      const saved: MatchSession = {
        ...recordingPreviewSession,
        id: `match-${Date.now()}`,
        score: `${liveEvents.filter((e) => e.kind === "goal").length}G logged`,
      };
      setSessions((prev) => [saved, ...prev]);
      setActiveId(saved.id);
      setTab("analyze");
    }
  }

  function handleTagEvent(kind: EventKind) {
    const latest = livePoints[livePoints.length - 1];
    const ev: MatchEvent = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      t: elapsedSec,
      x: latest?.x ?? 0.65,
      y: latest?.y ?? 0.5,
      kind,
    };
    setLiveEvents((prev) => [...prev, ev]);
  }

  async function handleImportFile(file: File) {
    const text = await file.text();
    const imported = parseWorkoutFile(text, file.name, config);
    setSessions((prev) => [imported, ...prev]);
    setActiveId(imported.id);
    setTab("analyze");
  }

  const customMatchCount = sessions.filter((s) => s.source !== "sample").length;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-4 pb-16 sm:px-6">
      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="text-lg font-medium">Pitch Pulse</h1>
            <span className="text-xs text-muted-foreground tabular-nums">
              8v8 · {config.pitchLength}×{config.pitchWidth}m · {config.goalScale}% goals
            </span>
          </div>
          <TabsList className="w-full group-data-horizontal/tabs:h-11 sm:group-data-horizontal/tabs:h-8">
            <TabsTrigger value="match">Match</TabsTrigger>
            <TabsTrigger value="analyze">Analyze</TabsTrigger>
            <TabsTrigger value="devices">Devices</TabsTrigger>
            <TabsTrigger value="settings" aria-label="Settings" className="max-w-11 sm:max-w-none">
              <Settings />
              <span className="hidden sm:inline">Settings</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="match" className="text-base">
          <LiveRecorder
            sessions={sessions}
            activeSession={activeSession}
            analysis={analysis}
            config={config}
            layer={layer}
            onLayerChange={setLayer}
            onSelectSession={setActiveId}
            isRecording={isRecording}
            isPaused={isPaused}
            simMode={simMode}
            onSimModeChange={setSimMode}
            liveOpponent={liveOpponent}
            onLiveOpponentChange={setLiveOpponent}
            livePoints={livePoints}
            liveEvents={liveEvents}
            elapsedSec={elapsedSec}
            bleDeviceName={bleDeviceName}
            liveBleHr={liveBleHr}
            gpsAccuracyM={gpsAccuracyM}
            onStart={handleStartRecording}
            onTogglePause={() => setIsPaused((p) => !p)}
            onFinish={handleFinishRecording}
            onTagEvent={handleTagEvent}
            onOpenDevices={() => setTab("devices")}
            onOpenAnalysis={() => setTab("analyze")}
          />
        </TabsContent>

        <TabsContent value="analyze" className="text-base">
          <AnalysisView
            sessions={sessions}
            activeSession={activeSession}
            onSelectSession={setActiveId}
            analysis={analysis}
            trend={seasonTrend}
            config={config}
            layer={layer}
            onLayerChange={setLayer}
          />
        </TabsContent>

        <TabsContent value="devices" className="text-base">
          <DevicesPanel
            bleDeviceName={bleDeviceName}
            bleBatteryPct={bleBatteryPct}
            liveBleHr={liveBleHr}
            liveBleRr={liveBleRr}
            bleError={bleError}
            onConnectBle={handleConnectBle}
            onDisconnectBle={handleDisconnectBle}
            gpsActive={gpsActive}
            gpsAccuracyM={gpsAccuracyM}
            gpsLatLng={gpsLatLng}
            gpsError={gpsError}
            onToggleGps={handleToggleGps}
            calibration={calibration}
            onCalibrateCorner={() => {
              if (!gpsLatLng) return;
              setCalibration((c) => ({
                ...c,
                originLat: gpsLatLng.lat,
                originLng: gpsLatLng.lng,
                calibrated: true,
              }));
            }}
            onBearingChange={(deg) => setCalibration((c) => ({ ...c, bearingDeg: deg }))}
            onImportFile={handleImportFile}
            activeSession={activeSession}
          />
        </TabsContent>

        <TabsContent value="settings" className="text-base">
          <SettingsPanel
            controls={controls}
            customMatchCount={customMatchCount}
            onResetMatches={() => {
              setSessions(SAMPLE_MATCHES);
              setActiveId(SAMPLE_MATCHES[0].id);
            }}
          />
        </TabsContent>
      </Tabs>
    </main>
  );
}

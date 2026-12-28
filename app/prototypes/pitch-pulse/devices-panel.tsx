"use client";

import { useRef, useState } from "react";
import { Bluetooth, Compass, Download, MapPin, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { DeviceBlueprint } from "./device-blueprint";
import { isWebBluetoothSupported } from "./sensors";
import type { MatchSession, PitchCalibration } from "./types";

type DevicesPanelProps = {
  bleDeviceName: string | null;
  bleBatteryPct: number | undefined;
  liveBleHr: number | null;
  liveBleRr: number | null;
  bleError: string | null;
  onConnectBle: () => void;
  onDisconnectBle: () => void;
  gpsActive: boolean;
  gpsAccuracyM: number | null;
  gpsLatLng: { lat: number; lng: number } | null;
  gpsError: string | null;
  onToggleGps: () => void;
  calibration: PitchCalibration;
  onCalibrateCorner: () => void;
  onBearingChange: (deg: number) => void;
  onImportFile: (file: File) => Promise<void>;
  activeSession: MatchSession;
};

export function DevicesPanel({
  bleDeviceName,
  bleBatteryPct,
  liveBleHr,
  liveBleRr,
  bleError,
  onConnectBle,
  onDisconnectBle,
  gpsActive,
  gpsAccuracyM,
  gpsLatLng,
  gpsError,
  onToggleGps,
  calibration,
  onCalibrateCorner,
  onBearingChange,
  onImportFile,
  activeSession,
}: DevicesPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const bleSupported = isWebBluetoothSupported();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportStatus(null);
    try {
      await onImportFile(file);
      setImportStatus(`Imported ${file.name} and fitted track to your horizontal half-pitch.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Could not import workout file.");
    } finally {
      e.target.value = "";
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(activeSession, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pitch-pulse-${activeSession.date}-${activeSession.opponent.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Live Connections & Import */}
      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Connect & import match data</h2>

        {/* Web Bluetooth Heart Rate */}
        <div className="flex flex-col gap-2 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Bluetooth Heart Rate (GATT 0x180D)</p>
              <p className="text-xs text-muted-foreground">
                WHOOP (enable HR Broadcast), Polar H10, Polar Verity Sense, Garmin HR Broadcast.
              </p>
            </div>
            {bleDeviceName ? (
              <Button variant="outline" onClick={onDisconnectBle} className="h-11 sm:h-8">
                Disconnect
              </Button>
            ) : (
              <Button onClick={onConnectBle} className="h-11 sm:h-8">
                <Bluetooth />
                <span>Pair HR sensor</span>
              </Button>
            )}
          </div>

          {bleDeviceName && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="secondary">{bleDeviceName}</Badge>
              {liveBleHr !== null && <Badge variant="outline" className="tabular-nums">{liveBleHr} bpm</Badge>}
              {liveBleRr !== null && <Badge variant="outline" className="tabular-nums">RR {liveBleRr} ms</Badge>}
              {bleBatteryPct !== undefined && (
                <Badge variant="outline" className="tabular-nums">Battery {bleBatteryPct}%</Badge>
              )}
            </div>
          )}
          {!bleSupported && !bleError && (
            <p className="text-xs text-muted-foreground">
              This browser does not expose Web Bluetooth (iOS Safari restricts BLE GATT). Use
              Chrome/Edge for live BLE, or import GPX/TCX below.
            </p>
          )}
          {bleError && <p className="text-xs text-destructive">{bleError}</p>}
        </div>

        {/* Live GPS + Pitch Calibration */}
        <div className="flex flex-col gap-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Live GPS & half-pitch calibration</p>
              <p className="text-xs text-muted-foreground">
                Stand at your own left corner flag and set heading toward the attacking goal.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onToggleGps} className="h-11 sm:h-8">
                <MapPin />
                <span>{gpsActive ? "Stop GPS" : "Enable GPS"}</span>
              </Button>
              {gpsLatLng && (
                <Button variant="secondary" onClick={onCalibrateCorner} className="h-11 sm:h-8">
                  <Compass />
                  <span>Set corner</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
            <Badge variant="outline">
              {calibration.calibrated ? "Corner calibrated" : "Default anchor"}
            </Badge>
            <span>
              Origin {calibration.originLat.toFixed(4)}, {calibration.originLng.toFixed(4)}
            </span>
            {gpsAccuracyM !== null && <span>· Live fix ±{gpsAccuracyM}m</span>}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Attacking goal bearing (from North)</span>
              <span className="tabular-nums">{calibration.bearingDeg}°</span>
            </div>
            <Slider
              value={[calibration.bearingDeg]}
              min={0}
              max={355}
              step={5}
              onValueChange={([v]) => onBearingChange(v)}
              aria-label="Attacking goal bearing"
            />
          </div>
          {gpsError && <p className="text-xs text-destructive">{gpsError}</p>}
        </div>

        {/* GPX / TCX File Import & JSON Export */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Apple Watch / Garmin / Pod file import</p>
              <p className="text-xs text-muted-foreground">
                Drop a <code className="text-foreground">.gpx</code> or{" "}
                <code className="text-foreground">.tcx</code> from WorkOutDoors, HealthFit, Garmin,
                Strava, or STATSports. Auto-fits to your 8v8 pitch.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".gpx,.tcx,application/gpx+xml,application/xml,text/xml"
                onChange={handleFileChange}
                className="sr-only"
              />
              <Button variant="outline" onClick={() => fileRef.current?.click()} className="h-11 sm:h-8">
                <Upload />
                <span>Import GPX/TCX</span>
              </Button>
              <Button variant="ghost" onClick={exportJson} className="h-11 sm:h-8" aria-label="Export match JSON">
                <Download />
                <span className="hidden sm:inline">Export JSON</span>
              </Button>
            </div>
          </div>
          {importStatus && <p className="text-xs text-foreground">{importStatus}</p>}
          {importError && <p className="text-xs text-destructive">{importError}</p>}
        </div>
      </section>

      <DeviceBlueprint />
    </div>
  );
}

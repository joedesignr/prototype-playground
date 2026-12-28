import { fitGpsTrackToPitch, haversineMeters } from "./pitch-math";
import type { MatchSession, PitchCalibration, PitchConfig, TelemetryPoint } from "./types";

type RawTrackPoint = {
  lat: number;
  lng: number;
  timeMs: number;
  hr?: number;
};

function parseXmlDocument(text: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("Could not parse XML. Upload a valid .gpx or .tcx workout export.");
  }
  return doc;
}

function firstText(el: Element, localNames: string[]): string | null {
  for (const name of localNames) {
    const found = el.getElementsByTagName(name)[0] ?? el.getElementsByTagNameNS("*", name)[0];
    if (found?.textContent) return found.textContent.trim();
  }
  return null;
}

function buildSessionFromRaw(
  raw: RawTrackPoint[],
  fileName: string,
  source: "gpx" | "tcx",
  config: PitchConfig,
): MatchSession {
  if (raw.length < 4) {
    throw new Error("Workout file needs at least 4 GPS trackpoints.");
  }

  raw.sort((a, b) => a.timeMs - b.timeMs);
  const startMs = raw[0].timeMs;
  const projected = fitGpsTrackToPitch(raw, config.pitchLength, config.pitchWidth);

  const points: TelemetryPoint[] = [];
  let lastHr = Math.round(config.restingHr + (config.maxHr - config.restingHr) * 0.65);

  for (let i = 0; i < raw.length; i += 1) {
    const r = raw[i];
    const t = Math.max(0, Math.round((r.timeMs - startMs) / 1000));
    let speed = 0;
    if (i > 0) {
      const prev = raw[i - 1];
      const dt = Math.max(0.5, (r.timeMs - prev.timeMs) / 1000);
      const meters = haversineMeters(prev.lat, prev.lng, r.lat, r.lng);
      speed = Math.min(10.2, meters / dt);
    }
    const hr = r.hr && r.hr > 40 && r.hr < 230 ? Math.round(r.hr) : lastHr;
    lastHr = hr;

    points.push({
      t,
      x: Number(projected[i].x.toFixed(4)),
      y: Number(projected[i].y.toFixed(4)),
      hr,
      speed: Number(speed.toFixed(2)),
    });
  }

  const totalMin = Math.max(10, Math.round((raw[raw.length - 1].timeMs - startMs) / 60_000));
  const cleanTitle = fileName.replace(/\.(gpx|tcx)$/i, "").slice(0, 32) || "Imported Match";
  const dateStr = new Date(startMs).toISOString().slice(0, 10);

  return {
    id: `import-${Date.now()}`,
    date: dateStr,
    opponent: cleanTitle,
    score: "Imported",
    position: config.position,
    source,
    deviceLabel: source === "gpx" ? "GPX Import (Watch / Pod)" : "TCX Import (Garmin / Polar)",
    halfMinutes: Math.max(15, Math.round(totalMin / 2)),
    points,
    events: [],
  };
}

/** Parses standard GPX 1.1 files (Apple Watch WorkOutDoors/HealthFit, Strava, Garmin, STATSports). */
export function parseGpxFile(text: string, fileName: string, config: PitchConfig): MatchSession {
  const doc = parseXmlDocument(text);
  const trkpts = Array.from(doc.getElementsByTagName("trkpt"));
  const raw: RawTrackPoint[] = [];

  for (let i = 0; i < trkpts.length; i += 1) {
    const el = trkpts[i];
    const lat = Number(el.getAttribute("lat"));
    const lng = Number(el.getAttribute("lon"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const timeText = firstText(el, ["time"]);
    const timeMs = timeText ? Date.parse(timeText) : Date.now() + i * 1000;
    const hrText = firstText(el, ["hr", "HeartRateBpm"]);
    const hr = hrText ? Number(hrText) : undefined;
    raw.push({
      lat,
      lng,
      timeMs: Number.isFinite(timeMs) ? timeMs : Date.now() + i * 1000,
      hr: hr && Number.isFinite(hr) ? hr : undefined,
    });
  }

  return buildSessionFromRaw(raw, fileName, "gpx", config);
}

/** Parses Training Center XML (.tcx) files from Garmin Connect, Polar Flow, or Apple Health exporters. */
export function parseTcxFile(text: string, fileName: string, config: PitchConfig): MatchSession {
  const doc = parseXmlDocument(text);
  const trackpoints = Array.from(doc.getElementsByTagName("Trackpoint"));
  const raw: RawTrackPoint[] = [];

  for (let i = 0; i < trackpoints.length; i += 1) {
    const el = trackpoints[i];
    const latText = firstText(el, ["LatitudeDegrees"]);
    const lngText = firstText(el, ["LongitudeDegrees"]);
    if (!latText || !lngText) continue;
    const lat = Number(latText);
    const lng = Number(lngText);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const timeText = firstText(el, ["Time"]);
    const timeMs = timeText ? Date.parse(timeText) : Date.now() + i * 1000;
    const hrParent = el.getElementsByTagName("HeartRateBpm")[0];
    const hrText = hrParent ? firstText(hrParent, ["Value"]) : null;
    const hr = hrText ? Number(hrText) : undefined;

    raw.push({
      lat,
      lng,
      timeMs: Number.isFinite(timeMs) ? timeMs : Date.now() + i * 1000,
      hr: hr && Number.isFinite(hr) ? hr : undefined,
    });
  }

  return buildSessionFromRaw(raw, fileName, "tcx", config);
}

export function parseWorkoutFile(text: string, fileName: string, config: PitchConfig): MatchSession {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".tcx") || text.includes("<TrainingCenterDatabase")) {
    return parseTcxFile(text, fileName, config);
  }
  return parseGpxFile(text, fileName, config);
}

export function sanitizeSessions(stored: unknown): MatchSession[] | undefined {
  if (!Array.isArray(stored)) return undefined;
  const clean = stored.filter((item): item is MatchSession => {
    if (!item || typeof item !== "object") return false;
    const s = item as Partial<MatchSession>;
    return (
      typeof s.id === "string" &&
      typeof s.opponent === "string" &&
      Array.isArray(s.points) &&
      Array.isArray(s.events)
    );
  });
  return clean.length > 0 ? clean : undefined;
}

export function sanitizeCalibration(stored: unknown): PitchCalibration | undefined {
  if (!stored || typeof stored !== "object") return undefined;
  const c = stored as Partial<PitchCalibration>;
  if (
    typeof c.originLat === "number" &&
    typeof c.originLng === "number" &&
    typeof c.bearingDeg === "number" &&
    typeof c.calibrated === "boolean"
  ) {
    return c as PitchCalibration;
  }
  return undefined;
}

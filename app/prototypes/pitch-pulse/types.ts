export type Position = "midfielder" | "forward" | "wing" | "defender";

export type Foot = "right" | "left" | "both";

export type EventKind = "goal" | "shot_on" | "shot_off" | "key_pass" | "tackle" | "turnover";

export type MatchSource = "sample" | "live" | "simulated" | "gpx" | "tcx";

export type PitchLayer = "heatmap" | "sprints" | "events" | "halves";

export type TelemetryPoint = {
  /** Seconds since kickoff. */
  t: number;
  /** Normalized 0..1 along the horizontal pitch length (0 = own goal, 1 = opponent goal). */
  x: number;
  /** Normalized 0..1 across pitch width (0 = left touchline, 1 = right touchline). */
  y: number;
  /** Heart rate in bpm. */
  hr: number;
  /** Instantaneous speed in m/s. */
  speed: number;
  /** Longitudinal acceleration in m/s^2. */
  accel?: number;
  /** Beat-to-beat RR interval in ms when available (Polar H10 / BLE HR). */
  rr?: number;
};

export type MatchEvent = {
  id: string;
  t: number;
  x: number;
  y: number;
  kind: EventKind;
};

export type MatchSession = {
  id: string;
  date: string;
  opponent: string;
  score: string;
  position: Position;
  source: MatchSource;
  deviceLabel: string;
  halfMinutes: number;
  points: TelemetryPoint[];
  events: MatchEvent[];
  /** Optional pre-match WHOOP/Apple readiness metrics (0..100 recovery, ms RMSSD). */
  preMatchRecovery?: number;
  preMatchHrv?: number;
};

export type PitchConfig = {
  pitchLength: number;
  pitchWidth: number;
  goalScale: number;
  halfMinutes: number;
  position: Position;
  maxHr: number;
  restingHr: number;
  preferredFoot: Foot;
  showGhostLines: boolean;
};

export type PitchCalibration = {
  originLat: number;
  originLng: number;
  /** Heading in degrees clockwise from true north pointing own goal -> opponent goal. */
  bearingDeg: number;
  calibrated: boolean;
};

export type SprintVector = {
  t: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  peakSpeedKmh: number;
  distanceM: number;
  half: 1 | 2;
};

export type SplitBucket = {
  label: string;
  minuteStart: number;
  avgHr: number;
  distanceM: number;
  sprints: number;
  half: 1 | 2;
};

export type HrZoneStat = {
  zone: 1 | 2 | 3 | 4 | 5;
  label: string;
  rangeBpm: string;
  minutes: number;
  pct: number;
};

export type WeaknessSeverity = "high" | "medium" | "watch";

export type WeaknessFinding = {
  id: string;
  title: string;
  severity: WeaknessSeverity;
  category: "conditioning" | "positioning" | "finishing" | "recovery";
  metric: string;
  detail: string;
  drill: string;
};

export type StrengthFinding = {
  id: string;
  title: string;
  metric: string;
  detail: string;
};

export type MatchAnalysis = {
  durationMin: number;
  distanceKm: number;
  metersPerMin: number;
  topSpeedKmh: number;
  sprintCount: number;
  sprintDistanceM: number;
  accelCount: number;
  decelCount: number;
  avgHr: number;
  peakHr: number;
  strain: number;
  hrRecovery60s: number;
  firstHalfDistM: number;
  secondHalfDistM: number;
  secondHalfFadePct: number;
  firstHalfSprints: number;
  secondHalfSprints: number;
  cardiacDriftPct: number;
  flanks: { leftPct: number; centerPct: number; rightPct: number };
  thirds: { defPct: number; midPct: number; attPct: number };
  zone14AttackPct: number;
  zone14DefPct: number;
  halfCentroids: {
    first: { x: number; y: number };
    second: { x: number; y: number };
  };
  heatmap: number[][];
  maxHeat: number;
  sprintVectors: SprintVector[];
  splits: SplitBucket[];
  hrZones: HrZoneStat[];
  eventCounts: Record<EventKind, number>;
  weaknesses: WeaknessFinding[];
  strengths: StrengthFinding[];
  drills: { title: string; focus: string; prescription: string }[];
};

export type SeasonTrend = {
  matchCount: number;
  avgDistanceKm: number;
  avgFadePct: number;
  avgSprints: number;
  avgStrain: number;
  distanceDeltaKm: number;
  fadeDeltaPct: number;
};

export type DeviceOption = {
  id: string;
  name: string;
  category: "wearable" | "strap" | "gps-pod" | "boot-imu" | "phone";
  price: string;
  hrAccuracy: string;
  positionAccuracy: string;
  samplingRate: string;
  refSafe: boolean;
  liveWebBle: boolean;
  tenHzGps: boolean;
  accessPath: string;
  strengths: string;
  tradeoffs: string;
  bestFor: string;
};

export type HardwareStack = {
  id: string;
  title: string;
  badge: string;
  cost: string;
  devices: string[];
  summary: string;
  workflow: string;
};

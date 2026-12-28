import { defineControls } from "@/components/control-panel";
import type { DeviceOption, EventKind, HardwareStack, PitchCalibration } from "./types";

export const SLUG = "pitch-pulse";

export const CONTROLS = defineControls({
  position: {
    type: "select",
    label: "Position",
    options: [
      { value: "midfielder", label: "Box-to-box mid" },
      { value: "forward", label: "Forward" },
      { value: "wing", label: "Winger" },
      { value: "defender", label: "Defender" },
    ],
    default: "midfielder",
  },
  pitchLength: {
    type: "slider",
    label: "Pitch length",
    min: 56,
    max: 74,
    step: 1,
    default: 68,
    unit: "m",
  },
  pitchWidth: {
    type: "slider",
    label: "Pitch width",
    min: 42,
    max: 58,
    step: 1,
    default: 52,
    unit: "m",
  },
  goalScale: {
    type: "slider",
    label: "Goal size",
    min: 75,
    max: 100,
    step: 5,
    default: 90,
    unit: "%",
  },
  halfMinutes: {
    type: "slider",
    label: "Half length",
    min: 20,
    max: 45,
    step: 5,
    default: 30,
    unit: "m",
  },
  maxHr: {
    type: "slider",
    label: "Max HR",
    min: 165,
    max: 210,
    step: 1,
    default: 190,
    unit: " bpm",
  },
  restingHr: {
    type: "slider",
    label: "Resting HR",
    min: 40,
    max: 80,
    step: 1,
    default: 54,
    unit: " bpm",
  },
  preferredFoot: {
    type: "select",
    label: "Dominant foot",
    options: [
      { value: "right", label: "Right" },
      { value: "left", label: "Left" },
      { value: "both", label: "Both" },
    ],
    default: "right",
    randomize: false,
  },
  showGhostLines: {
    type: "toggle",
    label: "Full-pitch reference lines",
    default: true,
  },
});

export const DEFAULT_CALIBRATION: PitchCalibration = {
  originLat: 37.7694,
  originLng: -122.4862,
  bearingDeg: 90,
  calibrated: false,
};

export const EVENT_LABELS: Record<EventKind, string> = {
  goal: "Goal",
  shot_on: "Shot on",
  shot_off: "Shot off",
  key_pass: "Key pass",
  tackle: "Tackle",
  turnover: "Turnover",
};

export const DEVICE_OPTIONS: DeviceOption[] = [
  {
    id: "whoop",
    name: "WHOOP 4.0 / 5.0 + Bicep Band",
    category: "wearable",
    price: "$239/yr (+$54 bicep sleeve)",
    hrAccuracy: "High (optical, stable on bicep)",
    positionAccuracy: "None on-device (phone GPS only)",
    samplingRate: "1 Hz HR broadcast / 52 Hz internal PPG",
    refSafe: true,
    liveWebBle: true,
    tenHzGps: false,
    accessPath: "Live Web Bluetooth GATT (0x180D) + WHOOP API v2 (OAuth) for Recovery, HRV & Strain",
    strengths:
      "Bicep band or Any-Wear sleeve passes strict referee jewelry checks, broadcasts live HR over BLE, and ties match fade directly to morning Recovery & HRV.",
    tradeoffs:
      "No built-in GPS. Needs a companion GPS source (Apple Watch, 10 Hz pod, or phone in a vest) for pitch heatmaps and sprint vectors.",
    bestFor: "Readiness, HRV recovery tracking, and ref-safe live HR if you already wear WHOOP.",
  },
  {
    id: "apple-watch",
    name: "Apple Watch (Series 9–11 / Ultra)",
    category: "wearable",
    price: "$399–$799",
    hrAccuracy: "High (optical wrist)",
    positionAccuracy: "Good (1 Hz L1/L5 dual-band on Ultra)",
    samplingRate: "1 Hz GPS, ~0.2 Hz HR, 100 Hz IMU",
    refSafe: false,
    liveWebBle: false,
    tenHzGps: false,
    accessPath: "GPX/TCX import (WorkOutDoors / HealthFit) on web; HealthKit + HKWorkoutSession on native iOS",
    strengths:
      "Runs completely standalone on the pitch without carrying a phone. Ultra dual-band L1+L5 cuts GPS drift near stadium bleachers and trees.",
    tradeoffs:
      "Wrist-worn—many Sunday league refs ban watches even under sweatbands. No standard BLE HR broadcast to web browsers; 1 Hz GPS smooths tight 5m 8v8 cuts.",
    bestFor: "Zero-extra-gear standalone recording if your league allows a covered watch.",
  },
  {
    id: "polar-h10",
    name: "Polar H10 Chest Strap",
    category: "strap",
    price: "~$90 (one-time)",
    hrAccuracy: "Gold standard (ECG + RR intervals)",
    positionAccuracy: "None (internal IMU only)",
    samplingRate: "1000 Hz ECG / 1 Hz BLE HR + RR",
    refSafe: true,
    liveWebBle: true,
    tenHzGps: false,
    accessPath: "Direct Web Bluetooth (0x180D + RR intervals) + on-board internal memory for phone-free matches",
    strengths:
      "Most accurate HR and beat-to-beat RR recovery data available, 100% hidden under jersey, no subscription, and stores a full match on-device if your phone stays on the sideline.",
    tradeoffs: "No GPS. Pair with a 10 Hz pod or watch for spatial pitch maps.",
    bestFor: "Best affordable, referee-legal physiology upgrade.",
  },
  {
    id: "polar-verity",
    name: "Polar Verity Sense Armband",
    category: "strap",
    price: "~$100 (one-time)",
    hrAccuracy: "Very high (upper-arm optical)",
    positionAccuracy: "None",
    samplingRate: "1 Hz BLE HR + on-board storage",
    refSafe: true,
    liveWebBle: true,
    tenHzGps: false,
    accessPath: "Direct Web Bluetooth (0x180D) + dual BLE channels + internal recording memory",
    strengths:
      "More comfortable than a chest strap, slips under a jersey sleeve so refs allow it, and records standalone to internal memory.",
    tradeoffs: "Slightly slower than ECG on sudden 3-second sprint spikes; no GPS.",
    bestFor: "Players who dislike chest straps but want ref-safe on-board HR recording.",
  },
  {
    id: "statsports-catapult",
    name: "STATSports Apex / Catapult One",
    category: "gps-pod",
    price: "$199 one-time (Apex) or ~$149/yr (Catapult)",
    hrAccuracy: "None built-in (pairs with BLE HR)",
    positionAccuracy: "Pro-grade (10 Hz GNSS)",
    samplingRate: "10 Hz GPS + 100–400 Hz accel/gyro",
    refSafe: true,
    liveWebBle: false,
    tenHzGps: true,
    accessPath: "GPX/CSV export & Apple Health sync; vendor API for team partnerships",
    strengths:
      "10 Hz sampling captures explosive 10–20m half-pitch accelerations, decelerations, and sharp cuts that 1 Hz watches miss. FIFA-approved upper-back vest.",
    tradeoffs:
      "Extra vest to wash and pod to charge; no optical HR sensor on the pod itself.",
    bestFor: "Accurate spatial heatmaps and sprint/accel counts on a compact 68×52m half-pitch.",
  },
  {
    id: "playermaker",
    name: "Playermaker 2.0 (Cleat Straps)",
    category: "boot-imu",
    price: "~$199 + optional membership",
    hrAccuracy: "None",
    positionAccuracy: "Foot-IMU gait (no GPS drift)",
    samplingRate: "1000 Hz dual-foot IMU",
    refSafe: true,
    liveWebBle: false,
    tenHzGps: false,
    accessPath: "Mobile companion export (CSV/Apple Health); captures technical ball metrics GPS cannot see",
    strengths:
      "Tracks touches, left vs right foot balance, kicking velocity, and release times—directly solving weak-foot and finishing analysis on 90%-size goals.",
    tradeoffs:
      "No absolute pitch XY map (measures speed/distance from stride mechanics, not GNSS) and no HR sensor.",
    bestFor: "Improving technical ball involvement, weak-foot usage, and shot velocity.",
  },
  {
    id: "garmin-hrm",
    name: "Garmin Watch + HRM-Pro Plus",
    category: "wearable",
    price: "$250–$600 (+$130 strap)",
    hrAccuracy: "Gold standard (ECG chest strap)",
    positionAccuracy: "Good (1 Hz multi-band GPS on watch)",
    samplingRate: "1 Hz multi-band GPS + live BLE HR broadcast",
    refSafe: true,
    liveWebBle: true,
    tenHzGps: false,
    accessPath: "Live Web Bluetooth HR broadcast + direct .fit/.tcx/.gpx export from Garmin Connect",
    strengths:
      "HRM-Pro Plus records full match HR and running dynamics off-watch when refs ban wrist wearables, then syncs straight into Garmin Connect / TCX.",
    tradeoffs:
      "Without wearing the watch on the pitch, you lose GPS unless paired with a vest pod.",
    bestFor: "Garmin ecosystem users wanting easy TCX/GPX export and off-watch chest strap recording.",
  },
];

export const HARDWARE_STACKS: HardwareStack[] = [
  {
    id: "owned",
    title: "1. Zero New Hardware (What You Own)",
    badge: "Start Sunday",
    cost: "$0 extra (or $54 WHOOP bicep sleeve)",
    devices: ["WHOOP (Bicep / Any-Wear)", "Apple Watch"],
    summary:
      "Keep WHOOP under your jersey for ref-safe HR, Recovery & HRV. Record the match with Apple Watch (WorkOutDoors) for standalone pitch GPS, then import the GPX here.",
    workflow:
      "Pre-match: log WHOOP Recovery → Match: WHOOP BLE HR + Apple Watch Outdoor Soccer → Post-match: 1-tap GPX import into Pitch Pulse.",
  },
  {
    id: "ref-safe-value",
    title: "2. Most Reliable & Ref-Safe Blueprint",
    badge: "Recommended",
    cost: "~$289 one-time (no extra subscription)",
    devices: ["Polar H10 ($90)", "STATSports Apex Athlete ($199)"],
    summary:
      "Zero wrist jewelry, ECG-grade HR + RR recovery stored on-strap, and true 10 Hz GNSS in a compression vest so 68×52m cuts and short sprints stay razor accurate.",
    workflow:
      "Start Polar H10 on-board recording + Apex vest before kickoff → Leave phone on sideline → Sync & drop GPX/HR file after the whistle.",
  },
  {
    id: "technical-pro",
    title: "3. Full Physiological + Technical Stack",
    badge: "Max Insight",
    cost: "~$200–$290",
    devices: ["WHOOP Any-Wear / Polar H10", "Playermaker 2.0"],
    summary:
      "Pairs live HR & recovery with dual-cleat 1000 Hz IMUs to expose weak-foot avoidance, touch count per half, and shot velocity toward the 90%-size goal.",
    workflow:
      "Wear WHOOP sleeve + Playermaker boot straps → Combine HR strain with foot-balance & shot speed post-match.",
  },
];

# Pitch Pulse — How It Works

## What It Does

Pitch Pulse records and analyzes live heart rate, GPS movement, and tagged match events on a horizontal half-pitch 8v8 soccer field (default 68m × 52m with 90%-regulation 6.6m × 2.2m goals). It connects to mainstream wearables via Web Bluetooth and GPX/TCX imports, synthesizes concrete match weaknesses and targeted drills, and lays out a device-partnership hardware blueprint.

## Architecture

```
  Web Bluetooth (0x180D HR+RR) ─┐
  Geolocation + Pitch Corner ───┼──► PitchPulse (tabs + localStorage)
  GPX / TCX File Import ────────┤      ├── LiveRecorder ──► PitchMap (SVG)
  Live Demo Sim (1 Hz) ─────────┘      ├── AnalysisView ──► analysis.ts ──► PerformanceCharts
                                       ├── DevicesPanel ──► DeviceBlueprint
                                       └── SettingsPanel ──► ControlPanel
```

## Frontend

- **State**: pitch dimensions, goal scale (%), athlete HR thresholds, position, and dominant foot live in `useControls(SLUG, CONTROLS)`. Match sessions (`pp:pitch-pulse:sessions`) and GPS corner calibration (`pp:pitch-pulse:calibration`) persist via `usePersistentState` and load after mount.
- **Pitch geometry**: `pitch-math.ts` scales FIFA regulation goals (7.32m × 2.44m) by `goalScale`, projects calibrated lat/lng fixes onto normalized `[0..1]` pitch coordinates, and uses 2D covariance principal-axis alignment (`fitGpsTrackToPitch`) so imported GPX/TCX workouts automatically align horizontally onto the half-pitch.
- **Live sensors**: `sensors.ts` connects to standard BLE GATT Heart Rate Service (`0x180D`, characteristic `0x2A37`, including 16-bit HR and RR intervals) for WHOOP HR Broadcast, Polar H10/Verity Sense, and Garmin HR Broadcast; runs `navigator.geolocation.watchPosition` + Screen Wake Lock for live GPS; and includes `LiveSimEngine` for immediate 1 Hz match simulation.
- **Weakness synthesis**: `analysis.ts` computes 5-minute work-rate splits, Karvonen HR zones, TRIMP strain, 1st-vs-2nd half fade, cardiac drift, 60-second HR recovery, flank/third balance, and Zone 14 occupancy around 90%-size goals, surfacing prioritized weaknesses and a 3-drill training plan.
- **Motion**: expandable weakness cards, device comparisons, and the live event tagger animate open and closed using `collapse` from `lib/motion.ts`; the live position pulse respects `useReducedMotion()`.
- **Responsive & theme**: single centered column (`max-w-2xl`), 44px touch targets below `sm:`, and 100% design-token colors (no hardcoded hex/rgb values) for dark and light modes.
- **Shortcuts**: none.

## API

None. Runs fully client-side with GPX/TCX import and `MatchSession` JSON export so the same schema transfers cleanly to a native iOS/watchOS HealthKit companion.

## AI Usage

None. All spatial, physiological, and weakness synthesis runs deterministically client-side.

## Key Dependencies

- `recharts` — 5-minute distance & heart-rate `ComposedChart`
- `motion` — `AnimatePresence` + `collapse` height transitions and live position pulse
- `lucide-react` — UI icons
- `components/control-panel` — schema-driven settings panel with Randomize & Reset
- shadcn/ui — `Tabs`, `Button`, `Badge`, `Input`, `NativeSelect`, `Progress`, `Slider`, `ToggleGroup`

## Component Tree

```
PitchPulsePage (page.tsx, server)
└── PitchPulse
    ├── LiveRecorder
    │   └── PitchMap
    ├── AnalysisView
    │   ├── PitchMap
    │   └── PerformanceCharts
    ├── DevicesPanel
    │   └── DeviceBlueprint
    └── SettingsPanel
        └── ControlPanel
```

## Error Handling

- Web Bluetooth availability is checked before pairing; unsupported browsers (such as iOS Safari) show a clear explanation and direct the user to GPX/TCX import.
- GPX/TCX XML parsing catches malformed XML and files with fewer than 4 GPS points, surfacing inline errors without disturbing saved matches.
- Speed calculations clamp GPS spikes to 10.5 m/s so satellite jitter cannot fabricate sprint counts.
- Stored sessions and calibration are sanitized on mount (`sanitizeSessions`, `sanitizeCalibration`), falling back to bundled Sunday league sample matches if storage is corrupt or unavailable.

## File Structure

```
app/prototypes/pitch-pulse/
├── page.tsx                 thin server entry
├── metadata.json
├── HOW_IT_WORKS.md
├── types.ts                 telemetry, match, analysis, and device types
├── data.ts                  control schema, device matrix, hardware stacks
├── pitch-math.ts            goal scaling, GPS projection, PCA track fitting
├── sample-matches.ts        3 realistic Sunday league 8v8 sample matches
├── analysis.ts              HR zones, splits, sprints, weakness synthesis
├── parsers.ts               GPX/TCX XML parsers and storage sanitizers
├── sensors.ts               Web Bluetooth HR (0x180D), GPS, Wake Lock, sim
├── pitch-map.tsx            horizontal half-pitch SVG with 4 layers + live
├── performance-charts.tsx   5-min work rate / HR chart and HR zone bars
├── live-recorder.tsx        Match tab: selector, telemetry, recorder, tagger
├── analysis-view.tsx        Analyze tab: KPIs, weaknesses, pitch, drills
├── device-blueprint.tsx     hardware stacks, device comparison, architecture
├── devices-panel.tsx        Devices tab: BLE, GPS calibration, GPX/TCX import
├── settings-panel.tsx       Settings tab: ControlPanel, theme, data reset
└── pitch-pulse.tsx          top-level state, live recording loop, tabs
```

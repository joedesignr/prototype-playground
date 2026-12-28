import { clamp01, pointDistanceMeters } from "./pitch-math";
import type { Position, TelemetryPoint } from "./types";

export type BleHrSample = {
  hr: number;
  rrMs?: number;
};

export type BleConnection = {
  deviceName: string;
  batteryPct?: number;
  disconnect: () => void;
};

type BluetoothNavigator = Navigator & {
  bluetooth?: {
    requestDevice: (options: {
      filters: { services: (string | number)[] }[];
      optionalServices?: (string | number)[];
    }) => Promise<{
      name?: string;
      addEventListener: (event: string, listener: () => void) => void;
      gatt?: {
        connect: () => Promise<{
          disconnect: () => void;
          getPrimaryService: (service: string | number) => Promise<{
            getCharacteristic: (char: string | number) => Promise<{
              startNotifications: () => Promise<void>;
              readValue: () => Promise<DataView>;
              addEventListener: (
                event: string,
                listener: (ev: { target: { value?: DataView } }) => void,
              ) => void;
            }>;
          }>;
        }>;
      };
    }>;
  };
};

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as BluetoothNavigator).bluetooth);
}

/**
 * Parses Bluetooth SIG Heart Rate Measurement characteristic (0x2A37):
 * bit 0 = 16-bit HR, bit 3 = energy expended present, bit 4 = RR-interval(s) present (1/1024s units).
 */
export function parseHeartRateMeasurement(value: DataView): BleHrSample {
  const flags = value.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  const hasEnergy = (flags & 0x08) !== 0;
  const hasRr = (flags & 0x10) !== 0;

  let offset = 1;
  const hr = is16Bit ? value.getUint16(offset, true) : value.getUint8(offset);
  offset += is16Bit ? 2 : 1;
  if (hasEnergy) offset += 2;

  let rrMs: number | undefined;
  if (hasRr && offset + 1 < value.byteLength) {
    const rawRr = value.getUint16(offset, true);
    rrMs = Math.round((rawRr / 1024) * 1000);
  }
  return { hr, rrMs };
}

/**
 * Connects directly to any standard BLE Heart Rate broadcaster:
 * WHOOP (HR Broadcast on), Polar H10 / Verity Sense, Garmin HR Broadcast, Wahoo TICKR.
 */
export async function connectBleHeartRate(
  onSample: (sample: BleHrSample) => void,
  onDisconnect: () => void,
): Promise<BleConnection> {
  const bt = (navigator as BluetoothNavigator).bluetooth;
  if (!bt) {
    throw new Error("Web Bluetooth requires Chrome, Edge, or Android Chrome (iOS Safari blocks BLE GATT).");
  }

  const device = await bt.requestDevice({
    filters: [{ services: ["heart_rate"] }],
    optionalServices: ["battery_service"],
  });

  device.addEventListener("gattserverdisconnected", onDisconnect);

  const server = await device.gatt?.connect();
  if (!server) throw new Error("Could not open GATT server on sensor.");

  const hrService = await server.getPrimaryService("heart_rate");
  const hrChar = await hrService.getCharacteristic("heart_rate_measurement");
  await hrChar.startNotifications();
  hrChar.addEventListener("characteristicvaluechanged", (ev) => {
    const data = ev.target.value;
    if (data) onSample(parseHeartRateMeasurement(data));
  });

  let batteryPct: number | undefined;
  try {
    const batService = await server.getPrimaryService("battery_service");
    const batChar = await batService.getCharacteristic("battery_level");
    const batVal = await batChar.readValue();
    batteryPct = batVal.getUint8(0);
  } catch {
    // Battery service is optional on many HR straps.
  }

  return {
    deviceName: device.name || "BLE Heart Rate Sensor",
    batteryPct,
    disconnect: () => server.disconnect(),
  };
}

export type GpsFix = {
  lat: number;
  lng: number;
  accuracyM: number;
  speedMs: number | null;
};

export function startGpsWatch(
  onFix: (fix: GpsFix) => void,
  onError: (msg: string) => void,
): () => void {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    onError("Geolocation is unavailable in this browser.");
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    (pos) => {
      onFix({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyM: Math.round(pos.coords.accuracy),
        speedMs: pos.coords.speed,
      });
    },
    (err) => {
      onError(err.message || "Location permission denied.");
    },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 10_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

/** Keeps the phone awake during live sideline/vest tracking when supported. */
export async function requestWakeLock(): Promise<(() => void) | null> {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wl) return null;
    const sentinel = await wl.request("screen");
    return () => {
      void sentinel.release();
    };
  } catch {
    return null;
  }
}

/** Stateful 1 Hz live 8v8 match simulator for testing live recording without stepping onto a field. */
export class LiveSimEngine {
  private x = 0.46;
  private y = 0.52;
  private hr = 122;
  private prevSpeed = 1.6;
  private burstTicks = 0;
  private targetX = 0.55;
  private targetY = 0.58;

  step(t: number, position: Position, pitchLength: number, pitchWidth: number): TelemetryPoint {
    if (this.burstTicks <= 0 && Math.random() < 0.16) {
      this.burstTicks = 3 + Math.floor(Math.random() * 4);
      const attack = Math.random() < 0.58;
      this.targetX = attack ? clamp01(0.68 + Math.random() * 0.24) : clamp01(0.16 + Math.random() * 0.24);
      this.targetY = clamp01(0.24 + Math.random() * 0.56);
    }

    const baseX = position === "defender" ? 0.34 : position === "forward" ? 0.68 : 0.5;
    const waveX = Math.sin(t / 14) * 0.22;
    const waveY = Math.cos(t / 11) * 0.22;
    const goalX = this.burstTicks > 0 ? this.targetX : clamp01(baseX + waveX + (Math.random() - 0.5) * 0.08);
    const goalY = this.burstTicks > 0 ? this.targetY : clamp01(0.56 + waveY + (Math.random() - 0.5) * 0.12);

    const maxStepM = this.burstTicks > 0 ? 6.8 : 2.9;
    const dxM = (goalX - this.x) * pitchLength;
    const dyM = (goalY - this.y) * pitchWidth;
    const dist = Math.hypot(dxM, dyM);
    const ratio = dist > maxStepM && dist > 0 ? maxStepM / dist : 1;

    const nextX = clamp01(this.x + (dxM * ratio) / pitchLength);
    const nextY = clamp01(this.y + (dyM * ratio) / pitchWidth);
    const moved = pointDistanceMeters({ x: this.x, y: this.y }, { x: nextX, y: nextY }, pitchLength, pitchWidth);
    const speed = Math.min(8.2, Math.max(1.1, moved));
    const accel = speed - this.prevSpeed;

    const targetHr = Math.min(191, Math.max(126, 138 + speed * 7.8 + (Math.random() - 0.5) * 4));
    this.hr = this.hr + (targetHr - this.hr) * (targetHr > this.hr ? 0.28 : 0.14);

    this.x = nextX;
    this.y = nextY;
    this.prevSpeed = speed;
    if (this.burstTicks > 0) this.burstTicks -= 1;

    return {
      t,
      x: Number(nextX.toFixed(4)),
      y: Number(nextY.toFixed(4)),
      hr: Math.round(this.hr),
      speed: Number(speed.toFixed(2)),
      accel: Number(accel.toFixed(2)),
      rr: Math.round(60_000 / this.hr + (Math.random() - 0.5) * 16),
    };
  }
}

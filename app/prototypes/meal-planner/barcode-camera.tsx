"use client";

import { useEffect, useRef, useState } from "react";
import { cleanBarcode } from "./barcode";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;
const SCAN_EVERY_MS = 250;

type BarcodeCameraProps = { onCode: (code: string) => void };

/** Rear camera with live barcode detection. The stream stops when this unmounts. */
export function BarcodeCamera({ onCode }: BarcodeCameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "live" | "unavailable">("starting");
  const report = useRef(onCode);
  useEffect(() => {
    report.current = onCode;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setState("unavailable");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      } catch {
        return setState("unavailable");
      }
      if (stopped || !video.current) return stream.getTracks().forEach((t) => t.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      setState("live");
      // Native BarcodeDetector is missing in Safari; the ponyfill (ZXing, WebAssembly) works everywhere.
      const { BarcodeDetector } = await import("barcode-detector/ponyfill");
      const detector = new BarcodeDetector({ formats: [...FORMATS] });
      let busy = false;
      timer = setInterval(async () => {
        const el = video.current;
        if (busy || stopped || !el || el.readyState < 2) return;
        busy = true;
        try {
          const found = await detector.detect(el);
          const code = found.map((b) => cleanBarcode(b.rawValue)).find(Boolean);
          if (code && !stopped) {
            stopped = true;
            report.current(code);
          }
        } catch {
          // A frame that can't be read is skipped; the next one usually works.
        } finally {
          busy = false;
        }
      }, SCAN_EVERY_MS);
    }

    void start();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (state === "unavailable") {
    return (
      <p className="rounded-lg bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
        Camera unavailable. Type the number under the barcode instead.
      </p>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-lg bg-muted">
      <video ref={video} muted playsInline aria-label="Camera" className="aspect-[4/3] w-full object-cover" />
      <div aria-hidden className="absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-md border-2 border-primary/70" />
      {state === "starting" && (
        <p className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Starting camera…</p>
      )}
    </div>
  );
}

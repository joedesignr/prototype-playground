"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { collapse } from "@/lib/motion";
import { DEVICE_OPTIONS, HARDWARE_STACKS } from "./data";

type DeviceFilter = "all" | "ref-safe" | "ble" | "10hz";

export function DeviceBlueprint() {
  const [filter, setFilter] = useState<DeviceFilter>("all");
  const [openId, setOpenId] = useState<string | null>("whoop");

  const filtered = DEVICE_OPTIONS.filter((d) => {
    if (filter === "ref-safe") return d.refSafe;
    if (filter === "ble") return d.liveWebBle;
    if (filter === "10hz") return d.tenHzGps;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {/* Recommended Hardware Stacks */}
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Recommended hardware blueprints</h2>
        <div className="flex flex-col gap-3">
          {HARDWARE_STACKS.map((stack) => (
            <div key={stack.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{stack.title}</h3>
                <Badge variant={stack.id === "ref-safe-value" ? "default" : "outline"}>
                  {stack.badge}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {stack.devices.map((dev) => (
                  <Badge key={dev} variant="secondary">
                    {dev}
                  </Badge>
                ))}
                <span className="text-xs text-muted-foreground">{stack.cost}</span>
              </div>
              <p className="text-sm text-muted-foreground">{stack.summary}</p>
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {stack.workflow}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Full Device Comparison Matrix */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Device & partnership comparison</h2>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={0}
            value={filter}
            onValueChange={(v) => {
              if (v === "all" || v === "ref-safe" || v === "ble" || v === "10hz") setFilter(v);
            }}
            aria-label="Filter devices"
            className="w-full sm:w-auto"
          >
            <ToggleGroupItem value="all" className="h-11 flex-1 px-2.5 text-xs sm:h-8 sm:flex-none">
              All ({DEVICE_OPTIONS.length})
            </ToggleGroupItem>
            <ToggleGroupItem value="ref-safe" className="h-11 flex-1 px-2.5 text-xs sm:h-8 sm:flex-none">
              Ref-safe
            </ToggleGroupItem>
            <ToggleGroupItem value="ble" className="h-11 flex-1 px-2.5 text-xs sm:h-8 sm:flex-none">
              Live BLE
            </ToggleGroupItem>
            <ToggleGroupItem value="10hz" className="h-11 flex-1 px-2.5 text-xs sm:h-8 sm:flex-none">
              10 Hz GPS
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-2">
          {filtered.map((dev) => {
            const isOpen = openId === dev.id;
            return (
              <div key={dev.id} className="rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : dev.id)}
                  aria-expanded={isOpen}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium">{dev.name}</span>
                      {dev.refSafe && <Badge variant="outline">Ref-safe</Badge>}
                      {dev.liveWebBle && <Badge variant="secondary">BLE HR</Badge>}
                      {dev.tenHzGps && <Badge variant="secondary">10 Hz</Badge>}
                    </div>
                    <span className="text-xs text-muted-foreground">{dev.price} · {dev.bestFor}</span>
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
                      <div className="flex flex-col gap-2.5 border-t border-border px-4 py-3 text-xs">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div className="rounded-lg bg-muted/40 p-2.5">
                            <p className="text-muted-foreground">Heart rate</p>
                            <p className="mt-0.5 font-medium text-foreground">{dev.hrAccuracy}</p>
                          </div>
                          <div className="rounded-lg bg-muted/40 p-2.5">
                            <p className="text-muted-foreground">Position</p>
                            <p className="mt-0.5 font-medium text-foreground">{dev.positionAccuracy}</p>
                          </div>
                          <div className="rounded-lg bg-muted/40 p-2.5">
                            <p className="text-muted-foreground">Sampling</p>
                            <p className="mt-0.5 font-medium text-foreground">{dev.samplingRate}</p>
                          </div>
                        </div>
                        <p>
                          <span className="font-medium text-foreground">Data access: </span>
                          <span className="text-muted-foreground">{dev.accessPath}</span>
                        </p>
                        <p>
                          <span className="font-medium text-foreground">Strengths: </span>
                          <span className="text-muted-foreground">{dev.strengths}</span>
                        </p>
                        <p>
                          <span className="font-medium text-foreground">Tradeoffs: </span>
                          <span className="text-muted-foreground">{dev.tradeoffs}</span>
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Ingestion Architecture Blueprint */}
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-medium">Unified ingestion blueprint (Web → Native iOS)</h2>
        <div className="flex flex-col gap-2 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="font-medium text-foreground">1a. Live pitch sensors</p>
              <p className="mt-1 text-muted-foreground">
                WHOOP, Polar H10, Garmin via BLE GATT (0x180D HR + RR) and Phone/Vest GPS.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="font-medium text-foreground">1b. Post-match & readiness</p>
              <p className="mt-1 text-muted-foreground">
                Apple Watch GPX / HealthKit, WHOOP API v2 (Recovery, HRV), STATSports / Playermaker.
              </p>
            </div>
          </div>
          <div className="text-center text-muted-foreground" aria-hidden>
            ↓
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <p className="font-medium text-foreground">
              2. Half-pitch projector & unified <code className="text-foreground">MatchSession</code> JSON
            </p>
            <p className="mt-1 text-muted-foreground">
              Auto-aligns GPS tracks to your 68×52m pitch, clamps satellite spikes, merges HR/RR
              with tagged events.
            </p>
          </div>
          <div className="text-center text-muted-foreground" aria-hidden>
            ↓
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <p className="font-medium text-foreground">3. 8v8 weakness synthesis & iOS upgrade path</p>
            <p className="mt-1 text-muted-foreground">
              Computes 2nd-half fade, flank bias, cardiac drift, and Zone 14 exposure on 90%-size
              goals. The exact same schema wraps cleanly into SwiftUI + HealthKit + watchOS{" "}
              <code className="text-foreground">HKWorkoutSession</code> for zero-friction Apple
              Watch sync.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

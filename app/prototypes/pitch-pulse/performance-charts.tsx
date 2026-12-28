"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Progress } from "@/components/ui/progress";
import type { HrZoneStat, SplitBucket } from "./types";

type PerformanceChartsProps = {
  splits: SplitBucket[];
  hrZones: HrZoneStat[];
  halfMinutes: number;
};

export function PerformanceCharts({ splits, hrZones, halfMinutes }: PerformanceChartsProps) {
  const halfLabel = `${Math.floor(halfMinutes / 5) * 5}m`;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium">5-min work rate & heart rate</h3>
          <span className="text-xs text-muted-foreground">Bars: meters · Line: bpm</span>
        </div>
        {splits.length >= 2 ? (
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={splits} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={{ stroke: "var(--border)" }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="dist"
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="hr"
                  orientation="right"
                  domain={[100, 200]}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "0.5rem",
                    color: "var(--foreground)",
                    fontSize: "12px",
                  }}
                />
                <ReferenceLine
                  yAxisId="dist"
                  x={halfLabel}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="3 3"
                />
                <Bar
                  yAxisId="dist"
                  dataKey="distanceM"
                  name="Distance (m)"
                  fill="var(--muted-foreground)"
                  fillOpacity={0.35}
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="hr"
                  type="monotone"
                  dataKey="avgHr"
                  name="Avg HR (bpm)"
                  stroke="var(--foreground)"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: "var(--foreground)" }}
                  activeDot={{ r: 4 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Record or import at least 10 minutes to view 5-minute splits.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">Heart rate zones</h3>
        <div className="flex flex-col gap-2.5">
          {hrZones.map((z) => (
            <div key={z.zone} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span>
                  {z.label}{" "}
                  <span className="text-muted-foreground tabular-nums">({z.rangeBpm})</span>
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {z.minutes}m · {z.pct}%
                </span>
              </div>
              <Progress value={z.pct} className="h-1.5" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

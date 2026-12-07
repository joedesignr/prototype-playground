import { Progress } from "@/components/ui/progress";
import { formatHour, pace } from "./nutrition";
import type { Nutrients, Targets } from "./types";

type DailySummaryProps = {
  consumed: Nutrients;
  targets: Targets;
  hour: number;
  fraction: number;
};

const MACROS = [
  { key: "protein", label: "Protein" },
  { key: "carbs", label: "Carbs" },
  { key: "fat", label: "Fat" },
] as const;

function pct(value: number, target: number) {
  return Math.min(100, (value / target) * 100);
}

export function DailySummary({ consumed, targets, hour, fraction }: DailySummaryProps) {
  const expected = targets.kcal * fraction;
  const status = pace(consumed.kcal, expected, targets.kcal);
  const left = Math.round(targets.kcal - consumed.kcal);
  const diff = Math.abs(Math.round(consumed.kcal - expected));

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-3xl font-semibold tabular-nums">{Math.round(consumed.kcal).toLocaleString()}</p>
          <p className="text-sm text-muted-foreground">of {targets.kcal.toLocaleString()} kcal</p>
        </div>
        <p className="text-right text-sm text-muted-foreground">
          <span className="text-foreground tabular-nums">{left >= 0 ? left.toLocaleString() : `+${(-left).toLocaleString()}`}</span>{" "}
          {left >= 0 ? "left" : "over"}
        </p>
      </div>
      <div className="relative">
        <Progress value={pct(consumed.kcal, targets.kcal)} className="h-2" />
        <div
          className="absolute -top-1 h-4 w-0.5 rounded bg-muted-foreground"
          style={{ left: `${fraction * 100}%` }}
          aria-hidden
        />
      </div>
      <p className="text-sm text-muted-foreground">
        {formatHour(hour)}:{" "}
        {status === "on"
          ? "on pace for the day."
          : `${diff.toLocaleString()} kcal ${status === "ahead" ? "ahead of" : "behind"} pace.`}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {MACROS.map(({ key, label }) => (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span>{label}</span>
              <span className="text-muted-foreground tabular-nums">
                {Math.round(consumed[key])}/{Math.round(targets[key])}g
              </span>
            </div>
            <Progress value={pct(consumed[key], targets[key])} />
          </div>
        ))}
      </div>
    </section>
  );
}

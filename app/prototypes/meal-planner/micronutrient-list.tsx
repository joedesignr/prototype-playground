import { Progress } from "@/components/ui/progress";
import { MICRO_KEYS, NUTRIENT_INFO } from "./data";
import type { Nutrients, Targets } from "./types";

type MicronutrientListProps = { consumed: Nutrients; targets: Targets };

function fmt(n: number) {
  return n >= 100 ? Math.round(n).toLocaleString() : n >= 10 ? n.toFixed(0) : n.toFixed(1);
}

export function MicronutrientList({ consumed, targets }: MicronutrientListProps) {
  return (
    <section aria-label="Vitamins and minerals" className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
      {MICRO_KEYS.map((key) => {
        const info = NUTRIENT_INFO[key];
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="flex justify-between text-xs">
              <span>{info.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {fmt(consumed[key])} / {fmt(targets[key])} {info.unit}
              </span>
            </div>
            <Progress value={Math.min(100, (consumed[key] / targets[key]) * 100)} />
          </div>
        );
      })}
    </section>
  );
}

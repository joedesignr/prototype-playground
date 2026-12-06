"use client";

import { RotateCcw, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ControlField } from "./control-field";
import type { ControlSchema } from "./schema";
import type { Controls } from "./use-controls";

export function ControlPanel<S extends ControlSchema>({ controls }: { controls: Controls<S> }) {
  const { schema, values, set, reset, randomize } = controls;

  return (
    <div className="flex flex-col gap-4">
      {(Object.keys(schema) as (keyof S & string)[]).map((key) => (
        <ControlField
          key={key}
          control={schema[key]}
          value={values[key]}
          onChange={(value) => set(key, value)}
        />
      ))}
      <div className="flex gap-2 pt-2">
        <Button
          variant="outline"
          onClick={randomize}
          className="h-11 flex-1 sm:h-8"
          aria-label="Randomize"
        >
          <Shuffle />
          <span className="hidden sm:inline">Randomize</span>
        </Button>
        <Button variant="ghost" onClick={reset} className="h-11 flex-1 sm:h-8" aria-label="Reset">
          <RotateCcw />
          <span className="hidden sm:inline">Reset</span>
        </Button>
      </div>
    </div>
  );
}

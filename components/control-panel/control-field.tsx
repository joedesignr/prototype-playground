"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Control } from "./schema";

type ControlFieldProps = {
  control: Control;
  value: unknown;
  onChange: (value: never) => void;
};

export function ControlField({ control, value, onChange }: ControlFieldProps) {
  const id = useId();
  const change = onChange as (value: unknown) => void;

  if (control.type === "toggle") {
    return (
      <div className="flex min-h-11 items-center justify-between gap-4 sm:min-h-8">
        <Label htmlFor={id}>{control.label}</Label>
        <Switch id={id} checked={value as boolean} onCheckedChange={change} />
      </div>
    );
  }

  if (control.type === "select") {
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{control.label}</Label>
        {/* className lands on NativeSelect's wrapper, so the inner <select> is sized via [&_select]. */}
        <NativeSelect
          id={id}
          value={value as string}
          onChange={(e) => change(e.target.value)}
          className="w-full [&_select]:h-11 sm:[&_select]:h-8"
        >
          {control.options.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-4">
        <Label htmlFor={id}>{control.label}</Label>
        <span className="text-sm tabular-nums text-muted-foreground">
          {value as number}
          {control.unit}
        </span>
      </div>
      <Slider
        id={id}
        min={control.min}
        max={control.max}
        step={control.step}
        value={[value as number]}
        onValueChange={([next]) => change(next)}
        className="h-11 sm:h-8"
      />
    </div>
  );
}

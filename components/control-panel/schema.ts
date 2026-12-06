/**
 * Control panels are defined as a schema. From one schema you get typed values,
 * defaults, localStorage persistence, Reset, and Randomize. Keep this file
 * React-free so the logic stays testable.
 */

type BaseControl = {
  label: string;
  /** Set false to keep this control fixed when the user hits Randomize. */
  randomize?: boolean;
};

export type SliderControl = BaseControl & {
  type: "slider";
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
};

export type ToggleControl = BaseControl & {
  type: "toggle";
  default: boolean;
};

export type SelectControl<Value extends string = string> = BaseControl & {
  type: "select";
  options: readonly { value: Value; label: string }[];
  default: Value;
};

export type Control = SliderControl | ToggleControl | SelectControl;
export type ControlSchema = Record<string, Control>;

export type ControlValue<C extends Control> = C extends SliderControl
  ? number
  : C extends ToggleControl
    ? boolean
    : C extends SelectControl<infer V>
      ? V
      : never;

export type ControlValues<S extends ControlSchema> = { [K in keyof S]: ControlValue<S[K]> };

/** Identity helper that keeps literal option values for precise types. */
export function defineControls<const S extends ControlSchema>(schema: S): S {
  return schema;
}

function decimals(step: number) {
  const [, fraction = ""] = String(step).split(".");
  return fraction.length;
}

export function snapToStep(control: SliderControl, value: number): number {
  const clamped = Math.min(control.max, Math.max(control.min, value));
  const snapped = control.min + Math.round((clamped - control.min) / control.step) * control.step;
  return Number(Math.min(control.max, snapped).toFixed(decimals(control.step)));
}

export function defaultValues<S extends ControlSchema>(schema: S): ControlValues<S> {
  const values: Record<string, unknown> = {};
  for (const [key, control] of Object.entries(schema)) values[key] = control.default;
  return values as ControlValues<S>;
}

function randomValue(control: Control, random: () => number): unknown {
  switch (control.type) {
    case "slider":
      return snapToStep(control, control.min + random() * (control.max - control.min));
    case "toggle":
      return random() < 0.5;
    case "select":
      return control.options[Math.floor(random() * control.options.length)]?.value ?? control.default;
  }
}

export function randomizeValues<S extends ControlSchema>(
  schema: S,
  current: ControlValues<S>,
  random: () => number = Math.random,
): ControlValues<S> {
  const next: Record<string, unknown> = { ...current };
  for (const [key, control] of Object.entries(schema)) {
    if (control.randomize !== false) next[key] = randomValue(control, random);
  }
  return next as ControlValues<S>;
}

/** Repairs stored values: unknown keys dropped, wrong types or out-of-range values reset. */
export function sanitizeValues<S extends ControlSchema>(schema: S, stored: unknown): ControlValues<S> {
  const source = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const values: Record<string, unknown> = {};
  for (const [key, control] of Object.entries(schema)) {
    const value = source[key];
    if (control.type === "slider" && typeof value === "number" && Number.isFinite(value)) {
      values[key] = snapToStep(control, value);
    } else if (control.type === "toggle" && typeof value === "boolean") {
      values[key] = value;
    } else if (
      control.type === "select" &&
      control.options.some((option) => option.value === value)
    ) {
      values[key] = value;
    } else {
      values[key] = control.default;
    }
  }
  return values as ControlValues<S>;
}

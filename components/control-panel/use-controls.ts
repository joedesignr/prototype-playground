"use client";

import { useCallback, useMemo } from "react";
import { usePersistentState } from "@/hooks/use-persistent-state";
import {
  defaultValues,
  randomizeValues,
  sanitizeValues,
  type ControlSchema,
  type ControlValues,
} from "./schema";

export type Controls<S extends ControlSchema> = {
  schema: S;
  values: ControlValues<S>;
  set: <K extends keyof S>(key: K, value: ControlValues<S>[K]) => void;
  reset: () => void;
  randomize: () => void;
};

/**
 * Typed control values persisted under `pp:<namespace>:controls`.
 * Pass a module-level schema (not one rebuilt every render).
 */
export function useControls<S extends ControlSchema>(namespace: string, schema: S): Controls<S> {
  const [values, setValues] = usePersistentState(
    namespace,
    "controls",
    defaultValues(schema),
    (stored) => sanitizeValues(schema, stored),
  );

  const set = useCallback(
    <K extends keyof S>(key: K, value: ControlValues<S>[K]) =>
      setValues((current) => ({ ...current, [key]: value })),
    [setValues],
  );
  const reset = useCallback(() => setValues(defaultValues(schema)), [schema, setValues]);
  const randomize = useCallback(
    () => setValues((current) => randomizeValues(schema, current)),
    [schema, setValues],
  );

  return useMemo(
    () => ({ schema, values, set, reset, randomize }),
    [schema, values, set, reset, randomize],
  );
}

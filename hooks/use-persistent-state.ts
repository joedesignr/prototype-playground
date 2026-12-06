"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { readStorage, writeStorage } from "@/lib/storage";

/**
 * useState that persists to namespaced localStorage. Renders `initial` on the
 * server and first client render, then loads the stored value on mount, so
 * there's no hydration mismatch. `sanitize` rejects or repairs stale shapes.
 */
export function usePersistentState<T>(
  namespace: string,
  name: string,
  initial: T,
  sanitize?: (stored: unknown) => T | undefined,
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState(initial);
  const [loaded, setLoaded] = useState(false);
  const sanitizeRef = useRef(sanitize);

  useEffect(() => {
    const stored = readStorage<unknown>(namespace, name);
    if (stored !== undefined) {
      const next = sanitizeRef.current ? sanitizeRef.current(stored) : (stored as T);
      if (next !== undefined) setValue(next);
    }
    setLoaded(true);
  }, [namespace, name]);

  useEffect(() => {
    if (loaded) writeStorage(namespace, name, value);
  }, [loaded, namespace, name, value]);

  return [value, setValue, loaded];
}

/**
 * Safe, namespaced localStorage. Every prototype passes its own slug as the
 * namespace so keys never collide. Never call these during server render.
 */
function key(namespace: string, name: string) {
  return `pp:${namespace}:${name}`;
}

export function readStorage<T>(namespace: string, name: string): T | undefined {
  try {
    const raw = window.localStorage.getItem(key(namespace, name));
    return raw === null ? undefined : (JSON.parse(raw) as T);
  } catch {
    return undefined;
  }
}

export function writeStorage(namespace: string, name: string, value: unknown) {
  try {
    window.localStorage.setItem(key(namespace, name), JSON.stringify(value));
  } catch {
    // Storage can be full, disabled, or blocked (private mode); the app keeps working in memory.
  }
}

export function removeStorage(namespace: string, name: string) {
  try {
    window.localStorage.removeItem(key(namespace, name));
  } catch {
    // See writeStorage.
  }
}

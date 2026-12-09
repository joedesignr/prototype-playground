import { readStorage, writeStorage } from "@/lib/storage";
import { fromOpenFoodFacts, productUrl, sanitizeProduct } from "./barcode";
import { SLUG } from "./data";
import type { Product } from "./types";

const KEY = "products";
const MAX_PRODUCTS = 300;

/**
 * Scanned products saved on this device, newest last. Read and written at lookup time rather than
 * held in React state, so several scanners on the page never overwrite each other's saves.
 */
function savedProducts(): Product[] {
  const stored = readStorage<unknown>(SLUG, KEY);
  return Array.isArray(stored) ? stored.flatMap((p) => sanitizeProduct(p) ?? []) : [];
}

function save(product: Product) {
  const rest = savedProducts().filter((p) => p.code !== product.code);
  writeStorage(SLUG, KEY, [...rest, product].slice(-MAX_PRODUCTS));
}

export type Lookup = { status: "found"; product: Product } | { status: "missing" } | { status: "offline" };

/** Saved product first (works offline, costs nothing), then Open Food Facts. */
export async function lookupProduct(code: string, signal?: AbortSignal): Promise<Lookup> {
  const saved = savedProducts().find((p) => p.code === code);
  if (saved) return { status: "found", product: saved };
  try {
    const response = await fetch(productUrl(code), { signal });
    if (response.status === 404) return { status: "missing" };
    if (!response.ok) return { status: "offline" };
    const product = fromOpenFoodFacts(code, await response.json());
    if (!product) return { status: "missing" };
    save(product);
    return { status: "found", product };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { status: "offline" };
  }
}

import { sanitizeSteps, type RecipeSteps } from "./recipe-steps";

/**
 * Steps travel inside the link's #fragment (deflated, base64url) so whoever opens a shared recipe
 * sees the same method without an AI account. The fragment never reaches the server.
 */
const KEY = "steps=";

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const body = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export async function encodeSteps(steps: RecipeSteps): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(steps));
  return KEY + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

export async function decodeSteps(hash: string): Promise<RecipeSteps | undefined> {
  const raw = hash.replace(/^#/, "");
  if (!raw.startsWith(KEY)) return undefined;
  try {
    const bytes = await pipe(fromBase64Url(raw.slice(KEY.length)), new DecompressionStream("deflate-raw"));
    return sanitizeSteps(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return undefined;
  }
}

/** The page URL without its fragment, plus the steps when there are some. */
export async function shareUrl(href: string, steps: RecipeSteps | undefined): Promise<string> {
  const base = href.split("#")[0];
  return steps ? `${base}#${await encodeSteps(steps)}` : base;
}

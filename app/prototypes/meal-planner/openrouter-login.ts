/**
 * OpenRouter OAuth PKCE (browser side). The verifier and state live in sessionStorage only for
 * the round trip to openrouter.ai; the server exchanges the code and keeps the resulting key.
 */
const PENDING = "pp:meal-planner:openrouter-pkce";

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomString(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function startOpenRouterLogin() {
  const codeVerifier = randomString();
  const state = randomString();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  try {
    window.sessionStorage.setItem(PENDING, JSON.stringify({ codeVerifier, state }));
  } catch {
    throw new Error("Your browser blocked storage needed to sign in. Try the API key option.");
  }
  const url = new URL("https://openrouter.ai/auth");
  url.searchParams.set("callback_url", `${window.location.origin}${window.location.pathname}`);
  url.searchParams.set("code_challenge", base64Url(new Uint8Array(digest)));
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);
  url.searchParams.set("key_label", "Meal Planner");
  window.location.assign(url.toString());
}

export type OpenRouterCallback = { code: string; codeVerifier: string } | { error: string } | null;

/** Reads (and strips from the URL) an OpenRouter redirect back to this page. Null when there is none. */
export function takeOpenRouterCallback(): OpenRouterCallback {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  if (!code) return null;
  const state = url.searchParams.get("state");
  url.searchParams.delete("code");
  url.searchParams.delete("state");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);

  let pending: { codeVerifier?: unknown; state?: unknown } | null = null;
  try {
    pending = JSON.parse(window.sessionStorage.getItem(PENDING) ?? "null");
    window.sessionStorage.removeItem(PENDING);
  } catch {
    pending = null;
  }
  if (!pending || typeof pending.codeVerifier !== "string" || pending.state !== state) {
    return { error: "That sign-in didn't start here. Try again." };
  }
  return { code, codeVerifier: pending.codeVerifier };
}

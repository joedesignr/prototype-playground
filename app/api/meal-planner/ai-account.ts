import type { NextResponse } from "next/server";

/**
 * The visitor's own AI credentials, kept in an encrypted httpOnly cookie scoped to this
 * prototype's API. Nothing is stored server-side, and page scripts can never read the key.
 */
export type Provider = "openrouter" | "anthropic";
export type AiAccount = { provider: Provider; key: string };

const COOKIE = "pp_meal_ai";
const COOKIE_PATH = "/api/meal-planner";
const MAX_AGE = 60 * 60 * 24 * 90;

function secret(): string | undefined {
  const password = process.env.SITE_PASSWORD;
  if (password) return password;
  return process.env.NODE_ENV === "production" ? undefined : "local-development-only";
}

async function aesKey(): Promise<CryptoKey | undefined> {
  const s = secret();
  if (!s) return undefined;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`meal-planner-ai:${s}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export async function sealAccount(account: AiAccount): Promise<string | undefined> {
  const key = await aesKey();
  if (!key) return undefined;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(account));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data));
  return `${toBase64Url(iv)}.${toBase64Url(sealed)}`;
}

export async function readAccount(request: Request): Promise<AiAccount | null> {
  const raw = request.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!raw) return null;
  try {
    const key = await aesKey();
    const [iv, sealed] = raw.split(".");
    if (!key || !iv || !sealed) return null;
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(iv, "base64url") },
      key,
      Buffer.from(sealed, "base64url"),
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as Partial<AiAccount>;
    if ((parsed.provider === "openrouter" || parsed.provider === "anthropic") && typeof parsed.key === "string") {
      return { provider: parsed.provider, key: parsed.key };
    }
    return null;
  } catch {
    return null;
  }
}

export function setAccountCookie(response: NextResponse, sealed: string) {
  response.cookies.set(COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: COOKIE_PATH,
    maxAge: MAX_AGE,
  });
}

export function clearAccountCookie(response: NextResponse) {
  response.cookies.set(COOKIE, "", { httpOnly: true, path: COOKIE_PATH, maxAge: 0 });
}

import type { NextResponse } from "next/server";

/**
 * The visitor's own AI credentials, kept in an encrypted httpOnly cookie scoped to this
 * prototype's API. Nothing is stored server-side, and page scripts can never read the keys.
 */
export const PROVIDERS = ["gemini", "openrouter", "anthropic", "openai", "xai"] as const;
export type Provider = (typeof PROVIDERS)[number];
export type AiAccount = { provider: Provider; key: string };

const COOKIE = "pp_meal_ai";
const COOKIE_PATH = "/api/meal-planner";
const MAX_AGE = 60 * 60 * 24 * 90;

export function isProvider(value: unknown): value is Provider {
  return typeof value === "string" && (PROVIDERS as readonly string[]).includes(value);
}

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

async function seal(accounts: AiAccount[]): Promise<string | undefined> {
  const key = await aesKey();
  if (!key) return undefined;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(accounts));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data));
  return `${Buffer.from(iv).toString("base64url")}.${Buffer.from(sealed).toString("base64url")}`;
}

/** Connected accounts in the order they were added; at most one per provider. */
export async function readAccounts(request: Request): Promise<AiAccount[]> {
  const raw = request.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!raw) return [];
  try {
    const key = await aesKey();
    const [iv, sealed] = raw.split(".");
    if (!key || !iv || !sealed) return [];
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(iv, "base64url") },
      key,
      Buffer.from(sealed, "base64url"),
    );
    const parsed: unknown = JSON.parse(new TextDecoder().decode(plain));
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const accounts: AiAccount[] = [];
    for (const item of list) {
      const { provider, key: k } = (item ?? {}) as Partial<AiAccount>;
      if (isProvider(provider) && typeof k === "string" && !accounts.some((a) => a.provider === provider)) {
        accounts.push({ provider, key: k });
      }
    }
    return accounts;
  } catch {
    return [];
  }
}

/** Writes the cookie, or clears it when no accounts are left. Returns false if it can't encrypt. */
export async function writeAccounts(response: NextResponse, accounts: AiAccount[]): Promise<boolean> {
  if (accounts.length === 0) {
    response.cookies.set(COOKIE, "", { httpOnly: true, path: COOKIE_PATH, maxAge: 0 });
    return true;
  }
  const sealed = await seal(accounts);
  if (!sealed) return false;
  response.cookies.set(COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: COOKIE_PATH,
    maxAge: MAX_AGE,
  });
  return true;
}

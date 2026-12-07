import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { clearAccountCookie, readAccount, sealAccount, setAccountCookie, type AiAccount } from "../ai-account";
import { openRouterBase } from "../vision";

type ConnectBody =
  | { provider: "openrouter"; code: string; codeVerifier: string }
  | { provider: "anthropic"; key: string };

function readBody(body: unknown): ConnectBody | undefined {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.provider === "openrouter" && typeof b.code === "string" && typeof b.codeVerifier === "string") {
    if (b.code.length > 0 && b.code.length < 512 && b.codeVerifier.length >= 43 && b.codeVerifier.length <= 128) {
      return { provider: "openrouter", code: b.code, codeVerifier: b.codeVerifier };
    }
  }
  if (b.provider === "anthropic" && typeof b.key === "string") {
    const key = b.key.trim();
    if (key.startsWith("sk-ant-") && key.length < 300) return { provider: "anthropic", key };
  }
  return undefined;
}

/** Exchanges the OAuth PKCE code for a key on the user's OpenRouter account. */
async function exchangeOpenRouterCode(code: string, codeVerifier: string): Promise<AiAccount | Response> {
  const response = await fetch(`${openRouterBase()}/auth/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: codeVerifier, code_challenge_method: "S256" }),
  }).catch(() => null);
  if (!response) return Response.json({ error: "Couldn't reach OpenRouter. Try again." }, { status: 502 });
  if (response.status === 400 || response.status === 403) {
    return Response.json({ error: "OpenRouter sign-in expired or was cancelled. Try again." }, { status: 400 });
  }
  const body = (await response.json().catch(() => null)) as { key?: unknown } | null;
  if (!response.ok || typeof body?.key !== "string") {
    console.error("meal-planner openrouter exchange failed", response.status);
    return Response.json({ error: "Couldn't finish signing in to OpenRouter. Try again." }, { status: 502 });
  }
  return { provider: "openrouter", key: body.key };
}

/** A cheap, free call that proves the key works before we keep it. */
async function checkAnthropicKey(key: string): Promise<AiAccount | Response> {
  try {
    await new Anthropic({ apiKey: key }).models.list({ limit: 1 });
    return { provider: "anthropic", key };
  } catch (error) {
    if (error instanceof Anthropic.APIError && (error.status === 401 || error.status === 403)) {
      return Response.json({ error: "Anthropic didn't accept that key." }, { status: 400 });
    }
    console.error("meal-planner anthropic key check failed", error instanceof Anthropic.APIError ? error.status : error);
    return Response.json({ error: "Couldn't reach Anthropic to check the key. Try again." }, { status: 502 });
  }
}

export async function GET(request: Request) {
  const account = await readAccount(request);
  return Response.json({ provider: account?.provider ?? null });
}

export async function POST(request: Request) {
  try {
    const body = readBody(await request.json().catch(() => null));
    if (!body) return Response.json({ error: "That doesn't look like a valid sign-in or API key." }, { status: 400 });

    const result =
      body.provider === "openrouter"
        ? await exchangeOpenRouterCode(body.code, body.codeVerifier)
        : await checkAnthropicKey(body.key);
    if (result instanceof Response) return result;

    const sealed = await sealAccount(result);
    if (!sealed) return Response.json({ error: "SITE_PASSWORD is not set on the server." }, { status: 500 });
    const response = NextResponse.json({ provider: result.provider });
    setAccountCookie(response, sealed);
    return response;
  } catch (error) {
    console.error("meal-planner connect error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ provider: null });
  clearAccountCookie(response);
  return response;
}

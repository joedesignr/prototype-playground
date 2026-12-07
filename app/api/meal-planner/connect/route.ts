import { NextResponse } from "next/server";
import { isProvider, readAccounts, writeAccounts, type AiAccount, type Provider } from "../ai-account";
import { checkKey, openRouterBase } from "../providers";

type ConnectBody =
  | { provider: "openrouter"; code: string; codeVerifier: string }
  | { provider: Exclude<Provider, "openrouter">; key: string };

function readBody(body: unknown): ConnectBody | undefined {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.provider === "openrouter") {
    if (typeof b.code !== "string" || typeof b.codeVerifier !== "string") return undefined;
    if (b.code.length > 0 && b.code.length < 512 && b.codeVerifier.length >= 43 && b.codeVerifier.length <= 128) {
      return { provider: "openrouter", code: b.code, codeVerifier: b.codeVerifier };
    }
    return undefined;
  }
  if (isProvider(b.provider) && b.provider !== "openrouter" && typeof b.key === "string") {
    const key = b.key.trim();
    if (key.length >= 10 && key.length < 300 && !/\s/.test(key)) return { provider: b.provider, key };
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

const NAME: Record<Provider, string> = {
  gemini: "Google",
  openrouter: "OpenRouter",
  anthropic: "Anthropic",
  openai: "OpenAI",
  xai: "xAI",
};

async function respond(accounts: AiAccount[]) {
  const response = NextResponse.json({ providers: accounts.map((a) => a.provider) });
  if (!(await writeAccounts(response, accounts))) {
    return Response.json({ error: "SITE_PASSWORD is not set on the server." }, { status: 500 });
  }
  return response;
}

export async function GET(request: Request) {
  const accounts = await readAccounts(request);
  return Response.json({ providers: accounts.map((a) => a.provider) });
}

export async function POST(request: Request) {
  try {
    const body = readBody(await request.json().catch(() => null));
    if (!body) return Response.json({ error: "That doesn't look like a valid sign-in or API key." }, { status: 400 });

    let account: AiAccount;
    if (body.provider === "openrouter") {
      const result = await exchangeOpenRouterCode(body.code, body.codeVerifier);
      if (result instanceof Response) return result;
      account = result;
    } else {
      const check = await checkKey(body.provider, body.key);
      if (check === "invalid") return Response.json({ error: `${NAME[body.provider]} didn't accept that key.` }, { status: 400 });
      if (check === "unreachable") {
        return Response.json({ error: `Couldn't reach ${NAME[body.provider]} to check the key. Try again.` }, { status: 502 });
      }
      account = { provider: body.provider, key: body.key };
    }

    const accounts = (await readAccounts(request)).filter((a) => a.provider !== account.provider);
    return respond([...accounts, account]);
  } catch (error) {
    console.error("meal-planner connect error", error);
    return Response.json({ error: "Something went wrong." }, { status: 500 });
  }
}

/** `?provider=<id>` forgets one account; no parameter forgets them all. */
export async function DELETE(request: Request) {
  const provider = new URL(request.url).searchParams.get("provider");
  const accounts = isProvider(provider) ? (await readAccounts(request)).filter((a) => a.provider !== provider) : [];
  return respond(accounts);
}

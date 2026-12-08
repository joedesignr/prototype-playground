import Anthropic from "@anthropic-ai/sdk";
import type { AiAccount, Provider } from "./ai-account";

export type Photo = { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string };

export const MODELS = {
  gemini: "gemini-3.8-flash",
  openrouterFree: "google/gemma-4-31b-it:free",
  openrouter: "anthropic/claude-sonnet-5.5",
  anthropic: "claude-sonnet-5-5",
  openai: "gpt-6.2-sol",
  xai: "grok-4.7",
} as const;

const MAX_TOKENS = 2000;
/** Longest wait we accept for a per-minute free quota to refill before moving on. */
const MAX_RETRY_WAIT_MS = 10_000;

const base = {
  openrouter: () => process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
  openai: () => process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
  xai: () => process.env.XAI_BASE_URL ?? "https://api.x.ai/v1",
  gemini: () => process.env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta",
};
export const openRouterBase = base.openrouter;

type Outcome =
  | { kind: "ok"; text: string }
  /** A free quota is used up for now. */
  | { kind: "limit" }
  /** The provider refused the key itself; it should be forgotten. */
  | { kind: "rejected"; message: string }
  | { kind: "credits"; message: string }
  | { kind: "rate"; message: string }
  | { kind: "failed"; message: string };

type Call = { key: string; system: string; photos: Photo[]; prompt: string };

const NAME: Record<Provider, string> = {
  gemini: "Google Gemini",
  openrouter: "OpenRouter",
  anthropic: "Anthropic",
  openai: "OpenAI",
  xai: "xAI",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const dataUrl = (p: Photo) => `data:${p.mediaType};base64,${p.data}`;

async function readError(response: Response): Promise<string> {
  return response.text().catch(() => "");
}

/** A short reason safe to show. Provider bodies can be huge and must never include the key. */
function failureMessage(provider: Provider, status: number, body: string): string {
  let detail = "";
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown; status?: unknown } };
    if (typeof parsed.error?.message === "string") detail = parsed.error.message;
    else if (typeof parsed.error?.status === "string") detail = parsed.error.status;
  } catch {
    detail = "";
  }
  detail = detail
    .replace(/AIza[\w-]{10,}/g, "")
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  console.error(`meal-planner ${provider} call failed`, status, detail);
  if (/image|mime|decode|inline data/i.test(detail)) return "That photo couldn't be read. Try another one.";
  if (status === 404 || /not found|is not found|not supported/i.test(detail)) {
    return `${NAME[provider]} couldn't scan that photo. Try again.`;
  }
  if (status === 400) return `${NAME[provider]} rejected the scan. Try again.`;
  return "Couldn't read the photos. Try again.";
}

function httpOutcome(provider: Provider, status: number, body: string): Outcome {
  if (status === 401 || status === 402 || status === 429) console.error(`meal-planner ${provider} call failed`, status);
  if (status === 401) return { kind: "rejected", message: `${NAME[provider]} rejected your API key.` };
  if (status === 402 || /credit|quota|billing|balance/i.test(body)) {
    return { kind: "credits", message: `Your ${NAME[provider]} account is out of credits.` };
  }
  if (status === 429) return { kind: "rate", message: `${NAME[provider]} is rate limiting your key. Try again shortly.` };
  return { kind: "failed", message: failureMessage(provider, status, body) };
}

async function callAnthropic({ key, system, photos, prompt }: Call): Promise<Outcome> {
  try {
    const message = await new Anthropic({ apiKey: key }).messages.create({
      model: MODELS.anthropic,
      max_tokens: MAX_TOKENS,
      system,
      messages: [
        {
          role: "user",
          content: [
            ...photos.map((p) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: p.mediaType, data: p.data },
            })),
            { type: "text" as const, text: prompt },
          ],
        },
      ],
    });
    return { kind: "ok", text: message.content.map((b) => (b.type === "text" ? b.text : "")).join("") };
  } catch (error) {
    if (!(error instanceof Anthropic.APIError)) throw error;
    if (error.status === 403) return { kind: "rejected", message: "Anthropic rejected your API key." };
    return httpOutcome("anthropic", error.status ?? 0, error.message);
  }
}

async function callOpenRouter(call: Call, model: string, free: boolean): Promise<Outcome> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${base.openrouter()}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${call.key}`, "Content-Type": "application/json", "X-Title": "Meal Planner" },
      body: JSON.stringify({
        model,
        max_tokens: MAX_TOKENS,
        messages: [
          { role: "system", content: call.system },
          {
            role: "user",
            content: [
              ...call.photos.map((p) => ({ type: "image_url", image_url: { url: dataUrl(p) } })),
              { type: "text", text: call.prompt },
            ],
          },
        ],
      }),
    });
    if (response.ok) {
      const body = (await response.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[] } | null;
      const content = body?.choices?.[0]?.message?.content;
      return typeof content === "string" ? { kind: "ok", text: content } : { kind: "failed", message: "Couldn't read the photos. Try again." };
    }
    if (free && response.status === 429) {
      // The daily cap was checked up front, so this is the 20-per-minute cap; wait once if it's short.
      const reset = Number(response.headers.get("x-ratelimit-reset"));
      const wait = Number.isFinite(reset) && reset > 0 ? reset - Date.now() : MAX_RETRY_WAIT_MS + 1;
      if (attempt === 0 && wait <= MAX_RETRY_WAIT_MS) {
        await sleep(Math.max(wait, 500));
        continue;
      }
      return { kind: "limit" };
    }
    if (response.status === 403) return { kind: "rejected", message: "OpenRouter rejected your key." };
    return httpOutcome("openrouter", response.status, await readError(response));
  }
}

/** Free-model requests left today on this OpenRouter key, or undefined if OpenRouter didn't say. */
async function openRouterFreeRemaining(key: string): Promise<number | undefined> {
  const response = await fetch(`${base.openrouter()}/key`, { headers: { Authorization: `Bearer ${key}` } }).catch(
    () => null,
  );
  if (!response?.ok) return undefined;
  const body = (await response.json().catch(() => null)) as {
    data?: { free_model_daily_requests?: { remaining?: unknown } };
  } | null;
  const remaining = body?.data?.free_model_daily_requests?.remaining;
  return typeof remaining === "number" ? remaining : undefined;
}

/** OpenAI and xAI both speak the Responses API. */
async function callResponses(provider: "openai" | "xai", { key, system, photos, prompt }: Call): Promise<Outcome> {
  const response = await fetch(`${base[provider]()}/responses`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELS[provider],
      input: [
        { role: "system", content: system },
        {
          role: "user",
          content: [
            ...photos.map((p) => ({ type: "input_image", image_url: dataUrl(p) })),
            { type: "input_text", text: prompt },
          ],
        },
      ],
    }),
  });
  if (!response.ok) return httpOutcome(provider, response.status, await readError(response));
  const body = (await response.json().catch(() => null)) as {
    output?: { type?: string; content?: { type?: string; text?: unknown }[] }[];
  } | null;
  const text = (body?.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .map((part) => (part.type === "output_text" && typeof part.text === "string" ? part.text : ""))
    .join("");
  return text ? { kind: "ok", text } : { kind: "failed", message: "Couldn't read the photos. Try again." };
}

/** OpenAPI schema. `responseSchema` is what Gemini enforces; `responseJsonSchema` is not. */
const SCAN_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          foodId: { type: "string", nullable: true },
        },
        required: ["name", "foodId"],
      },
    },
  },
  required: ["items"],
};

type GeminiPart = { text?: unknown; thought?: unknown };
type GeminiBody = {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

function geminiRequest(system: string, photos: Photo[], prompt: string, mode: "schema" | "plain") {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: [
      {
        role: "user",
        parts: [...photos.map((p) => ({ inlineData: { mimeType: p.mediaType, data: p.data } })), { text: prompt }],
      },
    ],
    generationConfig: {
      // Thinking tokens count against maxOutputTokens. A low cap comes back empty.
      thinkingConfig: { thinkingLevel: "LOW" },
      ...(mode === "schema"
        ? { responseMimeType: "application/json", responseSchema: SCAN_SCHEMA }
        : {}),
    },
  };
}

function geminiOutcome(body: GeminiBody | null): Outcome {
  const block = body?.promptFeedback?.blockReason;
  if (block && block !== "BLOCK_REASON_UNSPECIFIED") {
    return { kind: "failed", message: "Google blocked that photo. Try another one." };
  }
  const candidate = body?.candidates?.[0];
  // The food list can sit in a thought part. Empty parts are just the thought signature.
  const text = (candidate?.content?.parts ?? [])
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .filter(Boolean)
    .join("\n");
  if (text) return { kind: "ok", text };
  if (candidate?.finishReason === "MAX_TOKENS") return { kind: "failed", message: "The scan was cut off. Try again." };
  const reason = candidate?.finishReason ? ` (${candidate.finishReason})` : "";
  return { kind: "failed", message: `Google Gemini returned no reading${reason}. Try again.` };
}

type GoogleError = {
  error?: { status?: string; message?: string; details?: { "@type"?: string; retryDelay?: string; violations?: { quotaId?: string }[] }[] };
};

async function callGemini({ key, system, photos, prompt }: Call): Promise<Outcome> {
  let mode: "schema" | "plain" = "schema";
  let rateRetried = false;
  for (;;) {
    const response = await fetch(`${base.gemini()}/models/${MODELS.gemini}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify(geminiRequest(system, photos, prompt, mode)),
    });
    if (response.ok) {
      const outcome = geminiOutcome((await response.json().catch(() => null)) as GeminiBody | null);
      if (outcome.kind === "ok" || mode === "plain") return outcome;
      mode = "plain";
      continue;
    }
    const raw = await readError(response);
    let error: GoogleError["error"];
    try {
      error = (JSON.parse(raw) as GoogleError).error;
    } catch {
      error = undefined;
    }
    // A schema Gemini rejects should not hide the photo. Ask once in plain text.
    if (response.status === 400 && mode === "schema" && !/API_KEY_INVALID|API key not valid/i.test(raw)) {
      mode = "plain";
      continue;
    }
    if (response.status === 429) {
      const quotaIds = (error?.details ?? []).flatMap((d) => d.violations ?? []).map((v) => v.quotaId ?? "");
      const delay = (error?.details ?? []).find((d) => d.retryDelay)?.retryDelay;
      const waitMs = delay ? parseFloat(delay) * 1000 : Infinity;
      const perDay = quotaIds.some((id) => /PerDay/i.test(id));
      if (!perDay && !rateRetried && waitMs <= MAX_RETRY_WAIT_MS) {
        rateRetried = true;
        await sleep(waitMs);
        continue;
      }
      return { kind: "limit" };
    }
    if (response.status === 400 && /API_KEY_INVALID|API key not valid/i.test(raw)) {
      return { kind: "rejected", message: "Google rejected your Gemini API key." };
    }
    if (response.status === 403) return { kind: "rejected", message: "Google rejected your Gemini API key." };
    return httpOutcome("gemini", response.status, raw);
  }
}

/** A free (or nearly free) call that proves a pasted key works before we keep it. */
export async function checkKey(provider: Exclude<Provider, "openrouter">, key: string): Promise<"ok" | "invalid" | "unreachable"> {
  try {
    if (provider === "anthropic") {
      await new Anthropic({ apiKey: key }).models.list({ limit: 1 });
      return "ok";
    }
    const response =
      provider === "gemini"
        ? await fetch(`${base.gemini()}/models?pageSize=1`, { headers: { "x-goog-api-key": key } })
        : await fetch(`${base[provider]()}/models`, { headers: { Authorization: `Bearer ${key}` } });
    if (response.ok) return "ok";
    return [400, 401, 403].includes(response.status) ? "invalid" : "unreachable";
  } catch (error) {
    if (error instanceof Anthropic.APIError && (error.status === 401 || error.status === 403)) return "invalid";
    return "unreachable";
  }
}

export type Billing = { provider: Provider; free: boolean; fellBack: boolean };

export type ScanRun<T> =
  | { ok: true; value: T; billing: Billing; rejected: Provider[] }
  | { ok: false; status: number; error: string; rejected: Provider[] };

/**
 * Tries free options first (Gemini's free tier, then an OpenRouter free model while the key has
 * free requests left today) and only moves on to paid accounts once those limits are reached,
 * in the order the user connected them. A paid account that fails falls through to the next.
 */
export async function scanFreeFirst<T>(
  accounts: AiAccount[],
  system: string,
  photos: Photo[],
  prompt: string,
  parse: (text: string) => T | undefined,
): Promise<ScanRun<T>> {
  const keyOf = (p: Provider) => accounts.find((a) => a.provider === p)?.key;
  type Step = { provider: Provider; free: boolean; run: () => Promise<Outcome> };
  const steps: Step[] = [];
  const geminiKey = keyOf("gemini");
  const openRouterKey = keyOf("openrouter");
  if (geminiKey) steps.push({ provider: "gemini", free: true, run: () => callGemini({ key: geminiKey, system, photos, prompt }) });
  if (openRouterKey) {
    steps.push({
      provider: "openrouter",
      free: true,
      run: async () => {
        const remaining = await openRouterFreeRemaining(openRouterKey);
        if (remaining !== undefined && remaining <= 0) return { kind: "limit" };
        return callOpenRouter({ key: openRouterKey, system, photos, prompt }, MODELS.openrouterFree, true);
      },
    });
  }
  for (const { provider, key } of accounts) {
    const call = { key, system, photos, prompt };
    if (provider === "openrouter") steps.push({ provider, free: false, run: () => callOpenRouter(call, MODELS.openrouter, false) });
    if (provider === "anthropic") steps.push({ provider, free: false, run: () => callAnthropic(call) });
    if (provider === "openai" || provider === "xai") steps.push({ provider, free: false, run: () => callResponses(provider, call) });
  }

  const rejected: Provider[] = [];
  let freeTried = false;
  let last: Outcome | undefined;
  for (const step of steps) {
    if (rejected.includes(step.provider)) continue;
    const outcome = await step.run().catch((error: unknown): Outcome => {
      console.error(`meal-planner ${step.provider} unreachable`, error instanceof Error ? error.message : error);
      return { kind: "failed", message: "Couldn't read the photos. Try again." };
    });
    if (outcome.kind === "ok") {
      const value = parse(outcome.text);
      if (value !== undefined) {
        return { ok: true, value, billing: { provider: step.provider, free: step.free, fellBack: !step.free && freeTried }, rejected };
      }
      last = { kind: "failed", message: "Couldn't read the photos. Try again." };
    } else {
      if (outcome.kind === "rejected") rejected.push(step.provider);
      last = outcome;
    }
    if (step.free) freeTried = true;
  }

  const paidLeft = steps.some((s) => !s.free);
  if (!paidLeft && last?.kind === "limit") {
    return { ok: false, status: 429, error: "Today's free limit is used up. Connect a paid option or try again tomorrow.", rejected };
  }
  if (last?.kind === "rejected") return { ok: false, status: 401, error: `${last.message} Connect it again.`, rejected };
  if (last?.kind === "credits") return { ok: false, status: 402, error: last.message, rejected };
  if (last?.kind === "rate" || last?.kind === "limit") {
    return { ok: false, status: 429, error: last.kind === "rate" ? last.message : "Free limits are used up. Try again shortly.", rejected };
  }
  return { ok: false, status: 502, error: last?.kind === "failed" ? last.message : "Couldn't read the photos. Try again.", rejected };
}

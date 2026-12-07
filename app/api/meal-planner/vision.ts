import Anthropic from "@anthropic-ai/sdk";
import type { AiAccount } from "./ai-account";

export type Photo = { mediaType: "image/jpeg" | "image/png" | "image/webp"; data: string };

export type VisionResult =
  | { ok: true; text: string }
  /** `reconnect` means the provider rejected the user's key, so the stored one is useless. */
  | { ok: false; status: number; error: string; reconnect?: boolean };

export const ANTHROPIC_MODEL = "claude-sonnet-5-5";
export const OPENROUTER_MODEL = "anthropic/claude-sonnet-5.5";
const MAX_TOKENS = 2000;

const FAILED: VisionResult = { ok: false, status: 502, error: "Couldn't read the photos. Try again." };

export function openRouterBase(): string {
  return process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";
}

async function viaAnthropic(key: string, system: string, photos: Photo[], prompt: string): Promise<VisionResult> {
  try {
    const message = await new Anthropic({ apiKey: key }).messages.create({
      model: ANTHROPIC_MODEL,
      max_tokens: MAX_TOKENS,
      system,
      messages: [
        {
          role: "user",
          content: [
            ...photos.map((photo) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: photo.mediaType, data: photo.data },
            })),
            { type: "text" as const, text: prompt },
          ],
        },
      ],
    });
    return { ok: true, text: message.content.map((block) => (block.type === "text" ? block.text : "")).join("") };
  } catch (error) {
    if (!(error instanceof Anthropic.APIError)) throw error;
    console.error("meal-planner anthropic call failed", error.status);
    if (error.status === 401 || error.status === 403) {
      return { ok: false, status: 401, error: "Anthropic rejected your API key. Connect again.", reconnect: true };
    }
    if (error.status === 400 && /credit/i.test(error.message)) {
      return { ok: false, status: 402, error: "Your Anthropic account is out of credits." };
    }
    if (error.status === 429) return { ok: false, status: 429, error: "Anthropic is rate limiting your key. Try again shortly." };
    return FAILED;
  }
}

async function viaOpenRouter(key: string, system: string, photos: Photo[], prompt: string): Promise<VisionResult> {
  const response = await fetch(`${openRouterBase()}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "Meal Planner" },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: [
            ...photos.map((photo) => ({ type: "image_url", image_url: { url: `data:${photo.mediaType};base64,${photo.data}` } })),
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
  });
  if (!response.ok) {
    console.error("meal-planner openrouter call failed", response.status);
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: 401, error: "OpenRouter rejected your key. Connect again.", reconnect: true };
    }
    if (response.status === 402) {
      return { ok: false, status: 402, error: "Your OpenRouter account is out of credits. Add some at openrouter.ai, then try again." };
    }
    if (response.status === 429) return { ok: false, status: 429, error: "OpenRouter is rate limiting your key. Try again shortly." };
    return FAILED;
  }
  const body = (await response.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[] } | null;
  const content = body?.choices?.[0]?.message?.content;
  return typeof content === "string" ? { ok: true, text: content } : FAILED;
}

export function readPhotosWithAccount(account: AiAccount, system: string, photos: Photo[], prompt: string) {
  return account.provider === "anthropic"
    ? viaAnthropic(account.key, system, photos, prompt)
    : viaOpenRouter(account.key, system, photos, prompt);
}

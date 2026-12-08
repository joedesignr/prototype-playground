import type { AiProvider, Billing } from "./types";

type ProviderInfo = {
  name: string;
  /** Has a free allowance that scans use before any paid account. */
  free: boolean;
  /** Charges per scan once free use (if any) runs out. */
  paid: boolean;
  /** Pasted-key providers; OpenRouter signs in instead. */
  key?: { placeholder: string; url: string; note: string };
};

export const PROVIDERS: Record<AiProvider, ProviderInfo> = {
  gemini: {
    name: "Google Gemini",
    free: true,
    paid: false,
    key: {
      placeholder: "AIza…",
      url: "https://aistudio.google.com/apikey",
      note: "Free tier from Google AI Studio. Stays free unless you turn on billing for that Google project.",
    },
  },
  openrouter: { name: "OpenRouter", free: true, paid: true },
  openai: {
    name: "OpenAI",
    free: false,
    paid: true,
    key: {
      placeholder: "sk-…",
      url: "https://platform.openai.com/api-keys",
      note: "Billed to your OpenAI API account, which is separate from ChatGPT Plus.",
    },
  },
  anthropic: {
    name: "Anthropic",
    free: false,
    paid: true,
    key: {
      placeholder: "sk-ant-…",
      url: "https://console.anthropic.com/settings/keys",
      note: "Billed to your Anthropic Console account, which is separate from Claude Pro.",
    },
  },
  xai: {
    name: "xAI",
    free: false,
    paid: true,
    key: {
      placeholder: "xai-…",
      url: "https://console.x.ai",
      note: "Billed to your xAI API credits, which are separate from SuperGrok.",
    },
  },
};

export const KEY_PROVIDERS = (Object.keys(PROVIDERS) as AiProvider[]).filter((p) => PROVIDERS[p].key);

/** One line describing the order scans use the connected accounts. */
export function billingOrder(connected: AiProvider[]): string {
  const free = (["gemini", "openrouter"] as const).filter((p) => connected.includes(p)).map((p) => PROVIDERS[p].name);
  const paid = connected.filter((p) => PROVIDERS[p].paid).map((p) => PROVIDERS[p].name);
  if (free.length === 0) return `Scans bill ${paid.join(", then ")}.`;
  if (paid.length === 0) return `Scans use ${free.join(" and ")} free allowances only.`;
  return `Free first (${free.join(", ")}), then billed to ${paid.join(", then ")}.`;
}

export function billingResult(billing: Billing, task: "scan" | "steps" = "scan"): string {
  const name = PROVIDERS[billing.provider].name;
  if (billing.free) return `${task === "scan" ? "Scanned" : "Written"} free with ${name}.`;
  if (billing.fellBack) return `Free limits reached, so ${task === "scan" ? "this scan was" : "these steps were"} billed to ${name}.`;
  return `Billed to ${name}.`;
}

// Optional Sarvam LLM classifier, used only when the rules are ambiguous (LLM_FALLBACK=on).
// It only labels the intent; SKU choice always stays rule-based.
// Endpoint: Sarvam's OpenAI-style chat completions API (tested 2026-12-26: ~2.5 s per call).
import type { Intent } from "./matcher/rules";

const ALLOWED: Intent[] = ["ARCH", "HEEL", "STAND", "GENERIC_INTEREST", "NONE"];

export function llmEnabled() {
  return (process.env.LLM_FALLBACK ?? "off").toLowerCase() === "on" && !!process.env.SARVAM_API_KEY;
}

export async function classifyWithLlm(comment: string): Promise<Intent | null> {
  if (!llmEnabled()) return null;
  try {
    const res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "sarvam-105b",
        temperature: 0,
        // sarvam-105b reasons before answering (~500 reasoning tokens), so leave room.
        max_tokens: 1000,
        messages: [
          {
            role: "system",
            content:
              'Classify an Instagram comment (Hinglish or English) on a foot-care video. Reply with strict JSON only: {"intent": "ARCH" | "HEEL" | "STAND" | "GENERIC_INTEREST" | "NONE"}. ARCH = flat feet / arch pain. HEEL = heel pain. STAND = tired or burning feet from long standing. GENERIC_INTEREST = asks about price, link or which insole. NONE = unrelated.',
          },
          { role: "user", content: comment },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content ?? "";
    const m = raw.match(/\{[\s\S]*\}/);
    const intent = m ? (JSON.parse(m[0]).intent as Intent) : null;
    return intent && ALLOWED.includes(intent) ? intent : null;
  } catch {
    return null;
  }
}

// Drafts and revises Reel scripts with Sarvam's chat model (already used by llmIntent.ts, good at Hinglish and
// Devanagari). The model writes copy only: lib/studio/script.ts checks it, and the owner approves it before any
// voice or video is made.
import type { Keyword } from "../matcher/rules";
import type { ReelScript } from "../media/types";
import { coerceScript, KEYWORD_TOPIC, KEYWORDS, MAX_TTS_CHARS } from "./script";

const MODEL = process.env.SARVAM_CHAT_MODEL ?? "sarvam-105b";

const PERSONA = `You write 30-45 second Instagram Reel scripts for "Joota Masterji": a warm, plain-spoken Indian cobbler with 40 years of shop-floor experience, who explains why feet hurt and how the right insole helps. The brand is Frido (insoles). Audience: urban Indians, Hinglish speakers.

Rules:
- Exactly 4 segments, in order: hook (stop the scroll with a relatable symptom or test, 1-2 sentences), craft_insight (the shoe/foot reason, from his experience), practical_fix (a simple action plus the right kind of insole), cta (ask viewers to comment the KEYWORD; promise he will ask 2 questions in DM and send the exact match).
- "text" = caption in Roman Hinglish. "tts" = the same words in Devanagari, keeping English loanwords (insole, heel, arch, sneaker, office) in Latin letters; write numbers as Hindi words; in the cta, write the keyword phonetically in Devanagari (ARCH -> आर्च) or as a capitalised word (Heel, Stand).
- Each tts at most ${MAX_TTS_CHARS} characters. The whole script about 100-120 words.
- Comfort, support and fit language only. Never say cure, heal, ilaaj, guarantee, permanent fix, or name a disease as treated. No prices.
- Do not name competitor brands.
- frame1Hook: the on-screen text for the first seconds, Roman Hinglish, at most 60 characters, usually a question.
- title: short Hinglish title, at most 60 characters.
- keyword: one of ${KEYWORDS.map((k) => `${k} (${KEYWORD_TOPIC[k]})`).join("; ")}. Choose the one that fits the topic.
- broll (optional, craft_insight and practical_fix only): one of the diagram names given, or omit.

Reply with strict JSON only, no prose:
{"keyword": "...", "title": "...", "frame1Hook": "...", "segments": [{"label": "hook", "text": "...", "tts": "..."}, {"label": "craft_insight", "text": "...", "tts": "...", "broll": "..."}, {"label": "practical_fix", "text": "...", "tts": "...", "broll": "..."}, {"label": "cta", "text": "...", "tts": "..."}]}`;

export type GenerateInput = {
  id: string;
  context: string;
  keyword?: Keyword | null;
  /** Existing reels, so the model writes something new and in the same voice. */
  examples: ReelScript[];
  brollNames: string[];
};

export async function generateScript(i: GenerateInput): Promise<ReelScript> {
  const example = i.examples[0];
  const user = [
    `Brief from the brand owner:\n${i.context}`,
    i.keyword ? `Use keyword ${i.keyword}.` : "",
    `B-roll diagrams available: ${i.brollNames.join(", ") || "none"}.`,
    example ? `An approved script, for voice and format (do not copy its topic):\n${JSON.stringify(stripId(example))}` : "",
    i.examples.length ? `Already made, avoid repeating: ${i.examples.map((e) => `"${e.title}"`).join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return finish(await chat(user), i);
}

export async function reviseScript(i: GenerateInput & { current: ReelScript; notes: string }): Promise<ReelScript> {
  const user = [
    `Original brief:\n${i.context}`,
    `Current script:\n${JSON.stringify(stripId(i.current))}`,
    `Rewrite it following these notes from the owner. Keep everything they did not ask to change.\n${i.notes}`,
    i.keyword ? `Use keyword ${i.keyword}.` : `Keep keyword ${i.current.keyword} unless the notes say otherwise.`,
    `B-roll diagrams available: ${i.brollNames.join(", ") || "none"}.`,
  ].join("\n\n");
  return finish(await chat(user), i);
}

function finish(raw: unknown, i: GenerateInput): ReelScript {
  const s = coerceScript(raw, i.id, i.brollNames);
  if (i.keyword) s.keyword = i.keyword;
  return s;
}

const stripId = (s: ReelScript) => ({ keyword: s.keyword, title: s.title, frame1Hook: s.frame1Hook, segments: s.segments });

async function chat(user: string): Promise<unknown> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set in .env: the script writer needs it");
  const res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.7,
      // The model reasons before it answers; a full script needs room after that.
      max_tokens: 16000,
      messages: [
        { role: "system", content: PERSONA },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Sarvam chat failed (${res.status}): ${(await res.text()).slice(0, 300)}. Try again in a minute.`);
  const data = (await res.json()) as { choices?: { message?: { content?: string | null }; finish_reason?: string }[] };
  const choice = data.choices?.[0];
  const content = (choice?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  const json = extractJson(content);
  if (!json) {
    const why = choice?.finish_reason === "length" ? "it ran out of tokens" : "it did not return JSON";
    throw new Error(`The script writer's answer could not be used (${why}). Generate again.`);
  }
  return json;
}

/** The first balanced {...} that parses, so stray prose or reasoning around the JSON does not matter. */
export function extractJson(text: string): unknown {
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inStr = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inStr) {
        if (c === "\\") i++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try {
          const v = JSON.parse(text.slice(start, i + 1));
          if (v && typeof v === "object" && "segments" in v) return v;
        } catch {
          /* try the next opening brace */
        }
        break;
      }
    }
  }
  return null;
}

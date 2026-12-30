// Checks a Studio script (from the LLM or from the owner's edits) before it can be saved, approved or rendered.
// Pure: no I/O. The DM bot only knows three flows, so every Reel must point its CTA at one of them: that is what
// lets comments on a brand-new Reel land in the right conversation without touching the matcher.
import type { Keyword } from "../matcher/rules";
import type { ReelScript, ScriptSegment } from "../media/types";

export const KEYWORDS: Keyword[] = ["ARCH", "HEEL", "STAND"];
export const SEGMENT_LABELS = ["hook", "craft_insight", "practical_fix", "cta"] as const;

/** What each keyword's DM flow is about, for the prompt and the editor. */
export const KEYWORD_TOPIC: Record<Keyword, string> = {
  ARCH: "flat feet, fallen arches, arch pain, knee or back tiredness from poor arch support",
  HEEL: "heel pain, first-step morning heel pain, heel impact on hard floors",
  STAND: "tired, aching or burning feet after long hours of standing or walking",
};

// Same line the DM copy holds (tests/matcher.test.ts): comfort, support and fit language only.
const CLAIM_RE = /\b(cure[sd]?|curing|ilaaj|ilaj|theek kar (de|deg|dega|denge)|guarantee[sd]?|100% relief|permanent(ly)? (relief|fix|solution)|heal(s|ed|ing)?)\b/i;
const CLAIM_DEV_RE = /(इलाज|ठीक कर दे|गारंटी)/;

/** Longest a section may be, in voice characters. Keeps a Reel near 30-45 s and each avatar clip short. */
export const MAX_TTS_CHARS = 320;
export const MAX_TOTAL_TTS_CHARS = 1000;

export type ScriptIssue = { field: string; message: string };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Coerce loose input (LLM JSON, form data) into a ReelScript with the given id. Unknown fields are dropped. */
export function coerceScript(raw: unknown, id: string, brollNames: string[]): ReelScript {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kw = str(o.keyword).toUpperCase() as Keyword;
  const segs = Array.isArray(o.segments) ? o.segments : [];
  const broll = new Set(brollNames);
  const segments: ScriptSegment[] = SEGMENT_LABELS.map((label, i) => {
    const s = (segs.find((x) => x && typeof x === "object" && (x as ScriptSegment).label === label) ?? segs[i] ?? {}) as Record<string, unknown>;
    const seg: ScriptSegment = { label, text: str(s.text), tts: str(s.tts) };
    const b = str(s.broll);
    if (b && broll.has(b) && label !== "hook" && label !== "cta") seg.broll = b;
    return seg;
  });
  return {
    id,
    keyword: (KEYWORDS.includes(kw) ? kw : "ARCH") as ReelScript["keyword"],
    title: str(o.title).slice(0, 120),
    frame1Hook: str(o.frame1Hook).slice(0, 90),
    segments,
  };
}

/** Everything that must hold before a script is approved for rendering. Empty means it is ready. */
export function scriptIssues(s: ReelScript): ScriptIssue[] {
  const out: ScriptIssue[] = [];
  if (!KEYWORDS.includes(s.keyword)) out.push({ field: "keyword", message: `Keyword must be one of ${KEYWORDS.join(", ")}` });
  if (!s.title) out.push({ field: "title", message: "Title is empty" });
  if (!s.frame1Hook) out.push({ field: "frame1Hook", message: "On-screen hook is empty" });
  if (s.frame1Hook.length > 70) out.push({ field: "frame1Hook", message: "On-screen hook is over 70 characters; it will not fit on screen" });

  let total = 0;
  s.segments.forEach((seg, i) => {
    const f = `segments.${i}`;
    if (!seg.text) out.push({ field: `${f}.text`, message: `${seg.label}: caption text is empty` });
    if (!seg.tts) out.push({ field: `${f}.tts`, message: `${seg.label}: voice text is empty` });
    if (seg.tts.length > MAX_TTS_CHARS) out.push({ field: `${f}.tts`, message: `${seg.label}: voice text is ${seg.tts.length} chars (max ${MAX_TTS_CHARS})` });
    total += seg.tts.length;
    for (const t of [seg.text, seg.tts]) {
      if (CLAIM_RE.test(t) || CLAIM_DEV_RE.test(t)) {
        out.push({ field: f, message: `${seg.label}: medical claim language ("cure", "ilaaj", "guarantee"...). Use comfort, support and fit language` });
        break;
      }
    }
  });
  if (total > MAX_TOTAL_TTS_CHARS) out.push({ field: "segments", message: `Voice text totals ${total} chars (max ${MAX_TOTAL_TTS_CHARS}, about 45 s)` });

  // The CTA must name the keyword, or viewers will not know what to comment and the DM flow never starts.
  const cta = s.segments[3];
  if (cta?.text && !cta.text.toUpperCase().includes(s.keyword)) {
    out.push({ field: "segments.3.text", message: `CTA caption must tell viewers to comment '${s.keyword}'` });
  }
  return out;
}

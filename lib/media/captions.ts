// Burned-in captions as an ASS subtitle file: a yellow frame-1 hook, phrase-by-phrase spoken captions timed to
// the real TTS audio, and the "Comment KEYWORD" end card over the silent tail.
import type { ScriptSegment, Timing } from "./types";

const W = 1080;
const H = 1920;

// ASS colours are &HAABBGGRR
const WHITE = "&H00FFFFFF";
const BLACK = "&H00000000";
const INK = "&H00201810"; // #101820
const YELLOW = "&H0000D1FF"; // #FFD100

function ts(t: number) {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

/** Split a segment into caption phrases of at most ~maxChars, breaking at punctuation first. */
export function phrases(text: string, maxChars = 34): string[] {
  const parts = text
    .replace(/\s+-\s+/g, " — ")
    .split(/(?<=[.?!,:—])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (p.length <= maxChars) {
      out.push(p);
      continue;
    }
    let cur = "";
    for (const w of p.split(" ")) {
      if ((cur + " " + w).trim().length > maxChars && cur) {
        out.push(cur);
        cur = w;
      } else cur = (cur + " " + w).trim();
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** Highlight only the quoted CTA keyword ('ARCH'), not every use of the word. */
function highlight(text: string, keyword: string) {
  return text.replace(new RegExp(`'${keyword}'`, "gi"), `{\\c${YELLOW}}${keyword}{\\c${WHITE}}`);
}

export function buildAss(opts: {
  segments: ScriptSegment[];
  timing: Timing;
  keyword: string;
  hook: string;
}): string {
  const { segments, timing, keyword, hook } = opts;
  const head = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Outfit Thin,64,${WHITE},${WHITE},${BLACK},${BLACK},600,0,0,0,100,100,1.5,0,1,4,1,2,90,90,430,1
Style: Hook,Outfit Thin,74,${INK},${INK},${YELLOW},${YELLOW},700,0,0,0,100,100,0,0,3,22,0,8,80,80,230,1
Style: End,Outfit Thin,120,${INK},${INK},${YELLOW},${YELLOW},700,0,0,0,100,100,2,0,3,34,0,5,60,60,0,1
Style: EndSub,Outfit Thin,54,${WHITE},${WHITE},${BLACK},${BLACK},600,0,0,0,100,100,0,0,1,5,0,5,80,80,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const lines: string[] = [];
  // Frame-1 text hook, first 4 s.
  lines.push(`Dialogue: 1,${ts(0)},${ts(Math.min(4, timing.speechEnd))},Hook,,0,0,0,,${hook.replace(/\.\.\./g, "…")}`);

  // Spoken captions: each segment's phrases share its audio window by character count.
  segments.forEach((seg, i) => {
    const win = timing.segments[i];
    const ph = phrases(seg.text);
    const total = ph.reduce((s, p) => s + p.length, 0);
    let t = win.start;
    for (const p of ph) {
      const d = ((win.end - win.start) * p.length) / total;
      lines.push(`Dialogue: 0,${ts(t)},${ts(t + d)},Cap,,0,0,0,,${highlight(p, keyword)}`);
      t += d;
    }
  });

  // End card over the silent tail.
  const endStart = timing.speechEnd + 0.1;
  lines.push(`Dialogue: 2,${ts(endStart)},${ts(timing.duration)},End,,0,0,0,,{\\pos(540,1290)}Comment ${keyword}`);
  lines.push(`Dialogue: 2,${ts(endStart)},${ts(timing.duration)},EndSub,,0,0,0,,{\\pos(540,1450)}DM mein exact insole match`);
  return head + lines.join("\n") + "\n";
}

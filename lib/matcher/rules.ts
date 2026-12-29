// Deterministic rules: comment intent and quiz-answer parsing.
import { hasPhrase, normalize } from "./normalize";

export type Keyword = "ARCH" | "HEEL" | "STAND";
export type Intent = Keyword | "GENERIC_INTEREST" | "NONE";
export type Pain = "arch" | "heel" | "standing";
export type Severity = "mild" | "strong";
export type Shoe = "formal" | "sneaker" | "running";

const TRIGGERS: Record<Keyword | "GENERIC_INTEREST", string[]> = {
  ARCH: ["arch", "arches", "flat feet", "flat foot", "flatfoot", "flatfeet", "chapte pair", "chapte", "arch pain", "fallen arch"],
  HEEL: ["heel", "heels", "edi", "heel pain", "subah heel", "heel spur", "ankle heel"],
  STAND: [
    "stand", "standing", "khade", "pair jalte", "jalte", "thakan", "tired feet", "foot fatigue",
    "feet tired", "long standing", "talwe",
  ],
  GENERIC_INTEREST: [
    "link", "price", "kitna", "kaunsa", "which insole", "insole", "insoles", "size", "buy", "kahan milega",
    "details", "info", "dm", "send", "bhejo", "chahiye",
  ],
};

const HOURS_STANDING = /(^| )\d{1,2} ghante( |$)/;

export type CommentClassification = {
  intent: Intent;
  /** All pain keywords that matched (for the "also mentions arch" rule). */
  matched: Keyword[];
  ambiguous: boolean;
  trace: string[];
};

export function detectKeywords(text: string): Keyword[] {
  const n = normalize(text);
  const out: Keyword[] = [];
  for (const k of ["ARCH", "HEEL", "STAND"] as Keyword[]) {
    if (TRIGGERS[k].some((p) => hasPhrase(n, p))) out.push(k);
  }
  if (!out.includes("STAND") && HOURS_STANDING.test(n)) out.push("STAND");
  return out;
}

export function classifyComment(text: string, reelKeyword?: Keyword | null): CommentClassification {
  const n = normalize(text);
  const matched = detectKeywords(text);
  const generic = TRIGGERS.GENERIC_INTEREST.some((p) => hasPhrase(n, p));
  const trace = [`normalized: "${n}"`];

  if (matched.length === 1) {
    trace.push(`keyword match: ${matched[0]}`);
    return { intent: matched[0], matched, ambiguous: false, trace };
  }
  if (matched.length > 1) {
    trace.push(`several pain keywords matched (${matched.join(", ")}): start Q1 with no preset`);
    return { intent: "GENERIC_INTEREST", matched, ambiguous: true, trace };
  }
  if (generic) {
    if (reelKeyword) {
      trace.push(`generic interest on a ${reelKeyword} reel: use the reel's keyword`);
      return { intent: reelKeyword, matched, ambiguous: false, trace };
    }
    trace.push("generic interest, no reel context: start Q1 with no preset");
    return { intent: "GENERIC_INTEREST", matched, ambiguous: false, trace };
  }
  trace.push("no foot-pain or buying intent: no DM");
  return { intent: "NONE", matched, ambiguous: true, trace };
}

/** First standalone integer token in normalized text, optionally limited to a range. */
function numbers(n: string): number[] {
  return n
    .split(" ")
    .filter((t) => /^\d{1,2}$/.test(t))
    .map(Number);
}

export function parseQ1(text: string): { pain: Pain | null; alsoArch: boolean } {
  const n = normalize(text);
  const nums = numbers(n).filter((x) => x >= 1 && x <= 3);
  const kws = detectKeywords(text);
  const has = {
    arch: nums.includes(1) || kws.includes("ARCH") || hasPhrase(n, "flat"),
    heel: nums.includes(2) || kws.includes("HEEL"),
    standing:
      nums.includes(3) ||
      kws.includes("STAND") ||
      ["sole", "fatigue", "tired", "poore talwe", "full sole"].some((p) => hasPhrase(n, p)),
  };
  if (has.heel) return { pain: "heel", alsoArch: has.arch };
  if (has.arch) return { pain: "arch", alsoArch: false };
  if (has.standing) return { pain: "standing", alsoArch: false };
  return { pain: null, alsoArch: false };
}

export function parseSeverity(text: string): Severity | null {
  const n = normalize(text);
  if (["zyada", "severe", "kaafi dard", "kafi dard", "bahut", "strong", "2"].some((p) => hasPhrase(n, p))) return "strong";
  if (["pehli baar", "first time", "first", "mild", "halka", "thoda", "1"].some((p) => hasPhrase(n, p))) return "mild";
  return null;
}

export function parseShoe(text: string): Shoe | null {
  const n = normalize(text);
  if (["formal", "office", "formals", "leather"].some((p) => hasPhrase(n, p))) return "formal";
  if (["running", "run", "gym", "sports", "sport", "training"].some((p) => hasPhrase(n, p))) return "running";
  if (["sneaker", "walking", "walk", "casual", "chappal", "everyday"].some((p) => hasPhrase(n, p))) return "sneaker";
  // Numeric option: a 1-3 token, only when it is not the sole number given as a size answer pair like "8".
  const nums = numbers(n);
  const opt = nums.find((x) => x >= 1 && x <= 3);
  if (opt != null) return (["formal", "sneaker", "running"] as Shoe[])[opt - 1];
  return null;
}

/** UK size 3-13. In a combined Q2 answer like "2, 8" the option number is skipped. */
export function parseSize(text: string, skipOption = false): number | null {
  const n = normalize(text);
  let nums = numbers(n);
  if (skipOption) {
    const optIdx = nums.findIndex((x) => x >= 1 && x <= 3);
    const hasWordShoe = parseShoeWordsOnly(n);
    if (!hasWordShoe && optIdx !== -1) nums = nums.filter((_, i) => i !== optIdx);
  }
  const s = nums.find((x) => x >= 3 && x <= 13);
  return s ?? null;
}

function parseShoeWordsOnly(n: string): boolean {
  return [
    "formal", "office", "formals", "leather", "running", "run", "gym", "sports", "sport", "training",
    "sneaker", "walking", "walk", "casual", "chappal", "everyday",
  ].some((p) => hasPhrase(n, p));
}

/** Asks for a person instead of the bot. */
export function isHandoff(text: string): boolean {
  const n = normalize(text);
  return ["team", "human", "insaan", "agent", "customer care", "support team", "baat karni", "call karo", "call me"].some((p) =>
    hasPhrase(n, p),
  );
}

/** Asks the bot to stop messaging. */
export function isStop(text: string): boolean {
  const n = normalize(text);
  return ["stop", "unsubscribe", "band karo", "mat bhejo", "message mat"].some((p) => hasPhrase(n, p));
}

export function isRestart(text: string): boolean {
  const n = normalize(text);
  return ["restart", "dobara", "phir se", "start", "haan", "yes", "again", "naya"].some((p) => hasPhrase(n, p));
}

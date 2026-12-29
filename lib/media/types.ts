// Shared shapes for the Reel pipeline.

/** One Reel as authored in content/scripts.json. */
export type ReelScript = {
  id: string;
  keyword: "ARCH" | "HEEL" | "STAND";
  title: string;
  /** On-screen text for the first 4 seconds. */
  frame1Hook: string;
  segments: ScriptSegment[];
};

export type ScriptSegment = {
  /** hook | craft_insight | practical_fix | cta */
  label: string;
  /** Caption text (Hinglish, Latin script). */
  text: string;
  /** What the voice actually says (Devanagari + English loanwords reads more naturally in Bulbul). */
  tts: string;
  /** Optional B-roll diagram (content/broll/<name>.svg) shown during this section. */
  broll?: string;
};

/** Where each section sits in the master voiceover, measured from the real TTS audio. */
export type Timing = {
  segments: { label: string; start: number; end: number }[];
  /** End of the last spoken word. */
  speechEnd: number;
  /** speechEnd + the silent end-card tail. */
  duration: number;
};

export type BrollShot = { clip: string; at: number; len: number };

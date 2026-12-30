import { describe, expect, it } from "vitest";
import scripts from "../content/scripts.json";
import { extractJson } from "../lib/studio/generate";
import { coerceScript, scriptIssues } from "../lib/studio/script";
import type { ReelScript } from "../lib/media/types";

const BROLL = ["r1_footprint", "r1_insole"];
const demo = (scripts as ReelScript[]).filter((s) => ["reel_1", "reel_2", "reel_3"].includes(s.id));

describe("studio script checks", () => {
  it("the three hand-written demo scripts pass", () => {
    for (const s of demo) expect(scriptIssues(s), s.id).toEqual([]);
  });

  it("coerces loose LLM output into four labelled segments", () => {
    const s = coerceScript(
      { keyword: "heel", title: " T ", frame1Hook: "H", segments: [{ text: "a", tts: "b", broll: "r1_insole" }, { label: "cta", text: "x", tts: "y" }] },
      "reel_9",
      BROLL,
    );
    expect(s.id).toBe("reel_9");
    expect(s.keyword).toBe("HEEL");
    expect(s.title).toBe("T");
    expect(s.segments.map((g) => g.label)).toEqual(["hook", "craft_insight", "practical_fix", "cta"]);
    // B-roll is never shown over the hook, and unknown diagrams are dropped.
    expect(s.segments[0].broll).toBeUndefined();
    expect(s.segments[3].text).toBe("x");
  });

  it("drops unknown B-roll names", () => {
    const s = coerceScript({ segments: [{}, { label: "craft_insight", text: "a", tts: "b", broll: "made_up" }] }, "r", BROLL);
    expect(s.segments[1].broll).toBeUndefined();
  });

  it("flags cure claims, a missing keyword in the CTA, and empty sections", () => {
    const s = structuredClone(demo[0]);
    s.segments[2].text = "Yeh insole flat feet ko cure kar dega";
    s.segments[3].text = "Comment karo";
    s.segments[1].tts = "";
    const msgs = scriptIssues(s).map((i) => i.message).join(" | ");
    expect(msgs).toMatch(/medical claim/);
    expect(msgs).toMatch(/comment 'ARCH'/);
    expect(msgs).toMatch(/voice text is empty/);
  });

  it("flags Devanagari claim words in the voice text", () => {
    const s = structuredClone(demo[1]);
    s.segments[2].tts = "यह insole आपका इलाज है";
    expect(scriptIssues(s).some((i) => /medical claim/.test(i.message))).toBe(true);
  });
});

describe("extractJson", () => {
  it("finds the script JSON inside prose and braces", () => {
    const text = 'Thinking {not json} ... here: {"keyword":"ARCH","segments":[{"text":"a } b"}]} done';
    expect(extractJson(text)).toEqual({ keyword: "ARCH", segments: [{ text: "a } b" }] });
  });
  it("returns null when there is none", () => {
    expect(extractJson("no json")).toBeNull();
  });
});

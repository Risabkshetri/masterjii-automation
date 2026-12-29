import { describe, expect, it } from "vitest";
import { onComment, onMessage, route, type Conversation } from "../lib/matcher/conversation";
import { classifyComment, parseShoe, parseSize } from "../lib/matcher/rules";
import { PUBLIC_REPLIES } from "../lib/matcher/copy";

const ON = { fallbackIfOos: true };
const OFF = { fallbackIfOos: false };

/** Run a comment then a list of DMs; return the final step. */
function run(comment: string, reel: "ARCH" | "HEEL" | "STAND" | null, dms: string[], cfg = ON) {
  let step = onComment({ id: "t", channel: "simulator", text: comment, reelKeyword: reel });
  let conv: Conversation | null = step.conversation;
  for (const dm of dms) {
    step = onMessage(conv, dm, "t", "simulator", cfg);
    conv = step.conversation;
  }
  return step;
}

describe("comment intent", () => {
  it.each([
    ["ARCH", null, "ARCH"],
    ["mere chipte pair hain", null, "ARCH"],
    ["subah uthte hi edi mein dard", null, "HEEL"],
    ["heel pain subah", null, "HEEL"],
    ["8 ghante khade rehne ke baad pair dukhte hain", null, "STAND"],
    ["Pair jalte hai shaam ko 🔥", null, "STAND"],
    ["price?", "HEEL", "HEEL"],
    ["price?", null, "GENERIC_INTEREST"],
    ["nice video", "ARCH", "NONE"],
    ["I understand nothing", null, "NONE"],
  ] as const)("%s (reel %s) -> %s", (text, reel, intent) => {
    expect(classifyComment(text, reel).intent).toBe(intent);
  });

  it("several pain keywords -> Q1 with no preset", () => {
    const c = classifyComment("heel aur flat feet dono", null);
    expect(c.intent).toBe("GENERIC_INTEREST");
    expect(c.ambiguous).toBe(true);
  });

  it("NONE comment sends no DM", () => {
    const s = onComment({ id: "x", channel: "simulator", text: "nice video", reelKeyword: "ARCH" });
    expect(s.messages).toHaveLength(0);
    expect(s.conversation).toBeNull();
  });
});

describe("answer parsing", () => {
  it("combined Q2 answer '2, 8' -> sneaker, size 8", () => {
    expect(parseShoe("2, 8")).toBe("sneaker");
    expect(parseSize("2, 8", true)).toBe(8);
  });
  it("'8' alone is a size, not a shoe option", () => {
    expect(parseShoe("8")).toBeNull();
    expect(parseSize("8", true)).toBe(8);
  });
  it("'office shoes, UK 9'", () => {
    expect(parseShoe("office shoes, UK 9")).toBe("formal");
    expect(parseSize("office shoes, UK 9", true)).toBe(9);
  });
});

describe("routing table: all 6 SKUs reachable", () => {
  it("ARCH strong -> arch_rigid Medium for UK 7", () => {
    const s = run("ARCH", "ARCH", ["1", "kaafi dard", "2", "7"]);
    expect(s.recommendation?.sku).toBe("arch_rigid");
    expect(s.recommendation?.sizeBand).toBe("Medium (6-8 UK)");
  });
  it("ARCH unclear severity defaults to strong", () => {
    const s = run("ARCH", "ARCH", ["flat feet", "pata nahi", "sneakers 9"]);
    expect(s.recommendation?.sku).toBe("arch_rigid");
    expect(s.recommendation?.sizeBand).toBe("Large (9-11 UK)");
  });
  it("ARCH mild -> arch_cushion Large for UK 8", () => {
    const s = run("ARCH", "ARCH", ["1", "pehli baar", "2 8"]);
    expect(s.recommendation?.sku).toBe("arch_cushion");
    expect(s.recommendation?.sizeBand).toBe("Large (8-11 UK)");
  });
  it("HEEL -> heel_pad_pro, universal fit, no size asked", () => {
    const s = run("HEEL", "HEEL", ["2", "formal"]);
    expect(s.recommendation?.sku).toBe("heel_pad_pro");
    expect(s.recommendation?.sizeBand).toBe("Universal heel fit");
  });
  it("HEEL + arch mentioned -> arch_rigid", () => {
    const s = run("HEEL", "HEEL", ["edi aur flat feet dono", "walking", "10"]);
    expect(s.recommendation?.sku).toBe("arch_rigid");
  });
  it("STAND + sneakers + UK 8 -> dual_gel Small", () => {
    const s = run("STAND", "STAND", ["3", "2", "8"]);
    expect(s.recommendation?.sku).toBe("dual_gel");
    expect(s.recommendation?.sizeBand).toBe("Small (5-8 UK)");
    expect(s.messages.join("\n")).toContain("https://myfrido.com/products/frido-dual-gel-insoles/");
  });
  it("STAND + running -> dual_gel_pro Large", () => {
    const s = run("8 ghante khade", "STAND", ["thakan", "gym, size 10"]);
    expect(s.recommendation?.sku).toBe("dual_gel_pro");
    expect(s.recommendation?.sizeBand).toBe("Large (9-13 UK)");
  });
  it("STAND + formal -> dual_gel fallback when memory foam is out of stock", () => {
    const s = run("STAND", "STAND", ["3", "office 9"], ON);
    expect(s.recommendation?.sku).toBe("dual_gel");
    expect(s.recommendation?.fallbackFrom).toBe("memory_foam");
    expect(s.messages.join("\n")).toContain("stock mein nahi");
  });
  it("STAND + formal -> memory_foam when fallback is off", () => {
    const s = run("STAND", "STAND", ["3", "office 9"], OFF);
    expect(s.recommendation?.sku).toBe("memory_foam");
    expect(s.recommendation?.inStock).toBe(false);
  });
  it("route() directly", () => {
    expect(route({ pain: "standing", shoe: "sneaker", severity: null, mentionsArch: false }, ON).sku).toBe("dual_gel");
  });
});

describe("retries and edge cases", () => {
  it("missing size after one retry -> full size chart", () => {
    const s = run("STAND", "STAND", ["3", "sneakers", "pata nahi", "nahi pata"]);
    expect(s.recommendation?.sku).toBe("dual_gel");
    expect(s.recommendation?.sizeBand).toBeNull();
    expect(s.messages.join("\n")).toContain("Small (5-8 UK), Regular (9-13 UK)");
  });
  it("size outside range (UK 12 on arch_rigid) -> size chart", () => {
    const s = run("ARCH", "ARCH", ["1", "zyada", "2", "12"]);
    expect(s.recommendation?.sku).toBe("arch_rigid");
    expect(s.recommendation?.sizeBand).toBeNull();
    expect(s.messages.join("\n")).toContain("Size chart");
  });
  it("unclear Q1 is asked again once, then uses the reel preset", () => {
    const first = run("ARCH", "ARCH", ["hmm"]);
    expect(first.messages[0]).toContain("samajh nahi aaya");
    const s = run("ARCH", "ARCH", ["hmm", "kya?"]);
    expect(s.conversation?.pain).toBe("arch");
    expect(s.conversation?.state).toBe("awaiting_severity");
  });
  it("generic 'price?' on Reel 2 presets heel", () => {
    const s = onComment({ id: "t", channel: "simulator", text: "price?", reelKeyword: "HEEL" });
    expect(s.messages[0]).toContain("Edi (heel)");
    expect(PUBLIC_REPLIES).toContain(s.publicReply);
  });
  it("after done, 'restart' starts again", () => {
    const done = run("HEEL", "HEEL", ["2", "formal"]);
    const s = onMessage(done.conversation, "restart", "t", "simulator", ON);
    expect(s.conversation?.state).toBe("awaiting_q1");
  });
  it("no cure claims anywhere in recommendation copy", () => {
    for (const dms of [["1", "zyada", "2", "8"], ["2", "formal"], ["3", "3", "9"]]) {
      const s = run("ARCH", "ARCH", dms);
      expect(s.messages.join(" ").toLowerCase()).not.toMatch(/cure|ilaaj|theek kar deg/);
    }
  });
});

describe("handoff, opt-out and human feel", () => {
  it("'team' mid-quiz hands off to a person, then the bot stays silent", () => {
    const h = run("ARCH", "ARCH", ["1", "team se baat karni hai"]);
    expect(h.conversation?.state).toBe("handoff");
    expect(h.messages).toHaveLength(1);
    const after = onMessage(h.conversation, "sneakers", "t", "simulator", ON);
    expect(after.messages).toHaveLength(0);
    expect(after.conversation?.state).toBe("handoff");
  });
  it("'stop' opts out; 'start' resumes at Q1", () => {
    const st = run("HEEL", "HEEL", ["stop"]);
    expect(st.conversation?.state).toBe("stopped");
    expect(onMessage(st.conversation, "kuch bhi", "t", "simulator", ON).messages).toHaveLength(0);
    expect(onMessage(st.conversation, "start", "t", "simulator", ON).conversation?.state).toBe("awaiting_q1");
  });
  it("answers are acknowledged before the next question (two bubbles)", () => {
    const s = run("ARCH", "ARCH", ["1"]);
    expect(s.messages).toHaveLength(2);
    expect(s.options?.length).toBe(2);
  });
  it("recommendation is split into short bubbles with the link on its own line", () => {
    const s = run("ARCH", "ARCH", ["1", "zyada", "2", "8"]);
    expect(s.messages.length).toBeGreaterThanOrEqual(4);
    expect(s.messages).toContain("https://myfrido.com/products/frido-arch-support-rigid-insole/");
    expect(s.messages.join(" ")).toContain("doctor");
  });
  it("quick-reply labels fit Instagram's 20-character limit", async () => {
    const c = await import("../lib/matcher/copy");
    for (const o of [...c.Q1_OPTIONS, ...c.SEVERITY_OPTIONS, ...c.Q2_OPTIONS, ...c.SIZE_OPTIONS, ...c.DONE_OPTIONS]) {
      expect(o.label.length).toBeLessThanOrEqual(20);
    }
  });
});

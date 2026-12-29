// Pure state machine: comment -> Q1 -> (severity) -> Q2 -> size -> recommendation.
// No I/O here: the caller loads/saves the state and sends the messages.
import * as copy from "./copy";
import {
  classifyComment,
  isHandoff,
  isRestart,
  isStop,
  parseQ1,
  parseSeverity,
  parseShoe,
  parseSize,
  type CommentClassification,
  type Keyword,
  type Pain,
  type Severity,
  type Shoe,
} from "./rules";
import { SKUS, sizeBandFor, sizeChart, type SkuId } from "../skus";

export type Channel = "simulator" | "instagram";
export type Stage = "awaiting_q1" | "awaiting_severity" | "awaiting_q2" | "awaiting_size" | "done" | "handoff" | "stopped";

export type Conversation = {
  id: string;
  channel: Channel;
  reelKeyword: Keyword | null;
  state: Stage;
  presetPain: Pain | null;
  pain: Pain | null;
  severity: Severity | null;
  shoe: Shoe | null;
  ukSize: number | null;
  mentionsArch: boolean;
  retries: { q1: number; q2: number; size: number };
  recommendedSku: SkuId | null;
  trace: string[];
};

export type Option = { label: string; value: string };

export type Recommendation = {
  sku: SkuId;
  name: string;
  sizeBand: string | null;
  sizeChart: string;
  reason: string;
  url: string;
  price: number;
  image: string;
  tags: string[];
  inStock: boolean;
  fallbackFrom?: SkuId;
  trace: string[];
};

export type StepResult = {
  conversation: Conversation | null;
  publicReply?: string;
  /** DMs to send, in order. Empty when nothing should be sent. */
  messages: string[];
  options?: Option[];
  recommendation?: Recommendation;
  classification?: CommentClassification;
  trace: string[];
};

export type Config = { fallbackIfOos: boolean };

export const defaultConfig = (): Config => ({
  fallbackIfOos: (process.env.FALLBACK_IF_OOS ?? "on").toLowerCase() !== "off",
});

const KEY_TO_PAIN: Record<Keyword, Pain> = { ARCH: "arch", HEEL: "heel", STAND: "standing" };

function fresh(id: string, channel: Channel, reelKeyword: Keyword | null): Conversation {
  return {
    id,
    channel,
    reelKeyword,
    state: "awaiting_q1",
    presetPain: null,
    pain: null,
    severity: null,
    shoe: null,
    ukSize: null,
    mentionsArch: false,
    retries: { q1: 0, q2: 0, size: 0 },
    recommendedSku: null,
    trace: [],
  };
}

/**
 * A new comment on a Reel. `classification` may be passed in when the caller
 * already ran the (optional) LLM fallback; otherwise the rules run here.
 */
export function onComment(args: {
  id: string;
  channel: Channel;
  text: string;
  reelKeyword: Keyword | null;
  classification?: CommentClassification;
}): StepResult {
  const cls = args.classification ?? classifyComment(args.text, args.reelKeyword);
  if (cls.intent === "NONE") {
    return { conversation: null, messages: [], classification: cls, trace: [`Comment: "${args.text}"`, ...cls.trace] };
  }
  const conv = fresh(args.id, args.channel, args.reelKeyword);
  const preset = cls.intent === "GENERIC_INTEREST" ? null : cls.intent;
  conv.presetPain = preset ? KEY_TO_PAIN[preset] : null;
  conv.mentionsArch = cls.matched.includes("ARCH") && cls.matched.includes("HEEL");
  conv.trace.push(`Comment: "${args.text}"`, ...cls.trace, `Detected intent: ${cls.intent}`);
  if (conv.mentionsArch) conv.trace.push("Comment mentions both heel and arch");
  return {
    conversation: conv,
    publicReply: copy.publicReplyFor(`${args.id}:${args.text}`),
    messages: [copy.privateReplyQ1(preset)],
    options: copy.Q1_OPTIONS,
    classification: cls,
    trace: conv.trace,
  };
}

/** A DM from the user. With no conversation yet, open the quiz at Q1. */
export function onMessage(prev: Conversation | null, text: string, id: string, channel: Channel, cfg = defaultConfig()): StepResult {
  // Opt-out and "talk to a person" work at any point, before anything else.
  if (isStop(text) || isHandoff(text)) {
    const conv: Conversation = prev ? structuredClone(prev) : fresh(id, channel, null);
    const stop = isStop(text);
    conv.state = stop ? "stopped" : "handoff";
    conv.trace.push(stop ? `Opt-out: "${text}": bot stops messaging` : `Handoff requested: "${text}": a person takes over`);
    return { conversation: conv, messages: [stop ? copy.STOPPED : copy.HANDOFF], options: [], trace: conv.trace };
  }
  if (!prev) {
    const conv = fresh(id, channel, null);
    conv.trace.push(`DM without a comment: "${text}"`, "Start Q1 with no preset");
    // If the first DM already names the pain, take it as the Q1 answer.
    const q1 = parseQ1(text);
    if (q1.pain) return answerQ1(conv, text, cfg);
    return { conversation: conv, messages: [...copy.DM_OPENING], options: copy.Q1_OPTIONS, trace: conv.trace };
  }
  const conv: Conversation = structuredClone(prev);
  if (conv.state === "handoff" || conv.state === "stopped") {
    // A person owns the chat (or the user opted out): stay silent unless they ask to start again.
    if (isRestart(text)) return restart(conv);
    conv.trace.push(`Message while ${conv.state}: "${text}": bot stays silent`);
    return { conversation: conv, messages: [], options: [], trace: conv.trace };
  }
  switch (conv.state) {
    case "awaiting_q1":
      return answerQ1(conv, text, cfg);
    case "awaiting_severity":
      return answerSeverity(conv, text);
    case "awaiting_q2":
      return answerQ2(conv, text, cfg);
    case "awaiting_size":
      return answerSize(conv, text, cfg);
    case "done": {
      if (isRestart(text)) return restart(conv);
      return { conversation: conv, messages: [copy.DONE_FOLLOWUP], options: copy.DONE_OPTIONS, trace: conv.trace };
    }
  }
}

function restart(conv: Conversation): StepResult {
  const c = fresh(conv.id, conv.channel, conv.reelKeyword);
  c.trace.push("Restart requested");
  return { conversation: c, messages: [copy.RESTART_Q1], options: copy.Q1_OPTIONS, trace: c.trace };
}

function answerQ1(conv: Conversation, text: string, cfg: Config): StepResult {
  void cfg;
  const { pain, alsoArch } = parseQ1(text);
  let chosen = pain;
  if (!chosen) {
    if (conv.retries.q1 < 1) {
      conv.retries.q1++;
      conv.trace.push(`Q1 answer unclear: "${text}", asking again`);
      return { conversation: conv, messages: [copy.Q1_RETRY], options: copy.Q1_OPTIONS, trace: conv.trace };
    }
    if (conv.presetPain) {
      chosen = conv.presetPain;
      conv.trace.push(`Q1 still unclear: using the comment's preset (${chosen})`);
    } else {
      conv.trace.push(`Q1 still unclear: "${text}", asking again`);
      return { conversation: conv, messages: [copy.Q1_RETRY], options: copy.Q1_OPTIONS, trace: conv.trace };
    }
  }
  conv.pain = chosen;
  if (alsoArch) conv.mentionsArch = true;
  conv.trace.push(`Q1: ${copy.PAIN_LABEL[chosen]}${alsoArch ? " (also mentions arch)" : ""}`);
  if (chosen === "arch") {
    conv.state = "awaiting_severity";
    return { conversation: conv, messages: [copy.Q1_ACK.arch, copy.SEVERITY_Q], options: copy.SEVERITY_OPTIONS, trace: conv.trace };
  }
  conv.state = "awaiting_q2";
  return { conversation: conv, messages: [copy.Q1_ACK[chosen], copy.Q2], options: copy.Q2_OPTIONS, trace: conv.trace };
}

function answerSeverity(conv: Conversation, text: string): StepResult {
  const sev = parseSeverity(text);
  conv.severity = sev ?? "strong";
  conv.trace.push(sev ? `Severity: ${sev}` : `Severity unclear ("${text}"): default to strong`);
  conv.state = "awaiting_q2";
  return { conversation: conv, messages: [copy.SEVERITY_ACK[conv.severity], copy.Q2], options: copy.Q2_OPTIONS, trace: conv.trace };
}

function needsSize(conv: Conversation) {
  return !(conv.pain === "heel" && !conv.mentionsArch); // heel pad is universal fit
}

function answerQ2(conv: Conversation, text: string, cfg: Config): StepResult {
  const shoe = parseShoe(text);
  const size = parseSize(text, true);
  if (size != null) conv.ukSize = size;
  if (!shoe) {
    if (conv.retries.q2 < 1) {
      conv.retries.q2++;
      conv.trace.push(`Q2 answer unclear: "${text}", asking again`);
      return { conversation: conv, messages: [copy.Q2_RETRY], options: copy.Q2_OPTIONS, trace: conv.trace };
    }
    conv.shoe = "sneaker";
    conv.trace.push("Q2 still unclear: default to Sneakers / walking");
  } else {
    conv.shoe = shoe;
    conv.trace.push(`Q2: ${copy.SHOE_LABEL[shoe]}`);
  }
  if (conv.ukSize != null) conv.trace.push(`UK size: ${conv.ukSize}`);
  if (conv.ukSize == null && needsSize(conv)) {
    conv.state = "awaiting_size";
    return { conversation: conv, messages: [copy.SIZE_Q], options: copy.SIZE_OPTIONS, trace: conv.trace };
  }
  return finish(conv, cfg);
}

function answerSize(conv: Conversation, text: string, cfg: Config): StepResult {
  const size = parseSize(text);
  if (size == null) {
    if (conv.retries.size < 1) {
      conv.retries.size++;
      conv.trace.push(`Size unclear: "${text}", asking again`);
      return { conversation: conv, messages: [copy.SIZE_RETRY], options: copy.SIZE_OPTIONS, trace: conv.trace };
    }
    conv.trace.push("Size still missing: send the full size chart");
  } else {
    conv.ukSize = size;
    conv.trace.push(`UK size: ${size}`);
  }
  return finish(conv, cfg);
}

/** The routing table (spec 8.5). Exported for tests. */
export function route(
  c: Pick<Conversation, "pain" | "severity" | "shoe" | "mentionsArch">,
  cfg: Config,
): { sku: SkuId; rule: string; fallbackFrom?: SkuId } {
  if (c.pain === "arch") {
    return c.severity === "mild"
      ? { sku: "arch_cushion", rule: "ARCH + mild / first-timer -> Arch Cushion" }
      : { sku: "arch_rigid", rule: "ARCH + strong / fallen arch -> Arch Support Rigid" };
  }
  if (c.pain === "heel") {
    return c.mentionsArch
      ? { sku: "arch_rigid", rule: "HEEL + also mentions flat feet / arch -> Arch Support Rigid" }
      : { sku: "heel_pad_pro", rule: "HEEL (morning heel sting) -> Heel Pad Pro" };
  }
  // standing
  if (c.shoe === "running") return { sku: "dual_gel_pro", rule: "STAND + running / gym -> Dual Gel Pro" };
  if (c.shoe === "formal") {
    if (!SKUS.memory_foam.inStock && cfg.fallbackIfOos) {
      return {
        sku: "dual_gel",
        rule: "STAND + formal / office -> Memory Foam (out of stock, FALLBACK_IF_OOS=on) -> Dual Gel",
        fallbackFrom: "memory_foam",
      };
    }
    return { sku: "memory_foam", rule: "STAND + formal / office -> Memory Hi-Per Foam" };
  }
  return { sku: "dual_gel", rule: "STAND + sneakers / walking -> Dual Gel" };
}

function finish(conv: Conversation, cfg: Config): StepResult {
  const r = route(conv, cfg);
  const sku = SKUS[r.sku];
  const band = sizeBandFor(sku, conv.ukSize);
  let sizeText: string;
  if (band === "Universal heel fit") sizeText = "Size: ek hi size, har joote mein fit";
  else if (band) sizeText = `Size: ${band}`;
  else if (conv.ukSize != null)
    sizeText = `UK ${conv.ukSize} ke liye exact size nahi hai. Size chart: ${sizeChart(sku)}. Link par size check kar lijiye.`;
  else sizeText = `Size chart: ${sizeChart(sku)}`;

  conv.state = "done";
  conv.recommendedSku = r.sku;
  conv.trace.push(`Rule fired: ${r.rule}`, `SKU: ${sku.name}`, `Size band: ${band ?? "full size chart"}`);
  if (!sku.inStock) conv.trace.push("Warning: this SKU is out of stock (FALLBACK_IF_OOS=off)");

  const reason = copy.REASONS[r.sku];
  const recommendation: Recommendation = {
    sku: r.sku,
    name: sku.name,
    sizeBand: band,
    sizeChart: sizeChart(sku),
    reason,
    url: sku.url,
    price: sku.price,
    image: sku.image,
    tags: sku.tags,
    inStock: sku.inStock,
    fallbackFrom: r.fallbackFrom,
    trace: [...conv.trace],
  };
  const messages = copy.recommendationMessages({
    sku: r.sku,
    sizeText,
    reason,
    oosNote: r.fallbackFrom ? copy.OOS_NOTE : undefined,
  });
  return { conversation: conv, messages, recommendation, options: copy.DONE_OPTIONS, trace: conv.trace };
}

// Glue between the pure state machine, SQLite and the optional LLM fallback.
// Used by both the simulator API and the Instagram webhook, so both run the same logic.
import { loadConversation, logEvent, saveConversation } from "./db";
import { onComment, onMessage, type Channel, type StepResult } from "./matcher/conversation";
import { classifyWithLlm, llmEnabled } from "./llmIntent";
import { classifyComment, type Keyword } from "./matcher/rules";

export async function handleComment(args: {
  conversationId: string;
  channel: Channel;
  text: string;
  reelKeyword: Keyword | null;
  metaId?: string | null;
}): Promise<StepResult | null> {
  const fresh = logEvent({ conversationId: args.conversationId, direction: "in", kind: "comment", text: args.text, metaId: args.metaId });
  if (!fresh) return null; // duplicate delivery

  const cls = classifyComment(args.text, args.reelKeyword);
  if (cls.ambiguous && llmEnabled()) {
    const llm = await classifyWithLlm(args.text);
    if (llm) {
      cls.trace.push(`LLM fallback (sarvam-105b) intent: ${llm}`);
      // Several keywords matched: an LLM keyword still only presets Q1; NONE from rules can be rescued.
      if (cls.intent === "NONE" || llm !== "NONE") cls.intent = llm;
    } else {
      cls.trace.push("LLM fallback failed or gave no answer: keep the rules' result");
    }
  }

  const step = onComment({ id: args.conversationId, channel: args.channel, text: args.text, reelKeyword: args.reelKeyword, classification: cls });
  persist(step);
  return step;
}

export async function handleMessage(args: {
  conversationId: string;
  channel: Channel;
  /** What the user saw and sent (logged). */
  text: string;
  /** What the matcher reads, e.g. a quick-reply payload ("1") behind the button title ("Flat feet / arch"). */
  parseText?: string;
  metaId?: string | null;
}): Promise<StepResult | null> {
  const fresh = logEvent({ conversationId: args.conversationId, direction: "in", kind: "dm", text: args.text, metaId: args.metaId });
  if (!fresh) return null;
  const prev = loadConversation(args.conversationId);
  const step = onMessage(prev, args.parseText ?? args.text, args.conversationId, args.channel);
  persist(step);
  return step;
}

function persist(step: StepResult) {
  const c = step.conversation;
  if (!c) return;
  saveConversation(c);
  if (step.publicReply) logEvent({ conversationId: c.id, direction: "out", kind: "public_reply", text: step.publicReply });
  for (const m of step.messages) logEvent({ conversationId: c.id, direction: "out", kind: "dm", text: m });
}

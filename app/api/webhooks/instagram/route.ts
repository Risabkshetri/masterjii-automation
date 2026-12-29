import { after } from "next/server";
import { handleComment, handleMessage } from "@/lib/engine";
import { saveProfile, hasProfile } from "@/lib/db";
import { fetchProfile, igMode, replyToComment, sendDm, sendPrivateReply, sendTyping, type QuickReply } from "@/lib/instagram/client";
import { keywordForMedia } from "@/lib/instagram/mediaMap";
import { validSignature, verifySubscription } from "@/lib/instagram/verify";

// GET: Meta subscription verification.
export async function GET(req: Request) {
  const challenge = verifySubscription(new URL(req.url).searchParams);
  if (challenge) return new Response(challenge, { headers: { "Content-Type": "text/plain" } });
  return new Response("Forbidden", { status: 403 });
}

type CommentValue = { id?: string; comment_id?: string; text?: string; from?: { id: string; username?: string }; media?: { id: string }; parent_id?: string };
type MessagingItem = {
  sender: { id: string };
  recipient: { id: string };
  message?: { mid: string; text?: string; is_echo?: boolean; quick_reply?: { payload?: string } };
};
type Payload = {
  object?: string;
  entry?: { id: string; changes?: { field: string; value: CommentValue | MessagingItem }[]; messaging?: MessagingItem[] }[];
};

// POST: comment and message events.
export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.META_APP_SECRET;
  if (secret) {
    if (!validSignature(raw, req.headers.get("x-hub-signature-256"), secret)) {
      return new Response("Invalid signature", { status: 401 });
    }
  } else if (igMode() === "live") {
    return new Response("META_APP_SECRET is required in live mode", { status: 500 });
  }

  let payload: Payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  // Answer Meta quickly; do the work after the response.
  after(() => processPayload(payload).catch((e) => console.error("[ig webhook]", e)));
  return new Response("EVENT_RECEIVED", { status: 200 });
}

async function processPayload(p: Payload) {
  const selfId = process.env.IG_ID;
  for (const entry of p.entry ?? []) {
    // DMs arrive in entry.messaging (Instagram login) or as entry.changes[field=messages] (Unified login).
    const dms: MessagingItem[] = [...(entry.messaging ?? [])];
    for (const ch of entry.changes ?? []) {
      if (ch.field === "messages") {
        dms.push(ch.value as MessagingItem);
        continue;
      }
      if (ch.field !== "comments") continue;
      const v = ch.value as CommentValue;
      const commentId = v.comment_id ?? v.id;
      const from = v.from?.id;
      if (!commentId || !from || !v.text || from === selfId || from === entry.id) continue; // ignore own comments (no loops)
      if (v.from?.username) saveProfile({ id: from, username: v.from.username });
      const step = await handleComment({
        conversationId: from,
        channel: "instagram",
        text: v.text,
        reelKeyword: keywordForMedia(v.media?.id),
        metaId: `comment:${commentId}`,
      });
      if (!step || !step.messages.length) continue;
      // One private reply only: greeting + Q1.
      await sendPrivateReply(commentId, step.messages.join("\n\n"));
      if (step.publicReply && !v.parent_id) await replyToComment(commentId, step.publicReply);
    }
    for (const m of dms) {
      const msg = m.message;
      if (!msg?.text || msg.is_echo || !m.sender?.id || m.sender.id === selfId || m.sender.id === entry.id) continue;
      const step = await handleMessage({
        conversationId: m.sender.id,
        channel: "instagram",
        text: msg.text,
        parseText: msg.quick_reply?.payload,
        metaId: `msg:${msg.mid}`,
      });
      if (!hasProfile(m.sender.id)) {
        const prof = await fetchProfile(m.sender.id);
        if (prof) saveProfile({ id: m.sender.id, username: prof.username, name: prof.name });
      }
      if (!step) continue;
      await sendSequence(m.sender.id, step.messages, step.options ?? []);
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Send a step's bubbles like a person would: typing indicator, a pause that grows with the text, one bubble at a
 * time, buttons on the last one. If Instagram rejects the buttons, resend that bubble with the options as text.
 */
async function sendSequence(to: string, messages: string[], options: QuickReply[]) {
  for (const [i, text] of messages.entries()) {
    const last = i === messages.length - 1;
    await sendTyping(to);
    await sleep(Math.min(1800, 450 + text.length * 10));
    if (!last || !options.length) {
      await sendDm(to, text);
      continue;
    }
    try {
      await sendDm(to, text, options);
    } catch (e) {
      console.error("[ig webhook] quick replies rejected, sending options as text:", (e as Error).message);
      // Number the options only when their values are 1..n, so typing the number still means the same answer.
      const numbered = options.every((o, n) => o.value === String(n + 1));
      const list = options.map((o, n) => (numbered ? `${n + 1} · ${o.label}` : `• ${o.label}`)).join("\n");
      await sendDm(to, `${text}\n\n${list}`);
    }
  }
}

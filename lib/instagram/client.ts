// Messaging API used by the webhook. With IG_MODE=simulator (the default) nothing is sent; calls are only
// logged, so the whole app runs without Meta credentials.
//
// Meta's rules that shape this API:
//   - one private reply per comment, within 7 days of the comment;
//   - any further DM only within 24 hours of the user's last message;
//   - quick-reply titles are at most 20 characters, at most 13 per message.
import { graphRequest } from "./graph";

export type QuickReply = { label: string; value: string };

export const igMode = (): "live" | "simulator" => ((process.env.IG_MODE ?? "simulator").toLowerCase() === "live" ? "live" : "simulator");

async function call(path: string, init: RequestInit) {
  if (igMode() !== "live") {
    console.log(`[ig:simulator] would call ${init.method ?? "GET"} ${path}`);
    return { simulated: true };
  }
  return graphRequest(path, init);
}

const messages = (body: unknown) => call(`/${process.env.IG_ID}/messages`, { method: "POST", body: JSON.stringify(body) });

/** The single private reply Instagram allows for a comment. Plain text only. */
export function sendPrivateReply(commentId: string, text: string) {
  return messages({ recipient: { comment_id: commentId }, message: { text } });
}

/** A DM inside the 24-hour window. Quick replies render as tappable buttons; the payload comes back on tap. */
export function sendDm(igsid: string, text: string, quickReplies: QuickReply[] = []) {
  const message: Record<string, unknown> = { text };
  if (quickReplies.length) {
    message.quick_replies = quickReplies.slice(0, 13).map((q) => ({ content_type: "text", title: q.label.slice(0, 20), payload: q.value }));
  }
  return messages({ recipient: { id: igsid }, message });
}

/** "Typing…" indicator. Best effort: never let it block a reply. */
export async function sendTyping(igsid: string) {
  try {
    await messages({ recipient: { id: igsid }, sender_action: "typing_on" });
  } catch {
    /* not supported for every account type; ignore */
  }
}

/** Public reply under a top-level comment. */
export function replyToComment(commentId: string, message: string) {
  return call(`/${commentId}/replies`, { method: "POST", body: JSON.stringify({ message }) });
}

/** Username and display name of someone who messaged the account, for the admin inbox. Null if unavailable. */
export async function fetchProfile(igsid: string): Promise<{ username?: string; name?: string } | null> {
  if (igMode() !== "live") return null;
  try {
    return await graphRequest<{ username?: string; name?: string }>(`/${igsid}?fields=username,name`);
  } catch {
    return null;
  }
}

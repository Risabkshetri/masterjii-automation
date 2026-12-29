import { handleComment, handleMessage } from "@/lib/engine";
import { REELS } from "@/lib/reels";

type Body = { sessionId?: string; reelId?: string; text?: string; kind?: "comment" | "dm" };

// POST { sessionId, reelId?, text, kind? } -> next DM step.
// kind defaults to "comment" when reelId is given, else "dm".
export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  const text = body.text?.toString().trim().slice(0, 500);
  const sessionId = body.sessionId?.toString().slice(0, 80);
  if (!text || !sessionId) return Response.json({ error: "sessionId and text are required" }, { status: 400 });

  const conversationId = `sim:${sessionId}`;
  const kind = body.kind ?? (body.reelId ? "comment" : "dm");

  const step =
    kind === "comment"
      ? await handleComment({
          conversationId,
          channel: "simulator",
          text,
          reelKeyword: REELS.find((r) => r.id === body.reelId)?.keyword ?? null,
        })
      : await handleMessage({ conversationId, channel: "simulator", text });

  if (!step) return Response.json({ messages: [], trace: ["duplicate"] });
  return Response.json({
    publicReply: step.publicReply ?? null,
    messages: step.messages,
    options: step.options ?? [],
    recommendation: step.recommendation ?? null,
    state: step.conversation?.state ?? null,
    facts: step.conversation
      ? {
          pain: step.conversation.pain ?? step.conversation.presetPain,
          severity: step.conversation.severity,
          shoe: step.conversation.shoe,
          ukSize: step.conversation.ukSize,
        }
      : null,
    intent: step.classification?.intent ?? null,
    trace: step.trace,
  });
}

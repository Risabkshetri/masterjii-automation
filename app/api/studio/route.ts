import { createDraft, getDraft, listDrafts } from "@/lib/db";
import type { Keyword } from "@/lib/matcher/rules";
import { generateScript } from "@/lib/studio/generate";
import { KEYWORDS } from "@/lib/studio/script";
import { brollNames, exampleScripts, importScript, nextReelId, viewDraft } from "@/lib/studio/service";

// GET -> every draft, newest first.
export async function GET() {
  return Response.json({ drafts: listDrafts().map(viewDraft) });
}

// POST { context, keyword? } -> a new draft script written from the brief. Nothing is rendered yet.
// POST { importId } -> open a reel from content/scripts.json (a hand-written one) in the Studio.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { context?: string; keyword?: string; importId?: string };
  if (body.importId) {
    try {
      return Response.json({ draft: viewDraft(await importScript(String(body.importId).slice(0, 40))) });
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 404 });
    }
  }
  const context = body.context?.toString().trim().slice(0, 4000);
  if (!context || context.length < 10) return Response.json({ error: "Describe the Reel in a sentence or two" }, { status: 400 });
  const keyword = KEYWORDS.includes(body.keyword as Keyword) ? (body.keyword as Keyword) : null;

  try {
    const id = await nextReelId();
    const script = await generateScript({ id, context, keyword, examples: await exampleScripts(), brollNames: await brollNames() });
    createDraft(id, context, script);
    return Response.json({ draft: viewDraft(getDraft(id)!) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

import { deleteDraft, getDraft, updateDraft } from "@/lib/db";
import type { Keyword } from "@/lib/matcher/rules";
import { removeScript, saveScript } from "@/lib/media/pipeline";
import type { ReelScript } from "@/lib/media/types";
import { reviseScript } from "@/lib/studio/generate";
import { coerceScript, KEYWORDS, scriptIssues } from "@/lib/studio/script";
import { brollNames, exampleScripts, startJob, viewDraft } from "@/lib/studio/service";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function load(ctx: RouteContext<"/api/studio/[id]">) {
  const { id } = await ctx.params;
  return getDraft(id);
}

export async function GET(_req: Request, ctx: RouteContext<"/api/studio/[id]">) {
  const d = await load(ctx);
  return d ? Response.json({ draft: viewDraft(d) }) : fail("Not found", 404);
}

// PATCH { script } -> save the owner's edits. Any change sends an approved script back to draft, and drops the
// old render, so a video never goes out with words that differ from the approved script.
export async function PATCH(req: Request, ctx: RouteContext<"/api/studio/[id]">) {
  const d = await load(ctx);
  if (!d) return fail("Not found", 404);
  if (d.status === "published") return fail("This Reel is already on Instagram; start a new draft instead");
  if (d.job_state === "running") return fail("Wait for the running job to finish");
  const body = (await req.json().catch(() => ({}))) as { script?: unknown };
  const script = coerceScript(body.script, d.id, await brollNames());
  if (JSON.stringify(script) === d.script) return Response.json({ draft: viewDraft(d) });
  updateDraft(d.id, { script, status: "draft", video_kind: null, video_seconds: null });
  return Response.json({ draft: viewDraft(getDraft(d.id)!) });
}

type Action = { action?: string; notes?: string; keyword?: string };

// POST { action } -> revise | approve | render_preview | render_final | publish | delete
export async function POST(req: Request, ctx: RouteContext<"/api/studio/[id]">) {
  const d = await load(ctx);
  if (!d) return fail("Not found", 404);
  const body = (await req.json().catch(() => ({}))) as Action;
  const script = JSON.parse(d.script) as ReelScript;
  const running = d.job_state === "running";

  try {
    switch (body.action) {
      case "revise": {
        if (d.status === "published") return fail("Already published");
        if (running) return fail("Wait for the running job to finish");
        const notes = body.notes?.toString().trim().slice(0, 2000);
        if (!notes) return fail("Say what to change");
        const keyword = KEYWORDS.includes(body.keyword as Keyword) ? (body.keyword as Keyword) : null;
        const next = await reviseScript({
          id: d.id,
          context: d.context,
          keyword,
          notes,
          current: script,
          examples: await exampleScripts(),
          brollNames: await brollNames(),
        });
        updateDraft(d.id, { script: next, status: "draft", video_kind: null, video_seconds: null });
        break;
      }
      case "approve": {
        if (d.status !== "draft") return fail(`Already ${d.status}`);
        const issues = scriptIssues(script);
        if (issues.length) return fail(`Fix these first: ${issues.map((i) => i.message).join("; ")}`);
        // scripts.json is the pipeline's source of truth; the CLIs (npm run reels / ig:publish) see it too.
        await saveScript(process.cwd(), script);
        updateDraft(d.id, { status: "approved" });
        break;
      }
      case "render_preview":
        if (d.status !== "approved") return fail("Approve the script first");
        startJob(d.id, "render_preview");
        break;
      case "render_final": {
        if (d.status !== "approved") return fail("Approve the script first");
        const est = viewDraft(d).estimate;
        if (!est) return fail("Render a free preview first: it measures the length, which sets the cost");
        startJob(d.id, "render_final", ["--max-usd", String(est.capUsd)]);
        break;
      }
      case "publish":
        if (d.status !== "approved") return fail(d.status === "published" ? "Already published" : "Approve the script first");
        if (d.video_kind !== "final") return fail("Make the final (lip-synced) render first");
        startJob(d.id, "publish");
        break;
      case "delete":
        if (d.status === "published") return fail("Published Reels stay listed; delete the post on Instagram instead");
        if (running) return fail("Wait for the running job to finish");
        // Removing an imported reel only closes it in the Studio; its hand-written script stays in scripts.json.
        if (d.status === "approved" && d.origin !== "import") await removeScript(process.cwd(), d.id);
        deleteDraft(d.id);
        return Response.json({ deleted: d.id });
      default:
        return fail("Unknown action");
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
  return Response.json({ draft: viewDraft(getDraft(d.id)!) });
}

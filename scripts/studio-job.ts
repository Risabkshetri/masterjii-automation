// Runs one Studio job for a draft in its own process, so a render that takes minutes survives dev-server reloads
// and never blocks a request. The Studio starts it (app/api/studio/[id]/route.ts) and polls the drafts table.
//
//   tsx --env-file=.env scripts/studio-job.ts --draft reel_4 --job render_preview
//   tsx --env-file=.env scripts/studio-job.ts --draft reel_4 --job render_final --max-usd 6   (PAID, fal.ai)
//   tsx --env-file=.env scripts/studio-job.ts --draft reel_4 --job publish                    (PUBLIC)
import fs from "node:fs";
import path from "node:path";
import { appendJobLog, getDraft, updateDraft, type DraftJob } from "../lib/db";
import { formatMediaMap, parseMediaMap } from "../lib/instagram/mediaMap";
import { publishReel } from "../lib/instagram/publish";
import { parseChain } from "../lib/media/avatar";
import { buildReel } from "../lib/media/pipeline";
import type { ReelScript } from "../lib/media/types";
import { flag, runCli } from "./lib/args";
import { setEnv } from "./lib/env";

const JOBS: DraftJob[] = ["render_preview", "render_final", "publish"];

runCli(async () => {
  const id = flag("draft");
  const job = flag("job") as DraftJob;
  if (!id || !JOBS.includes(job)) throw new Error(`Pass --draft <id> --job ${JOBS.join("|")}`);
  const draft = getDraft(id);
  if (!draft) throw new Error(`No draft ${id}`);
  const script = JSON.parse(draft.script) as ReelScript;
  const root = process.cwd();
  const log = (m: string) => {
    console.log(m);
    appendJobLog(id, m);
  };

  try {
    if (job === "publish") {
      if (draft.video_kind !== "final") throw new Error("Only a final (lip-synced) render can be published");
      log("Publishing to Instagram");
      const r = await publishReel(script, { root, log });
      if (!r.mediaId) throw new Error("Instagram returned no media ID");
      // The webhook reads IG_MEDIA_MAP to know which flow a comment on this Reel belongs to.
      const map = parseMediaMap();
      map.set(r.mediaId, script.keyword);
      setEnv("IG_MEDIA_MAP", formatMediaMap(map));
      updateDraft(id, { status: "published", media_id: r.mediaId, permalink: r.permalink });
      log(`Published: ${r.permalink ?? r.mediaId}. Comments on it now start the ${script.keyword} DM flow.`);
    } else {
      const final = job === "render_final";
      const chain = parseChain(final ? (process.env.AVATAR_PROVIDERS ?? "kling,omnihuman") : "still");
      const maxUsd = Number(flag("max-usd") ?? process.env.AVATAR_MAX_USD ?? 10);
      backupVideo(root, id, log);
      log(final ? `Final render: ${chain.map((p) => p.id).join(" -> ")} (paid, cap $${maxUsd})` : "Preview render: still portrait, no lip-sync (free)");
      const r = await buildReel(script, { root, chain, maxUsd, broll: true, log });
      updateDraft(id, { video_kind: final ? "final" : "preview", video_seconds: r.seconds });
      log(`Done: ${r.seconds.toFixed(1)} s${final ? `, avatar $${r.avatarUsd.toFixed(2)}` : ""}`);
    }
    updateDraft(id, { job_state: "done" });
  } catch (e) {
    log(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
    updateDraft(id, { job_state: "failed" });
    throw e;
  }
});

/**
 * A render replaces public/reels/<id>.mp4. Some videos cannot be made again by the pipeline (the demo Reels were cut
 * from hand-made clips), so the current one is copied to content/.cache/studio/backups/ first.
 */
function backupVideo(root: string, id: string, log: (m: string) => void) {
  const dir = path.join(root, "public", "reels");
  const mp4 = path.join(dir, `${id}.mp4`);
  if (!fs.existsSync(mp4)) return;
  const stamp = new Date(fs.statSync(mp4).mtimeMs).toISOString().replace(/[:.]/g, "-");
  const to = path.join(root, "content", ".cache", "studio", "backups");
  fs.mkdirSync(to, { recursive: true });
  const dest = path.join(to, `${id}-${stamp}.mp4`);
  if (fs.existsSync(dest)) return;
  fs.copyFileSync(mp4, dest);
  const jpg = path.join(dir, `${id}.jpg`);
  if (fs.existsSync(jpg)) fs.copyFileSync(jpg, dest.replace(/\.mp4$/, ".jpg"));
  log(`Backed up the current video to ${path.relative(root, dest)}`);
}


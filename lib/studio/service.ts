// The Studio's I/O: draft IDs, examples for the writer, cost estimates, and starting jobs in their own process.
// The steps are: brief -> draft script -> owner edits/approves -> preview render (free) -> final render (paid)
// -> publish (public). Paid and public steps only run when the owner presses the button for them.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createDraft, getDraft, listDrafts, reelProduction, updateDraft, type DraftJob, type DraftRow } from "../db";
import { parseChain } from "../media/avatar";
import { loadScripts } from "../media/pipeline";
import type { ReelScript } from "../media/types";
import { scriptIssues, type ScriptIssue } from "./script";

const root = () => process.cwd();

export async function brollNames(): Promise<string[]> {
  const dir = path.join(root(), "content", "broll");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort() : [];
}

/** reel_<n>, one past the highest number used in scripts.json or by any draft. */
export async function nextReelId(): Promise<string> {
  const ids = [...(await loadScripts(root())).map((s) => s.id), ...listDrafts().map((d) => d.id)];
  const max = Math.max(0, ...ids.map((id) => Number(/^reel_(\d+)$/.exec(id)?.[1] ?? 0)));
  return `reel_${max + 1}`;
}

/** Approved scripts, newest first, so the writer matches the house voice and avoids repeats. */
export async function exampleScripts(): Promise<ReelScript[]> {
  return (await loadScripts(root())).reverse();
}

export type FinalEstimate = { usd: number; worstUsd: number; capUsd: number; chain: string[] };

/** Known only after a preview render, which measures the real voiceover length. */
export function finalEstimate(seconds: number | null): FinalEstimate | null {
  if (!seconds) return null;
  const chain = parseChain(process.env.AVATAR_PROVIDERS ?? "kling,omnihuman").filter((p) => p.usdPerSecond > 0);
  if (!chain.length) return null;
  const usd = seconds * chain[0].usdPerSecond;
  const worstUsd = seconds * Math.max(...chain.map((p) => p.usdPerSecond));
  return { usd, worstUsd, capUsd: Math.ceil(worstUsd + 0.5), chain: chain.map((p) => p.id) };
}

export type DraftView = Omit<DraftRow, "script"> & {
  script: ReelScript;
  issues: ScriptIssue[];
  estimate: FinalEstimate | null;
  video: string | null;
};

export function viewDraft(d: DraftRow): DraftView {
  const script = JSON.parse(d.script) as ReelScript;
  const file = path.join(root(), "public", "reels", `${d.id}.mp4`);
  const video = d.video_kind && fs.existsSync(file) ? `/reels/${d.id}.mp4?v=${Math.floor(fs.statSync(file).mtimeMs)}` : null;
  return { ...d, script, issues: scriptIssues(script), estimate: finalEstimate(d.video_seconds), video };
}

/** Start a job in its own process. Output also goes to content/.cache/studio/<id>.log in case it dies early. */
export function startJob(id: string, job: DraftJob, extra: string[] = []) {
  const d = getDraft(id);
  if (!d) throw new Error(`No draft ${id}`);
  if (d.job_state === "running") throw new Error("A job is already running for this reel; wait for it to finish");
  updateDraft(id, { job, job_state: "running", job_log: "" });

  const logDir = path.join(root(), "content", ".cache", "studio");
  fs.mkdirSync(logDir, { recursive: true });
  const out = fs.openSync(path.join(logDir, `${id}.log`), "w");
  const tsx = path.join(root(), "node_modules", ".bin", "tsx");
  const child = spawn(tsx, ["--env-file=.env", "scripts/studio-job.ts", "--draft", id, "--job", job, ...extra], {
    cwd: root(),
    detached: true,
    stdio: ["ignore", out, out],
  });
  child.on("exit", (code) => {
    // A crash before the job could record its own failure (bad import, killed process) must not leave it "running".
    if (code !== 0 && getDraft(id)?.job_state === "running") {
      updateDraft(id, { job_state: "failed", job_log: `${getDraft(id)?.job_log ?? ""}FAILED: job exited with code ${code}; see content/.cache/studio/${id}.log\n` });
    }
  });
  child.unref();
  fs.closeSync(out);
}

/**
 * Open a reel from content/scripts.json in the Studio. It arrives approved (it is already in the pipeline), with its
 * current video: a lip-synced render counts as final, so it can be posted at once, or edited and re-rendered.
 */
export async function importScript(id: string): Promise<DraftRow> {
  const existing = getDraft(id);
  if (existing) return existing;
  const script = (await loadScripts(root())).find((s) => s.id === id);
  if (!script) throw new Error(`No reel ${id} in content/scripts.json`);
  createDraft(id, "Hand-written script from content/scripts.json, opened in the Studio.", script, { origin: "import", status: "approved" });

  const file = path.join(root(), "public", "reels", `${id}.mp4`);
  const prod = reelProduction(id);
  if (fs.existsSync(file)) {
    const still = prod?.avatar_model?.includes("still") ?? false;
    updateDraft(id, { video_kind: still ? "preview" : "final", video_seconds: prod?.duration_s ?? null });
  }
  return getDraft(id)!;
}


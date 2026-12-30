// Reel pipeline: script -> voice -> avatar -> composition. The CLI (scripts/reels.ts) is a thin wrapper.
//
//   1. Voice    Sarvam Bulbul TTS, one request per script section, so each section's real length is known.
//               Sections are joined with short pauses plus a silent end-card tail into the master voiceover.
//   2. Avatar   The master is cut into one audio slot per section; each slot becomes a lip-synced clip from the
//               provider chain (Kling -> OmniHuman). Clips are joined back into one video matching the master.
//               Per-section clips keep each request short (cheaper retries, within every model's limits) and
//               let a single failed section fall back without regenerating the rest.
//   3. Compose  Avatar video + voiceover + B-roll diagrams + captions -> public/reels/<id>.mp4 and a poster.
//
// Everything is content-addressed: TTS by text+voice, avatar clips by audio+image hash. Re-running is free
// unless an input changed; nothing paid is ever regenerated for unchanged inputs.
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { db } from "../db";
import { estimateUsd, generateClip, isFresh, type AvatarProvider, type ClipResult } from "./avatar";
import { buildAss } from "./captions";
import { assemble, brollClip, joinClips, posterFrame } from "./compose";
import { ffmpeg, probeDuration } from "./ffmpeg";
import { svgToPng } from "./svg";
import { defaultVoice, synthesize, ttsCostInr, type TtsVoice } from "./tts/sarvam";
import type { BrollShot, ReelScript, Timing } from "./types";

const GAP_S = 0.3; // pause between sections
const TAIL_S = 2.2; // silent tail under the end card
const BITEXACT = ["-fflags", "+bitexact", "-flags:a", "+bitexact"]; // identical audio in -> identical bytes out

const dirs = (root: string) => ({
  content: path.join(root, "content"),
  persona: path.join(root, "content", "persona", "masterji.png"),
  fonts: path.join(root, "content", "fonts"),
  broll: path.join(root, "content", "broll"),
  audio: path.join(root, "content", "audio"),
  avatar: path.join(root, "content", "avatar"),
  cache: path.join(root, "content", ".cache"),
  public: path.join(root, "public", "reels"),
});

export type BuildOptions = {
  root: string;
  chain: AvatarProvider[];
  /** Regenerate these stages even when cached. */
  force?: { tts?: boolean; avatar?: boolean };
  broll?: boolean;
  /** Abort before any paid call if the estimated avatar cost of this reel exceeds this (USD). */
  maxUsd: number;
  /** Print the plan and the cost estimate, call nothing paid, write nothing. */
  dryRun?: boolean;
  log?: (msg: string) => void;
};

export type BuildReport = {
  id: string;
  out: string | null;
  seconds: number;
  ttsChars: number;
  ttsInr: number;
  /** Spent on avatar clips during this run. */
  avatarUsd: number;
  /** Which provider made each section's clip. */
  providers: string[];
};

export async function loadScripts(root: string): Promise<ReelScript[]> {
  return JSON.parse(await fsp.readFile(path.join(root, "content", "scripts.json"), "utf8")) as ReelScript[];
}

/** Add or replace one script in content/scripts.json (the Studio does this on approval, so the CLIs see it too). */
export async function saveScript(root: string, script: ReelScript) {
  const all = await loadScripts(root);
  const i = all.findIndex((s) => s.id === script.id);
  if (i >= 0) all[i] = script;
  else all.push(script);
  await fsp.writeFile(path.join(root, "content", "scripts.json"), JSON.stringify(all, null, 2) + "\n");
}

export async function removeScript(root: string, id: string) {
  const all = await loadScripts(root);
  const rest = all.filter((s) => s.id !== id);
  if (rest.length !== all.length) await fsp.writeFile(path.join(root, "content", "scripts.json"), JSON.stringify(rest, null, 2) + "\n");
}

export async function buildReel(script: ReelScript, o: BuildOptions): Promise<BuildReport> {
  const d = dirs(o.root);
  const log = (m: string) => (o.log ?? console.log)(`  ${m}`);
  if (!fs.existsSync(d.persona)) throw new Error(`Persona image missing: ${path.relative(o.root, d.persona)}`);

  // 1. Voice
  const voice = defaultVoice();
  const vo = await voiceover(script, voice, path.join(d.audio, voiceSlug(voice), script.id), o, log);

  // 2. Avatar
  const slotDir = path.join(d.cache, script.id, "slots");
  const slots = await cutSlots(vo.master, vo.timing, slotDir);
  const clipDir = path.join(d.avatar, voiceSlug(voice), script.id);
  const pending = slots.filter((s, i) => o.force?.avatar || !isFresh(path.join(clipDir, `${i + 1}.mp4`), s.file, d.persona, o.chain));
  const worstPrice = Math.max(...o.chain.map((p) => p.usdPerSecond));
  let estimate = 0;
  for (const s of pending) estimate += await estimateUsd(s.file, o.chain);
  const worst = pending.reduce((n, s) => n + s.seconds * worstPrice, 0);
  log(`avatar: ${pending.length}/${slots.length} sections to generate, est. $${estimate.toFixed(2)} (up to $${worst.toFixed(2)} if fallbacks run)`);
  if (o.dryRun) return report(script, null, vo, [], []);
  if (worst > o.maxUsd) throw new Error(`${script.id}: avatar cost could reach $${worst.toFixed(2)}, above --max-usd ${o.maxUsd}. Raise it to proceed.`);

  const clips: ClipResult[] = [];
  for (const [i, s] of slots.entries()) {
    clips.push(
      await generateClip({
        image: d.persona,
        audio: s.file,
        out: path.join(clipDir, `${i + 1}.mp4`),
        chain: o.chain,
        force: o.force?.avatar,
        log: (m) => log(`[${s.label}] ${m}`),
      }),
    );
  }
  const avatarVideo = await joinClips(
    clips.map((c, i) => ({ file: c.file, seconds: slots[i].seconds })),
    path.join(d.cache, script.id, "avatar.mp4"),
  );

  // 3. Compose
  const broll = o.broll === false ? [] : await brollShots(script, vo.timing, d);
  const ass = path.join(d.cache, script.id, "captions.ass");
  await fsp.writeFile(ass, buildAss({ segments: script.segments, timing: vo.timing, keyword: script.keyword, hook: script.frame1Hook }));
  const out = path.join(d.public, `${script.id}.mp4`);
  log(`compose -> ${path.relative(o.root, out)}`);
  await assemble({ avatarClip: avatarVideo, masterAudio: vo.master, assFile: ass, fontsDir: d.fonts, broll, out });
  await posterFrame(out, (vo.timing.segments[1]?.start ?? 0) + 1.5, path.join(d.public, `${script.id}.jpg`));

  const r = report(script, out, vo, clips, clips.filter((c) => !c.cached));
  record(script, r, voice, clips);
  return r;
}

// ---------- 1. Voice ----------

type Voiceover = { master: string; timing: Timing; ttsChars: number; voice: TtsVoice };

const voiceSlug = (v: TtsVoice) => `${v.model}__${v.speaker}`.replace(/[/:]/g, "_");
const hash = (s: string) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);

async function voiceover(s: ReelScript, voice: TtsVoice, dir: string, o: BuildOptions, log: (m: string) => void): Promise<Voiceover> {
  await fsp.mkdir(dir, { recursive: true });
  let ttsChars = 0;
  const files: string[] = [];
  for (const [i, seg] of s.segments.entries()) {
    const file = path.join(dir, `${i}-${hash(JSON.stringify([seg.tts, voice]))}.wav`);
    files.push(file);
    if (fs.existsSync(file) && !o.force?.tts) continue;
    if (o.dryRun) {
      log(`tts: ${seg.label} would be synthesised (${seg.tts.length} chars)`);
      continue;
    }
    log(`tts: ${seg.label} (${seg.tts.length} chars, ${voice.model}/${voice.speaker})`);
    await synthesize(seg.tts, file, voice);
    ttsChars += seg.tts.length;
    // Drop superseded takes of this section.
    for (const f of await fsp.readdir(dir)) if (f.startsWith(`${i}-`) && path.join(dir, f) !== file) await fsp.rm(path.join(dir, f));
  }
  if (o.dryRun && files.some((f) => !fs.existsSync(f))) throw new Error(`${s.id}: dry run stops here, the voiceover is not synthesised yet`);

  const lengths = await Promise.all(files.map(probeDuration));
  let t = 0;
  const segments = s.segments.map((seg, i) => {
    const start = t;
    t += lengths[i];
    const end = t;
    if (i < s.segments.length - 1) t += GAP_S;
    return { label: seg.label, start, end };
  });
  const timing: Timing = { segments, speechEnd: t, duration: t + TAIL_S };

  const master = path.join(dir, "master.wav");
  const pads = files.map((_, i) => `[${i}:a]aresample=48000,apad=pad_dur=${i < files.length - 1 ? GAP_S : TAIL_S}[a${i}]`);
  await ffmpeg([
    ...files.flatMap((f) => ["-i", f]),
    "-filter_complex", `${pads.join(";")};${files.map((_, i) => `[a${i}]`).join("")}concat=n=${files.length}:v=0:a=1[a]`,
    "-map", "[a]", "-ac", "1", "-ar", "48000", ...BITEXACT, master,
  ]);
  await fsp.writeFile(path.join(dir, "timing.json"), JSON.stringify(timing, null, 2));
  return { master, timing, ttsChars, voice };
}

// ---------- 2. Avatar ----------

type Slot = { label: string; file: string; seconds: number };

/** One audio slot per section: from its start to the next section's start (the last runs to the end). */
async function cutSlots(master: string, t: Timing, dir: string): Promise<Slot[]> {
  await fsp.mkdir(dir, { recursive: true });
  return Promise.all(
    t.segments.map(async (seg, i) => {
      const seconds = (i + 1 < t.segments.length ? t.segments[i + 1].start : t.duration) - seg.start;
      const file = path.join(dir, `${i + 1}.wav`);
      await ffmpeg(["-ss", seg.start.toFixed(3), "-t", seconds.toFixed(3), "-i", master, "-ac", "1", "-ar", "48000", ...BITEXACT, file]);
      return { label: seg.label, file, seconds };
    }),
  );
}

// ---------- 3. Compose ----------

async function brollShots(s: ReelScript, t: Timing, d: ReturnType<typeof dirs>): Promise<BrollShot[]> {
  const shots: BrollShot[] = [];
  for (const [i, seg] of s.segments.entries()) {
    if (!seg.broll) continue;
    const win = t.segments[i];
    const at = win.start + 0.6;
    const len = Math.max(1.5, Math.min(3.5, win.end - at - 0.2));
    const png = await svgToPng(path.join(d.broll, `${seg.broll}.svg`), path.join(d.cache, "broll", `${seg.broll}.png`), d.fonts, d.cache);
    const clip = path.join(d.cache, "broll", `${seg.broll}_${len.toFixed(2)}.mp4`);
    if (!fs.existsSync(clip)) await brollClip(png, len, clip);
    shots.push({ clip, at, len });
  }
  return shots;
}

// ---------- Reporting ----------

function report(s: ReelScript, out: string | null, vo: Voiceover, clips: ClipResult[], paid: ClipResult[]): BuildReport {
  return {
    id: s.id,
    out,
    seconds: vo.timing.duration,
    ttsChars: vo.ttsChars,
    ttsInr: ttsCostInr(vo.ttsChars, vo.voice.model),
    avatarUsd: paid.reduce((n, c) => n + c.costUsd, 0),
    providers: clips.map((c) => c.provider),
  };
}

/** Production metadata for the admin's "Reel production" table. Cost = what the current clips cost to make. */
function record(s: ReelScript, r: BuildReport, voice: TtsVoice, clips: ClipResult[]) {
  const counts = new Map<string, number>();
  for (const c of clips) counts.set(c.model, (counts.get(c.model) ?? 0) + 1);
  const model = [...counts].map(([m, n]) => (counts.size > 1 ? `${m} ×${n}` : m)).join(", ");
  db()
    .prepare(
      `INSERT INTO reels (id, keyword, video_path, duration_s, tts_speaker, avatar_model, cost_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET keyword=excluded.keyword, video_path=excluded.video_path, duration_s=excluded.duration_s,
         tts_speaker=excluded.tts_speaker, avatar_model=excluded.avatar_model, cost_usd=excluded.cost_usd, created_at=excluded.created_at`,
    )
    .run(s.id, s.keyword, `public/reels/${s.id}.mp4`, r.seconds, `${voice.model}/${voice.speaker}`, model, clips.reduce((n, c) => n + c.costUsd, 0), new Date().toISOString());
}

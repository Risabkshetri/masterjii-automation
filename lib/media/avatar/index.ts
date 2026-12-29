// Avatar clip generation with caching and provider fallback.
//
// For each clip the chain is tried in order (default: kling, then omnihuman). A provider gets one retry on a
// transient error (timeout, 5xx, network); a permanent error (bad input, auth, no balance) skips straight to the
// next provider. If every provider fails, the render stops: we never ship a silently degraded Reel.
//
// Every clip is written next to a manifest (<clip>.json) holding the hashes of its inputs. A clip is reused only
// while its audio and image are unchanged, so paid generation runs once per input, and a changed voiceover can
// never be paired with a stale, out-of-sync clip.
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { ffmpeg, probeDuration } from "../ffmpeg";
import { PermanentAvatarError, type AvatarProvider, type ProviderId } from "./types";

export { parseChain, PROVIDERS } from "./providers";
export type { AvatarProvider, ProviderId } from "./types";

export type ClipManifest = {
  provider: ProviderId;
  model: string;
  audioSha: string;
  imageSha: string;
  seconds: number;
  costUsd: number;
  createdAt: string;
};

export type ClipResult = ClipManifest & { file: string; cached: boolean };

const sha = (file: string) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 16);

export function readManifest(clip: string): ClipManifest | null {
  try {
    return JSON.parse(fs.readFileSync(`${clip}.json`, "utf8")) as ClipManifest;
  } catch {
    return null;
  }
}

/** True when `clip` exists, was made from these exact inputs, and by a provider in the chain. */
export function isFresh(clip: string, audio: string, image: string, chain: AvatarProvider[]) {
  const m = readManifest(clip);
  return !!m && fs.existsSync(clip) && m.audioSha === sha(audio) && m.imageSha === sha(image) && chain.some((p) => p.id === m.provider);
}

export async function estimateUsd(audio: string, chain: AvatarProvider[]) {
  return (await probeDuration(audio)) * chain[0].usdPerSecond;
}

export async function generateClip(opts: {
  image: string;
  audio: string;
  out: string;
  chain: AvatarProvider[];
  force?: boolean;
  log?: (msg: string) => void;
}): Promise<ClipResult> {
  const { image, audio, out, chain, force = false, log = console.log } = opts;
  if (!force && isFresh(out, audio, image, chain)) return { ...readManifest(out)!, file: out, cached: true };

  await fsp.mkdir(path.dirname(out), { recursive: true });
  const seconds = await probeDuration(audio);
  const errors: string[] = [];

  const padded = `${out}.pad.wav`;
  try {
    return await tryChain();
  } finally {
    await fsp.rm(padded, { force: true });
    await fsp.rm(`${out}.part.mp4`, { force: true });
  }

  async function tryChain(): Promise<ClipResult> {
  for (const provider of chain) {
    const input = await padAudio(audio, seconds, provider.minAudioSeconds, padded);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        log(`${provider.id} (${provider.model}), ${seconds.toFixed(1)} s${attempt > 1 ? `, retry ${attempt - 1}` : ""}`);
        const tmp = `${out}.part.mp4`;
        await provider.generate({ image, audio: input, out: tmp });
        await fsp.rename(tmp, out);
        const manifest: ClipManifest = {
          provider: provider.id,
          model: provider.model,
          audioSha: sha(audio),
          imageSha: sha(image),
          seconds,
          costUsd: +(seconds * provider.usdPerSecond).toFixed(4),
          createdAt: new Date().toISOString(),
        };
        await fsp.writeFile(`${out}.json`, JSON.stringify(manifest, null, 2));
        return { ...manifest, file: out, cached: false };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        log(`  ${provider.id} failed: ${msg.split("\n")[0].slice(0, 200)}`);
        if (e instanceof PermanentAvatarError || attempt === 2) {
          errors.push(`${provider.id}: ${msg}`);
          break;
        }
      }
    }
  }
  throw new Error(`Every avatar provider failed for ${path.basename(out)}:\n  ${errors.join("\n  ")}`);
  }
}

/** Some models reject very short audio; pad with silence and the pipeline trims the clip back to its slot. */
async function padAudio(audio: string, seconds: number, min: number | undefined, padded: string) {
  if (!min || seconds >= min) return audio;
  await ffmpeg(["-i", audio, "-af", `apad=whole_dur=${min}`, padded]);
  return padded;
}

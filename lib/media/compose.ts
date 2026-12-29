// Final composition (spec 7.7): avatar video + voiceover + B-roll overlays + captions -> a 1080x1920, 30 fps
// H.264/AAC Reel, loudness-normalised to -14 LUFS, faststart for streaming.
import fs from "node:fs/promises";
import path from "node:path";
import { ffmpeg } from "./ffmpeg";
import type { BrollShot } from "./types";

const W = 1080;
const H = 1920;

/** Render a B-roll still into a short clip with a gentle push-in. */
export async function brollClip(image: string, len: number, out: string) {
  const frames = Math.round(len * 30);
  await ffmpeg([
    "-loop", "1", "-framerate", "30", "-t", len.toFixed(3), "-i", image,
    "-vf", `scale=1188:2112,zoompan=z='1.0+0.05*on/${frames}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30,setsar=1,fade=t=in:st=0:d=0.15,format=yuv420p`,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", out,
  ]);
  return out;
}

export async function assemble(opts: {
  avatarClip: string;
  masterAudio: string;
  assFile: string;
  fontsDir: string;
  broll: BrollShot[];
  out: string;
}) {
  const inputs = ["-i", opts.avatarClip, "-i", opts.masterAudio];
  opts.broll.forEach((b) => inputs.push("-i", b.clip));
  // Lanczos keeps a 720p avatar clip as sharp as possible when upscaled to 1080x1920.
  const f: string[] = [`[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},fps=30,setsar=1[v0]`];
  let last = "v0";
  opts.broll.forEach((b, i) => {
    f.push(`[${i + 2}:v]setpts=PTS-STARTPTS+${b.at.toFixed(3)}/TB[b${i}]`);
    f.push(`[${last}][b${i}]overlay=eof_action=pass:enable='between(t,${b.at.toFixed(3)},${(b.at + b.len).toFixed(3)})'[v${i + 1}]`);
    last = `v${i + 1}`;
  });
  f.push(`[${last}]ass=filename=${opts.assFile}:fontsdir=${opts.fontsDir}[v]`);
  // Voice polish: cut rumble, gentle compression, then loudness to -14 LUFS (where Reels play) with headroom.
  f.push(`[1:a]highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=10:release=150:makeup=2,loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000[a]`);
  await fs.mkdir(path.dirname(opts.out), { recursive: true });
  await ffmpeg([
    ...inputs,
    "-filter_complex", f.join(";"),
    "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", "30",
    "-maxrate", "6M", "-bufsize", "12M",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
    "-shortest", "-movflags", "+faststart", opts.out,
  ]);
  return opts.out;
}

/**
 * Join per-section avatar clips into one silent video. Each clip is fitted to its slot exactly: cropped to 9:16,
 * trimmed if long, last frame held if short, so the joined video lines up with the master voiceover.
 */
export async function joinClips(clips: { file: string; seconds: number }[], out: string) {
  const f = clips.map(
    (c, i) =>
      `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},fps=30,setsar=1,` +
      `tpad=stop_mode=clone:stop_duration=${c.seconds.toFixed(3)},trim=duration=${c.seconds.toFixed(3)},setpts=PTS-STARTPTS[c${i}]`,
  );
  f.push(`${clips.map((_, i) => `[c${i}]`).join("")}concat=n=${clips.length}:v=1:a=0,format=yuv420p[v]`);
  await fs.mkdir(path.dirname(out), { recursive: true });
  await ffmpeg([...clips.flatMap((c) => ["-i", c.file]), "-filter_complex", f.join(";"), "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "16", out]);
  return out;
}

/** A JPEG poster frame for the web page. */
export async function posterFrame(video: string, at: number, out: string) {
  await ffmpeg(["-ss", at.toFixed(2), "-i", video, "-frames:v", "1", "-vf", "scale=540:-1", "-q:v", "4", out]);
  return out;
}

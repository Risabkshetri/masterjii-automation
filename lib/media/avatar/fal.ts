// Thin wrapper over fal.ai's queue API: upload inputs, run a model to completion, download the video.
import fs from "node:fs/promises";
import { fal } from "@fal-ai/client";
import { PermanentAvatarError } from "./types";

let configured = false;
function client() {
  if (!process.env.FAL_KEY) throw new PermanentAvatarError("FAL_KEY is not set");
  if (!configured) {
    fal.config({ credentials: process.env.FAL_KEY });
    configured = true;
  }
  return fal;
}

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", wav: "audio/wav", mp3: "audio/mpeg" };

/** Upload a local file to fal storage. Uploads are cached per process, so the persona image goes up once. */
const uploads = new Map<string, Promise<string>>();
export function upload(file: string): Promise<string> {
  if (!uploads.has(file)) {
    const type = MIME[file.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
    uploads.set(
      file,
      fs.readFile(file).then((buf) => client().storage.upload(new Blob([buf], { type }))),
    );
  }
  return uploads.get(file)!;
}

/** Run a fal model that returns `{ video: { url } }` and save the video to `out`. */
export async function runVideoModel(model: string, input: Record<string, unknown>, out: string, timeoutMs = 15 * 60_000) {
  let result;
  try {
    result = await client().subscribe(model, { input, logs: false, timeout: timeoutMs });
  } catch (e) {
    // fal returns 4xx for invalid input, auth and balance problems: retrying will not help.
    const status = (e as { status?: number }).status;
    if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      throw new PermanentAvatarError(`${model} rejected the request (${status}): ${(e as Error).message}`);
    }
    throw e;
  }
  const url = (result.data as { video?: { url?: string } }).video?.url;
  if (!url) throw new Error(`${model} returned no video URL`);
  const res = await fetch(url, { signal: AbortSignal.timeout(5 * 60_000) });
  if (!res.ok) throw new Error(`Downloading ${model} output failed: HTTP ${res.status}`);
  await fs.writeFile(out, Buffer.from(await res.arrayBuffer()));
}

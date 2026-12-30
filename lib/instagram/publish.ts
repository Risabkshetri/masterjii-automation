// Publish a built Reel to the Instagram account behind INSTAGRAM_ACCESS_TOKEN. Needs
// instagram_business_content_publish. Instagram fetches the video from PUBLIC_BASE_URL/reels/<id>.mp4, so the
// tunnel (`npm run tunnel`) must be running. Callers record the returned media ID in IG_MEDIA_MAP.
import fs from "node:fs";
import path from "node:path";
import type { ReelScript } from "../media/types";
import { graphRequest as graph } from "./graph";

type Script = Pick<ReelScript, "id" | "keyword" | "title">;

const HASHTAGS: Record<Script["keyword"], string> = {
  ARCH: "#flatfeet #archsupport #footpain #insoles #jootamasterji",
  HEEL: "#heelpain #plantarfasciitis #footpain #insoles #jootamasterji",
  STAND: "#footpain #standingallday #insoles #comfort #jootamasterji",
};

/** Hinglish caption. The "Comment ARCH" line is also how ig:check maps a post back to its keyword. */
export function caption(s: Script) {
  return [
    s.title,
    "",
    `Comment ${s.keyword} likho: DM mein 2 sawaal pooch kar aapke pair aur joote ke hisaab se exact insole match bhej doonga.`,
    "",
    HASHTAGS[s.keyword],
  ].join("\n");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type PublishResult = { mediaId: string | null; permalink: string | null; videoUrl: string; caption: string };

export async function publishReel(s: Script, o: { root: string; dryRun?: boolean; log?: (m: string) => void }): Promise<PublishResult> {
  const log = o.log ?? console.log;
  const file = path.join(o.root, "public", "reels", `${s.id}.mp4`);
  if (!fs.existsSync(file)) throw new Error(`${s.id}: ${file} not built yet (render it first)`);
  const pub = process.env.PUBLIC_BASE_URL;
  if (!pub) throw new Error("PUBLIC_BASE_URL is empty: run `npm run tunnel` first");
  // Cache-buster so Instagram never gets a stale copy of a rebuilt Reel.
  const videoUrl = `${pub}/reels/${s.id}.mp4?v=${Math.floor(fs.statSync(file).mtimeMs)}`;
  const text = caption(s);

  log(`video: ${videoUrl}`);
  const head = await fetch(videoUrl, { method: "HEAD" });
  const type = head.headers.get("content-type") ?? "";
  if (!head.ok || !type.includes("video")) {
    throw new Error(`${videoUrl} answered ${head.status} ${type}: Instagram could not fetch it. Is \`npm run tunnel\` running?`);
  }
  if (o.dryRun) return { mediaId: null, permalink: null, videoUrl, caption: text };

  const igId = process.env.IG_ID;
  if (!igId) throw new Error("IG_ID is empty: run `npm run ig:check` first");
  const { id: container } = await graph<{ id: string }>(`/${igId}/media`, {
    method: "POST",
    body: JSON.stringify({ media_type: "REELS", video_url: videoUrl, caption: text }),
  });
  log(`uploading (container ${container})`);

  // Instagram downloads and transcodes the video; poll until it is ready (usually under a minute).
  for (let i = 0; ; i++) {
    const st = await graph<{ status_code: string; status?: string }>(`/${container}?fields=status_code,status`);
    if (st.status_code === "FINISHED") break;
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") throw new Error(`${s.id}: Instagram rejected the video: ${st.status ?? st.status_code}`);
    if (i > 20) throw new Error(`${s.id}: still ${st.status_code} after 5 minutes; container ${container}`);
    log(`Instagram is processing the video (${st.status_code})`);
    await sleep(15000);
  }

  const { id: mediaId } = await graph<{ id: string }>(`/${igId}/media_publish`, {
    method: "POST",
    body: JSON.stringify({ creation_id: container }),
  });
  const { permalink } = await graph<{ permalink?: string }>(`/${mediaId}?fields=permalink`);
  return { mediaId, permalink: permalink ?? null, videoUrl, caption: text };
}

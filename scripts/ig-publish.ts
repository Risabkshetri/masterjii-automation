// Publish built Reels to the Instagram account behind INSTAGRAM_ACCESS_TOKEN, then record each new media ID
// in IG_MEDIA_MAP so comments on it route to the right keyword. Needs instagram_business_content_publish.
// Instagram fetches the video from PUBLIC_BASE_URL/reels/reel_N.mp4, so `npm run tunnel` must be running.
//
//   npm run ig:publish -- --reel 1 --dry-run   # show the caption and video URL, post nothing
//   npm run ig:publish -- --reel 1             # post Reel 1 (PUBLIC: it goes live on the account)
//   npm run ig:publish -- --reel all
import fs from "node:fs";
import path from "node:path";
import { graphRequest as graph } from "../lib/instagram/graph";
import { formatMediaMap, parseMediaMap } from "../lib/instagram/mediaMap";
import { loadScripts } from "../lib/media/pipeline";
import type { ReelScript } from "../lib/media/types";
import { flag, has, runCli } from "./lib/args";
import { setEnv } from "./lib/env";

type Script = Pick<ReelScript, "id" | "keyword" | "title">;

const HASHTAGS: Record<Script["keyword"], string> = {
  ARCH: "#flatfeet #archsupport #footpain #insoles #jootamasterji",
  HEEL: "#heelpain #plantarfasciitis #footpain #insoles #jootamasterji",
  STAND: "#footpain #standingallday #insoles #comfort #jootamasterji",
};

/** Hinglish caption. The "Comment ARCH" line is also how ig:check maps a post back to its keyword. */
function caption(s: Script) {
  return [
    s.title,
    "",
    `Comment ${s.keyword} likho: DM mein 2 sawaal pooch kar aapke pair aur joote ke hisaab se exact insole match bhej doonga.`,
    "",
    HASHTAGS[s.keyword],
  ].join("\n");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function publish(s: Script, dry: boolean) {
  const file = path.join(process.cwd(), "public", "reels", `${s.id}.mp4`);
  if (!fs.existsSync(file)) throw new Error(`${s.id}: ${file} not built yet (npm run reels)`);
  const pub = process.env.PUBLIC_BASE_URL;
  if (!pub) throw new Error("PUBLIC_BASE_URL is empty: run `npm run tunnel` first");
  // Cache-buster so Instagram never gets a stale copy of a rebuilt Reel.
  const videoUrl = `${pub}/reels/${s.id}.mp4?v=${Math.floor(fs.statSync(file).mtimeMs)}`;
  const text = caption(s);

  console.log(`\n${s.id} (${s.keyword})\n  video: ${videoUrl}\n  caption:\n${text.replace(/^/gm, "    ")}`);
  const head = await fetch(videoUrl, { method: "HEAD" });
  const type = head.headers.get("content-type") ?? "";
  if (!head.ok || !type.includes("video")) throw new Error(`${videoUrl} answered ${head.status} ${type}: Instagram could not fetch it`);
  if (dry) return console.log("  dry run: nothing posted");

  const igId = process.env.IG_ID;
  if (!igId) throw new Error("IG_ID is empty: run `npm run ig:check` first");
  const { id: container } = await graph<{ id: string }>(`/${igId}/media`, {
    method: "POST",
    body: JSON.stringify({ media_type: "REELS", video_url: videoUrl, caption: text }),
  });
  console.log(`  uploading (container ${container})`);

  // Instagram downloads and transcodes the video; poll until it is ready (usually under a minute).
  for (let i = 0; ; i++) {
    const st = await graph<{ status_code: string; status?: string }>(`/${container}?fields=status_code,status`);
    if (st.status_code === "FINISHED") break;
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") throw new Error(`${s.id}: Instagram rejected the video: ${st.status ?? st.status_code}`);
    if (i > 20) throw new Error(`${s.id}: still ${st.status_code} after 5 minutes; container ${container}`);
    await sleep(15000);
  }

  const { id: mediaId } = await graph<{ id: string }>(`/${igId}/media_publish`, {
    method: "POST",
    body: JSON.stringify({ creation_id: container }),
  });
  const map = parseMediaMap();
  map.set(mediaId, s.keyword);
  setEnv("IG_MEDIA_MAP", formatMediaMap(map));
  const { permalink } = await graph<{ permalink?: string }>(`/${mediaId}?fields=permalink`);
  console.log(`  published: ${permalink ?? mediaId} (saved ${mediaId}:${s.keyword} in IG_MEDIA_MAP)`);
}

runCli(async () => {
  const which = flag("reel");
  if (!which) throw new Error("Pass --reel 1|2|3|all (add --dry-run to check first)");
  const scripts = await loadScripts(process.cwd());
  const pick = which === "all" ? scripts : scripts.filter((s) => s.id === `reel_${which}` || s.id === which);
  if (!pick.length) throw new Error(`No reel matches --reel ${which}`);
  for (const s of pick) await publish(s, has("dry-run"));
});

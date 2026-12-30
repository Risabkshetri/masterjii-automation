// Publish built Reels to Instagram, then record each new media ID in IG_MEDIA_MAP so comments on it route to the
// right keyword. The work is in lib/instagram/publish.ts (shared with the Studio).
//
//   npm run ig:publish -- --reel 1 --dry-run   # show the caption and video URL, post nothing
//   npm run ig:publish -- --reel 1             # post Reel 1 (PUBLIC: it goes live on the account)
//   npm run ig:publish -- --reel all
import { formatMediaMap, parseMediaMap } from "../lib/instagram/mediaMap";
import { caption, publishReel } from "../lib/instagram/publish";
import { loadScripts } from "../lib/media/pipeline";
import { flag, has, runCli } from "./lib/args";
import { setEnv } from "./lib/env";

runCli(async () => {
  const which = flag("reel");
  if (!which) throw new Error("Pass --reel 1|2|3|all (add --dry-run to check first)");
  const scripts = await loadScripts(process.cwd());
  const pick = which === "all" ? scripts : scripts.filter((s) => s.id === `reel_${which}` || s.id === which);
  if (!pick.length) throw new Error(`No reel matches --reel ${which}`);
  for (const s of pick) {
    console.log(`\n${s.id} (${s.keyword})\n  caption:\n${caption(s).replace(/^/gm, "    ")}`);
    const r = await publishReel(s, { root: process.cwd(), dryRun: has("dry-run"), log: (m) => console.log(`  ${m}`) });
    if (!r.mediaId) {
      console.log("  dry run: nothing posted");
      continue;
    }
    const map = parseMediaMap();
    map.set(r.mediaId, s.keyword);
    setEnv("IG_MEDIA_MAP", formatMediaMap(map));
    console.log(`  published: ${r.permalink ?? r.mediaId} (saved ${r.mediaId}:${s.keyword} in IG_MEDIA_MAP)`);
  }
});

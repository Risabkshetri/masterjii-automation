// Build the Reels. See docs/REEL_PIPELINE.md.
//
//   npm run reels -- --reel 1 --dry-run          # plan + cost estimate, nothing paid
//   npm run reels -- --reel 1                    # Kling, falling back to OmniHuman (PAID, fal.ai)
//   npm run reels -- --reel all --avatar still   # free local stand-in, no lip-sync (layout work)
//
// Flags
//   --reel 1|2|3|all        which script(s) from content/scripts.json (default all)
//   --avatar <chain>        provider chain, comma-separated (default AVATAR_PROVIDERS or "kling,omnihuman")
//   --max-usd <n>           refuse to start a reel whose avatar cost could exceed n (default AVATAR_MAX_USD or 10)
//   --force tts,avatar      regenerate those stages even if cached (avatar = paid)
//   --no-broll              skip the B-roll diagrams
//   --dry-run               print the plan and estimate only
import { parseChain } from "../lib/media/avatar";
import { buildReel, loadScripts } from "../lib/media/pipeline";
import { flag, has, runCli } from "./lib/args";

runCli(async () => {
  const root = process.cwd();
  const chain = parseChain(flag("avatar") ?? process.env.AVATAR_PROVIDERS ?? "kling,omnihuman");
  const force = new Set((flag("force") ?? "").split(",").filter(Boolean));
  const maxUsd = Number(flag("max-usd") ?? process.env.AVATAR_MAX_USD ?? 10);
  const which = flag("reel") ?? "all";

  const scripts = await loadScripts(root);
  const pick = which === "all" ? scripts : scripts.filter((s) => s.id === `reel_${which}` || s.id === which);
  if (!pick.length) throw new Error(`No reel matches --reel ${which}`);

  const paid = chain.filter((p) => p.usdPerSecond > 0);
  console.log(`Avatar chain: ${chain.map((p) => p.id).join(" -> ")}${paid.length ? "  (paid: fal.ai)" : "  (free)"}`);

  const reports = [];
  for (const s of pick) {
    console.log(`\n${s.id} (${s.keyword})`);
    reports.push(
      await buildReel(s, {
        root,
        chain,
        maxUsd,
        broll: !has("no-broll"),
        dryRun: has("dry-run"),
        force: { tts: force.has("tts"), avatar: force.has("avatar") },
      }),
    );
  }

  console.log("\nSummary");
  for (const r of reports) {
    const made = r.providers.length ? ` | clips: ${r.providers.join(", ")}` : "";
    console.log(`  ${r.id}: ${r.seconds.toFixed(1)} s | TTS ${r.ttsChars} chars (₹${r.ttsInr.toFixed(2)}) | avatar $${r.avatarUsd.toFixed(2)}${made}`);
  }
});

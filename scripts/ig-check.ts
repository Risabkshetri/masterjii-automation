// Live Instagram setup check. Run after filling INSTAGRAM_ACCESS_TOKEN and META_APP_SECRET in .env.
//
//   npm run ig:check               # token, account, verify token, webhook reachability, posted Reels
//   npm run ig:check -- --subscribe  # also subscribe this account to comments + messages webhooks
//   npm run ig:check -- --write      # save the Reel -> keyword map it found as IG_MEDIA_MAP
//
// Never prints the access token or app secret.
import crypto from "node:crypto";
import { graphBase, graphRequest as graph } from "../lib/instagram/graph";
import { formatMediaMap, parseMediaMap } from "../lib/instagram/mediaMap";
import type { Keyword } from "../lib/matcher/rules";
import { has, runCli } from "./lib/args";
import { setEnv } from "./lib/env";

const ok = (s: string) => console.log(`  ok    ${s}`);
const bad = (s: string) => console.log(`  FIX   ${s}`);
const info = (s: string) => console.log(`        ${s}`);
let problems = 0;
const fail = (s: string) => {
  problems++;
  bad(s);
};

runCli(async () => {
  console.log("Instagram live setup\n");

  // 1. Verify token for the webhook subscription.
  if (!process.env.IG_VERIFY_TOKEN) {
    setEnv("IG_VERIFY_TOKEN", crypto.randomBytes(18).toString("base64url"));
    ok("created IG_VERIFY_TOKEN in .env: paste that value as the Verify token in the Meta app");
  } else ok("IG_VERIFY_TOKEN is set");

  // 2. Webhook reachable through the tunnel (same check Meta makes).
  const pub = process.env.PUBLIC_BASE_URL;
  if (!pub) fail("PUBLIC_BASE_URL is empty: run `npm run tunnel` in another terminal");
  else {
    const challenge = crypto.randomBytes(6).toString("hex");
    const q = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": process.env.IG_VERIFY_TOKEN!, "hub.challenge": challenge });
    try {
      const r = await fetch(`${pub}/api/webhooks/instagram?${q}`);
      const t = await r.text();
      if (r.ok && t === challenge) ok(`webhook answers verification at ${pub}/api/webhooks/instagram`);
      else fail(`webhook at ${pub} answered ${r.status}: is \`npm run dev\` running and the tunnel up? (the dev server reloads .env on change)`);
    } catch (e) {
      fail(`cannot reach ${pub}: ${(e as Error).message}. Restart \`npm run tunnel\`.`);
    }
  }

  // 3. Secrets present.
  if (!process.env.INSTAGRAM_ACCESS_TOKEN) {
    fail("INSTAGRAM_ACCESS_TOKEN is empty: Meta app > API setup with Unified login > Generate access tokens > Generate token");
    return;
  }
  ok("INSTAGRAM_ACCESS_TOKEN is set");
  if (process.env.META_APP_SECRET) ok("META_APP_SECRET is set (webhook signatures are checked)");
  else fail("META_APP_SECRET is empty: App settings > Basic > App secret (Show)");

  // 4. Account behind the token.
  // Unified login: the token is a business system user, so its Instagram accounts are an edge of /me.
  // Old Instagram-login tokens (graph.instagram.com) are the account itself.
  let igId: string;
  let username: string | undefined;
  if (graphBase().includes("graph.facebook.com")) {
    const r = await graph<{ data: { id: string; username?: string }[] }>("/me/assigned_instagram_accounts?fields=id,username");
    if (!r.data?.length) {
      fail("the token has no Instagram account: regenerate it and pick the Masterji account when asked");
      return;
    }
    const want = process.env.IG_USERNAME?.replace(/^@/, "");
    const acct = (want && r.data.find((x) => x.username === want)) || r.data[0];
    if (r.data.length > 1) info(`token covers ${r.data.map((x) => "@" + x.username).join(", ")}; using @${acct.username} (set IG_USERNAME to choose)`);
    igId = acct.id;
    username = acct.username;
  } else {
    const me = await graph<{ user_id?: string; id: string; username?: string }>("/me?fields=user_id,username");
    igId = me.user_id ?? me.id;
    username = me.username;
  }
  ok(`token reaches @${username}, IG_ID ${igId} (${graphBase()})`);
  if (process.env.IG_ID !== igId) {
    setEnv("IG_ID", igId);
    ok("saved IG_ID in .env");
  }

  // 5. Webhook fields for this account.
  if (has("subscribe")) {
    await graph(`/${igId}/subscribed_apps`, { method: "POST", body: JSON.stringify({ subscribed_fields: "comments,messages" }) });
    ok("subscribed this account to comments + messages");
  } else info("run with --subscribe once to subscribe this account to comments + messages");

  // 6. Posted Reels -> keyword, from the "Comment ARCH" line in each caption.
  const media = await graph<{ data: { id: string; caption?: string; media_product_type?: string; permalink?: string }[] }>(
    `/${igId}/media?fields=id,caption,media_product_type,permalink&limit=25`,
  );
  const found = new Map<string, Keyword>();
  for (const m of media.data) {
    const kw = m.caption?.match(/\bcomment\b[^\n]*?\b(ARCH|HEEL|STAND)\b/i)?.[1]?.toUpperCase() as Keyword | undefined;
    if (kw) {
      found.set(m.id, kw);
      info(`${m.media_product_type ?? "post"} ${m.id} -> ${kw}  ${m.permalink ?? ""}`);
    }
  }
  const current = parseMediaMap();
  if (!found.size) info("no posted Reels with a 'Comment ARCH/HEEL/STAND' caption yet (npm run ig:publish posts them)");
  else {
    const merged = new Map([...current, ...found]);
    const changed = formatMediaMap(merged) !== formatMediaMap(current);
    if (!changed) ok(`IG_MEDIA_MAP already covers ${found.size} posted Reel(s)`);
    else if (has("write")) {
      setEnv("IG_MEDIA_MAP", formatMediaMap(merged));
      ok(`saved IG_MEDIA_MAP with ${merged.size} Reel(s)`);
    } else fail(`IG_MEDIA_MAP is missing posted Reels: re-run with --write`);
  }

  if ((process.env.IG_MODE ?? "simulator").toLowerCase() !== "live") fail("IG_MODE is not live: set IG_MODE=live in .env to send real replies");
  else ok("IG_MODE=live");

  console.log(problems ? `\n${problems} thing(s) to fix.` : "\nAll set. Comment on a Reel from a tester account to try it.");
});

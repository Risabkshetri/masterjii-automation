// Expose the local app through ngrok and record its URL as PUBLIC_BASE_URL in .env.
// Instagram needs it twice: to deliver webhooks, and to download Reel videos when publishing.
//
//   npm run tunnel        # uses NGROK_DOMAIN (free static domain) when set, else a random ngrok URL
//
// One-time setup: install ngrok and run `ngrok config add-authtoken <token>`. Keep this process running.
// With a static domain the Meta webhook URL never changes; with a random one, update it after each restart.
import { spawn } from "node:child_process";
import { setEnv } from "./lib/env";

const port = process.env.PORT ?? "3000";
const domain = process.env.NGROK_DOMAIN;
const args = ["http", ...(domain ? [`--url=${domain}`] : []), port, "--log", "stdout", "--log-format", "logfmt"];

const ngrok = spawn("ngrok", args, { stdio: ["ignore", "pipe", "pipe"] });
let current = "";

function scan(chunk: Buffer) {
  const text = chunk.toString();
  for (const line of text.split("\n")) if (/lvl=(eror|crit)/.test(line)) console.log(`[ngrok] ${line.trim().slice(0, 200)}`);
  const url = text.match(/url=(https:\/\/[^\s"]+)/)?.[1];
  if (!url || url === current) return;
  const changed = Boolean(current);
  current = url;
  setEnv("PUBLIC_BASE_URL", url);
  console.log(`\nTunnel ${changed ? "URL CHANGED" : "up"}: ${url}  (saved as PUBLIC_BASE_URL)`);
  console.log(`Meta webhook callback: ${url}/api/webhooks/instagram${changed ? "  <- update it in the Meta app" : ""}`);
  if (!changed) console.log("Verify token: IG_VERIFY_TOKEN in .env. Check the setup with: npm run ig:check\n");
}

ngrok.stdout.on("data", scan);
ngrok.stderr.on("data", scan);
ngrok.on("error", (e) => {
  console.error(`Could not start ngrok: ${e.message}. Install it and run \`ngrok config add-authtoken <token>\`.`);
  process.exit(1);
});
ngrok.on("close", (code) => process.exit(code ?? 0));
process.on("SIGINT", () => ngrok.kill("SIGINT"));

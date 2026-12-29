// In-place .env editor for the CLI scripts: they record IDs and URLs (IG_ID, IG_MEDIA_MAP, PUBLIC_BASE_URL)
// without touching any other line. Never used by the web app.
import fs from "node:fs";
import path from "node:path";

const ENV_FILE = path.join(process.cwd(), ".env");

/** Set KEY=value in .env (replace the line or append it) and in process.env. */
export function setEnv(key: string, value: string) {
  const text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  const re = new RegExp(`^${key}=.*$`, "m");
  const line = `${key}=${value}`;
  fs.writeFileSync(ENV_FILE, re.test(text) ? text.replace(re, line) : `${text.replace(/\n?$/, "\n")}${line}\n`);
  process.env[key] = value;
}

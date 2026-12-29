// Cheap, read-only checks that the API keys in .env work. Never prints a key. Run: npm run check-keys
import { fal } from "@fal-ai/client";
import { PROVIDERS, parseChain } from "../lib/media/avatar";
import { runCli } from "./lib/args";

const sarvam = (path: string, body: unknown) =>
  fetch(`https://api.sarvam.ai${path}`, {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "", "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });

const checks: [string, () => Promise<string>][] = [
  [
    "Sarvam TTS",
    async () => {
      const model = process.env.SARVAM_TTS_MODEL ?? "bulbul:v3";
      const speaker = process.env.SARVAM_TTS_SPEAKER ?? "ratan";
      const res = await sarvam("/text-to-speech", { text: "नमस्ते, मैं जूता मास्टरजी।", language_code: "hi-IN", model, speaker });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
      return `${model} / ${speaker}`;
    },
  ],
  [
    "Sarvam LLM",
    async () => {
      const res = await sarvam("/v1/chat/completions", { model: "sarvam-105b", max_tokens: 1000, messages: [{ role: "user", content: "Reply OK" }] });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
      return `sarvam-105b reachable (LLM_FALLBACK=${process.env.LLM_FALLBACK ?? "off"})`;
    },
  ],
  [
    "fal.ai",
    async () => {
      if (!process.env.FAL_KEY) throw new Error("FAL_KEY is empty");
      fal.config({ credentials: process.env.FAL_KEY });
      await fal.storage.upload(new Blob(["keycheck"], { type: "text/plain" }));
      const chain = parseChain(process.env.AVATAR_PROVIDERS ?? "kling,omnihuman");
      return `storage works; chain ${chain.map((p) => `${p.id} (${PROVIDERS[p.id].model})`).join(" -> ")}`;
    },
  ],
];

runCli(async () => {
  for (const [name, run] of checks) {
    try {
      console.log(`ok    ${name}: ${await run()}`);
    } catch (e) {
      console.log(`FAIL  ${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
});

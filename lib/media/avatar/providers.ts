// The avatar backends, in one place. Prices are fal.ai list prices (USD per output second), checked 2026-12-30.
//
//   kling      Kling AI Avatar v2 (primary). Best lip-sync for Hindi in our tests; Standard by default,
//              KLING_MODEL=fal-ai/kling-video/ai-avatar/v2/pro for the higher tier ($0.115/s).
//   omnihuman  ByteDance OmniHuman v2 (fallback). Different vendor, so an outage or rejection at Kling
//              does not stop a render. Accepts 4-300 s of audio, image aspect 0.4-2.5.
//   still      Local ffmpeg push-in on the portrait. Free, no lip-sync; for development only.
import { runVideoModel, upload } from "./fal";
import { renderStill } from "./still";
import type { AvatarProvider, ProviderId } from "./types";

const PROMPT =
  "An elderly Indian cobbler speaking warmly to camera in his workshop. Natural, subtle head movement and hand gestures. Static camera, background unchanged.";

const KLING_MODEL = process.env.KLING_MODEL ?? "fal-ai/kling-video/ai-avatar/v2/standard";

export const PROVIDERS: Record<ProviderId, AvatarProvider> = {
  kling: {
    id: "kling",
    model: KLING_MODEL,
    usdPerSecond: KLING_MODEL.endsWith("/pro") ? 0.115 : 0.0562,
    async generate({ image, audio, out }) {
      const [image_url, audio_url] = await Promise.all([upload(image), upload(audio)]);
      await runVideoModel(KLING_MODEL, { image_url, audio_url, prompt: PROMPT }, out);
    },
  },
  omnihuman: {
    id: "omnihuman",
    model: "bytedance/omnihuman/v2",
    usdPerSecond: 0.105,
    minAudioSeconds: 4,
    async generate({ image, audio, out }) {
      const [image_url, audio_url] = await Promise.all([upload(image), upload(audio)]);
      await runVideoModel("bytedance/omnihuman/v2", { image_url, audio_url, prompt: PROMPT }, out);
    },
  },
  still: {
    id: "still",
    model: "local/still",
    usdPerSecond: 0,
    generate: ({ image, audio, out }) => renderStill(image, audio, out),
  },
};

/** Parse a provider chain such as "kling,omnihuman". Unknown names are an error, not silently skipped. */
export function parseChain(raw: string): AvatarProvider[] {
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (!ids.length) throw new Error("Avatar provider chain is empty");
  return ids.map((id) => {
    const p = PROVIDERS[id as ProviderId];
    if (!p) throw new Error(`Unknown avatar provider "${id}". Use: ${Object.keys(PROVIDERS).join(", ")}`);
    return p;
  });
}

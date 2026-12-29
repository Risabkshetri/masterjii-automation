// Sarvam AI text-to-speech (spec section 6). Server-side only.
import fs from "node:fs/promises";
import path from "node:path";

export type TtsVoice = { model: string; speaker: string; pitch?: number; pace?: number };

export const defaultVoice = (): TtsVoice => ({
  model: process.env.SARVAM_TTS_MODEL ?? "bulbul:v3",
  speaker: process.env.SARVAM_TTS_SPEAKER ?? "ratan",
  pitch: Number(process.env.SARVAM_TTS_PITCH ?? -0.15),
  pace: Number(process.env.SARVAM_TTS_PACE ?? 0.95),
});

/** Bulbul v4 Flash pricing (₹ per 1,000 chars); v3 is ₹3. */
export function ttsCostInr(chars: number, model: string) {
  return (chars / 1000) * (model.startsWith("bulbul:v4") ? 2 : 3);
}

export async function synthesize(text: string, outPath: string, voice: TtsVoice = defaultVoice()) {
  if (text.length > 2500) throw new Error(`TTS text too long (${text.length} > 2500); split it first`);
  const body: Record<string, unknown> = {
    text,
    language_code: "hi-IN",
    model: voice.model,
    speaker: voice.speaker,
    pace: voice.pace ?? 0.95,
    temperature: 0.6,
    speech_sample_rate: 24000,
    output_audio_codec: "wav",
    enable_preprocessing: true,
  };
  // v4 Flash persona voices carry their own style; only send pitch to v3.
  if (voice.model.startsWith("bulbul:v3") && voice.pitch != null) body.pitch = voice.pitch;

  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 429 && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
      continue;
    }
    if (!res.ok) throw new Error(`Sarvam TTS failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { request_id: string; audios: string[] };
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, Buffer.concat(data.audios.map((a) => Buffer.from(a, "base64"))));
    return outPath;
  }
}

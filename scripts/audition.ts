// Voice audition: Reel 1 hook in several Sarvam voices. Run: npm run audition
import path from "node:path";
import { synthesize, type TtsVoice } from "../lib/media/tts/sarvam";

const HOOK =
  "नहा कर bathroom के बाहर पैर रखो। अगर पूरा गीला footprint दिख रहा है, बीच में कोई curve नहीं — तो आपका जूता नहीं, आपका arch थक रहा है।";

const VOICES: TtsVoice[] = [
  { model: "bulbul:v3", speaker: "ratan", pitch: -0.15 },
  { model: "bulbul:v3", speaker: "anand", pitch: -0.15 },
  { model: "bulbul:v3", speaker: "ashutosh", pitch: -0.15 },
  { model: "bulbul:v3", speaker: "rahul", pitch: -0.15 },
  { model: "bulbul:v4-flash", speaker: "anand_hi_documentary" },
  { model: "bulbul:v4-flash", speaker: "shubh_hi_ecomm" },
];

async function main() {
  for (const v of VOICES) {
    const out = path.resolve("content/audio/auditions", `${v.model.replace(":", "_")}__${v.speaker}.wav`);
    try {
      await synthesize(HOOK, out, { ...v, pace: 0.95 });
      console.log("OK  ", v.model, v.speaker, "->", out);
    } catch (e) {
      console.log("FAIL", v.model, v.speaker, e instanceof Error ? e.message : e);
    }
  }
}
main();

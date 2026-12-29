// Provider fallback and caching in lib/media/avatar, with fake providers (no network, no cost).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { generateClip } from "../lib/media/avatar";
import { PermanentAvatarError, type AvatarProvider } from "../lib/media/avatar/types";
import { ffmpeg } from "../lib/media/ffmpeg";

let dir: string;
let audio: string;
let image: string;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "avatar-test-"));
  audio = path.join(dir, "a.wav");
  image = path.join(dir, "p.png");
  await ffmpeg(["-f", "lavfi", "-i", "sine=frequency=220:duration=1", audio]);
  fs.writeFileSync(image, "not really a png");
});

/** A provider that fails `failures` times (transient unless `permanent`), then writes a file. */
function fake(id: "kling" | "omnihuman", failures = 0, permanent = false) {
  const p = {
    calls: 0,
    id,
    model: `fake/${id}`,
    usdPerSecond: 0.1,
    async generate({ out }: { out: string }) {
      p.calls++;
      if (p.calls <= failures) throw permanent ? new PermanentAvatarError("rejected") : new Error("timeout");
      fs.writeFileSync(out, `${id} video`);
    },
  };
  return p satisfies AvatarProvider & { calls: number };
}

const quiet = () => {};
const out = (name: string) => path.join(dir, `${name}.mp4`);

describe("avatar provider chain", () => {
  it("uses the primary when it works", async () => {
    const kling = fake("kling");
    const r = await generateClip({ image, audio, out: out("ok"), chain: [kling, fake("omnihuman")], log: quiet });
    expect(r.provider).toBe("kling");
    expect(r.cached).toBe(false);
    expect(r.costUsd).toBeCloseTo(0.1, 1);
  });

  it("retries a transient failure once before falling back", async () => {
    const kling = fake("kling", 1);
    const r = await generateClip({ image, audio, out: out("retry"), chain: [kling, fake("omnihuman")], log: quiet });
    expect(kling.calls).toBe(2);
    expect(r.provider).toBe("kling");
  });

  it("falls back after two transient failures", async () => {
    const kling = fake("kling", 9);
    const omni = fake("omnihuman");
    const r = await generateClip({ image, audio, out: out("fallback"), chain: [kling, omni], log: quiet });
    expect(kling.calls).toBe(2);
    expect(r.provider).toBe("omnihuman");
  });

  it("skips the retry on a permanent error", async () => {
    const kling = fake("kling", 9, true);
    const r = await generateClip({ image, audio, out: out("permanent"), chain: [kling, fake("omnihuman")], log: quiet });
    expect(kling.calls).toBe(1);
    expect(r.provider).toBe("omnihuman");
  });

  it("fails loudly when every provider fails", async () => {
    await expect(
      generateClip({ image, audio, out: out("dead"), chain: [fake("kling", 9, true), fake("omnihuman", 9, true)], log: quiet }),
    ).rejects.toThrow(/Every avatar provider failed/);
    expect(fs.existsSync(out("dead"))).toBe(false);
  });

  it("reuses a clip made from the same inputs, and regenerates when the audio changes", async () => {
    const first = fake("kling");
    await generateClip({ image, audio, out: out("cache"), chain: [first], log: quiet });
    const second = fake("kling");
    const r = await generateClip({ image, audio, out: out("cache"), chain: [second], log: quiet });
    expect(r.cached).toBe(true);
    expect(second.calls).toBe(0);

    const changed = path.join(dir, "b.wav");
    await ffmpeg(["-f", "lavfi", "-i", "sine=frequency=440:duration=1", changed]);
    fs.copyFileSync(changed, audio);
    const third = fake("kling");
    expect((await generateClip({ image, audio, out: out("cache"), chain: [third], log: quiet })).cached).toBe(false);
    expect(third.calls).toBe(1);
  });
});

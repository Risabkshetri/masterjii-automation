# Reel pipeline

`npm run reels` (or the Studio) turns `content/scripts.json` into finished Reels in `public/reels/`. The code is in
`lib/media/pipeline.ts`; `scripts/reels.ts` only parses flags.

## Stages

```
scripts.json ──▶ 1. Voice ──────────▶ 2. Avatar ─────────────────────▶ 3. Compose ──────────────▶ public/reels/reel_N.mp4
                 Sarvam Bulbul, one     master cut into one slot per      avatar video + voice +       + reel_N.jpg (poster)
                 request per section;   section; each slot → lip-synced   B-roll + captions → H.264,   + row in the `reels` table
                 joined with 0.3 s      clip (kling → omnihuman); clips   -14 LUFS, faststart
                 gaps + 2.2 s tail      joined to match the master
```

1. **Voice** (`tts/sarvam.ts`). Each section's `tts` text (Devanagari with English loanwords, which Bulbul reads
   most naturally) is synthesised on its own, so the pipeline knows exactly when each section starts and ends.
   Captions use the Roman `text` and are timed to the real audio, not to planned beats.
2. **Avatar** (`avatar/`). The master voiceover is cut into slots, one per section, each running up to the next
   section's start. Each slot and the persona image become a lip-synced clip. Clips are then fitted to their slot
   (trimmed, or the last frame held) and joined, so the video lines up with the master exactly.
3. **Compose** (`compose.ts`, `captions.ts`). B-roll diagrams (`content/broll/*.svg`, set per section by the
   `broll` field in scripts.json) are overlaid over the craft and fix sections. Captions add the yellow frame-1
   hook, phrase captions, and the "Comment KEYWORD" end card. Audio is high-passed, compressed and loudness-normalised
   to -14 LUFS.

## Avatar providers and fallback

| Provider | Model (fal.ai) | $/s | Role |
| --- | --- | --- | --- |
| `kling` | `fal-ai/kling-video/ai-avatar/v2/standard` (`KLING_MODEL` can switch to `/pro`, $0.115/s) | 0.0562 | Primary |
| `omnihuman` | `bytedance/omnihuman/v2` (audio 4–300 s, image aspect 0.4–2.5) | 0.105 | Fallback, from a different vendor |
| `still` | local ffmpeg push-in on the portrait, no lip-sync | 0 | Development only. Never in the default chain |

The chain comes from `--avatar` or `AVATAR_PROVIDERS`, and defaults to `kling,omnihuman`. For each section:

- On a **transient** error (timeout, 5xx, network), the same provider is retried once.
- On a **permanent** error (fal 4xx: invalid input, auth, no balance; `PermanentAvatarError`), the provider is
  skipped without a retry.
- If **every** provider fails, the render stops with each provider's error. Nothing is published half-done.

Before any paid call, the pipeline prints the estimate (primary price) and the worst case (every section on the most
expensive provider). It refuses to start when the worst case exceeds `--max-usd` (default `AVATAR_MAX_USD` or $10).
A typical 40 s Reel costs about $2.30 on Kling Standard.

### Adding a provider

Add an object implementing `AvatarProvider` (`avatar/types.ts`) to `PROVIDERS` in `avatar/providers.ts`, and its ID
to `ProviderId`. Throw `PermanentAvatarError` for errors that a retry will not fix. Nothing else changes. Add a case to
`tests/avatar.test.ts` if it has special behaviour (like OmniHuman's 4-second minimum, handled by `minAudioSeconds`).

## Caching: what is reused, and when

Everything is content-addressed, so re-running is free unless an input changed.

| Output | Location | Reused while |
| --- | --- | --- |
| Section TTS | `content/audio/<voice>/<reel>/<i>-<hash>.wav` | the section's `tts` text and the voice settings are unchanged |
| Avatar clip | `content/avatar/<voice>/<reel>/<n>.mp4` + `.json` manifest | the slot audio and the persona image hash the same, and its provider is in the current chain |
| Intermediates | `content/.cache/<reel>/` (slots, joined avatar, captions), `content/.cache/broll/` | always regenerated or keyed by name; safe to delete |

Slot audio is written bit-exact, so unchanged inputs always produce byte-identical slots and the cache always hits.
Editing one section's text re-synthesises only that section. That shifts the later sections' audio too, so
their clips are regenerated as well. Changing the persona image regenerates every clip.

`--force tts` or `--force avatar` regenerates a stage regardless (avatar = paid).

## Typical workflows

From the browser: `/admin/studio` (write a brief, review the script, preview, final render, post; see
[STUDIO.md](STUDIO.md)). The Studio's preview is the `still` provider and its final render is the default chain. From the
terminal:

```bash
npm run check-keys                                   # keys work?
npm run reels -- --reel 1 --dry-run                  # plan + estimate, nothing paid
npm run reels -- --reel 1 --avatar still             # free full render to check captions and B-roll
npm run reels -- --reel 1                            # paid render (Kling, OmniHuman fallback)
npm run reels -- --reel all --max-usd 15             # all three
npm run ig:publish -- --reel 1 --dry-run             # then without --dry-run to post (public)
```

Changing the voice: run `npm run audition` to compare voices, then set `SARVAM_TTS_SPEAKER` (and `SARVAM_TTS_MODEL`).
A new voice writes to its own folder, so earlier takes and clips stay cached.

The persona image is `content/persona/masterji.png`: a 9:16 portrait with the face clearly visible. Every clip is
generated from it, so lock it before paying for renders.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `kling failed: ... rejected the request (403)` then OmniHuman runs | Out of fal balance or the key lacks access. Top up at fal.ai; the clip from the fallback is kept |
| `Every avatar provider failed` | Read each provider's error. If fal itself is down, re-run later: finished sections are cached |
| `avatar cost could reach $X, above --max-usd` | The guard works as intended. Pass a higher `--max-usd` |
| Lips drift late in a section | Clips are fitted per section, so drift cannot build up across sections. Check that the model's clip length matches its slot (`ffprobe` on `content/avatar/...`) |
| `rsvg-convert: not found` | Install librsvg (`pacman -S librsvg` / `apt install librsvg2-bin`) |

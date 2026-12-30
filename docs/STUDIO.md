# Studio

`/admin/studio` takes a Reel from a one-paragraph brief to a post on Instagram whose comments start the DM flow.
It opens on localhost, or through the tunnel with `?key=ADMIN_KEY` once (the same rule as `/admin`, in `proxy.ts`).

## The steps

| Step | What happens | Cost | Code |
| --- | --- | --- | --- |
| 1. Brief | The owner writes what the Reel is about, and optionally picks the DM keyword | — | `components/Studio.tsx` |
| 2. Script | Sarvam's chat model writes the 4 sections (hook, why it happens, the fix, call to action): Roman Hinglish captions and Devanagari voice text. About 40 s | a few paise | `lib/studio/generate.ts` |
| 3. Review | The owner edits any field, or types notes and clicks **Rewrite**. **Approve** is blocked until the checks pass (below). Approval writes the script to `content/scripts.json` | — | `lib/studio/script.ts`, `app/api/studio/[id]` |
| 4. Preview | Voice (Sarvam Bulbul) + a still portrait + captions + B-roll. Checks wording, timing and layout, and measures the length | about ₹2 (voice) | `scripts/studio-job.ts` → `lib/media/pipeline.ts` |
| 5. Final | The lip-synced avatar (Kling, OmniHuman as fallback). The confirm shows the estimate from the preview's length; the job is capped at the worst case | about $0.056/s, ~$2.20 for 40 s | same |
| 6. Post | Posts the Reel with a "Comment KEYWORD" caption, and adds its media ID to `IG_MEDIA_MAP` | public | `lib/instagram/publish.ts` |
| 7. DMs | A comment on the Reel starts that keyword's DM flow. Conversations show in `/admin/inbox` | — | `lib/engine.ts` (unchanged) |

Steps 5 and 6 each need a click and a confirm: they spend money and post publicly. Nothing runs on its own.

## Opening an existing Reel

Every row in `/admin/reels` has **Open in Studio** (`/admin/studio?open=<id>`). A hand-written Reel from
`content/scripts.json` is imported on first open (`importScript()` in `lib/studio/service.ts`, `drafts.origin =
'import'`): it arrives approved, with its current video. A lip-synced render counts as final, so it can be posted at
once, or edited, which sends it back to draft, and rendered again.

- Before any render, `scripts/studio-job.ts` copies the current `public/reels/<id>.mp4` (and poster) to
  `content/.cache/studio/backups/<id>-<time>.mp4`. The demo Reels were cut from hand-made clips that the pipeline
  cannot recreate, so this is the only way back to them.
- **Close** on an imported Reel only removes it from the Studio; its script stays in `scripts.json`.
- Posting an imported Reel makes a new Instagram post. If it is already on the account (Reel 1 is), delete the old
  post first, or comments will be split across two posts.
- The public site's title for a demo Reel is in `lib/reels.ts`; update it there if you rename it.

## Checks before approval

`scriptIssues()` in `lib/studio/script.ts`, tested in `tests/studio.test.ts`:

- No medical claim language in captions or voice ("cure", "heal", "ilaaj", "guarantee", "permanent fix", इलाज…).
  Comfort, support and fit language only, the same rule as the DM copy.
- Each section's voice text at most 320 characters; the whole script at most 1,000 (about 45 s).
- On-screen hook at most 70 characters.
- The call-to-action caption names the keyword, or viewers would not know what to comment.
- The keyword is ARCH, HEEL or STAND. These are the only DM flows the bot has. A new topic must fit one of them.
  A fourth flow needs work in `lib/matcher/` and `route()`, not only in the Studio.

B-roll: the writer can pick only diagrams that exist in `content/broll/`, and only for the two middle sections.

## States

```
draft ──approve──▶ approved ──post──▶ published
  ▲                   │
  └──── any edit ─────┘   (the render is dropped, so a video never differs from the approved words)
```

The draft's render kind (`preview` / `final`) gates the next button: the final needs a preview first (for the cost
estimate), and posting needs a final. Published Reels are locked; to change one, start a new draft.

## Jobs

Renders and posting run as `scripts/studio-job.ts` in a separate process, started by `startJob()` in
`lib/studio/service.ts`. A render takes minutes and posting polls Instagram, and a separate process survives
dev-server reloads. The job writes its progress to `drafts.job_log`, and the page polls it every 2 s. Output that
does not reach the database (a crash at start-up) is in `content/.cache/studio/<id>.log`.

The same Reels work from the terminal once approved: `npm run reels -- --reel reel_4 --dry-run`,
`npm run ig:publish -- --reel reel_4 --dry-run`.

## Data

The `drafts` table (`lib/db.ts`): ID (`reel_<n>`, also the file name in `public/reels/`), status, brief, script
JSON, last job / state / log, render kind and length, media ID and permalink.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| "ran out of tokens" or "did not return JSON" | The model reasons at length before it writes. Generate again; if it keeps failing, raise `max_tokens` in `generate.ts` |
| Script writing takes ~40 s | Normal for `sarvam-105b`, which reasons before answering. `SARVAM_CHAT_MODEL` can switch models |
| Post fails with "could not fetch it" | `npm run tunnel` is not running, or `PUBLIC_BASE_URL` is stale |
| Comments on the new Reel get no DM | Check that `IG_MODE=live` and that the commenter has a role on the app (until App Review). See INSTAGRAM_SETUP.md |
| A job shows "running" forever | The job process was killed outside the server. See `content/.cache/studio/<id>.log`; set the row's `job_state` to `failed` to unlock it |

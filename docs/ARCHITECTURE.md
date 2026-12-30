# Architecture

## System overview

```
                         CONTENT (Studio or CLI)                               CONVERSATION (online, Next.js)

 /admin/studio: brief ─▶ lib/studio/generate (Sarvam LLM) ─▶ owner review ─▶ approve
                        │
                        ▼
 content/scripts.json ─┐                                         Instagram ──webhook──▶ app/api/webhooks/instagram
 content/persona/*.png ─┤                                             ▲                        │ verify signature, de-dup,
                        ▼                                             │                        │ answer 200 at once, work in after()
  scripts/reels.ts | studio-job                                       │                        ▼
                        │                                             │                  lib/engine.ts ◀── app/api/simulate
        lib/media/pipeline.ts                                         │                        │            (web simulator)
   ┌────────────┼──────────────┐                                      │         ┌──────────────┼───────────────┐
   ▼            ▼              ▼                                      │         ▼              ▼               ▼
 tts/sarvam   avatar/*       compose + captions                       │   matcher/rules   matcher/        lib/db.ts
 (Bulbul)     kling ─▶ omnihuman   (ffmpeg, ASS)                      │   (intent,        conversation    (SQLite: conversations,
              (fal.ai)  (fal.ai)                                      │    parsing)       (pure state     events, profiles, reels)
                        │                                             │                   machine)              │
                        ▼                                             │                        │                ▼
              public/reels/reel_N.mp4 ──lib/instagram/publish.ts──────┘                        ▼          app/admin (inbox)
                                                                          lib/instagram/client ──▶ Instagram DMs
```

**Studio** (`/admin/studio`) puts the content half behind buttons: brief → script (Sarvam chat, `lib/studio/generate.ts`)
→ owner edits and approves (checked by `lib/studio/script.ts`, then written to `content/scripts.json`) → free preview
render → paid final render → publish. Renders and publishing run as `scripts/studio-job.ts` in their own process and
stream their log into the `drafts` table, which the page polls. Every Reel's CTA uses one of the three DM keywords, so
a new Reel starts the existing DM flow with no matcher change.

The two halves meet only at Instagram. Publishing (`ig:publish` or the Studio) posts a Reel and records its media ID in `IG_MEDIA_MAP`; the
webhook uses that map to know which Reel a comment came from.

## Repository layout

```
app/
  page.tsx                    landing page (Reels + simulator)
  admin/                      creator console: layout.tsx (sidebar shell, own stylesheet admin.css)
    page.tsx                  overview (KPIs, chart, funnel, activity)
    inbox/                    three-pane inbox (server component; auto-refresh client island)
    studio/                   brief -> script -> review -> render -> publish (components/Studio.tsx)
    reels/, settings/         Reel library; integration health (key presence only, never values)
  api/studio/                 Studio API (guarded like /admin by proxy.ts)
  api/simulate/route.ts       simulator endpoint: same engine as the webhook, nothing sent
  api/webhooks/instagram/     Meta webhook: GET verify, POST comments + messages
  privacy/, auth/callback/    pages the Meta app requires
components/                   Simulator, ReelVideo/Phone, SkuCard/MatchCard, AutoRefresh, Studio
  admin/                      console building blocks: Sidebar, Topbar/Card/Stat/Badge (ui.tsx), Icon, format
lib/
  engine.ts                   glue: log event → classify → state machine → persist. Used by webhook and simulator
  llmIntent.ts                optional Sarvam LLM label for ambiguous comments (LLM_FALLBACK=on); never picks a SKU
  db.ts                       SQLite schema, migrations, queries (inbox, stats, transcripts)
  skus.ts                     the Frido catalogue: names, prices, size bands, stock, URLs (with checkedAt)
  reels.ts                    Reel metadata the website shows (title, hook, keyword, sample comments)
  studio/                     script writer (LLM), script checks (pure), service (IDs, estimates, job spawning)
  matcher/
    normalize.ts              Hinglish normalisation (spelling variants, emoji, punctuation)
    rules.ts                  comment intent + answer parsing (deterministic)
    conversation.ts           pure state machine + routing table. No I/O
    copy.ts                   every word the bot says, in Masterji's voice
  instagram/
    graph.ts                  the single authenticated HTTP client for Meta's API
    client.ts                 messaging calls; respects IG_MODE=simulator
    publish.ts                Reel publishing (container, poll, publish) and the caption; used by CLI and Studio
    mediaMap.ts               IG_MEDIA_MAP parsing: media ID → keyword
    verify.ts                 webhook verification + X-Hub-Signature-256
  media/
    pipeline.ts               the Reel pipeline: voice → avatar → compose
    types.ts                  ReelScript, Timing, BrollShot
    tts/sarvam.ts             Sarvam Bulbul TTS
    avatar/                   provider interface, kling/omnihuman/still, fallback + cache
    captions.ts               ASS captions (hook, phrases, end card)
    compose.ts                ffmpeg: join clips, B-roll, final mix, poster
    svg.ts, ffmpeg.ts         rasterising and process helpers
scripts/                      CLIs (thin: parse flags, call lib/). scripts/lib has shared helpers.
                              studio-job.ts runs one Studio render or publish in its own process
content/                      source assets: scripts.json, persona, fonts, broll SVGs. Generated media is gitignored
tests/                        vitest: matcher behaviour, avatar fallback and caching, Studio script checks
proxy.ts                      guards /admin and /api/studio (localhost or ?key=ADMIN_KEY)
```

## Key decisions

**Rules match the product, not an LLM.** Intent and routing are deterministic (`rules.ts`, `route()`), so every
recommendation can be explained (the `trace`), tested, and kept within medical-claim limits. An LLM is used only to
label the intent of ambiguous comments, is off by default, and never picks a SKU.

**The state machine is pure.** `conversation.ts` takes the previous state and a message and returns the next state
plus the messages to send. No database, no network. That is why the simulator and the webhook behave identically,
and why the tests need no mocks.

**One engine, two channels.** `lib/engine.ts` is the only path into the matcher. The webhook adds only transport:
signatures, de-duplication via `events.meta_id UNIQUE`, pacing, quick replies, and a text fallback.

**Instagram's rules are designed in, not patched on.** The single private reply per comment carries the greeting and
Q1 as text, because buttons start from the second message. Every later message is a reply inside the user's
24-hour window. Typing "team" hands off and "stop" opts out, and both silence the bot.

**Avatar video is per section, with fallback.** Each script section becomes its own lip-synced clip. Short requests
stay within every model's limits, retry cheaply, and fall back independently (Kling → OmniHuman, two vendors). Clips
are cached by a hash of their audio and image, so paid work is never repeated, and a changed voiceover can never be
paired with an out-of-sync clip. A render where every provider fails stops; it never ships degraded.

**The LLM writes Reel copy, a person approves it.** The Studio's script writer only drafts; `lib/studio/script.ts`
blocks claim language, overlong sections and a CTA without the keyword, and nothing is voiced, rendered or posted
until the owner approves. Paid renders and posting each need a separate click with a confirm. The writer must pick
one of the three keywords, which keeps new Reels inside the deterministic DM flows.

**Long jobs run outside the web server.** A final render takes minutes and posting polls Instagram for up to five,
so the Studio spawns `scripts/studio-job.ts` and polls its log in the `drafts` table. A dev-server reload does not
kill a paid render halfway.

**SQLite, no services.** The demo runs on one laptop behind ngrok. `db.ts` keeps the schema additive (`migrate()`)
so switching to Postgres later only touches the query layer.

## Data model (SQLite, `lib/db.ts`)

| Table | Key | Holds |
| --- | --- | --- |
| `conversations` | Instagram user ID (or a simulator session ID) | state, pain, severity, shoe, size, recommended SKU, `extra` JSON (preset, retries, trace) |
| `events` | autoincrement | every message in and out: `direction`, `kind` (comment, public_reply, dm), `text`. `meta_id UNIQUE` de-duplicates Meta's retries |
| `profiles` | Instagram user ID | username and name, for the inbox |
| `reels` | reel ID | production metadata from the pipeline: length, voice, avatar model(s), cost |
| `drafts` | reel ID | Studio: brief, script JSON, status (draft/approved/published), last job and its log, render kind, media ID |

## Configuration

All configuration is environment variables; see `.env.example`, which documents every key. Secrets
(`INSTAGRAM_ACCESS_TOKEN`, `META_APP_SECRET`, `FAL_KEY`, `SARVAM_API_KEY`, `NGROK_AUTH_KEY`) live only in `.env`, which
is gitignored, and no script prints them. Scripts that discover values (`IG_ID`, `IG_MEDIA_MAP`, `PUBLIC_BASE_URL`)
write them to `.env` with `scripts/lib/env.ts`. The dev server reloads `.env` on change.

## Next steps

1. Run the first paid final render and post from the Studio (`reel_4` is approved with a preview, about $2.20), and
   render the three demo Reels with Kling (`npm run reels -- --reel all`, about $7), then post Reels 2 and 3. Reel 1
   is already posted with the earlier video: delete it from the account and post again, or keep it.
2. Meta App Review for Advanced Access (`instagram_business_manage_comments`, `instagram_business_manage_messages`),
   so that comments from people with no role on the app reach the webhook. See INSTAGRAM_SETUP.md.
3. For Frido's account: move the app under Frido's Business portfolio and deploy (a VPS or Vercel with Postgres
   instead of SQLite), so it does not depend on a laptop and ngrok.
4. Studio: new B-roll diagrams are still hand-made SVGs in `content/broll/`; the writer can only pick existing ones.
   New DM flows (a fourth keyword) need matcher and routing work, not just a Studio option.
5. A reply box in the admin, so a person can answer hand-offs without leaving the inbox (Send API with the
   `HUMAN_AGENT` tag allows 7 days).

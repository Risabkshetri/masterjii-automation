# Joota Masterji

An AI creator persona for Frido insoles. **Joota Masterji**, a cobbler with "40 years on the shop floor", posts
Hinglish Reels about foot pain. Anyone who comments gets a DM: two quick questions, then the exact Frido insole,
size band, price and link.

The project has two halves that share nothing at runtime:

| | What it does | Where |
| --- | --- | --- |
| **Content** | Brief → AI-written Hinglish script → owner review → Sarvam voice → lip-synced avatar (Kling, falling back to OmniHuman, on fal.ai) → captions, B-roll and end card → a finished 1080×1920 Reel → posted to Instagram. Run from the Studio page or the CLIs | `app/admin/studio`, `lib/studio/`, `lib/media/`, `scripts/` |
| **Conversation** | Instagram comment → private reply → quiz in DM with tap-to-answer buttons → rule-based product match. A web simulator and an ops inbox run on the same engine | `app/`, `lib/matcher/`, `lib/instagram/` |

The client brief asked for the end-to-end comment-to-DM flow plus 3 sample Reels. The Studio extends that to any
number of Reels: the owner gives context, approves the script, and posts the result; comments on it start the DM flow.

## End-to-end flow

```
/admin/studio                                                                         Instagram
 1. Brief ──▶ 2. Script (Sarvam LLM) ──▶ 3. Owner edits / rewrites / approves
                                              │  (claim, length and keyword checks)
                                              ▼
              4. Preview render (free) ──▶ 5. Final render (paid, confirm) ──▶ 6. Post Reel (public, confirm)
                                                                                     │ media ID → IG_MEDIA_MAP
                                                                                     ▼
                                    7. Viewer comments the keyword ──▶ DM quiz ──▶ exact Frido insole
```

Every Reel's call to action uses one of the three DM keywords (ARCH, HEEL, STAND), each of which has its own DM
flow, so a new Reel needs no change to the bot. The full product spec is
`../FRIDO_MASTERJI_CODING_AGENT_SPEC.txt`, which sits outside this repo.

## Quick start

Requirements: Node 22+, `ffmpeg`/`ffprobe` and `rsvg-convert` (librsvg) on `PATH`. ngrok is needed only for live Instagram.

```bash
npm install
cp .env.example .env     # nothing is required for the site and the simulator
npm run dev              # http://localhost:3000   (admin: /admin, studio: /admin/studio)
npm run check            # typecheck + lint + tests
```

SQLite is created at `data/frido.db` on first use. No other services are needed.

| Page | |
| --- | --- |
| `/` | Landing page: the Reels in phone frames, and the live DM simulator with a "why this match" panel |
| `/admin` | Creator console: sidebar app with the pages below. Open on localhost only, or with `?key=ADMIN_KEY` |
| `/admin` (Overview) | KPIs, 14-day conversation chart, hand-off queue, funnel by DM flow, insoles recommended, recent activity |
| `/admin/inbox` | Three panes: conversations (search, filters), transcript, customer profile with recommendation and decision trace |
| `/admin/studio` | Brief → AI script → edit/approve → preview and final render → post to Instagram, with a production rail |
| `/admin/reels` | Library of every Reel: status, render, cost, DM flow and its conversion |
| `/admin/settings` | Integrations: Instagram, tunnel, Sarvam, fal.ai. Shows whether each key is set, never its value |
| `/privacy` | Privacy policy, needed for the Meta app |

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js app |
| `npm run check` | `typecheck` + `lint` + `test`. Run it before every commit |
| `npm run check-keys` | Verify the Sarvam and fal.ai keys without printing them |
| `npm run audition` | Render the Reel 1 hook in several Sarvam voices, for choosing the voice |
| `npm run reels -- --reel 1 --dry-run` | Show the Reel plan and its estimated cost. Calls nothing paid |
| `npm run reels -- --reel all` | Build the Reels (**paid**: fal.ai). See [docs/REEL_PIPELINE.md](docs/REEL_PIPELINE.md) |
| `npm run tunnel` | Expose the app through ngrok. Writes `PUBLIC_BASE_URL` |
| `npm run ig:check [-- --subscribe] [-- --write]` | Check the live Instagram setup step by step and fill IDs in `.env` |
| `npm run ig:publish -- --reel 1 [--dry-run]` | Post a Reel to Instagram (**public**) and map its media ID to a keyword |

`--reel` also takes a full ID (`--reel reel_4`), so Reels approved in the Studio can be built and posted from the
terminal too.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, data flow, data model, and the decisions behind them. **Start here.**
- [docs/STUDIO.md](docs/STUDIO.md): the Studio, from brief to posted Reel: steps, checks, costs, jobs.
- [docs/REEL_PIPELINE.md](docs/REEL_PIPELINE.md): making Reels, avatar providers and fallback, caching, costs.
- [docs/CONVERSATION.md](docs/CONVERSATION.md): the DM flow, states, the routing table, copy rules.
- [docs/INSTAGRAM_SETUP.md](docs/INSTAGRAM_SETUP.md): the Meta app, webhooks, testers, going live, troubleshooting.
- [AGENTS.md](AGENTS.md): working rules for coding agents and new contributors.

## Status (2026-12-30)

| Area | State |
| --- | --- |
| Matcher, quiz, DM copy, hand-off, opt-out | Done, unit-tested |
| Web simulator, landing page, admin inbox | Done |
| Live Instagram (Unified login app, published) | Working end to end: a comment on Reel 1 got a public reply and a DM, and the quiz ran with buttons |
| Studio (brief → script → review → render → post) | Done. Script writing, approval and the free preview tested end to end (`reel_4`). Paid final render and posting from the Studio not yet run |
| Reel pipeline (Kling → OmniHuman, per-section, cached) | Done and tested with the free `still` provider. The paid render is still to be run |
| Reels | Reel 1 is posted. All three are to be re-rendered with Kling, then Reels 2 and 3 posted |

Open items are listed in [docs/ARCHITECTURE.md § Next steps](docs/ARCHITECTURE.md#next-steps).

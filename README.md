# Joota Masterji

An AI creator persona for Frido insoles. **Joota Masterji**, a cobbler with "40 years on the shop floor", posts
Hinglish Reels about foot pain. Anyone who comments gets a DM: two quick questions, then the exact Frido insole,
size band, price and link.

The project has two halves that share nothing at runtime:

| | What it does | Where |
| --- | --- | --- |
| **Content** | Script → Sarvam voice → lip-synced avatar (Kling, falling back to OmniHuman, on fal.ai) → captions, B-roll and end card → a finished 1080×1920 Reel | `scripts/reels.ts`, `lib/media/` |
| **Conversation** | Instagram comment → private reply → quiz in DM with tap-to-answer buttons → rule-based product match. A web simulator and an ops inbox run on the same engine | `app/`, `lib/matcher/`, `lib/instagram/` |

The client brief asked for the end-to-end comment-to-DM flow plus 3 sample Reels. The full product spec is
`../FRIDO_MASTERJI_CODING_AGENT_SPEC.txt`, which sits outside this repo.

## Quick start

Requirements: Node 22+, `ffmpeg`/`ffprobe` and `rsvg-convert` (librsvg) on `PATH`. ngrok is needed only for live Instagram.

```bash
npm install
cp .env.example .env     # nothing is required for the site and the simulator
npm run dev              # http://localhost:3000   (admin: http://localhost:3000/admin)
npm run check            # typecheck + lint + tests
```

SQLite is created at `data/frido.db` on first use. No other services are needed.

| Page | |
| --- | --- |
| `/` | Landing page: the Reels in phone frames, and the live DM simulator with a "why this match" panel |
| `/admin` | Ops inbox: KPIs, conversations and transcripts, the hand-off queue, per-Reel funnel, production costs. Open on localhost only, or with `?key=ADMIN_KEY` |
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

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, data flow, data model, and the decisions behind them. **Start here.**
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
| Reel pipeline (Kling → OmniHuman, per-section, cached) | Done and tested with the free `still` provider. The paid render is still to be run |
| Reels | Reel 1 is posted. All three are to be re-rendered with Kling, then Reels 2 and 3 posted |

Open items are listed in [docs/ARCHITECTURE.md § Next steps](docs/ARCHITECTURE.md#next-steps).

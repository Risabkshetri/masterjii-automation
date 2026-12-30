# Working on Joota Masterji

Read `README.md`, then `docs/ARCHITECTURE.md`. Those two give the full picture; the other docs go deep on one area.

## Ground rules

- **Run `npm run check` before you finish** (typecheck, lint, tests). The test suites are fast and need no network.
- **Never print, log or commit secrets.** `.env` holds real keys (Meta token, app secret, fal, Sarvam, ngrok). Read
  values in code; never echo them. Scripts that discover IDs write them with `scripts/lib/env.ts`.
- **Paid and public actions need the owner's explicit OK each time:** `npm run reels` without `--dry-run` or
  `--avatar still` (fal.ai charges per second), and `npm run ig:publish` without `--dry-run` (posts publicly).
  `--dry-run` first, always. In the Studio, the owner's click on "Render final" or "Post Reel" (each behind a
  confirm) is that OK; never call those API actions yourself without it.
- **Live Instagram:** with `IG_MODE=live`, a running dev server answers real people. Test copy changes in the
  simulator (`/`) first.

## Where things go

| Change | File(s) | Then |
| --- | --- | --- |
| What the bot says | `lib/matcher/copy.ts` | keep option labels ≤ 20 chars and no cure claims (tests enforce both) |
| How answers are understood | `lib/matcher/rules.ts`, `normalize.ts` | add a case to `tests/matcher.test.ts` |
| Which product is recommended | `route()` in `lib/matcher/conversation.ts` | update the table in `docs/CONVERSATION.md` |
| Prices, sizes, stock, URLs | `lib/skus.ts` | bump `checkedAt` |
| Reel scripts, B-roll per section | `content/scripts.json`; titles shown on the site are in `lib/reels.ts` | keep both in sync |
| Studio script writer prompt / checks | `lib/studio/generate.ts`, `lib/studio/script.ts` | add a case to `tests/studio.test.ts` |
| A new avatar provider | `lib/media/avatar/providers.ts` | see `docs/REEL_PIPELINE.md#adding-a-provider` |
| Instagram API calls | `lib/instagram/graph.ts` (transport), `client.ts` (messaging) | never call `fetch` on Meta elsewhere |
| Schema | `lib/db.ts` → `migrate()` | additive only (`CREATE ... IF NOT EXISTS`, new columns nullable) |

## Conventions

- `lib/matcher/*` is pure: no I/O, no env reads except through `Config`. I/O lives in `lib/engine.ts` and the routes.
- `scripts/*` are thin CLIs: parse flags with `scripts/lib/args.ts`, call `lib/`, print. No business logic.
- Errors: throw with a message that says what to do next. CLIs print the message, not the stack.
- Comments explain *why* (a Meta rule, a pricing reason, a trade-off), not *what*.
- Generated media is gitignored and reproducible. Never hand-edit files under `content/audio`, `content/avatar`,
  `content/.cache` or `public/reels`.

## Gotchas

- Next.js 16: `proxy.ts` replaces middleware. Cache Components is on, so read dynamic data inside `<Suspense>`
  after `await connection()`. `PageProps`/`LayoutProps` are generated globals (`npx next typegen` if tsc cannot find them).
- The webhook must answer Meta in under a few seconds: all work happens in `after()`.
- Meta sends DMs as `entry.messaging` (real) or `entry.changes[field=messages]` (dashboard Test). Comments carry
  `comment_id` (real) or `id` (Test). Echoes of the bot's own messages arrive too and are ignored.
- The project spec is `../FRIDO_MASTERJI_CODING_AGENT_SPEC.txt` (outside the repo).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

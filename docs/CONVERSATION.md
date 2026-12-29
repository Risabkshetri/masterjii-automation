# The DM conversation

All logic is in `lib/matcher/`. Every word the bot says is in `copy.ts`, the decisions are in `rules.ts` and
`conversation.ts`, and none of it does I/O.

## Flow

```
comment ──classify──▶ NONE: no reply (logged, counted as "ignored" in the admin)
   │
   └─ ARCH / HEEL / STAND / GENERIC_INTEREST
        │  public reply under the comment (rotates among 3 lines)
        │  private reply: greeting + Q1 "where does it hurt?" (numbered options, as text: Instagram allows one)
        ▼
   awaiting_q1 ──arch──▶ awaiting_severity ("first time, or long-standing?")
        │                     │
        └─heel/standing───────┴──▶ awaiting_q2 ("which shoes, mostly?") ──▶ awaiting_size (UK size) ──▶ done
                                                                         (skipped for the heel pad: one size)
   at any point:  "team" / "human" / "baat karni" ─▶ handoff (bot silent; shown in the admin queue)
                  "stop" / "band karo"            ─▶ stopped (bot silent)
                  "start" / "dobara" in done, handoff or stopped ─▶ back to Q1
```

- A comment on a known Reel ("price?" on the heel Reel) presets the pain from `IG_MEDIA_MAP`, so Q1 is confirmed,
  not asked from scratch.
- Every answer is acknowledged before the next question ("Achha, flat feet. ..."), as two short messages.
- Options are quick-reply buttons (titles ≤ 20 characters, tested), but typed answers work too: numbers, words,
  Hinglish spellings ("edi", "chapte pair", "khade khade"). An unclear answer is asked again once. After that the bot
  falls back to a sensible default: the Reel's preset pain, sneakers, or the full size chart instead of one band.
  Severity defaults to "long-standing" without asking again.
- A DM with no comment first gets a short opening, then Q1. A first DM that already names the pain skips Q1.

## Routing table (`route()` in conversation.ts)

| Pain | Condition | SKU |
| --- | --- | --- |
| Arch / flat feet | mild, first-timer | Max Comfort Arch Cushion (₹599) |
| Arch / flat feet | long-standing (default) | Arch Support Rigid (₹1,299) |
| Heel | also mentions flat feet / arch | Arch Support Rigid |
| Heel | otherwise | Orthopedic Heel Pad Pro (₹599, one size) |
| Standing fatigue | running / gym shoes | Dual Gel Pro (₹799) |
| Standing fatigue | office / formal shoes | Memory Hi-Per Foam (₹649). **Out of stock** → Dual Gel when `FALLBACK_IF_OOS=on`, and the DM says why |
| Standing fatigue | sneakers / walking (default) | Dual Gel (₹699) |

Prices, size bands, stock and URLs are in `lib/skus.ts`, each with a `checkedAt` date. Check them on myfrido.com
before a demo, since promotions change prices.

The recommendation is sent as short messages: intro, product + size + price, the reason, the link on its own
(Instagram shows a preview card), then a fitting tip and a care note. The last one has "Kisi aur ke liye" (start again) and
"Team se baat" (hand-off) buttons.

## Copy rules (copy.ts)

- **Voice:** a warm, experienced cobbler. Hinglish in Latin script. Short lines, one idea per message.
  "Aap" for respect, no slang, at most one emoji per message.
- **Claims:** comfort, support, cushioning and fit only. Never "cure", "treat" or "heal". The care note suggests a
  doctor for pain that lasts. `tests/matcher.test.ts` checks the bot's own lines for cure language.
- **Brand:** Frido appears only in the recommendation. Questions never sell.
- Every option label must fit Instagram's 20-character limit (enforced by a test).

## Trace

Each step appends a line to `conversation.trace`: the normalised comment, matched keywords, detected intent, each
answer, the rule that fired, the size band. The simulator's "Why this match" panel and the admin's "Why" column show
it. Keep it human-readable: it is how a reviewer at Frido checks a recommendation.

## Changing behaviour safely

1. Edit `copy.ts` (words), `rules.ts` (parsing) or `route()` (which product).
2. Add or adjust a case in `tests/matcher.test.ts`. Tests read as conversations: `run("ARCH", "ARCH", ["1", "zyada", "2", "8"])`.
3. `npm run check`, then try it in the simulator at `/`.

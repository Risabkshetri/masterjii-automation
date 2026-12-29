// Which posted Reel a comment belongs to. IG_MEDIA_MAP="<mediaId>:ARCH,<mediaId>:HEEL,<mediaId>:STAND"
// is written by `npm run ig:publish` (and `npm run ig:check -- --write`) and read by the webhook, so a bare
// comment like "yes" on the heel Reel still starts the conversation at the heel question.
import type { Keyword } from "../matcher/rules";

const KEYWORDS = new Set<Keyword>(["ARCH", "HEEL", "STAND"]);

export function parseMediaMap(raw = process.env.IG_MEDIA_MAP ?? ""): Map<string, Keyword> {
  const map = new Map<string, Keyword>();
  for (const pair of raw.split(",")) {
    const [id, kw] = pair.split(":").map((s) => s?.trim());
    if (id && KEYWORDS.has(kw as Keyword)) map.set(id, kw as Keyword);
  }
  return map;
}

export const formatMediaMap = (map: Map<string, Keyword>) => [...map].map(([id, kw]) => `${id}:${kw}`).join(",");

export const keywordForMedia = (mediaId?: string): Keyword | null => (mediaId && parseMediaMap().get(mediaId)) || null;

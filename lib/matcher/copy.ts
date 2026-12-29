// DM copy in Joota Masterji's voice: a warm, experienced cobbler, Hinglish (Roman script), short bubbles.
// Rules: one thought per bubble, no cure claims (comfort / support / fit language only), at most one emoji per bubble,
// and the product sounds like a cobbler's advice, not an ad.
import type { Keyword, Pain, Shoe } from "./rules";
import { SKUS, type SkuId } from "../skus";

export type QuickOption = { label: string; value: string };

// ---------- Public comment reply ----------

/** Rotated so a busy Reel does not show the same line under every comment. */
export const PUBLIC_REPLIES = [
  "Aapko DM kiya hai ji, wahin baat karte hain 🙏",
  "Inbox check kijiye, bas 2 chhote sawaal hain 👣",
  "DM mein bheja hai, 30 second ka kaam hai 🙏",
];

export function publicReplyFor(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PUBLIC_REPLIES[h % PUBLIC_REPLIES.length];
}

// ---------- Q1: where it hurts ----------

const Q1_LINES = ["1 · Flat feet / arch", "2 · Edi (heel)", "3 · Poore talwe mein thakan"];

const PRESET_HINT: Record<Keyword, string> = {
  ARCH: "Reel se lagta hai arch ki taklif hai. Sahi hai toh bas 1 likh dijiye.",
  HEEL: "Reel se lagta hai Edi (heel) mein dard hai. Sahi hai toh bas 2 likh dijiye.",
  STAND: "Reel se lagta hai khade-khade talwe thak jaate hain. Sahi hai toh bas 3 likh dijiye.",
};

/**
 * The private reply to a comment. Instagram allows exactly one, so it carries the greeting and Q1 together,
 * with numbered options written out (buttons are not guaranteed on a private reply).
 */
export function privateReplyQ1(preset?: Keyword | null) {
  return [
    "Namaste ji 🙏 Main Masterji. Aapka comment dekha.",
    "",
    "Sahi insole batane se pehle bas 2 chhote sawaal:",
    "",
    "Dard sabse zyada kahan hota hai?",
    ...Q1_LINES,
    "",
    preset ? PRESET_HINT[preset] : "Bas number likh dijiye.",
  ].join("\n");
}

/** Opening when someone DMs first, without a comment. Buttons follow on the last bubble. */
export const DM_OPENING = [
  "Namaste ji 🙏 Main Masterji. 40 saal se joote aur pair dekh raha hoon.",
  "Aapke pair ke liye sahi insole dhoondhte hain. Bas 2 sawaal.\n\nDard sabse zyada kahan hota hai?",
];

export const Q1_OPTIONS: QuickOption[] = [
  { label: "Flat feet / arch", value: "1" },
  { label: "Edi (heel)", value: "2" },
  { label: "Poora talwa thakta", value: "3" },
];

export const Q1_RETRY = "Maaf kijiye, samajh nahi aaya 🙏 Neeche se chun lijiye, ya 1, 2 ya 3 likh dijiye.";

/** A short acknowledgement after Q1, so it feels like listening rather than a form. */
export const Q1_ACK: Record<Pain, string> = {
  arch: "Achha, flat feet. Isme arch ko neeche se sahara chahiye, warna chalte waqt weight andar ki taraf girta rehta hai.",
  heel: "Samajh gaya. Subah ka pehla kadam sabse zyada chubhta hai na? Edi ko achhi cushioning chahiye.",
  standing: "Haan, din bhar khade rehne se poora talwa thak jaata hai. Ye bahut common hai.",
};

// ---------- Severity (arch only) ----------

export const SEVERITY_Q = "Ek baat batao: insole pehli baar le rahe ho, ya dard kaafi time se hai?";

export const SEVERITY_OPTIONS: QuickOption[] = [
  { label: "Pehli baar / halka", value: "pehli baar" },
  { label: "Kaafi time se dard", value: "kaafi dard" },
];

export const SEVERITY_ACK = {
  mild: "Theek hai, toh halka aur naram sahara kaafi rahega.",
  strong: "Samajh gaya, toh mazboot arch support chahiye jo pair ka curve pakad ke rakhe.",
} as const;

// ---------- Q2: shoe, then size ----------

export const Q2 = "Roz zyada tar kaunse joote pehente ho?";

export const Q2_OPTIONS: QuickOption[] = [
  { label: "Office / formal", value: "1" },
  { label: "Sneakers / walking", value: "2" },
  { label: "Running / gym", value: "3" },
];

export const Q2_RETRY = "Joote ka type samajh nahi aaya 🙏 Neeche se chun lijiye: office, sneakers ya running.";

export const SIZE_Q = "Aur aapka UK shoe size? Bas number bhej dijiye, jaise 8.";
export const SIZE_RETRY = "Bas UK size ka number bhej dijiye, 3 se 13 ke beech. Jaise 8.";

export const SIZE_OPTIONS: QuickOption[] = [5, 6, 7, 8, 9, 10, 11].map((s) => ({ label: `UK ${s}`, value: String(s) }));

// ---------- Recommendation ----------

/** Why this insole, in a cobbler's words. Comfort / support language only. */
export const REASONS: Record<SkuId, string> = {
  arch_rigid:
    "Ye pair ke curve ko neeche se pakad ke rakhta hai aur edi ko lock karta hai, isliye chalte waqt weight andar ki taraf kam girta hai.",
  arch_cushion:
    "Pehli baar ke liye ye sahi hai: naram cushion ke saath halka arch support, sneakers aur roz ki walking mein aaram se fit.",
  heel_pad_pro:
    "Iski deep heel cup har kadam ka jhatka edi tak pahunchne se pehle hi absorb kar leti hai. Kisi bhi joote mein lag jaata hai.",
  dual_gel:
    "Isme do jagah gel hai, edi aur pair ke aage wale hisse mein, toh lambe samay khade rehne ka pressure baant jaata hai.",
  dual_gel_pro:
    "Running aur gym ke jhatke ke liye zyada mota gel aur zyada cushioning. Har kadam halka lagta hai.",
  memory_foam:
    "Patla memory foam hai, toh tight office shoes mein bhi fit ho jaata hai aur din bhar talwe ke neeche naram rehta hai.",
};

export const OOS_NOTE =
  "Office shoes ke liye main patla Memory Foam insole deta, par woh abhi stock mein nahi hai. Dual Gel bhi office shoes mein achha chalta hai.";

export const FIT_TIP = "Lagane ka tareeka: purana insole nikaal ke ise daal dijiye. Pehle 2-3 din thoda-thoda pehen ke aadat daaliye.";
export const CARE_NOTE = "Dard 2-3 hafte se zyada rahe toh doctor ko zaroor dikhayiye 🙏";

export function recommendationMessages(opts: { sku: SkuId; sizeText: string; reason: string; oosNote?: string }) {
  const s = SKUS[opts.sku];
  return [
    "Aapke liye mera suggestion 👇",
    [s.name, opts.sizeText, `₹${s.price.toLocaleString("en-IN")}`, "", opts.reason].join("\n"),
    ...(opts.oosNote ? [opts.oosNote] : []),
    s.url,
    `${FIT_TIP}\n\n${CARE_NOTE}`,
  ];
}

export const DONE_OPTIONS: QuickOption[] = [
  { label: "Kisi aur ke liye", value: "restart" },
  { label: "Team se baat", value: "team" },
];

export const DONE_FOLLOWUP =
  "Aapka match upar hai 👆 Kisi aur ke liye check karna ho toh 'restart' likhiye, ya 'team' likhiye, hamari team aapse baat karegi.";

// ---------- Handoff and opt-out ----------

export const HANDOFF = "Bilkul ji. Maine team ko bata diya hai, koi aapko yahin jaldi reply karega 🙏";
export const RESTART_Q1 = "Chaliye, phir se shuru karte hain.\n\nDard sabse zyada kahan hota hai?";

export const STOPPED = "Theek hai, ab main aur message nahi karunga. Kabhi zaroorat ho toh 'start' likh dijiye 🙏";

// ---------- Labels used by the trace and the admin ----------

export const PAIN_LABEL: Record<Pain, string> = { arch: "Flat feet / arch", heel: "Heel", standing: "Full sole fatigue" };
export const SHOE_LABEL: Record<Shoe, string> = { formal: "Formal / office", sneaker: "Sneakers / walking", running: "Running / gym" };

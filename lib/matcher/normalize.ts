// Lowercase, strip punctuation and emoji, collapse spaces, and map common
// Hinglish spelling variants to one canonical spelling.

const VARIANTS: Record<string, string> = {
  // heel
  edhi: "edi",
  eri: "edi",
  aedi: "edi",
  aidi: "edi",
  eddi: "edi",
  // flat feet
  chipte: "chapte",
  chapta: "chapte",
  chapti: "chapte",
  chapate: "chapte",
  // standing
  khadey: "khade",
  khare: "khade",
  khada: "khade",
  khadi: "khade",
  khaday: "khade",
  ghanta: "ghante",
  ghantey: "ghante",
  ghanto: "ghante",
  thakaan: "thakan",
  thakawat: "thakan",
  jalti: "jalte",
  jalta: "jalte",
  // shoes / misc
  jute: "joote",
  joota: "joote",
  jootay: "joote",
  juta: "joote",
  sneakers: "sneaker",
  shoes: "shoe",
  feet: "feet",
  subha: "subah",
  konsa: "kaunsa",
  kounsa: "kaunsa",
  kitne: "kitna",
  kitni: "kitna",
  pehli: "pehli",
  pehle: "pehli",
  zada: "zyada",
  jyada: "zyada",
  jada: "zyada",
};

export function normalize(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKC")
    // keep letters (any script), digits and spaces
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned
    .split(" ")
    .map((w) => VARIANTS[w] ?? w)
    .join(" ");
}

/** Whole-word / whole-phrase test against normalized text. */
export function hasPhrase(normText: string, phrase: string): boolean {
  const p = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^| )${p}( |$)`).test(normText);
}

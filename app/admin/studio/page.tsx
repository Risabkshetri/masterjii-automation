import { Suspense } from "react";
import { Studio } from "@/components/Studio";
import { KEYWORD_TOPIC, KEYWORDS, MAX_TTS_CHARS } from "@/lib/studio/script";

export const metadata = { title: "Studio" };

export default function StudioPage() {
  return (
    // useSearchParams (?new=1) needs a Suspense boundary under Cache Components.
    <Suspense fallback={<div className="c-studio" />}>
      <Studio keywords={KEYWORDS.map((k) => ({ id: k, topic: KEYWORD_TOPIC[k] }))} maxTts={MAX_TTS_CHARS} />
    </Suspense>
  );
}

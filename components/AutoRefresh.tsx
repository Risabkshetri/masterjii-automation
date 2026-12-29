"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-renders the server page every few seconds while the tab is visible, so new DMs appear on their own. */
export function AutoRefresh({ every = 4000 }: { every?: number }) {
  const router = useRouter();
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every);
    return () => clearInterval(id);
  }, [on, every, router]);
  return (
    <button className={`live${on ? "" : " off"}`} onClick={() => setOn((v) => !v)} style={{ background: "none", border: 0, cursor: "pointer" }}>
      <i /> {on ? "Live" : "Paused"}
    </button>
  );
}

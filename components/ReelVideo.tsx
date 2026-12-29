"use client";
import { useEffect, useRef, useState } from "react";

/**
 * A Reel inside a phone screen. `ambient` plays muted on loop (hero); otherwise it shows the poster with a play
 * button and plays with sound and controls once tapped.
 */
export function ReelVideo({ src, poster, title, ambient = false }: { src: string; poster: string; title: string; ambient?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(ambient);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!ambient) return;
    // Respect reduced-motion: keep the poster instead of an autoplaying loop.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) ref.current?.pause();
  }, [ambient]);

  if (missing) return <div className="reel-missing">This Reel has not been rendered yet.</div>;

  return (
    <>
      <video
        ref={ref}
        src={src}
        poster={poster}
        playsInline
        preload={ambient ? "auto" : "none"}
        muted={ambient}
        loop={ambient}
        autoPlay={ambient}
        controls={playing && !ambient}
        aria-label={title}
        onError={() => setMissing(true)}
        onEnded={() => !ambient && setPlaying(false)}
      />
      {!playing && (
        <button
          className="reel-play"
          aria-label={`Play: ${title}`}
          onClick={() => {
            setPlaying(true);
            ref.current?.play().catch(() => setPlaying(false));
          }}
        >
          <span>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5v14l11-7z" fill="#17130e" />
            </svg>
          </span>
        </button>
      )}
    </>
  );
}

export function Phone({ children, small = false }: { children: React.ReactNode; small?: boolean }) {
  return (
    <div className={`phone${small ? " sm" : ""}`}>
      <div className="screen">
        <div className="notch" />
        {children}
      </div>
    </div>
  );
}

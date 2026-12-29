"use client";
import { useEffect, useRef, useState } from "react";
import type { Option, Recommendation } from "@/lib/matcher/conversation";
import type { ReelMeta } from "@/lib/reels";
import { Phone } from "./ReelVideo";
import { MatchCard, SkuCard } from "./SkuCard";

type Comment = { id: number; text: string; reply?: string; ignored?: boolean };
type Dm = { id: number; from: "masterji" | "user"; text: string };
type Facts = { pain: string | null; severity: string | null; shoe: string | null; ukSize: number | null };

type SimResponse = {
  publicReply: string | null;
  messages: string[];
  options: Option[];
  recommendation: Recommendation | null;
  intent: string | null;
  state: string | null;
  facts: Facts | null;
  trace: string[];
  error?: string;
};

const HANDLE = "joota.masterji";
const AVATAR = "/masterji-avatar.jpg";
const PAIN: Record<string, string> = { arch: "Flat feet / arch", heel: "Heel", standing: "Full-sole fatigue" };
const SHOE: Record<string, string> = { formal: "Office / formal", sneaker: "Sneakers / walking", running: "Running / gym" };
const SEV: Record<string, string> = { mild: "First time / mild", strong: "Long-standing" };
const STATE: Record<string, string> = {
  awaiting_q1: "Asking where it hurts",
  awaiting_severity: "Asking how long",
  awaiting_q2: "Asking about shoes",
  awaiting_size: "Asking for size",
  done: "Match sent",
  handoff: "Handed to the team",
  stopped: "User opted out",
};

let seq = 0;
const newSession = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isUrl = (t: string) => /^https?:\/\/\S+$/.test(t.trim());

function Linkify({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/\S+)/g).map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer">
            {p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

export function Simulator({ reels }: { reels: ReelMeta[] }) {
  const [reelIdx, setReelIdx] = useState(0);
  const [session, setSession] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [dms, setDms] = useState<Dm[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [trace, setTrace] = useState<string[]>([]);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [commentText, setCommentText] = useState("");
  const [dmText, setDmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const reel = reels[reelIdx];

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight });
  }, [dms, typing]);

  async function call(body: object): Promise<SimResponse | null> {
    setError(null);
    try {
      const res = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as SimResponse;
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  /** Reveal Masterji's bubbles one by one with a typing indicator, the way the live bot paces them. */
  async function reveal(data: SimResponse) {
    setTrace(data.trace);
    setFacts(data.facts);
    setState(data.state);
    if (data.recommendation) setRec(data.recommendation);
    for (const text of data.messages) {
      setTyping(true);
      await sleep(Math.min(1100, 350 + text.length * 5));
      setTyping(false);
      setDms((d) => [...d, { id: ++seq, from: "masterji", text }]);
      await sleep(120);
    }
    setOptions(data.options);
  }

  async function postComment(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const sid = newSession(); // every comment is a new commenter
    const cid = ++seq;
    setComments((c) => [...c, { id: cid, text: t }]);
    setCommentText("");
    const data = await call({ sessionId: sid, reelId: reel.id, text: t, kind: "comment" });
    if (data) {
      if (!data.messages.length) {
        setComments((c) => c.map((x) => (x.id === cid ? { ...x, ignored: true } : x)));
        setTrace(data.trace);
      } else {
        setSession(sid);
        setComments((c) => c.map((x) => (x.id === cid ? { ...x, reply: data.publicReply ?? undefined } : x)));
        setDms([]);
        setRec(null);
        setOptions([]);
        await reveal(data);
      }
    }
    setBusy(false);
  }

  async function postDm(text: string, label = text) {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const sid = session ?? newSession();
    if (!session) setSession(sid);
    setDms((d) => [...d, { id: ++seq, from: "user", text: label }]);
    setDmText("");
    setOptions([]);
    const data = await call({ sessionId: sid, text: t, kind: "dm" });
    if (data) await reveal(data);
    setBusy(false);
  }

  function switchReel(i: number) {
    setReelIdx(i);
    setComments([]);
    setDms([]);
    setOptions([]);
    setTrace([]);
    setFacts(null);
    setState(null);
    setRec(null);
    setSession(null);
  }

  return (
    <div className="demo">
      {/* 1. Comment */}
      <div className="pane">
        <h3>
          <span className="step">1</span> Comment on a Reel
        </h3>
        <div className="reel-pick" role="tablist" aria-label="Choose a Reel">
          {reels.map((r, i) => (
            <button key={r.id} role="tab" aria-selected={i === reelIdx} className={i === reelIdx ? "on" : ""} onClick={() => switchReel(i)}>
              <b>Reel {i + 1}</b>
              {r.keyword}
            </button>
          ))}
        </div>
        <p className="hint">&ldquo;{reel.hook}&rdquo;</p>
        <div className="cmt-list" aria-live="polite">
          {comments.length === 0 && <p className="hint">Tap a sample, or write anything about your feet, in Hinglish or English.</p>}
          {comments.map((c) => (
            <div key={c.id} style={{ display: "grid", gap: 10 }}>
              <div className="cmt">
                <span className="av">YOU</span>
                <span>
                  <b>you</b>
                  {c.text}
                  {c.ignored && <span className="note">No foot-pain or buying intent, so no DM. Logged for review.</span>}
                </span>
              </div>
              {c.reply && (
                <div className="cmt reply">
                  <span className="av">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={AVATAR} alt="" />
                  </span>
                  <span>
                    <b>{HANDLE}</b>
                    {c.reply}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="chips">
          {[...new Set([reel.keyword, ...reel.sampleComments, "nice video"])].map((s) => (
            <button key={s} className="chip" onClick={() => postComment(s)} disabled={busy}>
              {s}
            </button>
          ))}
        </div>
        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            postComment(commentText);
          }}
        >
          <input placeholder="Add a comment…" value={commentText} onChange={(e) => setCommentText(e.target.value)} aria-label="Comment on the Reel" />
          <button className="btn btn-primary btn-sm" disabled={busy || !commentText.trim()}>
            Post
          </button>
        </form>
      </div>

      {/* 2. DM in a phone */}
      <div style={{ display: "grid", justifyItems: "center", gap: 14 }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: "#fff", display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ width: 24, height: 24, borderRadius: "50%", background: "#ffd100", color: "#17130e", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700 }}>2</span>
          Masterji replies in DM
        </h3>
        <Phone>
          <div className="ig">
            <div className="ig-top">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={AVATAR} alt="" />
              <div>
                <b>{HANDLE}</b>
                <span>{typing ? "typing…" : "Active now"}</span>
              </div>
            </div>
            <div className="ig-thread" ref={threadRef} aria-live="polite">
              {dms.length === 0 && !typing && (
                <div className="ig-empty">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={AVATAR} alt="" />
                  <b>Joota Masterji</b>
                  <span>
                    Comment <span className="kw">{reel.keyword}</span> on the Reel, or message directly to start.
                  </span>
                </div>
              )}
              {dms.map((m, i) => {
                const prev = dms[i - 1];
                const gap = !prev || prev.from !== m.from;
                if (m.from === "masterji" && isUrl(m.text) && rec) return <SkuCard key={m.id} rec={rec} />;
                return (
                  <div key={m.id} className={`bub ${m.from === "user" ? "out" : "in"}${gap ? " gap" : ""}`}>
                    <Linkify text={m.text} />
                  </div>
                );
              })}
              {typing && (
                <div className="ig-typing" aria-label="Masterji is typing">
                  <i />
                  <i />
                  <i />
                </div>
              )}
            </div>
            {options.length > 0 && !busy && (
              <div className="ig-qr">
                {options.map((o) => (
                  <button key={o.value + o.label} onClick={() => postDm(o.value, o.label)}>
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            <form
              className="ig-input"
              onSubmit={(e) => {
                e.preventDefault();
                postDm(dmText);
              }}
            >
              <input placeholder="Message…" value={dmText} onChange={(e) => setDmText(e.target.value)} aria-label="Reply in DM" />
              <button disabled={busy || !dmText.trim()}>Send</button>
            </form>
          </div>
        </Phone>
        {error && <p style={{ color: "#ff8a80", fontSize: 13 }}>Something went wrong: {error}</p>}
        <p className="hint" style={{ color: "#8f8473", fontSize: 12.5, textAlign: "center" }}>
          Simulator: same engine as the live Instagram bot, no real messages sent.
        </p>
      </div>

      {/* 3. Why */}
      <div className="pane why">
        <h3>
          <span className="step">3</span> Why this match
          {state && <span className="badge dark" style={{ marginLeft: "auto", background: "#3a3025", color: "#f3ede3" }}>{STATE[state] ?? state}</span>}
        </h3>
        <div className="facts">
          <Fact label="Pain" value={facts?.pain ? PAIN[facts.pain] : null} />
          <Fact label="History" value={facts?.severity ? SEV[facts.severity] : facts?.pain && facts.pain !== "arch" ? "Not needed" : null} />
          <Fact label="Shoes" value={facts?.shoe ? SHOE[facts.shoe] : null} />
          <Fact label="UK size" value={facts?.ukSize ? `UK ${facts.ukSize}` : null} />
        </div>
        {rec && <MatchCard rec={rec} />}
        {trace.length ? (
          <ol className="timeline">
            {trace.map((t, i) => (
              <li key={i} className={/^(Detected intent|Rule fired|SKU|Size band|Handoff|Opt-out)/.test(t) ? "key" : ""}>
                {t}
              </li>
            ))}
          </ol>
        ) : (
          <p className="hint">Every rule the bot applies shows up here: the intent it read from the comment, each answer, the routing rule and the size band.</p>
        )}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="fact">
      <span>{label}</span>
      <b className={value ? "" : "none"}>{value ?? "–"}</b>
    </div>
  );
}

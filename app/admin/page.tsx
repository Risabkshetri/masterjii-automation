import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { MatchCard } from "@/components/SkuCard";
import { conversationEvents, conversationTrace, inbox, listReels, stats, type InboxRow } from "@/lib/db";
import { SKUS, sizeBandFor, type SkuId } from "@/lib/skus";

export const metadata = { title: "Inbox · Joota Masterji" };

type Search = { c?: string; channel?: string; state?: string };

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <div className="admin">
      <header className="admin-top">
        <div className="container">
          <Link className="brandmark" href="/admin">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/masterji-avatar.jpg" alt="" />
            <span>
              <b>Masterji Inbox</b>
              <span>Comment-to-DM operations</span>
            </span>
          </Link>
          <span style={{ flex: 1 }} />
          <AutoRefresh />
          <Link className="link" href="/">
            View site →
          </Link>
        </div>
      </header>
      <Suspense fallback={<main className="admin-main muted">Loading…</main>}>
        <Admin search={props.searchParams as Promise<Search>} />
      </Suspense>
    </div>
  );
}

const PAIN: Record<string, string> = { arch: "Flat feet / arch", heel: "Heel", standing: "Full-sole fatigue" };
const SHOE: Record<string, string> = { formal: "Office / formal", sneaker: "Sneakers / walking", running: "Running / gym" };
const SEV: Record<string, string> = { mild: "First time / mild", strong: "Long-standing" };
const STATE: Record<string, { label: string; tone: string }> = {
  awaiting_q1: { label: "Q1 · where it hurts", tone: "info" },
  awaiting_severity: { label: "Q1b · how long", tone: "info" },
  awaiting_q2: { label: "Q2 · shoes", tone: "info" },
  awaiting_size: { label: "Q2b · size", tone: "info" },
  done: { label: "Matched", tone: "ok" },
  handoff: { label: "Needs team", tone: "warn" },
  stopped: { label: "Opted out", tone: "bad" },
};
const COLORS = ["#6e4b2f", "#3a6ea5", "#1f8a4c", "#b6611c", "#7a4fa3", "#2f7f80", "#a0714a"];

function color(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

function who(c: Pick<InboxRow, "id" | "channel" | "username" | "name">) {
  if (c.name) return c.name;
  if (c.username) return `@${c.username}`;
  if (c.channel === "simulator") return "Website visitor";
  return `Instagram user ·${c.id.slice(-4)}`;
}

function initials(label: string) {
  const s = label.replace(/^@/, "").replace(/[^a-zA-Z ]/g, " ").trim();
  const parts = s.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function href(base: Search, patch: Search) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) q.set(k, v);
  const s = q.toString();
  return `/admin${s ? `?${s}` : ""}`;
}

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

async function Admin({ search }: { search: Promise<Search> }) {
  await connection();
  const sp = await search;
  const filter: Search = { channel: sp.channel, state: sp.state };
  const st = stats();
  const rows = inbox({ channel: sp.channel, state: sp.state });
  const selected = rows.find((r) => r.id === sp.c) ?? rows[0];
  const reels = listReels() as { id: string; keyword: string; duration_s: number | null; tts_speaker: string | null; avatar_model: string | null; cost_usd: number | null; created_at: string | null }[];
  const matchRate = st.conversations ? Math.round((st.matched / st.conversations) * 100) : 0;
  const maxSku = Math.max(1, ...st.bySku.map((s) => s.n));

  return (
    <main className="admin-main">
      <div className="admin-head">
        <div>
          <h1>Inbox</h1>
          <p className="muted">Every comment and DM the bot handled, with the reasoning behind each match.</p>
        </div>
        {st.handoff > 0 && (
          <Link className="btn btn-primary btn-sm" href={href({}, { state: "handoff" })}>
            {st.handoff} waiting for the team →
          </Link>
        )}
      </div>

      <section className="kpis">
        <Kpi label="Conversations" value={st.conversations} note={`${st.instagram} from Instagram`} />
        <Kpi label="Matched to an insole" value={st.matched} note={`${matchRate}% of conversations`} />
        <Kpi label="In progress" value={st.open} note="mid-quiz right now" />
        <Kpi label="Needs the team" value={st.handoff} note="asked for a person" alert={st.handoff > 0} />
        <Kpi label="Comments ignored" value={st.commentsIgnored} note={`of ${st.commentsIn} comments`} />
        <Kpi label="Opted out" value={st.stopped} note={`${st.dmsOut} DMs sent in total`} />
      </section>

      <section className="inbox">
        <div className="box">
          <div className="box-head">
            <div className="seg">
              {[
                ["All", undefined],
                ["Instagram", "instagram"],
                ["Website", "simulator"],
              ].map(([l, v]) => (
                <Link key={l} className={sp.channel === v ? "on" : ""} href={href(filter, { channel: v, c: undefined })}>
                  {l}
                </Link>
              ))}
            </div>
            <div className="seg">
              {[
                ["Any", undefined],
                ["Open", "open"],
                ["Matched", "done"],
                ["Team", "handoff"],
              ].map(([l, v]) => (
                <Link key={l} className={sp.state === v ? "on" : ""} href={href(filter, { state: v, c: undefined })}>
                  {l}
                </Link>
              ))}
            </div>
          </div>
          <div className="convs">
            {rows.length === 0 && <div className="empty-box">No conversations here yet.</div>}
            {rows.map((r) => {
              const name = who(r);
              const s = STATE[r.state] ?? { label: r.state, tone: "" };
              return (
                <Link key={r.id} href={href(filter, { c: r.id })} className={`conv${selected?.id === r.id ? " on" : ""}`}>
                  <span className="av" style={{ background: color(r.id) }}>
                    {initials(name)}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span className="who">
                      {name}
                      {r.channel === "instagram" && <span className="badge info" style={{ height: 18, fontSize: 10.5, padding: "0 7px" }}>IG</span>}
                    </span>
                    <span className="snip" style={{ display: "block" }}>
                      {r.last_direction === "out" ? "Masterji: " : ""}
                      {r.last_text?.replace(/\s+/g, " ") ?? "–"}
                    </span>
                  </span>
                  <span className="meta">
                    {ago(r.updated_at)}
                    <span className={`badge ${s.tone}`} style={{ height: 20, fontSize: 11 }}>
                      {s.label}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="box detail">{selected ? <Detail c={selected} /> : <div className="empty-box">Select a conversation.</div>}</div>
      </section>

      <section className="grid-3">
        <div className="box">
          <div className="box-head">
            <h2>Funnel by Reel</h2>
          </div>
          <div className="box-body">
            {st.byReel.length === 0 && <p className="muted">No data yet.</p>}
            {st.byReel.map((r) => (
              <div key={r.keyword} className="bar">
                <div className="lbl">
                  <span>{r.keyword === "DM" ? "Direct DM" : `Comment ${r.keyword}`}</span>
                  <span className="muted">
                    {r.matched}/{r.started} matched
                  </span>
                </div>
                <div className="track">
                  <div className="fill y" style={{ width: `${r.started ? (r.matched / r.started) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="box">
          <div className="box-head">
            <h2>Insoles recommended</h2>
          </div>
          <div className="box-body">
            {st.bySku.length === 0 && <p className="muted">No matches yet.</p>}
            {st.bySku.map((s) => (
              <div key={s.sku} className="bar">
                <div className="lbl">
                  <span>{SKUS[s.sku as SkuId]?.name.replace(/^Frido /, "") ?? s.sku}</span>
                  <span className="muted">{s.n}</span>
                </div>
                <div className="track">
                  <div className="fill" style={{ width: `${(s.n / maxSku) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="box">
          <div className="box-head">
            <h2>Reel production</h2>
            <span className="spacer" />
            <span className="muted" style={{ fontSize: 13 }}>
              ${reels.reduce((s, r) => s + (r.cost_usd ?? 0), 0).toFixed(2)} total
            </span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Reel</th>
                <th>Length</th>
                <th>Video</th>
                <th>Voice</th>
              </tr>
            </thead>
            <tbody>
              {reels.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted">
                    No Reels rendered yet.
                  </td>
                </tr>
              )}
              {reels.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.id.replace("reel_", "Reel ")}</b> <span className="kw" style={{ fontSize: 11 }}>{r.keyword}</span>
                  </td>
                  <td>{r.duration_s?.toFixed(1)} s</td>
                  <td>{r.avatar_model}</td>
                  <td className="mono">{r.tts_speaker?.split("/").pop()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Kpi({ label, value, note, alert = false }: { label: string; value: number; note: string; alert?: boolean }) {
  return (
    <div className={`kpi${alert ? " alert" : ""}`}>
      <span>{label}</span>
      <b>{value}</b>
      <small>{note}</small>
    </div>
  );
}

function Detail({ c }: { c: InboxRow }) {
  const events = conversationEvents(c.id);
  const trace = conversationTrace(c.id);
  const name = who(c);
  const s = STATE[c.state] ?? { label: c.state, tone: "" };
  const sku = c.recommended_sku ? SKUS[c.recommended_sku as SkuId] : null;
  return (
    <>
      <div className="detail-head">
        <span className="av" style={{ background: color(c.id) }}>
          {initials(name)}
        </span>
        <div>
          <b>{name}</b>
          <span>
            {c.channel === "instagram" ? "Instagram" : "Website simulator"} · {c.reel_keyword ? `came from the ${c.reel_keyword} Reel` : "messaged directly"} · started{" "}
            {ago(c.created_at) === "just now" ? "just now" : `${ago(c.created_at)} ago`}
          </span>
        </div>
        <span style={{ flex: 1 }} />
        <span className={`badge dot ${s.tone}`}>{s.label}</span>
      </div>
      <div className="detail-body">
        <div className="transcript">
          {events.length === 0 && <p className="muted">No messages.</p>}
          {events.map((e, i) => {
            const out = e.direction === "out";
            const prev = events[i - 1];
            const showTag = !prev || prev.direction !== e.direction || prev.kind !== e.kind;
            const tag =
              e.kind === "comment" ? "Comment on Reel" : e.kind === "public_reply" ? "Public reply" : out ? "Masterji" : name;
            return (
              <div key={e.id} style={{ display: "contents" }}>
                {showTag && (
                  <span className={`tag-line${out ? " r" : ""}`}>
                    {tag} · {clock(e.created_at)}
                  </span>
                )}
                <div className={`bub ${out ? "out" : "in"}`} style={e.kind !== "dm" ? { fontStyle: "italic" } : undefined}>
                  <Linkify text={e.text} />
                </div>
              </div>
            );
          })}
          {c.state === "handoff" && <span className="sys">The bot has stepped back. Reply to this person from the Instagram app.</span>}
          {c.state === "stopped" && <span className="sys">This person opted out. The bot will not message them again unless they write “start”.</span>}
        </div>
        <aside className="side">
          <div>
            <h4>What the bot learned</h4>
            <div className="facts">
              <Fact label="Pain" value={c.pain ? PAIN[c.pain] : null} />
              <Fact label="History" value={c.severity ? SEV[c.severity] : null} />
              <Fact label="Shoes" value={c.shoe ? SHOE[c.shoe] : null} />
              <Fact label="UK size" value={c.uk_size ? `UK ${c.uk_size}` : null} />
            </div>
          </div>
          {sku && (
            <div>
              <h4>Recommended</h4>
              <MatchCard rec={{ name: sku.name, image: sku.image, price: sku.price, url: sku.url, sizeBand: sizeBandFor(sku, c.uk_size) }} />
            </div>
          )}
          <div>
            <h4>Why</h4>
            {trace.length ? (
              <ol className="timeline">
                {trace.map((t, i) => (
                  <li key={i} className={/^(Detected intent|Rule fired|SKU|Size band|Handoff|Opt-out)/.test(t) ? "key" : ""}>
                    {t}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>
                No reasoning recorded.
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="fact">
      <span>{label}</span>
      <b className={value ? "" : "none"}>{value ?? "–"}</b>
    </div>
  );
}

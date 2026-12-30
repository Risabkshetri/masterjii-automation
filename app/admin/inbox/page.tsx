import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ago, clock, dayLabel, PAIN, SEV, SHOE, stateOf, who } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { Avatar, Badge, Empty, Topbar } from "@/components/admin/ui";
import { conversationEvents, conversationTrace, inbox, stats, type InboxRow } from "@/lib/db";
import { SKUS, sizeBandFor, type SkuId } from "@/lib/skus";

export const metadata = { title: "Inbox" };

type Search = { c?: string; channel?: string; state?: string; q?: string };

export default function InboxPage(props: PageProps<"/admin/inbox">) {
  return (
    <>
      <Topbar crumbs={[{ label: "Console", href: "/admin" }, { label: "Inbox" }]}>
        <AutoRefresh />
      </Topbar>
      <Suspense fallback={<div className="c-inbox" />}>
        <Inbox search={props.searchParams as Promise<Search>} />
      </Suspense>
    </>
  );
}

function href(base: Search, patch: Search) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) q.set(k, v);
  const s = q.toString();
  return `/admin/inbox${s ? `?${s}` : ""}`;
}

async function Inbox({ search }: { search: Promise<Search> }) {
  await connection();
  const sp = await search;
  const filter: Search = { channel: sp.channel, state: sp.state, q: sp.q };
  const st = stats();
  const q = sp.q?.trim().toLowerCase();
  const rows = inbox({ channel: sp.channel, state: sp.state }).filter(
    (r) => !q || [who(r), r.username, r.last_text, r.reel_keyword].some((v) => v?.toLowerCase().includes(q)),
  );
  const selected = rows.find((r) => r.id === sp.c) ?? rows[0];

  const states: [string, string | undefined, number | null][] = [
    ["All", undefined, st.conversations],
    ["Open", "open", st.open],
    ["Matched", "done", st.matched],
    ["Team", "handoff", st.handoff],
  ];

  return (
    <div className="c-inbox">
      <div className="c-pane">
        <div className="c-pane-head">
          <h2>
            Conversations <small>{rows.length}</small>
          </h2>
          <form action="/admin/inbox" className="c-search">
            {sp.channel && <input type="hidden" name="channel" value={sp.channel} />}
            {sp.state && <input type="hidden" name="state" value={sp.state} />}
            <input className="c-input" name="q" defaultValue={sp.q} placeholder="Search name, message or keyword" />
          </form>
          <div className="c-pane-filters">
            <div className="c-seg">
              {states.map(([l, v, n]) => (
                <Link key={l} className={sp.state === v ? "on" : ""} href={href(filter, { state: v, c: undefined })}>
                  {l} <span className="n">{n}</span>
                </Link>
              ))}
            </div>
            <div className="c-seg">
              {(
                [
                  ["All", undefined, null],
                  ["Instagram", "instagram", "instagram"],
                  ["Web", "simulator", "globe"],
                ] as const
              ).map(([l, v, ic]) => (
                <Link key={l} className={sp.channel === v ? "on" : ""} href={href(filter, { channel: v, c: undefined })} title={l}>
                  {ic ? <Icon name={ic} size={13} /> : l}
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="c-pane-scroll">
          {rows.length === 0 && (
            <Empty icon="inbox" title="No conversations">
              {q ? "Nothing matches that search." : "Comments and DMs the bot handles appear here in real time."}
            </Empty>
          )}
          {rows.map((r) => {
            const name = who(r);
            const s = stateOf(r.state);
            return (
              <Link key={r.id} href={href(filter, { c: r.id })} className={`c-conv${selected?.id === r.id ? " on" : ""}`}>
                <Avatar id={r.id} label={name} size={36} />
                <span style={{ minWidth: 0 }}>
                  <span className="c-conv-who">
                    <span>{name}</span>
                    <Icon name={r.channel === "instagram" ? "instagram" : "globe"} size={13} />
                  </span>
                  <span className="c-conv-snip" style={{ display: "block" }}>
                    {r.last_direction === "out" ? "Masterji: " : ""}
                    {r.last_text?.replace(/\s+/g, " ") ?? "–"}
                  </span>
                  <span className="c-conv-tags">
                    <Badge tone={s.tone} dot>
                      {s.label}
                    </Badge>
                    {r.reel_keyword && <span className="c-kw">{r.reel_keyword}</span>}
                  </span>
                </span>
                <span className="c-conv-meta">{ago(r.updated_at).replace(" ago", "")}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {selected ? (
        <Thread c={selected} />
      ) : (
        <div className="c-pane">
          <Empty icon="message" title="Select a conversation" />
        </div>
      )}
    </div>
  );
}

function Thread({ c }: { c: InboxRow }) {
  const events = conversationEvents(c.id);
  const trace = conversationTrace(c.id);
  const name = who(c);
  const s = stateOf(c.state);
  const sku = c.recommended_sku ? SKUS[c.recommended_sku as SkuId] : null;

  return (
    <>
      <div className="c-pane">
        <div className="c-thread-head">
          <Avatar id={c.id} label={name} size={36} />
          <div style={{ minWidth: 0 }}>
            <b>{name}</b>
            <small>
              <Icon name={c.channel === "instagram" ? "instagram" : "globe"} size={12} />
              {c.channel === "instagram" ? "Instagram" : "Website simulator"} ·{" "}
              {c.reel_keyword ? `from the ${c.reel_keyword} Reel` : "messaged directly"} · {c.messages} messages
            </small>
          </div>
          <span style={{ marginLeft: "auto" }}>
            <Badge tone={s.tone} dot>
              {s.label}
            </Badge>
          </span>
        </div>
        <div className="c-thread">
          {events.length === 0 && <Empty icon="message" title="No messages" />}
          {events.map((e, i) => {
            const out = e.direction === "out";
            const prev = events[i - 1];
            const day = dayLabel(e.created_at);
            const newDay = !prev || dayLabel(prev.created_at) !== day;
            const showMeta = newDay || !prev || prev.direction !== e.direction || prev.kind !== e.kind;
            const tag = e.kind === "comment" ? "Comment on Reel" : e.kind === "public_reply" ? "Public reply" : out ? "Masterji" : name;
            return (
              <div key={e.id} style={{ display: "contents" }}>
                {newDay && <span className="c-day">{day}</span>}
                {showMeta && (
                  <span className={`c-msg-meta${out ? " out" : ""}`}>
                    {e.kind !== "dm" && <Icon name="message" size={11} />}
                    {tag} · {clock(e.created_at)}
                  </span>
                )}
                <div className={`c-msg ${out ? "out" : "in"}${e.kind !== "dm" ? " public" : ""}`}>
                  <Linkify text={e.text} />
                </div>
              </div>
            );
          })}
          {c.state === "handoff" && (
            <span className="c-sys">
              <Icon name="hand" size={14} /> The bot has stepped back. Reply to this person from the Instagram app.
            </span>
          )}
          {c.state === "stopped" && (
            <span className="c-sys bad">
              <Icon name="ban" size={14} /> Opted out. The bot will not message them again unless they write &ldquo;start&rdquo;.
            </span>
          )}
        </div>
      </div>

      <div className="c-pane c-details-pane">
        <div className="c-pane-scroll c-details">
          <section>
            <h3>Customer profile</h3>
            <dl className="c-dl">
              <Fact label="Pain" value={c.pain ? PAIN[c.pain] : null} />
              <Fact label="History" value={c.severity ? SEV[c.severity] : null} />
              <Fact label="Shoes" value={c.shoe ? SHOE[c.shoe] : null} />
              <Fact label="UK size" value={c.uk_size ? `UK ${c.uk_size}` : null} />
              <Fact label="Source" value={c.reel_keyword ? `${c.reel_keyword} Reel` : "Direct DM"} />
              <Fact label="First seen" value={ago(c.created_at)} />
            </dl>
          </section>
          <section>
            <h3>Recommendation</h3>
            {sku ? (
              <a className="c-product" href={sku.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sku.image} alt="" />
                <span>
                  <b>{sku.name}</b>
                  <span>
                    {sizeBandFor(sku, c.uk_size) ?? "Size chart"} · ₹{sku.price.toLocaleString("en-IN")}
                  </span>
                </span>
              </a>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>
                Not matched yet.
              </p>
            )}
          </section>
          <section>
            <h3>Decision trace</h3>
            {trace.length ? (
              <ol className="c-trace">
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
          </section>
        </div>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className={value ? "" : "none"}>{value ?? "—"}</dd>
    </>
  );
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

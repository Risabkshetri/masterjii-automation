import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ago, pct, stateOf, usd, who } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { Avatar, Card, Empty, PageHead, Stat, Topbar } from "@/components/admin/ui";
import { dailyActivity, inbox, listDrafts, listReels, recentActivity, stats } from "@/lib/db";
import { SKUS, type SkuId } from "@/lib/skus";

export const metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <>
      <Topbar crumbs={[{ label: "Console", href: "/admin" }, { label: "Overview" }]}>
        <AutoRefresh every={8000} />
        <Link className="c-btn sm" href="/admin/inbox">
          <Icon name="inbox" size={14} /> Open inbox
        </Link>
        <Link className="c-btn sm primary" href="/admin/studio?new=1">
          <Icon name="plus" size={14} /> New Reel
        </Link>
      </Topbar>
      <main className="c-page">
        <Suspense fallback={<PageHead title="Overview" desc="Loading…" />}>
          <Overview />
        </Suspense>
      </main>
    </>
  );
}

async function Overview() {
  await connection();
  const st = stats();
  const days = dailyActivity(14);
  const feed = recentActivity(10);
  const handoffs = inbox({ state: "handoff" }, 5);
  const reels = listReels() as { cost_usd: number | null }[];
  const drafts = listDrafts();
  const spend = reels.reduce((n, r) => n + (r.cost_usd ?? 0), 0);
  const maxSku = Math.max(1, ...st.bySku.map((s) => s.n));
  const live = drafts.filter((d) => d.status === "published").length;

  return (
    <>
      <PageHead title="Overview" desc="How Masterji's Reels turn comments into conversations, and conversations into insole matches." />

      <div className="c-stats">
        <Stat label="Conversations" icon="message" value={st.conversations} sub={`${st.instagram} from Instagram`} />
        <Stat label="Matched to insole" icon="target" tone="ok" value={st.matched} sub={`${pct(st.matched, st.conversations)}% match rate`} />
        <Stat label="In progress" icon="activity" value={st.open} sub="mid-quiz right now" />
        <Stat label="Needs the team" icon="hand" tone={st.handoff ? "warn" : undefined} value={st.handoff} sub="asked for a person" />
        <Stat label="Comments ignored" icon="ban" value={st.commentsIgnored} sub={`of ${st.commentsIn} comments`} />
        <Stat label="Production spend" icon="dollar" value={usd(spend)} sub={`${reels.length} rendered · ${live} posted from Studio`} />
      </div>

      <div className="c-grid main-side">
        <Card title="Conversations, last 14 days" icon="activity">
          <Chart days={days} />
        </Card>
        <Card
          title="Needs attention"
          icon="hand"
          flush
          action={
            <Link className="c-link" href="/admin/inbox?state=handoff">
              View all <Icon name="chevronRight" size={13} />
            </Link>
          }
        >
          {handoffs.length === 0 ? (
            <Empty icon="checkCircle" title="All clear">
              Nobody is waiting for the team. When someone types &ldquo;team&rdquo;, they show up here.
            </Empty>
          ) : (
            <div className="c-feed">
              {handoffs.map((h) => (
                <Link key={h.id} href={`/admin/inbox?c=${encodeURIComponent(h.id)}`} className="c-feed-item">
                  <Avatar id={h.id} label={who(h)} size={28} />
                  <span className="c-feed-text">
                    <b>{who(h)}</b>
                    <p>{h.last_text?.replace(/\s+/g, " ") ?? "–"}</p>
                  </span>
                  <span className="c-feed-time">{ago(h.updated_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="c-grid cols-3">
        <Card title="Funnel by DM flow" icon="target">
          {st.byReel.length === 0 ? (
            <Empty icon="target" title="No conversations yet" />
          ) : (
            <div className="c-bars">
              {st.byReel.map((r) => (
                <div key={r.keyword} className="c-bar-row">
                  <div className="c-bar-lbl">
                    <span>{r.keyword === "DM" ? "Direct message" : <><span className="c-kw">{r.keyword}</span> comments</>}</span>
                    <span>
                      {r.matched}/{r.started} · {pct(r.matched, r.started)}%
                    </span>
                  </div>
                  <div className="c-bar-track">
                    <div className="c-bar-fill brand" style={{ width: `${pct(r.matched, r.started)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title="Insoles recommended" icon="checkCircle">
          {st.bySku.length === 0 ? (
            <Empty icon="checkCircle" title="No matches yet" />
          ) : (
            <div className="c-bars">
              {st.bySku.map((s) => (
                <div key={s.sku} className="c-bar-row">
                  <div className="c-bar-lbl">
                    <span>{SKUS[s.sku as SkuId]?.name.replace(/^Frido /, "") ?? s.sku}</span>
                    <span>{s.n}</span>
                  </div>
                  <div className="c-bar-track">
                    <div className="c-bar-fill" style={{ width: `${(s.n / maxSku) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card
          title="Recent activity"
          icon="clock"
          flush
          action={
            <Link className="c-link" href="/admin/inbox">
              Inbox <Icon name="chevronRight" size={13} />
            </Link>
          }
        >
          {feed.length === 0 ? (
            <Empty icon="message" title="No messages yet" />
          ) : (
            <div className="c-feed">
              {feed.map((e) => {
                const out = e.direction === "out";
                const name = e.conversation_id ? who({ id: e.conversation_id, channel: e.channel, username: e.username, name: e.name }) : "Unknown";
                const verb = e.kind === "comment" ? "commented on a Reel" : e.kind === "public_reply" ? "replied publicly" : out ? "replied in DM" : "sent a DM";
                return (
                  <Link key={e.id} href={e.conversation_id ? `/admin/inbox?c=${encodeURIComponent(e.conversation_id)}` : "/admin/inbox"} className="c-feed-item">
                    <span className={`c-feed-ico${out ? " out" : ""}`}>
                      <Icon name={out ? "bot" : e.kind === "comment" ? "message" : "users"} size={14} />
                    </span>
                    <span className="c-feed-text">
                      <b>{out ? "Masterji" : name}</b> {verb}
                      {e.state && !out && <> · <span className="muted">{stateOf(e.state).label}</span></>}
                      <p>{e.text.replace(/\s+/g, " ")}</p>
                    </span>
                    <span className="c-feed-time">{ago(e.created_at)}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {st.handoff > 0 && (
        <div className="c-alert warn">
          <Icon name="alert" />
          <span>
            {st.handoff} {st.handoff === 1 ? "person is" : "people are"} waiting for a human reply. The bot has stepped back in those chats.{" "}
            <Link href="/admin/inbox?state=handoff" style={{ fontWeight: 600, textDecoration: "underline" }}>
              Open the queue
            </Link>
          </span>
        </div>
      )}
      <p className="muted" style={{ fontSize: 12.5 }}>Times are India Standard Time. Totals include website simulator chats.</p>
    </>
  );
}

/** Stacked bars: started (light) with matched (dark) inside. Plain SVG, no chart library. */
function Chart({ days }: { days: { day: string; started: number; matched: number }[] }) {
  const W = 700;
  const H = 200;
  const pad = { l: 28, r: 4, t: 8, b: 24 };
  const max = Math.max(4, ...days.map((d) => d.started));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const bw = (iw / days.length) * 0.56;
  const x = (i: number) => pad.l + (iw / days.length) * (i + 0.5);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const total = days.reduce((n, d) => n + d.started, 0);

  return (
    <div className="c-chart">
      <div className="c-chart-legend">
        <span>
          <i style={{ background: "#e4e4e7" }} /> Started
        </span>
        <span>
          <i style={{ background: "#18181b" }} /> Matched to insole
        </span>
        <span style={{ marginLeft: "auto" }}>{total} in 14 days</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Conversations per day">
        <g className="grid">
          {[0, 1, 2, 3, 4].map((k) => (
            <line key={k} x1={pad.l} x2={W - pad.r} y1={y(k * step)} y2={y(k * step)} />
          ))}
        </g>
        <g className="axis">
          {[0, 2, 4].map((k) => (
            <text key={k} x={pad.l - 8} y={y(k * step) + 4} textAnchor="end">
              {k * step}
            </text>
          ))}
          {days.map((d, i) =>
            i % 2 === days.length % 2 ? null : (
              <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle">
                {new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </text>
            ),
          )}
        </g>
        {days.map((d, i) => (
          <g key={d.day}>
            <title>{`${d.day}: ${d.started} started, ${d.matched} matched`}</title>
            <rect x={x(i) - bw / 2} y={y(d.started)} width={bw} height={Math.max(0, y(0) - y(d.started))} rx={3} fill="#e4e4e7" />
            <rect x={x(i) - bw / 2} y={y(d.matched)} width={bw} height={Math.max(0, y(0) - y(d.matched))} rx={3} fill="#18181b" />
          </g>
        ))}
      </svg>
    </div>
  );
}

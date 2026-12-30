import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { pct, usd } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { Badge, Card, Empty, PageHead, Stat, Topbar, type Tone } from "@/components/admin/ui";
import { listDrafts, listReels, stats } from "@/lib/db";
import { parseMediaMap } from "@/lib/instagram/mediaMap";
import { loadScripts } from "@/lib/media/pipeline";

export const metadata = { title: "Reels" };

export default function ReelsPage() {
  return (
    <>
      <Topbar crumbs={[{ label: "Console", href: "/admin" }, { label: "Reels" }]}>
        <Link className="c-btn sm primary" href="/admin/studio?new=1">
          <Icon name="plus" size={14} /> New Reel
        </Link>
      </Topbar>
      <main className="c-page">
        <Suspense fallback={<PageHead title="Reels" desc="Loading…" />}>
          <Library />
        </Suspense>
      </main>
    </>
  );
}

type ProdRow = { id: string; duration_s: number | null; avatar_model: string | null; tts_speaker: string | null; cost_usd: number | null; created_at: string | null };

async function Library() {
  await connection();
  const root = process.cwd();
  const scripts = await loadScripts(root);
  const drafts = new Map(listDrafts().map((d) => [d.id, d]));
  const prod = new Map((listReels() as ProdRow[]).map((r) => [r.id, r]));
  const posted = new Map<string, number>();
  for (const kw of parseMediaMap().values()) posted.set(kw, (posted.get(kw) ?? 0) + 1);
  const funnel = new Map(stats().byReel.map((r) => [r.keyword, r]));

  // Studio drafts not yet approved are not in scripts.json; list them too so the library is complete.
  const ids = [...new Set([...scripts.map((s) => s.id), ...drafts.keys()])];
  const rows = ids.map((id) => {
    const script = scripts.find((s) => s.id === id) ?? (drafts.get(id) ? JSON.parse(drafts.get(id)!.script) : null);
    const d = drafts.get(id);
    const p = prod.get(id);
    const hasVideo = fs.existsSync(path.join(root, "public", "reels", `${id}.mp4`));
    const hasPoster = fs.existsSync(path.join(root, "public", "reels", `${id}.jpg`));
    let status: { label: string; tone: Tone };
    if (d?.status === "published") status = { label: "Live", tone: "ok" };
    else if (d?.status === "draft") status = { label: "Script draft", tone: "neutral" };
    else if (d?.video_kind === "final" || (!d && p?.avatar_model && !p.avatar_model.includes("still"))) status = { label: "Rendered", tone: "brand" };
    else if (hasVideo) status = { label: "Preview only", tone: "info" };
    else status = { label: "Not rendered", tone: "neutral" };
    return { id, script, d, p, hasVideo, hasPoster, status, source: d && d.origin !== "import" ? "Studio" : "Hand-written" };
  });

  const spend = rows.reduce((n, r) => n + (r.p?.cost_usd ?? 0), 0);
  const seconds = rows.reduce((n, r) => n + (r.p?.duration_s ?? 0), 0);

  return (
    <>
      <PageHead title="Reels" desc="Every Reel script, its render and its Instagram post, with the DM flow it feeds." />

      <div className="c-stats" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <Stat label="Reels" icon="film" value={rows.length} sub={`${rows.filter((r) => r.source === "Studio").length} from Studio`} />
        <Stat label="Posts mapped to DM flows" icon="instagram" value={[...posted.values()].reduce((a, b) => a + b, 0)} sub="in IG_MEDIA_MAP" />
        <Stat label="Rendered footage" icon="clock" value={`${Math.round(seconds)} s`} sub="across all renders" />
        <Stat label="Avatar spend" icon="dollar" value={usd(spend)} sub="current clips, fal.ai" />
      </div>

      <Card title="Library" icon="film" flush>
        {rows.length === 0 ? (
          <Empty icon="film" title="No Reels yet">
            Create one in the Studio.
          </Empty>
        ) : (
          <div className="c-table-wrap">
          <table className="c-table">
            <thead>
              <tr>
                <th>Reel</th>
                <th>DM flow</th>
                <th>Status</th>
                <th className="opt">Source</th>
                <th className="num">Length</th>
                <th className="opt">Avatar</th>
                <th className="num">Cost</th>
                <th className="num">Conversion</th>
                <th className="actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const f = r.script ? funnel.get(r.script.keyword) : undefined;
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="c-table-title">
                        {r.hasPoster ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`/reels/${r.id}.jpg`} alt="" />
                        ) : (
                          <span className="c-thumb">
                            <Icon name="film" size={14} />
                          </span>
                        )}
                        <span style={{ minWidth: 0 }}>
                          <b>{r.script?.title ?? r.id}</b>
                          <small className="mono">{r.id}</small>
                        </span>
                      </div>
                    </td>
                    <td>{r.script && <span className="c-kw">{r.script.keyword}</span>}</td>
                    <td>
                      <Badge tone={r.status.tone} dot>
                        {r.status.label}
                      </Badge>
                    </td>
                    <td className="muted opt" style={{ whiteSpace: "nowrap" }}>{r.source}</td>
                    <td className="num">{r.p?.duration_s ? `${r.p.duration_s.toFixed(1)} s` : "—"}</td>
                    <td className="muted opt">{r.p?.avatar_model?.split("/").slice(-2).join("/") ?? "—"}</td>
                    <td className="num">{r.p?.cost_usd != null ? usd(r.p.cost_usd) : "—"}</td>
                    <td className="num">{f ? `${pct(f.matched, f.started)}% · ${f.started}` : "—"}</td>
                    <td className="actions">
                      {r.d?.permalink && (
                        <a className="c-btn sm ghost" href={r.d.permalink} target="_blank" rel="noreferrer" title="Open on Instagram">
                          <Icon name="instagram" size={14} />
                        </a>
                      )}
                      {r.hasVideo && (
                        <a className="c-btn sm ghost" href={`/reels/${r.id}.mp4`} target="_blank" rel="noreferrer" title="Play video">
                          <Icon name="play" size={14} />
                        </a>
                      )}
                      <Link className="c-btn sm" href={`/admin/studio?open=${encodeURIComponent(r.id)}`} title="Open in Studio to edit, render or post">
                        <Icon name="sparkles" size={13} /> Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </Card>
      <p className="muted" style={{ fontSize: 12.5 }}>
        Flow conversion is per DM keyword (matched / started), shared by every Reel that uses it.
      </p>
    </>
  );
}

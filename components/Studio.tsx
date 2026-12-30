"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ReelScript } from "@/lib/media/types";
import type { DraftView } from "@/lib/studio/service";
import { Icon } from "./admin/Icon";
import { Badge, Empty, Topbar, type Tone } from "./admin/ui";

type Flow = { id: string; topic: string };
type Props = { keywords: Flow[]; maxTts: number };

const SECTIONS: Record<string, { title: string; hint: string }> = {
  hook: { title: "Hook", hint: "Stops the scroll in the first 3 seconds" },
  craft_insight: { title: "Why it happens", hint: "Masterji's shop-floor insight" },
  practical_fix: { title: "The fix", hint: "A simple action plus the right insole" },
  cta: { title: "Call to action", hint: "Must name the keyword to start the DM flow" },
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

function stage(d: DraftView): { label: string; tone: Tone } {
  if (d.job_state === "running") return { label: d.job === "publish" ? "Posting" : "Rendering", tone: "info" };
  if (d.status === "published") return { label: "Live", tone: "ok" };
  if (d.status === "draft") return { label: "Draft", tone: "neutral" };
  if (d.video_kind === "final") return { label: "Ready to post", tone: "brand" };
  if (d.video_kind === "preview") return { label: "Preview ready", tone: "info" };
  return { label: "Approved", tone: "info" };
}

const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  return s < 3600 ? `${Math.max(1, Math.floor(s / 60))}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
};

export function Studio({ keywords, maxTts }: Props) {
  const params = useSearchParams();
  const [drafts, setDrafts] = useState<DraftView[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [composing, setComposing] = useState(params.get("new") === "1");
  const [filter, setFilter] = useState<"all" | "draft" | "approved" | "published">("all");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { drafts } = await api<{ drafts: DraftView[] }>("/api/studio");
    setDrafts(drafts);
  }, []);

  // ?open=<reel id> (from the Reels library) opens that reel, importing a hand-written one on first open.
  const openId = params.get("open");
  useEffect(() => {
    (async () => {
      let { drafts } = await api<{ drafts: DraftView[] }>("/api/studio");
      if (openId && !drafts.some((d) => d.id === openId)) {
        const { draft } = await api<{ draft: DraftView }>("/api/studio", { method: "POST", body: JSON.stringify({ importId: openId }) });
        drafts = [draft, ...drafts];
      }
      setDrafts(drafts);
      setSelected((s) => (openId && drafts.some((d) => d.id === openId) ? openId : (s ?? drafts[0]?.id ?? null)));
      if (openId) setComposing(false);
      else if (!drafts.length) setComposing(true);
    })().catch((e) => setError(e.message));
  }, [openId]);

  // Poll while a render or post runs in its background process.
  const running = drafts?.some((d) => d.job_state === "running") ?? false;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => refresh().catch(() => {}), 2000);
    return () => clearInterval(t);
  }, [running, refresh]);

  const current = composing ? null : (drafts?.find((d) => d.id === selected) ?? null);
  const replace = (d: DraftView) => setDrafts((all) => (all ?? []).map((x) => (x.id === d.id ? d : x)));
  const shown = (drafts ?? []).filter((d) => filter === "all" || d.status === filter);
  const count = (s: string) => (drafts ?? []).filter((d) => s === "all" || d.status === s).length;

  return (
    <>
      <Topbar
        crumbs={[
          { label: "Console", href: "/admin" },
          { label: "Studio", href: "/admin/studio" },
          ...(composing ? [{ label: "New Reel" }] : current ? [{ label: current.id.replace("reel_", "Reel ") }] : []),
        ]}
      >
        <button className="c-btn sm primary" onClick={() => setComposing(true)} disabled={composing}>
          <Icon name="plus" size={14} /> New Reel
        </button>
      </Topbar>

      <div className="c-studio" style={composing || !current ? { gridTemplateColumns: "300px minmax(0, 1fr)" } : undefined}>
        <div className="c-pane">
          <div className="c-pane-head">
            <h2>
              Reels <small>{drafts?.length ?? ""}</small>
            </h2>
            <div className="c-seg">
              {(
                [
                  ["all", "All"],
                  ["draft", "Drafts"],
                  ["approved", "Approved"],
                  ["published", "Live"],
                ] as const
              ).map(([v, l]) => (
                <button key={v} className={filter === v ? "on" : ""} onClick={() => setFilter(v)}>
                  {l} <span className="n">{count(v)}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="c-pane-scroll">
            {drafts && shown.length === 0 && <Empty icon="film" title="Nothing here" />}
            {shown.map((d) => {
              const s = stage(d);
              return (
                <button
                  key={d.id}
                  className={`c-draft${d.id === selected && !composing ? " on" : ""}`}
                  onClick={() => {
                    setSelected(d.id);
                    setComposing(false);
                  }}
                >
                  <b>{d.script.title || "Untitled"}</b>
                  <span className="c-draft-meta">
                    <span className="c-kw">{d.script.keyword}</span>
                    <Badge tone={s.tone} dot>
                      {d.job_state === "running" && <span className="c-spin" style={{ width: 9, height: 9, borderWidth: 1.5 }} />}
                      {s.label}
                    </Badge>
                    <span className="sp">
                      {d.id.replace("reel_", "#")} · {ago(d.updated_at)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {error && !current && !composing ? (
          <div className="c-editor">
            <div className="c-editor-inner">
              <div className="c-alert bad">
                <Icon name="alert" /> {error}
              </div>
            </div>
          </div>
        ) : composing ? (
          <Compose
            keywords={keywords}
            canCancel={!!drafts?.length}
            onCancel={() => setComposing(false)}
            onCreated={(d) => {
              setDrafts((all) => [d, ...(all ?? [])]);
              setSelected(d.id);
              setComposing(false);
            }}
          />
        ) : current ? (
          <DraftWorkspace
            key={current.id + current.updated_at}
            draft={current}
            keywords={keywords}
            maxTts={maxTts}
            onChange={replace}
            onDeleted={(id) => {
              setDrafts((all) => (all ?? []).filter((x) => x.id !== id));
              setSelected(null);
            }}
          />
        ) : (
          <div className="c-editor">
            <Empty icon="sparkles" title={drafts ? "Select a Reel" : "Loading…"} />
          </div>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Compose

function Compose({ keywords, canCancel, onCancel, onCreated }: { keywords: Flow[]; canCancel: boolean; onCancel: () => void; onCreated: (d: DraftView) => void }) {
  const [context, setContext] = useState("");
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { draft } = await api<{ draft: DraftView }>("/api/studio", { method: "POST", body: JSON.stringify({ context, keyword }) });
      onCreated(draft);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="c-editor">
      <form className="c-compose" onSubmit={submit}>
        <div>
          <h1>New Reel</h1>
        </div>
        <p>Describe the Reel. Masterji drafts a Hinglish script you can edit, rewrite and approve before anything is rendered.</p>

        <label className="c-field">
          <span>
            Brief <em>{context.length}/4000</em>
          </span>
          <textarea
            rows={7}
            value={context}
            maxLength={4000}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Who is it for, what pain, what should they learn? e.g. Delivery riders and shop staff on their feet 10 hours a day. Show why worn-out shoes make feet burn by evening, and that a cushioned insole in their everyday shoe helps."
          />
          <small>Include facts you want used. The writer avoids medical claims and prices on its own.</small>
        </label>

        <div className="c-field">
          <span>DM flow</span>
          <div className="c-flowcards" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
            <button type="button" className={`c-flowcard${keyword === "" ? " on" : ""}`} onClick={() => setKeyword("")}>
              <b style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Icon name="wand" size={14} /> Auto
              </b>
              <small>Masterji picks the flow that fits the brief</small>
            </button>
            {keywords.map((k) => (
              <button type="button" key={k.id} className={`c-flowcard${keyword === k.id ? " on" : ""}`} onClick={() => setKeyword(k.id)}>
                <span className="c-kw" style={{ alignSelf: "flex-start" }}>
                  {k.id}
                </span>
                <small>{k.topic}</small>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="c-alert bad">
            <Icon name="alert" /> {error}
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button className="c-btn primary" disabled={busy || context.trim().length < 10}>
            {busy ? <span className="c-spin" /> : <Icon name="sparkles" size={15} />}
            {busy ? "Writing script… about 40 seconds" : "Write script"}
          </button>
          {canCancel && (
            <button type="button" className="c-btn ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
          )}
        </div>

        <div className="c-howto">
          {[
            ["1. Script", "AI draft from your brief"],
            ["2. Review", "Edit, rewrite, approve"],
            ["3. Render", "Free preview, then final"],
            ["4. Post", "Comments start the DM flow"],
          ].map(([t, d]) => (
            <div key={t}>
              <b>{t}</b>
              {d}
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- Draft workspace (editor + production rail)

type WsProps = { draft: DraftView; keywords: Flow[]; maxTts: number; onChange: (d: DraftView) => void; onDeleted: (id: string) => void };

function DraftWorkspace({ draft, keywords, maxTts, onChange, onDeleted }: WsProps) {
  const [script, setScript] = useState<ReelScript>(draft.script);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dirty = JSON.stringify(script) !== JSON.stringify(draft.script);
  const running = draft.job_state === "running";
  const locked = draft.status === "published" || running;
  const s = stage(draft);
  const total = script.segments.reduce((n, g) => n + g.tts.length, 0);

  async function act(name: string, run: () => Promise<{ draft?: DraftView; deleted?: string }>) {
    setBusy(name);
    setError(null);
    try {
      const r = await run();
      if (r.deleted) onDeleted(r.deleted);
      else if (r.draft) onChange(r.draft);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const post = (body: object) => api<{ draft?: DraftView; deleted?: string }>(`/api/studio/${draft.id}`, { method: "POST", body: JSON.stringify(body) });
  const save = () => api<{ draft: DraftView }>(`/api/studio/${draft.id}`, { method: "PATCH", body: JSON.stringify({ script }) });
  const setSeg = (i: number, k: "text" | "tts", v: string) =>
    setScript((sc) => ({ ...sc, segments: sc.segments.map((g, j) => (j === i ? { ...g, [k]: v } : g)) }));

  return (
    <>
      <div className="c-editor">
        <div className="c-editor-inner">
          <div className="c-editor-head">
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
                <Badge tone={s.tone} dot>
                  {s.label}
                </Badge>
                <span className="muted" style={{ fontSize: 12.5 }}>
                  {draft.id} · ~{Math.round(total / 14)} s of voice · edited {ago(draft.updated_at)} ago
                </span>
              </div>
              <h1>{draft.script.title || "Untitled"}</h1>
            </div>
            {draft.status !== "published" && (
              <div className="c-head-actions">
                <button
                  className="c-btn sm danger"
                  disabled={!!busy || locked}
                  onClick={() =>
                    confirm(
                      draft.origin === "import"
                        ? `Close ${draft.id} in the Studio? Its script stays in content/scripts.json and you can open it again from Reels.`
                        : `Delete ${draft.id}? This cannot be undone.`,
                    ) && act("delete", () => post({ action: "delete" }))
                  }
                >
                  <Icon name="trash" size={14} /> {draft.origin === "import" ? "Close" : "Delete"}
                </button>
              </div>
            )}
          </div>

          {draft.origin === "import" ? (
            <div className="c-brief">
              <Icon name="file" size={14} />
              <span>
                <b style={{ color: "var(--c-text)" }}>Hand-written reel.</b> Its current video is loaded, so you can post it as is, or edit the script and
                render it again (the old video is backed up first). The public site&rsquo;s title for it lives in <code>lib/reels.ts</code>.
              </span>
            </div>
          ) : (
            <div className="c-brief">
              <Icon name="file" size={14} />
              <span>
                <b style={{ color: "var(--c-text)" }}>Brief.</b> {draft.context}
              </span>
            </div>
          )}

          {error && (
            <div className="c-alert bad">
              <Icon name="alert" /> {error}
            </div>
          )}

          <section className="c-section">
            <div className="c-section-head">
              <span className="n">
                <Icon name="file" size={12} />
              </span>
              <b>Details</b>
            </div>
            <div className="c-section-body">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 160px", gap: 12 }}>
                <label className="c-field">
                  <span>
                    Title <em>{script.title.length}/60</em>
                  </span>
                  <input value={script.title} disabled={locked} onChange={(e) => setScript({ ...script, title: e.target.value })} />
                </label>
                <label className="c-field">
                  <span>DM keyword</span>
                  <select value={script.keyword} disabled={locked} onChange={(e) => setScript({ ...script, keyword: e.target.value as ReelScript["keyword"] })}>
                    {keywords.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.id}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="c-field">
                <span>
                  On-screen hook, first 4 seconds <em className={script.frame1Hook.length > 70 ? "over" : ""}>{script.frame1Hook.length}/70</em>
                </span>
                <input value={script.frame1Hook} disabled={locked} onChange={(e) => setScript({ ...script, frame1Hook: e.target.value })} />
              </label>
            </div>
          </section>

          {script.segments.map((g, i) => {
            const meta = SECTIONS[g.label] ?? { title: g.label, hint: "" };
            return (
              <section key={g.label} className="c-section">
                <div className="c-section-head">
                  <span className="n">{i + 1}</span>
                  <b>{meta.title}</b>
                  <small>{meta.hint}</small>
                  <span className="sp">{g.broll && <Badge tone="info">B-roll · {g.broll}</Badge>}</span>
                </div>
                <div className="c-section-body two">
                  <label className="c-field">
                    <span>Caption · Hinglish</span>
                    <textarea rows={4} value={g.text} disabled={locked} onChange={(e) => setSeg(i, "text", e.target.value)} />
                  </label>
                  <label className="c-field">
                    <span>
                      Voice · what Masterji says <em className={g.tts.length > maxTts ? "over" : ""}>{g.tts.length}/{maxTts}</em>
                    </span>
                    <textarea rows={4} value={g.tts} disabled={locked} onChange={(e) => setSeg(i, "tts", e.target.value)} />
                  </label>
                </div>
              </section>
            );
          })}

          {!dirty && draft.issues.length > 0 && (
            <div className="c-alert warn">
              <Icon name="alert" />
              <div>
                <b>Fix before approving</b>
                <ul>
                  {draft.issues.map((x, i) => (
                    <li key={i}>{x.message}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {draft.status !== "published" && (
            <div className="c-actionbar">
              <div className="c-revise" style={{ flex: 1 }}>
                <input
                  className="c-input"
                  placeholder="Ask for changes: e.g. shorter fix, hook about office shoes"
                  value={notes}
                  disabled={locked || !!busy}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <button
                  className="c-btn"
                  disabled={!notes.trim() || !!busy || locked}
                  onClick={() =>
                    (!dirty || confirm("Your unsaved edits will be replaced by the rewrite. Continue?")) &&
                    act("revise", () => post({ action: "revise", notes }).then((r) => (setNotes(""), r)))
                  }
                >
                  {busy === "revise" ? <span className="c-spin" /> : <Icon name="wand" size={14} />} Rewrite
                </button>
              </div>
              <button className="c-btn" disabled={!dirty || !!busy || locked} onClick={() => act("save", save)}>
                <Icon name="save" size={14} /> {busy === "save" ? "Saving…" : "Save"}
              </button>
              {draft.status === "draft" && (
                <button
                  className="c-btn primary"
                  disabled={dirty || !!busy || draft.issues.length > 0}
                  title={dirty ? "Save your edits first" : draft.issues.length ? "Fix the issues listed above" : ""}
                  onClick={() => act("approve", () => post({ action: "approve" }))}
                >
                  <Icon name="check" size={14} /> Approve script
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <Rail draft={draft} busy={busy} locked={locked} act={act} post={post} />
    </>
  );
}

// ---------------------------------------------------------------- Production rail

type RailProps = {
  draft: DraftView;
  busy: string | null;
  locked: boolean;
  act: (name: string, run: () => Promise<{ draft?: DraftView; deleted?: string }>) => Promise<void>;
  post: (body: object) => Promise<{ draft?: DraftView; deleted?: string }>;
};

function Rail({ draft, busy, locked, act, post }: RailProps) {
  const est = draft.estimate;
  const running = draft.job_state === "running";
  const approved = draft.status !== "draft";
  const job = (j: string) => running && draft.job === j;

  type Step = { key: string; title: string; done: boolean; current: boolean; running?: boolean; body: React.ReactNode };
  const steps: Step[] = [
    {
      key: "script",
      title: "Script approved",
      done: approved,
      current: !approved,
      body: <p>{approved ? "Saved to the pipeline. Editing sends it back to draft." : "Review every section, then approve."}</p>,
    },
    {
      key: "preview",
      title: "Preview render",
      done: !!draft.video_kind,
      current: approved && !draft.video_kind,
      running: job("render_preview"),
      body: (
        <>
          <p>Voice, captions and B-roll on a still portrait. Measures the length. Free.</p>
          {draft.status === "approved" && (
            <button
              className="c-btn sm"
              disabled={!!busy || locked}
              onClick={() =>
                (draft.video_kind !== "final" ||
                  confirm("A preview replaces the current final video (it is backed up first), and you will need a final render again before posting. Continue?")) &&
                act("render_preview", () => post({ action: "render_preview" }))
              }
            >
              {job("render_preview") ? <span className="c-spin" /> : <Icon name="play" size={13} />}
              {draft.video_kind ? "Re-render preview" : "Render preview"}
            </button>
          )}
        </>
      ),
    },
    {
      key: "final",
      title: "Final render",
      done: draft.video_kind === "final",
      current: draft.video_kind === "preview",
      running: job("render_final"),
      body: (
        <>
          <p>Lip-synced avatar{est ? ` via ${est.chain.join(" → ")}` : ""}. Charged by fal.ai.</p>
          {est && (
            <div className="c-cost">
              <b>${est.usd.toFixed(2)}</b> estimated · max ${est.worstUsd.toFixed(2)} · {draft.video_seconds?.toFixed(0)} s
            </div>
          )}
          {draft.status === "approved" && (
            <button
              className="c-btn sm primary"
              disabled={!est || !!busy || locked}
              title={!est ? "Render the preview first" : ""}
              onClick={() =>
                est &&
                confirm(`Render the final video for ${draft.id}?\n\nfal.ai will charge about $${est.usd.toFixed(2)} (at most $${est.capUsd}).`) &&
                act("render_final", () => post({ action: "render_final" }))
              }
            >
              {job("render_final") ? <span className="c-spin" /> : <Icon name="dollar" size={13} />}
              {draft.video_kind === "final" ? "Re-render final" : "Render final"}
            </button>
          )}
        </>
      ),
    },
    {
      key: "post",
      title: "Post to Instagram",
      done: draft.status === "published",
      current: draft.video_kind === "final" && draft.status !== "published",
      running: job("publish"),
      body:
        draft.status === "published" ? (
          <>
            <p>Comments with {draft.script.keyword} now start the DM flow.</p>
            {draft.permalink && (
              <a className="c-btn sm" href={draft.permalink} target="_blank" rel="noreferrer">
                <Icon name="instagram" size={13} /> Open post <Icon name="external" size={12} />
              </a>
            )}
          </>
        ) : (
          <>
            <p>Public post with a &ldquo;Comment {draft.script.keyword}&rdquo; caption. Needs the tunnel running.</p>
            {draft.origin === "import" && (
              <p style={{ color: "var(--c-warn)" }}>If this reel is already on the account, posting makes a second post. Delete the old one on Instagram first.</p>
            )}
            {draft.status === "approved" && (
              <button
                className="c-btn sm brand"
                disabled={draft.video_kind !== "final" || !!busy || locked}
                onClick={() => confirm(`Post "${draft.script.title}" publicly on Instagram?`) && act("publish", () => post({ action: "publish" }))}
              >
                {job("publish") ? <span className="c-spin" /> : <Icon name="send" size={13} />} Post Reel
              </button>
            )}
          </>
        ),
    },
  ];

  return (
    <aside className="c-pane c-rail">
      <section>
        <h3>Preview</h3>
        <div className="c-player">
          {draft.video ? (
            <video src={draft.video} poster={draft.video.replace(".mp4", ".jpg")} preload="metadata" controls playsInline />
          ) : (
            <div className="c-player-empty">
              <Icon name="film" size={22} />
              {running ? "Rendering…" : approved ? "Render a preview to watch it here" : "Approve the script to render"}
            </div>
          )}
        </div>
        {draft.video_kind && (
          <div className="c-player-tag">
            <Badge tone={draft.video_kind === "final" ? "ok" : "warn"} dot>
              {draft.video_kind === "final" ? "Final · lip-synced" : "Preview · no lip-sync"}
            </Badge>
          </div>
        )}
      </section>

      <section>
        <h3>Production</h3>
        <ol className="c-pipeline">
          {steps.map((st, i) => (
            <li key={st.key} className={`c-step${st.done ? " done" : ""}${st.current ? " current" : ""}${st.running ? " running" : ""}`}>
              <span className="c-step-ico">{st.running ? <span className="c-spin" style={{ width: 10, height: 10 }} /> : st.done ? <Icon name="check" size={12} /> : i + 1}</span>
              <div className="c-step-body">
                <b>{st.title}</b>
                {st.body}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {draft.job_log && (
        <section>
          <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="terminal" size={13} /> Job log
            <span style={{ marginLeft: "auto", textTransform: "none", letterSpacing: 0 }}>
              <Badge tone={draft.job_state === "failed" ? "bad" : draft.job_state === "running" ? "info" : "ok"} dot>
                {draft.job?.replace("_", " ")} · {draft.job_state}
              </Badge>
            </span>
          </h3>
          <pre className="c-log">
            {draft.job_log
              .trim()
              .split("\n")
              .slice(-16)
              .map((l, i) => (
                <div key={i} className={l.startsWith("FAILED") ? "fail" : ""}>
                  {l.trim()}
                </div>
              ))}
          </pre>
        </section>
      )}
    </aside>
  );
}

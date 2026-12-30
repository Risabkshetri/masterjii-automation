// Small presentational pieces shared by the console pages. No hooks, so server and client pages can both use them.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export function Topbar({ crumbs, children }: { crumbs: { label: string; href?: string }[]; children?: ReactNode }) {
  return (
    <header className="c-top">
      <nav className="c-crumbs" aria-label="Breadcrumb">
        {crumbs.map((c, i) => (
          <span key={i} className="c-crumb">
            {i > 0 && <Icon name="chevronRight" size={14} />}
            {c.href ? <Link href={c.href}>{c.label}</Link> : <b>{c.label}</b>}
          </span>
        ))}
      </nav>
      <div className="c-top-actions">{children}</div>
    </header>
  );
}

export function PageHead({ title, desc, children }: { title: string; desc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="c-head">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children && <div className="c-head-actions">{children}</div>}
    </div>
  );
}

export function Card({ title, icon, action, children, flush, className = "" }: {
  title?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`c-card ${className}`}>
      {title && (
        <div className="c-card-head">
          {icon && <Icon name={icon} size={15} />}
          <h2>{title}</h2>
          {action && <div className="c-card-action">{action}</div>}
        </div>
      )}
      <div className={flush ? "" : "c-card-body"}>{children}</div>
    </section>
  );
}

export type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "brand";

export function Badge({ tone = "neutral", dot, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return <span className={`c-badge ${tone}${dot ? " dot" : ""}`}>{children}</span>;
}

export function Stat({ label, value, sub, icon, tone }: { label: string; value: ReactNode; sub?: ReactNode; icon: IconName; tone?: Tone }) {
  return (
    <div className={`c-stat${tone ? ` ${tone}` : ""}`}>
      <div className="c-stat-top">
        <span>{label}</span>
        <i>
          <Icon name={icon} size={15} />
        </i>
      </div>
      <b>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="c-empty">
      <i>
        <Icon name={icon} size={20} />
      </i>
      <b>{title}</b>
      {children && <p>{children}</p>}
    </div>
  );
}

const COLORS = ["#6e4b2f", "#3a6ea5", "#1f8a4c", "#b6611c", "#7a4fa3", "#2f7f80", "#a0714a"];

export function Avatar({ id, label, size = 32 }: { id: string; label: string; size?: number }) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const s = label.replace(/^@/, "").replace(/[^a-zA-Z ]/g, " ").trim();
  const parts = s.split(/\s+/).filter(Boolean);
  const ini = ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
  return (
    <span className="c-avatar" style={{ background: COLORS[h % COLORS.length], width: size, height: size, fontSize: size * 0.38 }}>
      {ini}
    </span>
  );
}

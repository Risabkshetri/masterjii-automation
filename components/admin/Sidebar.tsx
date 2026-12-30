"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";

export type SidebarData = {
  handoff: number;
  open: number;
  drafts: number;
  igMode: "live" | "simulator";
  tunnel: boolean;
};

type Item = { href: string; label: string; icon: IconName; count?: (d: SidebarData) => number; alert?: boolean };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Operate",
    items: [
      { href: "/admin", label: "Overview", icon: "dashboard" },
      { href: "/admin/inbox", label: "Inbox", icon: "inbox", count: (d) => d.handoff, alert: true },
    ],
  },
  {
    title: "Create",
    items: [
      { href: "/admin/studio", label: "Studio", icon: "sparkles", count: (d) => d.drafts },
      { href: "/admin/reels", label: "Reels", icon: "film" },
    ],
  },
  {
    title: "System",
    items: [{ href: "/admin/settings", label: "Integrations", icon: "plug" }],
  },
];

export function Sidebar({ data }: { data: SidebarData | null }) {
  const path = usePathname();
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));

  return (
    <aside className="c-side">
      <Link href="/admin" className="c-org">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/masterji-avatar.jpg" alt="" />
        <span>
          <b>Joota Masterji</b>
          <small>Frido · Creator console</small>
        </span>
      </Link>

      <nav className="c-nav">
        {GROUPS.map((g) => (
          <div key={g.title} className="c-nav-group">
            <span className="c-nav-title">{g.title}</span>
            {g.items.map((it) => {
              const n = data && it.count ? it.count(data) : 0;
              return (
                <Link key={it.href} href={it.href} className={`c-nav-item${active(it.href) ? " on" : ""}`}>
                  <Icon name={it.icon} />
                  <span>{it.label}</span>
                  {n > 0 && <span className={`c-nav-count${it.alert ? " alert" : ""}`}>{n}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="c-side-foot">
        <div className="c-env">
          <div className="c-env-row">
            <span className={`c-dot ${data?.igMode === "live" ? "ok" : "warn"}`} />
            <span>Instagram</span>
            <b>{data ? (data.igMode === "live" ? "Live" : "Simulator") : "…"}</b>
          </div>
          <div className="c-env-row">
            <span className={`c-dot ${data?.tunnel ? "ok" : "off"}`} />
            <span>Public URL</span>
            <b>{data ? (data.tunnel ? "Connected" : "Not set") : "…"}</b>
          </div>
        </div>
        <Link href="/" className="c-side-link">
          <Icon name="globe" size={14} /> View public site <Icon name="external" size={12} />
        </Link>
      </div>
    </aside>
  );
}

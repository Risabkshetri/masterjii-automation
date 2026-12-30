// Labels and formatting shared by the console pages.
import type { Tone } from "./ui";

export const PAIN: Record<string, string> = { arch: "Flat feet / arch", heel: "Heel", standing: "Full-sole fatigue" };
export const SHOE: Record<string, string> = { formal: "Office / formal", sneaker: "Sneakers / walking", running: "Running / gym" };
export const SEV: Record<string, string> = { mild: "First time / mild", strong: "Long-standing" };

export const STATE: Record<string, { label: string; tone: Tone }> = {
  awaiting_q1: { label: "Q1 · Where it hurts", tone: "info" },
  awaiting_severity: { label: "Q1b · How long", tone: "info" },
  awaiting_q2: { label: "Q2 · Shoes", tone: "info" },
  awaiting_size: { label: "Q2b · Size", tone: "info" },
  done: { label: "Matched", tone: "ok" },
  handoff: { label: "Needs team", tone: "warn" },
  stopped: { label: "Opted out", tone: "bad" },
};

export const stateOf = (s: string) => STATE[s] ?? { label: s, tone: "neutral" as Tone };

export function who(c: { id: string; channel: string | null; username: string | null; name: string | null }) {
  if (c.name) return c.name;
  if (c.username) return `@${c.username}`;
  if (c.channel === "simulator") return "Website visitor";
  return `Instagram user ·${c.id.slice(-4)}`;
}

export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const IST = { timeZone: "Asia/Kolkata" } as const;
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { ...IST, hour: "2-digit", minute: "2-digit" });
export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { ...IST, day: "numeric", month: "short", year: "numeric" });
export const usd = (n: number) => `$${n.toFixed(2)}`;
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

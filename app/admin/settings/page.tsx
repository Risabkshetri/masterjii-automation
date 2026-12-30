import { connection } from "next/server";
import { Suspense } from "react";
import { Icon, type IconName } from "@/components/admin/Icon";
import { Badge, Card, PageHead, Topbar, type Tone } from "@/components/admin/ui";
import { igMode } from "@/lib/instagram/client";
import { parseMediaMap } from "@/lib/instagram/mediaMap";

export const metadata = { title: "Integrations" };

export default function SettingsPage() {
  return (
    <>
      <Topbar crumbs={[{ label: "Console", href: "/admin" }, { label: "Integrations" }]} />
      <main className="c-page" style={{ maxWidth: 1100 }}>
        <Suspense fallback={<PageHead title="Integrations" desc="Loading…" />}>
          <Integrations />
        </Suspense>
      </main>
    </>
  );
}

type Check = { label: string; ok: boolean | "warn"; value: string; mono?: boolean };

// Reports whether each key is set, never its value: this page is reachable through the tunnel with ADMIN_KEY.
const set = (k: string) => !!process.env[k]?.trim();
const secret = (k: string, label = k): Check => ({ label, ok: set(k), value: set(k) ? "Configured" : `Missing: set ${k} in .env` });
const plain = (k: string, label: string, fallback: string): Check => ({ label, ok: true, value: process.env[k]?.trim() || fallback, mono: true });

async function Integrations() {
  await connection();
  const mode = igMode();
  const pub = process.env.PUBLIC_BASE_URL?.trim();
  const map = parseMediaMap();
  const counts = ["ARCH", "HEEL", "STAND"].map((k) => `${k} ${[...map.values()].filter((v) => v === k).length}`).join(", ");

  const groups: { name: string; desc: string; icon: IconName; checks: Check[] }[] = [
    {
      name: "Instagram (Meta Graph API)",
      desc: "Receives comments and DMs through the webhook, sends replies, and posts Reels.",
      icon: "instagram",
      checks: [
        { label: "Mode", ok: mode === "live" ? true : "warn", value: mode === "live" ? "Live: replies go to real people" : "Simulator: nothing is sent (IG_MODE)" },
        secret("INSTAGRAM_ACCESS_TOKEN", "Access token"),
        secret("META_APP_SECRET", "App secret (webhook signatures)"),
        secret("IG_VERIFY_TOKEN", "Webhook verify token"),
        { label: "Account ID", ok: set("IG_ID") ? true : "warn", value: set("IG_ID") ? "Configured" : "Run npm run ig:check -- --write" },
        { label: "Posts mapped to flows", ok: map.size ? true : "warn", value: map.size ? `${map.size} ${map.size === 1 ? "post" : "posts"} (${counts})` : "None yet: post a Reel" },
      ],
    },
    {
      name: "Public URL (ngrok tunnel)",
      desc: "Instagram needs a public HTTPS address to call the webhook and to fetch Reel videos.",
      icon: "globe",
      checks: [
        { label: "Base URL", ok: pub ? true : "warn", value: pub ?? "Not set: run npm run tunnel", mono: !!pub },
        { label: "Webhook endpoint", ok: pub ? true : "warn", value: pub ? `${pub}/api/webhooks/instagram` : "—", mono: !!pub },
        secret("NGROK_AUTH_KEY", "ngrok auth key"),
        { label: "Console access via tunnel", ok: set("ADMIN_KEY") ? true : "warn", value: set("ADMIN_KEY") ? "With ?key=ADMIN_KEY" : "Localhost only (ADMIN_KEY empty)" },
      ],
    },
    {
      name: "Sarvam AI",
      desc: "Masterji's voice (Bulbul TTS), the Studio script writer, and the optional comment classifier.",
      icon: "sparkles",
      checks: [
        secret("SARVAM_API_KEY", "API key"),
        plain("SARVAM_TTS_MODEL", "Voice model", "bulbul:v3"),
        plain("SARVAM_TTS_SPEAKER", "Speaker", "ratan"),
        plain("SARVAM_CHAT_MODEL", "Script writer model", "sarvam-105b"),
        { label: "LLM comment fallback", ok: true, value: (process.env.LLM_FALLBACK ?? "off").toLowerCase() === "on" ? "On" : "Off (rules only)" },
      ],
    },
    {
      name: "fal.ai",
      desc: "Lip-synced avatar video for final renders. Billed per second of video.",
      icon: "film",
      checks: [
        secret("FAL_KEY", "API key"),
        plain("AVATAR_PROVIDERS", "Provider chain", "kling,omnihuman"),
        plain("KLING_MODEL", "Kling model", "fal-ai/kling-video/ai-avatar/v2/standard"),
        { label: "Per-reel spend cap", ok: true, value: `$${process.env.AVATAR_MAX_USD ?? 10} (CLI); Studio caps each render at its worst case` },
      ],
    },
  ];

  const issues = groups.flatMap((g) => g.checks).filter((c) => c.ok === false).length;

  return (
    <>
      <PageHead
        title="Integrations"
        desc="Connection status for every service the console depends on. Secret values are never shown, only whether they are set."
      >
        <Badge tone={issues ? "bad" : "ok"} dot>
          {issues ? `${issues} missing` : "All required keys set"}
        </Badge>
      </PageHead>

      {groups.map((g) => {
        const bad = g.checks.filter((c) => c.ok === false).length;
        const warn = g.checks.filter((c) => c.ok === "warn").length;
        const tone: Tone = bad ? "bad" : warn ? "warn" : "ok";
        return (
          <Card key={g.name}>
            <div className="c-integ">
              <span className="c-integ-logo">
                <Icon name={g.icon} size={18} />
              </span>
              <div>
                <h3>{g.name}</h3>
                <p>{g.desc}</p>
              </div>
              <Badge tone={tone} dot>
                {bad ? "Action needed" : warn ? "Partly set up" : "Connected"}
              </Badge>
              <div className="c-checks">
                {g.checks.map((c) => (
                  <div key={c.label} className="c-check">
                    <span className={c.ok === true ? "ok" : c.ok === "warn" ? "warn" : "bad"}>
                      <Icon name={c.ok === true ? "checkCircle" : c.ok === "warn" ? "alert" : "xCircle"} size={15} />
                    </span>
                    <span>{c.label}</span>
                    {c.mono ? <code title={c.value}>{c.value}</code> : <span className="v">{c.value}</span>}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        );
      })}
    </>
  );
}

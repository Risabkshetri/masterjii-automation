import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { Conversation } from "./matcher/conversation";

const DB_PATH = path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH ?? "./data/frido.db");

const g = globalThis as unknown as { __fridoDb?: Database.Database; __fridoSchema?: number };
const SCHEMA = 2;

export function db(): Database.Database {
  if (g.__fridoDb && g.__fridoSchema === SCHEMA) return g.__fridoDb;
  if (g.__fridoDb) return migrate(g.__fridoDb);
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const d = new Database(DB_PATH);
  d.pragma("journal_mode = WAL");
  d.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      reel_keyword TEXT,
      state TEXT NOT NULL,
      pain TEXT,
      severity TEXT,
      shoe TEXT,
      uk_size INTEGER,
      recommended_sku TEXT,
      extra TEXT,               -- JSON: preset, retries, mentionsArch, trace
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT,
      direction TEXT NOT NULL,
      kind TEXT NOT NULL,
      text TEXT,
      meta_id TEXT UNIQUE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reels (
      id TEXT PRIMARY KEY,
      keyword TEXT NOT NULL,
      video_path TEXT,
      duration_s REAL,
      tts_speaker TEXT,
      avatar_model TEXT,
      cost_usd REAL,
      created_at TEXT
    );
  `);
  g.__fridoDb = d;
  return migrate(d);
}

/** Additive schema changes; safe to run on every start (and on a hot-reloaded dev server). */
function migrate(d: Database.Database) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,      -- Instagram-scoped user ID
      username TEXT,
      name TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS events_conversation ON events(conversation_id, id);
  `);
  g.__fridoSchema = SCHEMA;
  return d;
}

const now = () => new Date().toISOString();

type Row = {
  id: string;
  channel: string;
  reel_keyword: string | null;
  state: string;
  pain: string | null;
  severity: string | null;
  shoe: string | null;
  uk_size: number | null;
  recommended_sku: string | null;
  extra: string | null;
};

export function loadConversation(id: string): Conversation | null {
  const r = db().prepare("SELECT * FROM conversations WHERE id = ?").get(id) as Row | undefined;
  if (!r) return null;
  const extra = r.extra ? JSON.parse(r.extra) : {};
  return {
    id: r.id,
    channel: r.channel as Conversation["channel"],
    reelKeyword: r.reel_keyword as Conversation["reelKeyword"],
    state: r.state as Conversation["state"],
    pain: r.pain as Conversation["pain"],
    severity: r.severity as Conversation["severity"],
    shoe: r.shoe as Conversation["shoe"],
    ukSize: r.uk_size,
    recommendedSku: r.recommended_sku as Conversation["recommendedSku"],
    presetPain: extra.presetPain ?? null,
    mentionsArch: !!extra.mentionsArch,
    retries: extra.retries ?? { q1: 0, q2: 0, size: 0 },
    trace: extra.trace ?? [],
  };
}

export function saveConversation(c: Conversation) {
  const extra = JSON.stringify({
    presetPain: c.presetPain,
    mentionsArch: c.mentionsArch,
    retries: c.retries,
    trace: c.trace,
  });
  db()
    .prepare(
      `INSERT INTO conversations (id, channel, reel_keyword, state, pain, severity, shoe, uk_size, recommended_sku, extra, created_at, updated_at)
       VALUES (@id, @channel, @reel_keyword, @state, @pain, @severity, @shoe, @uk_size, @recommended_sku, @extra, @t, @t)
       ON CONFLICT(id) DO UPDATE SET channel=excluded.channel, reel_keyword=excluded.reel_keyword, state=excluded.state,
         pain=excluded.pain, severity=excluded.severity, shoe=excluded.shoe, uk_size=excluded.uk_size,
         recommended_sku=excluded.recommended_sku, extra=excluded.extra, updated_at=excluded.updated_at`,
    )
    .run({
      id: c.id,
      channel: c.channel,
      reel_keyword: c.reelKeyword,
      state: c.state,
      pain: c.pain,
      severity: c.severity,
      shoe: c.shoe,
      uk_size: c.ukSize,
      recommended_sku: c.recommendedSku,
      extra,
      t: now(),
    });
}

/** Returns false if an event with this meta_id was already recorded (duplicate webhook delivery). */
export function logEvent(e: {
  conversationId: string | null;
  direction: "in" | "out";
  kind: "comment" | "dm" | "public_reply";
  text: string;
  metaId?: string | null;
}): boolean {
  const res = db()
    .prepare(
      `INSERT OR IGNORE INTO events (conversation_id, direction, kind, text, meta_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(e.conversationId, e.direction, e.kind, e.text, e.metaId ?? null, now());
  return res.changes > 0;
}

export function listConversations(limit = 100) {
  return db().prepare("SELECT * FROM conversations ORDER BY updated_at DESC LIMIT ?").all(limit);
}

export function listEvents(limit = 300) {
  return db().prepare("SELECT * FROM events ORDER BY id DESC LIMIT ?").all(limit);
}

export function listReels() {
  return db().prepare("SELECT * FROM reels ORDER BY id").all();
}

// ---------- Profiles (usernames for the admin inbox) ----------

export function saveProfile(p: { id: string; username?: string | null; name?: string | null }) {
  db()
    .prepare(
      `INSERT INTO profiles (id, username, name, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET username=COALESCE(excluded.username, profiles.username),
         name=COALESCE(excluded.name, profiles.name), updated_at=excluded.updated_at`,
    )
    .run(p.id, p.username ?? null, p.name ?? null, now());
}

export function hasProfile(id: string) {
  return !!db().prepare("SELECT 1 FROM profiles WHERE id = ? AND username IS NOT NULL").get(id);
}

// ---------- Admin queries ----------

export type InboxRow = {
  id: string;
  channel: string;
  reel_keyword: string | null;
  state: string;
  pain: string | null;
  severity: string | null;
  shoe: string | null;
  uk_size: number | null;
  recommended_sku: string | null;
  created_at: string;
  updated_at: string;
  username: string | null;
  name: string | null;
  last_text: string | null;
  last_direction: string | null;
  messages: number;
};

export function inbox(filter: { channel?: string; state?: string } = {}, limit = 200): InboxRow[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (filter.channel) {
    where.push("c.channel = ?");
    args.push(filter.channel);
  }
  if (filter.state === "open") where.push("c.state NOT IN ('done','handoff','stopped')");
  else if (filter.state) {
    where.push("c.state = ?");
    args.push(filter.state);
  }
  return db()
    .prepare(
      `SELECT c.*, p.username, p.name,
         (SELECT text FROM events e WHERE e.conversation_id = c.id ORDER BY e.id DESC LIMIT 1) AS last_text,
         (SELECT direction FROM events e WHERE e.conversation_id = c.id ORDER BY e.id DESC LIMIT 1) AS last_direction,
         (SELECT COUNT(*) FROM events e WHERE e.conversation_id = c.id) AS messages
       FROM conversations c LEFT JOIN profiles p ON p.id = c.id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY c.updated_at DESC LIMIT ?`,
    )
    .all(...args, limit) as InboxRow[];
}

export type EventRow = { id: number; conversation_id: string; direction: string; kind: string; text: string; created_at: string };

export function conversationEvents(id: string): EventRow[] {
  return db().prepare("SELECT * FROM events WHERE conversation_id = ? ORDER BY id").all(id) as EventRow[];
}

export function conversationTrace(id: string): string[] {
  const r = db().prepare("SELECT extra FROM conversations WHERE id = ?").get(id) as { extra: string | null } | undefined;
  return r?.extra ? (JSON.parse(r.extra).trace ?? []) : [];
}

export function stats() {
  const one = <T>(sql: string, ...a: unknown[]) => db().prepare(sql).get(...a) as T;
  const all = <T>(sql: string, ...a: unknown[]) => db().prepare(sql).all(...a) as T[];
  return {
    conversations: one<{ n: number }>("SELECT COUNT(*) n FROM conversations").n,
    instagram: one<{ n: number }>("SELECT COUNT(*) n FROM conversations WHERE channel = 'instagram'").n,
    matched: one<{ n: number }>("SELECT COUNT(*) n FROM conversations WHERE recommended_sku IS NOT NULL").n,
    handoff: one<{ n: number }>("SELECT COUNT(*) n FROM conversations WHERE state = 'handoff'").n,
    open: one<{ n: number }>("SELECT COUNT(*) n FROM conversations WHERE state NOT IN ('done','handoff','stopped')").n,
    stopped: one<{ n: number }>("SELECT COUNT(*) n FROM conversations WHERE state = 'stopped'").n,
    commentsIn: one<{ n: number }>("SELECT COUNT(*) n FROM events WHERE kind = 'comment' AND direction = 'in'").n,
    commentsIgnored: one<{ n: number }>(
      "SELECT COUNT(*) n FROM events e WHERE e.kind = 'comment' AND e.direction = 'in' AND NOT EXISTS (SELECT 1 FROM conversations c WHERE c.id = e.conversation_id)",
    ).n,
    dmsOut: one<{ n: number }>("SELECT COUNT(*) n FROM events WHERE kind = 'dm' AND direction = 'out'").n,
    bySku: all<{ sku: string; n: number }>(
      "SELECT recommended_sku sku, COUNT(*) n FROM conversations WHERE recommended_sku IS NOT NULL GROUP BY 1 ORDER BY 2 DESC",
    ),
    byReel: all<{ keyword: string; started: number; matched: number }>(
      `SELECT COALESCE(reel_keyword, 'DM') keyword, COUNT(*) started, SUM(recommended_sku IS NOT NULL) matched
       FROM conversations GROUP BY 1 ORDER BY 1`,
    ),
  };
}

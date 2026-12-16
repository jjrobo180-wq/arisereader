// The four reading plugins (Dec 15, 2026): News, Today in history, What's trending and Dictionary. They were one plugin
// (Daily Reads) and are four premium plugins now, all in one look: Live (a timeline), Swipe (one card at a time) and
// Digest (grouped, a few of each), plus a Saved list (read later) that all four share.
//
// `family.reads` keeps what is saved to the account. What has been opened and what was new on the last visit are kept
// per device (lib storage in the client), since they change on every tap.

export type ReadKind = "news" | "history" | "trending" | "word";
export type ReadView = "live" | "swipe" | "digest" | "saved";
export const READ_VIEWS: readonly { id: ReadView; label: string }[] = [
  { id: "live", label: "Live" }, { id: "swipe", label: "Swipe" }, { id: "digest", label: "Digest" }, { id: "saved", label: "Saved" },
];
export const READ_KINDS: readonly ReadKind[] = ["news", "history", "trending", "word"];
export const KIND_NAME: Record<ReadKind, string> = { news: "News", history: "Today in history", trending: "What's trending", word: "Dictionary" };

/** One thing saved to read later: a story, a day in history, a trend or a word. */
export type SavedRead = { id: string; kind: ReadKind; title: string; detail: string; url: string; source: string; savedAt: string };
export type Reads = { saved: SavedRead[]; views: Partial<Record<ReadKind, ReadView>>; guess: boolean };
export const READS_LIMITS = { saved: 500, follows: 12, muted: 40 };
export const emptyReads = (): Reads => ({ saved: [], views: {}, guess: false });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const url = (v: unknown) => { const u = str(v, 600); return /^https:\/\//i.test(u) ? u : ""; };

/** `family.reads`, made safe. Newest saved first; one entry per id. */
export function cleanReads(raw: unknown): Reads {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const seen = new Set<string>();
  const saved: SavedRead[] = [];
  for (const s of Array.isArray(r.saved) ? r.saved : []) {
    if (!s || typeof s !== "object") continue;
    const kind = READ_KINDS.includes(s.kind) ? s.kind as ReadKind : null;
    const id = str(s.id, 200), title = str(s.title, 300);
    if (!kind || !id || !title || seen.has(id)) continue;
    seen.add(id);
    saved.push({ id, kind, title, detail: str(s.detail, 600), url: url(s.url), source: str(s.source, 80), savedAt: str(s.savedAt, 40) });
    if (saved.length >= READS_LIMITS.saved) break;
  }
  const views: Reads["views"] = {};
  const v = r.views && typeof r.views === "object" ? r.views : {};
  for (const k of READ_KINDS) if (READ_VIEWS.some((x) => x.id === v[k])) views[k] = v[k];
  return { saved, views, guess: r.guess === true };
}

/** The saved list with this one added (at the top) or taken off. */
export function toggleSaved(reads: Reads, item: Omit<SavedRead, "savedAt">, now = new Date().toISOString()): Reads {
  const has = reads.saved.some((s) => s.id === item.id);
  return { ...reads, saved: has ? reads.saved.filter((s) => s.id !== item.id) : [{ ...item, savedAt: now }, ...reads.saved].slice(0, READS_LIMITS.saved) };
}

/** Words to follow in the news (a team, a town, a company): short, plain, no repeats. */
export function cleanFollows(raw: unknown): string[] {
  const out: string[] = [];
  for (const w of Array.isArray(raw) ? raw : []) {
    const t = str(w, 40).replace(/[^\p{L}\p{N} ,.'&-]/gu, " ").replace(/\s+/g, " ").trim();
    if (t.length >= 2 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= READS_LIMITS.follows) break;
  }
  return out;
}
/** News outlets someone chose not to see. */
export function cleanMuted(raw: unknown): string[] {
  const out: string[] = [];
  for (const w of Array.isArray(raw) ? raw : []) { const t = str(w, 80); if (t && !out.includes(t)) out.push(t); if (out.length >= READS_LIMITS.muted) break; }
  return out;
}

/** How long ago, short: "4 min", "3 hr", "Dec 12". */
export function ago(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const m = Math.round((now - t) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} hr ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export type TimeGroup = "Just now" | "This morning" | "This afternoon" | "This evening" | "Earlier today" | "Yesterday" | "Earlier";
/** Where a story falls on the Live timeline, by the device's clock. */
export function timeGroup(iso: string, now = new Date()): TimeGroup {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "Earlier";
  const mins = (now.getTime() - t) / 60_000;
  if (mins < 45) return "Just now";
  const d = new Date(t);
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) { const h = d.getHours(); return h < 12 ? "This morning" : h < 17 ? "This afternoon" : "This evening"; }
  const y = new Date(now); y.setDate(y.getDate() - 1);
  return d.toDateString() === y.toDateString() ? "Yesterday" : "Earlier";
}
/** Items in order with their group heading, for a timeline. */
export function grouped<T>(items: readonly T[], groupOf: (x: T) => string): { group: string; items: T[] }[] {
  const out: { group: string; items: T[] }[] = [];
  for (const x of items) {
    const g = groupOf(x);
    const last = out[out.length - 1];
    if (last && last.group === g) last.items.push(x); else out.push({ group: g, items: [x] });
  }
  return out;
}

/** A year's era, for the history timeline and its filter. */
export type Era = "2000s" | "1900s" | "1800s" | "1500–1799" | "Before 1500";
export const ERAS: readonly Era[] = ["2000s", "1900s", "1800s", "1500–1799", "Before 1500"];
export function eraOf(year: number): Era {
  return year >= 2000 ? "2000s" : year >= 1900 ? "1900s" : year >= 1800 ? "1800s" : year >= 1500 ? "1500–1799" : "Before 1500";
}
/** "123 years ago" for a year, from this one. */
export function yearsAgo(year: number, thisYear = new Date().getFullYear()): string {
  if (!year) return "";
  const n = thisYear - year;
  return n <= 0 ? "This year" : n === 1 ? "1 year ago" : `${n.toLocaleString()} years ago`;
}

/** A stable id for a story or entry, for Saved and for what's been opened. */
export function readId(kind: ReadKind, key: string): string {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `${kind}:${(h >>> 0).toString(36)}`;
}

/** Which items weren't there last time (by id), for the "New" marks and the "new stories" button. */
export function newSince(before: readonly string[] | null, now: readonly string[]): Set<string> {
  if (!before) return new Set();
  const had = new Set(before);
  return new Set(now.filter((id) => !had.has(id)));
}

/** Search views of "1M+" style traffic, as a number for the bars (0 when unknown). */
export function trafficNumber(t: string): number {
  const m = /^([\d.]+)\s*([KkMm])?\+?/.exec(t.replace(/,/g, "").trim());
  if (!m) return 0;
  const n = Number(m[1]);
  return Math.round(n * (m[2] ? (m[2].toLowerCase() === "m" ? 1_000_000 : 1_000) : 1));
}

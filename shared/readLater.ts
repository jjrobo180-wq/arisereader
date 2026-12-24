// Arise Read Later (Dec 20, 2026): save articles to read later in a clean reader, highlight what matters and review
// it, like Pocket and Readwise. The list, highlights and settings are the person's app data ("readlater"); each
// article's text is kept by the server (server/readLater.ts) so the list stays small. The screen is
// client/src/components/read-later/ReadLaterApp.tsx.

export type HighlightColor = "yellow" | "green" | "blue" | "pink";
export type Highlight = { id: string; start: number; end: number; quote: string; note: string; color: HighlightColor; at: string };
export type ReadItem = {
  id: string; url: string; title: string; site: string; byline: string; excerpt: string; image: string;
  words: number; minutes: number; addedAt: string; readAt?: string; archived: boolean; favorite: boolean; tags: string[];
  /** How far they've read, 0 to 1. */
  progress: number;
  highlights: Highlight[];
};
export type ReaderLook = { size: number; font: "serif" | "sans"; width: "narrow" | "wide"; theme: "auto" | "paper" | "night"; spacing: number };
export type ReadLaterData = { items: ReadItem[]; look: ReaderLook; reviewedOn: string; reviewed: string[] };

export const READ_LIMITS = { items: 1500, tags: 12, tag: 30, highlights: 300, note: 2000, quote: 4000, title: 300, excerpt: 500 } as const;
export const HIGHLIGHT_COLORS: Record<HighlightColor, { label: string; bg: string; night: string }> = {
  yellow: { label: "Yellow", bg: "#fde68a", night: "#7c5e10" },
  green: { label: "Green", bg: "#bbf7d0", night: "#14532d" },
  blue: { label: "Blue", bg: "#bfdbfe", night: "#1e3a8a" },
  pink: { label: "Pink", bg: "#fbcfe8", night: "#831843" },
};

const str = (v: unknown, max: number) => String(v ?? "").replace(/\u0000/g, "").slice(0, max);
const line = (v: unknown, max: number) => str(v, max * 2).replace(/\s+/g, " ").trim().slice(0, max);
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");
const num = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
export const ARTICLE_ID = /^[a-z0-9]{8,40}$/;
const httpUrl = (v: unknown) => { try { const u = new URL(String(v ?? "")); return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 2000) : ""; } catch { return ""; } };
export const cleanTag = (t: unknown) => line(t, READ_LIMITS.tag).toLowerCase().replace(/^#/, "");

export const defaultLook = (): ReaderLook => ({ size: 19, font: "serif", width: "narrow", theme: "auto", spacing: 1.65 });
export const emptyReadLater = (): ReadLaterData => ({ items: [], look: defaultLook(), reviewedOn: "", reviewed: [] });

export function cleanHighlight(h: any): Highlight | null {
  const start = Math.floor(num(h?.start, 0, 5e6, -1)), end = Math.floor(num(h?.end, 0, 5e6, -1));
  const id = str(h?.id, 40).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!id || start < 0 || end <= start) return null;
  return { id, start, end, quote: str(h?.quote, READ_LIMITS.quote), note: str(h?.note, READ_LIMITS.note), color: h?.color in HIGHLIGHT_COLORS ? h.color : "yellow", at: iso(h?.at) || new Date(0).toISOString() };
}

export function cleanItem(raw: any): ReadItem | null {
  const id = str(raw?.id, 40);
  if (!ARTICLE_ID.test(id)) return null;
  const tags = [...new Set((Array.isArray(raw?.tags) ? raw.tags : []).map(cleanTag).filter(Boolean))].slice(0, READ_LIMITS.tags) as string[];
  const highlights = (Array.isArray(raw?.highlights) ? raw.highlights : []).map(cleanHighlight).filter(Boolean).slice(0, READ_LIMITS.highlights) as Highlight[];
  return {
    id, url: httpUrl(raw?.url), title: line(raw?.title, READ_LIMITS.title) || "Untitled", site: line(raw?.site, 120), byline: line(raw?.byline, 160),
    excerpt: line(raw?.excerpt, READ_LIMITS.excerpt), image: /^https:\/\//.test(String(raw?.image ?? "")) ? httpUrl(raw.image) : "",
    words: Math.floor(num(raw?.words, 0, 1e6, 0)), minutes: Math.max(1, Math.round(num(raw?.minutes, 1, 1000, 1))),
    addedAt: iso(raw?.addedAt) || new Date(0).toISOString(), ...(iso(raw?.readAt) ? { readAt: iso(raw.readAt) } : {}),
    archived: !!raw?.archived, favorite: !!raw?.favorite, tags, progress: num(raw?.progress, 0, 1, 0), highlights: highlights.sort((a, b) => a.start - b.start),
  };
}

export function cleanReadLater(raw: any): ReadLaterData {
  const d = emptyReadLater();
  if (!raw || typeof raw !== "object") return d;
  const seen = new Set<string>();
  d.items = (Array.isArray(raw.items) ? raw.items : []).map(cleanItem).filter((x: ReadItem | null): x is ReadItem => !!x && !seen.has(x.id) && !!seen.add(x.id)).slice(0, READ_LIMITS.items);
  const l = raw.look || {};
  d.look = { size: Math.round(num(l.size, 14, 30, 19)), font: l.font === "sans" ? "sans" : "serif", width: l.width === "wide" ? "wide" : "narrow", theme: ["paper", "night"].includes(l.theme) ? l.theme : "auto", spacing: num(l.spacing, 1.3, 2.1, 1.65) };
  d.reviewedOn = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.reviewedOn)) ? raw.reviewedOn : "";
  d.reviewed = (Array.isArray(raw.reviewed) ? raw.reviewed : []).map((x: unknown) => str(x, 40)).filter(Boolean).slice(0, 20);
  return d;
}

/** About 230 words a minute. */
export const minutesFor = (words: number) => Math.max(1, Math.round(words / 230));

export type ListFilter = "unread" | "favorites" | "archive" | "all";
export function listItems(items: ReadItem[], filter: ListFilter, q = "", tag = ""): ReadItem[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => (filter === "all" ? true : filter === "archive" ? i.archived : filter === "favorites" ? i.favorite : !i.archived))
    .filter((i) => !tag || i.tags.includes(tag))
    .filter((i) => !words.length || words.every((w) => `${i.title} ${i.site} ${i.byline} ${i.excerpt} ${i.tags.join(" ")} ${i.highlights.map((h) => `${h.quote} ${h.note}`).join(" ")}`.toLowerCase().includes(w)))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export const allTags = (items: ReadItem[]) => [...new Set(items.flatMap((i) => i.tags))].sort();

/** Today's review: up to `n` highlights, picked the same way all day (by the date), favouring ones not seen lately. */
export function dailyReview(items: ReadItem[], day: string, n = 5): { item: ReadItem; h: Highlight }[] {
  const all = items.flatMap((item) => item.highlights.map((h) => ({ item, h })));
  let seed = [...day].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  return all.map((x) => ({ x, k: rand() })).sort((a, b) => a.k - b.k).slice(0, n).map((y) => y.x);
}

/** An article's highlights as Markdown, for notes apps. */
export function highlightsMarkdown(item: ReadItem): string {
  const head = `# ${item.title}\n${[item.byline, item.site].filter(Boolean).join(" · ")}${item.url ? `\n${item.url}` : ""}\n`;
  return `${head}\n${item.highlights.map((h) => `> ${h.quote.replace(/\n+/g, " ")}${h.note ? `\n\n${h.note}` : ""}`).join("\n\n")}\n`;
}

/** Where saved text sits: the reader shows the article as plain paragraphs, so a highlight is a span of its text. */
export function overlaps(hs: Highlight[], start: number, end: number) { return hs.some((h) => start < h.end && h.start < end); }

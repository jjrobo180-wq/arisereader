// Arise Offline AI knowledge packs (Dec 24, 2026): more knowledge and news that come from Arise's own server, so they
// reach every phone with no app build, like Templates. A pack is data only: Q&A lines in the same text format as
// qa.ts ("words a|b ; other ask => answer") and dated news rows. Nothing in it runs; the app's own code reads it.
// The app downloads it when it's online and keeps it, so it works offline too (client/src/lib/offlineAi.ts).
export type PackNews = { y: number; m: number; what: string };
/** Lists Ari picks from at random (Dec 24, 2026 builds): jokes, riddles ("question|answer"), fun facts, trivia
 *  ("question|answer|wrong|wrong|wrong"), would-you-rathers, game words, advice and quotes. */
export const PACK_SET_NAMES = ["jokes", "riddles", "facts", "trivia", "wyr", "words", "advice", "quotes", "compliments"] as const;
export type PackSetName = (typeof PACK_SET_NAMES)[number];
export type KnowledgePack = { version: string; qa: string; news: PackNews[]; sets?: Partial<Record<PackSetName, string[]>> };

// Builds from Dec 24, 2026 keep the pack in the phone's database storage (IndexedDB), which has room for many
// megabytes. Older builds keep it in the small space the app's other saves share (localStorage, about 5 MB, where text
// takes twice its size), so the server sends those a pack of at most PACK_SMALL_CHARS.
export const PACK_LIMITS = { qaChars: 12_000_000, lineChars: 1_500, news: 1_000, newsChars: 400 };
export const PACK_SMALL_CHARS = 400_000;
/** The first `max` characters of Q&A text, cut at the end of a line so no answer is left half-written. */
export function cutQa(qa: string, max: number): string {
  if (qa.length <= max) return qa;
  const cut = qa.lastIndexOf("\n", max);
  return cut > 0 ? qa.slice(0, cut) : "";
}

/** A pack as it may arrive (from the server or saved on the phone), made safe: plain text and numbers only. */
export function cleanPack(raw: unknown): KnowledgePack | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const qa = cutQa(typeof r.qa === "string" ? r.qa : "", PACK_LIMITS.qaChars).split("\n").filter((l) => l.length <= PACK_LIMITS.lineChars).join("\n");
  const news = (Array.isArray(r.news) ? r.news : []).flatMap((n): PackNews[] => {
    const y = Number((n as any)?.y), m = Number((n as any)?.m), what = String((n as any)?.what ?? "").replace(/\s+/g, " ").trim().slice(0, PACK_LIMITS.newsChars);
    return Number.isInteger(y) && y >= 1900 && y <= 2200 && Number.isInteger(m) && m >= 1 && m <= 12 && what ? [{ y, m, what }] : [];
  }).slice(0, PACK_LIMITS.news);
  const version = String(r.version ?? "").slice(0, 80);
  const sets: Partial<Record<PackSetName, string[]>> = {};
  const rs = r.sets && typeof r.sets === "object" ? (r.sets as Record<string, unknown>) : {};
  for (const k of PACK_SET_NAMES) if (Array.isArray(rs[k])) { const list = (rs[k] as unknown[]).filter((x): x is string => typeof x === "string").map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x && x.length <= 600).slice(0, 20_000); if (list.length) sets[k] = list; }
  return { version, qa, news, ...(Object.keys(sets).length ? { sets } : {}) };
}

/** Parses news rows written one per line as "2026|12|What happened." */
export function parseNewsLines(text: string): PackNews[] {
  return text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).flatMap((l): PackNews[] => {
    const [y, m, ...rest] = l.split("|");
    return cleanPack({ news: [{ y, m, what: rest.join("|") }] })?.news ?? [];
  });
}

// What's in use on this device, for facts.ts and news.ts to read. Changing it makes them rebuild once.
let current: KnowledgePack = { version: "", qa: "", news: [] };
let listeners: (() => void)[] = [];
export function installPack(pack: KnowledgePack | null): boolean {
  // Ari calls this before every offline answer: the same pack again is skipped before any work on a big pack.
  if (pack && current.version && (pack as any).version === current.version) return false;
  const p = cleanPack(pack);
  if (!p || p.version === current.version) return false;
  current = p;
  for (const f of listeners) f();
  return true;
}
export const packQa = () => current.qa;
export const packNews = () => current.news;
export const packSet = (name: PackSetName): string[] => current.sets?.[name] ?? [];
export const packVersion = () => current.version;
export function onPackChange(f: () => void) { listeners.push(f); }
/** A short, stable fingerprint of a pack's contents, used as its version. */
export function packFingerprint(qa: string, news: PackNews[], sets?: KnowledgePack["sets"]): string {
  const s = qa + "\n" + news.map((n) => `${n.y}|${n.m}|${n.what}`).join("\n") + (sets && Object.keys(sets).length ? "\n" + JSON.stringify(sets) : "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${s.length.toString(36)}-${(h >>> 0).toString(36)}`;
}

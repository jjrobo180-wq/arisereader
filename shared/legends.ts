// Famous Quotes & Life Lessons (Dec 29, 2026; first Drake Quotes on Dec 28, then the owner: "make it bigger than
// drake add more artists, actors, athletes, known business owners", "I want 1000 quotes", with daily notifications and
// a plain store name). Things famous people said in interviews, speeches, essays, ads and their own books, each with
// where and when, by person and by topic, with the lesson in it written fresh; how each came up, in moments; your own
// quotes; and a quote on your phone every morning (client/src/lib/legendsNotify.ts). The look is the owner's pick of
// the prototypes, "3B · Quiet list" (components/legends/LegendsApp.tsx). The people and quotes: shared/legendsData/.
//
// No song lyrics and no lines written for a film or show: they are other people's work, so the plugin quotes only what
// people said as themselves. Each quote was checked on Dec 28 and 29, 2026 against the speech, interview, ad, essay or
// book it came from, a news report quoting it, or Wikiquote's sourced quotes. Quotes from a book are short. Facts in
// the stories are written fresh. People add their own lines with "Add a quote". Not affiliated with or endorsed by
// anyone in it.
import { PEOPLE_IN } from "./legendsData";

export type LegendField = "artists" | "actors" | "athletes" | "founders";
export const LEGEND_FIELDS: { id: LegendField; name: string; line: string }[] = [
  { id: "artists", name: "Artists", line: "Music, from the mixtape to the masters" },
  { id: "actors", name: "Actors", line: "Film and TV, and the years before the break" },
  { id: "athletes", name: "Athletes", line: "Losing, practice and the comeback" },
  { id: "founders", name: "Founders and owners", line: "Building the thing, and owning it" },
];

export type LegendTopic = "work" | "comebacks" | "loyalty" | "business" | "critics" | "yourself" | "roots";
export const LEGEND_TOPICS: { id: LegendTopic; name: string; line: string }[] = [
  { id: "work", name: "Work ethic", line: "Outworking everyone" },
  { id: "comebacks", name: "Failure and comebacks", line: "Losing, then coming back" },
  { id: "loyalty", name: "Loyalty and family", line: "The people who got them there" },
  { id: "business", name: "Business and ownership", line: "Owning the thing, not just the job" },
  { id: "critics", name: "Critics and doubters", line: "Awards, opinions and the word no" },
  { id: "yourself", name: "Being yourself", line: "Open, honest and on purpose" },
  { id: "roots", name: "Where they came from", line: "Home, the hard years and the first break" },
];

export type LegendMoment = { id: string; year: string; title: string; what: string; lesson: string };
export type QuoteIn = { id?: string; text: string; source: string; year: number; topic: LegendTopic; lesson: string };
export type PersonIn = { id: string; name: string; field: LegendField; who: string; story: LegendMoment[]; quotes: QuoteIn[] };
export type Legend = Omit<PersonIn, "quotes">;
export type LegendQuote = { id: string; person: string; text: string; source: string; year: number; topic: LegendTopic; lesson: string };

/** A quote's id: given (Drake's first ones), or the person and a short fingerprint of the words, so it stays the same
 *  wherever the quote sits in the list (saved quotes keep working when more are added). */
export function quoteId(person: string, text: string): string {
  let h = 2166136261;
  for (const ch of text.toLowerCase().replace(/[^a-z0-9]/g, "")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return `${person}-${h.toString(36)}`;
}

export const LEGENDS: Legend[] = PEOPLE_IN.map(({ quotes: _q, ...p }) => p);
export const QUOTES: LegendQuote[] = PEOPLE_IN.flatMap((p) => p.quotes.map((q) => ({ id: q.id || quoteId(p.id, q.text), person: p.id, text: q.text, source: q.source, year: q.year, topic: q.topic, lesson: q.lesson })));
const BY_ID = new Map(LEGENDS.map((p) => [p.id, p]));
export const personOf = (id: string) => BY_ID.get(id);
export const peopleIn = (field: LegendField) => LEGENDS.filter((p) => p.field === field).sort((a, b) => a.name.localeCompare(b.name));
export const quotesBy = (person: string) => QUOTES.filter((q) => q.person === person);
export const quotesIn = (topic: LegendTopic) => QUOTES.filter((q) => q.topic === topic);
export const quotesInField = (field: LegendField) => QUOTES.filter((q) => personOf(q.person)?.field === field);

export type OwnQuote = { id: string; text: string; source: string; topic: LegendTopic | ""; at: string };
/** The morning notification: on or off, the hour, and whose quotes about what. */
export type LegendNotify = { on: boolean; hour: number; topic: LegendTopic | "all"; field: LegendField | "all"; person: string };
export type LegendsData = { saved: string[]; own: OwnQuote[]; notify: LegendNotify };
export const NOTIFY_HOURS = [6, 7, 8, 9, 12, 18] as const;

export const emptyLegends = (): LegendsData => ({ saved: [], own: [], notify: { on: false, hour: 8, topic: "all", field: "all", person: "" } });
const isTopic = (x: unknown): x is LegendTopic => LEGEND_TOPICS.some((t) => t.id === x);
const isField = (x: unknown): x is LegendField => LEGEND_FIELDS.some((f) => f.id === x);
const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

/** What's saved for the person (app data "drake", kept from the Drake-only version), cleaned. */
export function cleanLegends(raw: unknown): LegendsData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ids = new Set(QUOTES.map((q) => q.id));
  const own: OwnQuote[] = (Array.isArray(r.own) ? r.own : []).slice(0, 500).map((o) => {
    const x = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
    return { id: str(x.id, 60), text: str(x.text, 600), source: str(x.source, 120), topic: isTopic(x.topic) ? x.topic : "", at: str(x.at, 40) } as OwnQuote;
  }).filter((o) => o.id && o.text);
  own.forEach((o) => ids.add(o.id));
  const saved = Array.from(new Set((Array.isArray(r.saved) ? r.saved : []).filter((x): x is string => typeof x === "string" && ids.has(x))));
  const n = (r.notify && typeof r.notify === "object" ? r.notify : {}) as Record<string, unknown>;
  const hour = typeof n.hour === "number" && Number.isInteger(n.hour) && n.hour >= 0 && n.hour <= 23 ? n.hour : 8;
  const person = typeof n.person === "string" && BY_ID.has(n.person) ? n.person : "";
  return { saved, own, notify: { on: n.on === true, hour, topic: isTopic(n.topic) ? n.topic : "all", field: isField(n.field) ? n.field : "all", person } };
}

/** Every quote: theirs, then the person's own. */
export function allQuotes(d: LegendsData): (LegendQuote & { own?: boolean })[] {
  return [...QUOTES, ...d.own.map((o) => ({ id: o.id, person: "", text: o.text, source: o.source || "Added by you", year: 0, topic: (o.topic || "yourself") as LegendTopic, lesson: "", own: true }))];
}

/** A day's number (days since 2000-01-01), so every phone shows the same quote on the same day. */
function dayNumber(day: string): number { const [y, mo, d] = day.split("-").map(Number); return Math.floor(Date.UTC(y, mo - 1, d) / 86_400_000) - 10_957; }
/** The quote of a day from the chosen person, field and topic (whichever are set), going round them in a fixed
 *  shuffled order; with nothing that matches, from everyone. */
export function quoteOfDay(day: string, from: Partial<Pick<LegendNotify, "topic" | "field" | "person">> = {}): LegendQuote {
  const pool = QUOTES.filter((q) => (!from.person || q.person === from.person)
    && (!from.field || from.field === "all" || personOf(q.person)?.field === from.field)
    && (!from.topic || from.topic === "all" || q.topic === from.topic));
  const list = pool.length ? pool : QUOTES;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let step = 211; while (list.length > 1 && gcd(step, list.length) !== 1) step++;
  const n = ((dayNumber(day) * step + 3) % list.length + list.length) % list.length;
  return list[n];
}
export const nameOf = (q: { person: string }) => personOf(q.person)?.name ?? "";
/** "GQ, 2012" */
export const fromLabel = (q: { source: string; year: number }) => (q.year ? `${q.source}, ${q.year}` : q.source);
/** "Drake · GQ, 2012" */
export const byLine = (q: LegendQuote & { own?: boolean }) => (q.own ? q.source : [nameOf(q), fromLabel(q)].filter(Boolean).join(" · "));

/** Search the quotes, the people, their stories and your own. */
export function searchLegends(d: LegendsData, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return { people: [] as Legend[], quotes: [] as (LegendQuote & { own?: boolean })[] };
  const hit = (...xs: (string | number)[]) => xs.some((x) => String(x).toLowerCase().includes(s));
  return {
    people: LEGENDS.filter((p) => hit(p.name, p.who, ...p.story.map((m) => `${m.year} ${m.title} ${m.what}`))),
    quotes: allQuotes(d).filter((x) => hit(x.text, x.source, x.year || "", x.lesson, nameOf(x), LEGEND_TOPICS.find((t) => t.id === x.topic)?.name ?? "")).slice(0, 200),
  };
}

export const toggleSaved = (d: LegendsData, id: string): LegendsData => ({ ...d, saved: d.saved.includes(id) ? d.saved.filter((x) => x !== id) : [id, ...d.saved] });
export function addOwn(d: LegendsData, q: { id: string; text: string; source: string; topic: LegendTopic | "" }, at: string): LegendsData {
  const text = q.text.trim().slice(0, 600);
  if (!text) return d;
  return { ...d, own: [{ id: q.id, text, source: q.source.trim().slice(0, 120), topic: q.topic, at }, ...d.own] };
}
export const removeOwn = (d: LegendsData, id: string): LegendsData => ({ ...d, own: d.own.filter((o) => o.id !== id), saved: d.saved.filter((x) => x !== id) });

/** "8:00 AM", "12:00 PM". */
export const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;
export const hourShort = (h: number) => (h === 12 ? "Noon" : `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`);
/** What the notification draws from, in words: "Everyone", "Athletes · Work ethic", "Kobe Bryant". */
export function notifyFromLabel(n: LegendNotify): string {
  if (n.person) return personOf(n.person)?.name ?? "Everyone";
  const parts = [n.field !== "all" ? LEGEND_FIELDS.find((f) => f.id === n.field)?.name : "", n.topic !== "all" ? LEGEND_TOPICS.find((t) => t.id === n.topic)?.name : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Everyone";
}

/** The next week of morning notifications: one quote a day at the chosen hour, starting today if it's still ahead. */
export function planLegendNotifications(n: LegendNotify, now: Date, days = 7): { at: Date; day: string; quote: LegendQuote; title: string; body: string }[] {
  if (!n.on) return [];
  const out: { at: Date; day: string; quote: LegendQuote; title: string; body: string }[] = [];
  for (let i = 0; out.length < days && i < days + 1; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, n.hour, 0, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
    const quote = quoteOfDay(day, n);
    const text = quote.text.length > 150 ? `${quote.text.slice(0, 147).trimEnd()}…` : quote.text;
    out.push({ at, day, quote, title: nameOf(quote) || "Famous Quotes", body: `“${text}” ${fromLabel(quote)}. Tap for the lesson.` });
  }
  return out;
}

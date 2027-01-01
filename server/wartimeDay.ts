// Wartime, every day (Nov 30, 2026): any day of the war as it was lived, around the world. Wikipedia keeps a page for
// every month ("September 1939") with each day's events under its own heading: battles and politics, and also films,
// radio, sport, music and everyday news. For a day, the server reads that day's entries (and, for what was in cinemas
// or on the radio, the culture lines of that month and the month before), and the AI writes it up as the day's life:
// the war, at home in America, in Britain, around the world, what people were watching and listening to, and a short
// scene that puts you there. Only what those pages say: nothing invented. Each day is written once and kept for
// everyone (settings key wartime_day:v1:<level>:<date>).
// Every History plugin (shared/warList.ts) has it: `war` picks the war (World War II if left out); its days are kept
// under wartime_day:v1:<war>:<level>:<date>. A month with no Wikipedia page of its own (most of the 1860s) has no day's
// life, and the card isn't shown.
//   GET /api/wartime/day?date=YYYY-MM-DD&level=family|full[&war=ww1|civilwar|koreanwar|vietnamwar]
import type { Express, RequestHandler } from "express";
import { isWarId, warMeta, type WarId } from "../shared/warList";

type Settings = { getSetting(key: string): Promise<string | null | undefined>; upsertSetting(key: string, value: string): Promise<unknown> };
type Ask = (messages: { role: "system" | "user"; content: string }[], json: boolean, opts?: { careful?: boolean }) => Promise<string>;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type WarDayLife = {
  date: string; headline: string; war: string[]; america: string[]; britain: string[]; world: string[]; culture: string[]; scene: string;
  source: string;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const FIRST = "1939-09-01", LAST = "1945-09-02";
export const inWar = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= FIRST && d <= LAST;
/** Whether a date is a day of that war. */
export const inWarOf = (war: WarId, d: string) => { const w = warMeta(war); return /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= w.start && d <= w.end; };
const spelled = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}`;
export const monthPage = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const prevMonth = (d: string) => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`; };

/** Wikitext as plain reading: no references, templates, files or markup; links become their words. */
export function plainWiki(w: string): string {
  let s = w.replace(/<ref[^>]*\/>/g, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  for (let i = 0; i < 4; i++) s = s.replace(/\{\{[^{}]*\}\}/g, "");
  s = s.replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, "")
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+ ([^\]]+)\]/g, "$1").replace(/'{2,}/g, "").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ");
  return s.split("\n").map((l) => l.replace(/^\*+\s*/, "- ").trim()).filter((l) => l && !/^\{\||^\|/.test(l)).join("\n");
}

/** One day's entries from its month page: the lines under "== September 2, 1939 (Saturday) ==". */
export function daySection(wikitext: string, date: string): string {
  const month = MONTHS[Number(date.slice(5, 7)) - 1], day = Number(date.slice(8, 10)), year = date.slice(0, 4);
  const lines = wikitext.split("\n");
  const head = new RegExp(`^==+\\s*(\\[\\[)?${month} ${day}(\\]\\])?,? (\\[\\[)?${year}`, "i");
  const at = lines.findIndex((l) => head.test(l.trim()));
  if (at < 0) return "";
  const out: string[] = [];
  for (let i = at + 1; i < lines.length && !/^==/.test(lines[i].trim()); i++) out.push(lines[i]);
  return plainWiki(out.join("\n")).slice(0, 9000);
}

/** The month's lines about films, radio, music, books, sport and shows: what people were watching and listening to. */
export function cultureLines(wikitext: string): string {
  return plainWiki(wikitext).split("\n").filter((l) => /\b(film|movie|premiere|premiered|released|opened|cinemas?|theaters?|theatres?|playing|showing|radio|broadcast|song|record|album|chart|novel|book|published|magazine|comic|play|broadway|musical|baseball|football|boxing|cricket|world series|championship|derby|olympic|cartoon|animated)\b/i.test(l)).join("\n").slice(0, 5000);
}

export const DAY_SYSTEM = `You write one day of World War II as it was lived around the world, for someone reliving the war day by day.
Use ONLY the facts in the source text you're given (Wikipedia's entries for that day and month). Never add a fact,
name, number, price, quote or event that isn't in it. Present tense, as if it's happening today. Plain, vivid, short.
Reply with JSON only:
{"headline": "the day in under 12 words",
 "war": ["one sentence each: what happens in the war today"],
 "america": ["life and news in the United States today"],
 "britain": ["life and news in Britain today"],
 "world": ["anywhere else: Europe, Asia, the Pacific, Africa, the Americas"],
 "culture": ["what people are watching, hearing, reading or playing: films in cinemas, radio, songs, books, sport. From the
   month's culture lines too: something released earlier that month or the month before is still showing or playing now"],
 "scene": "3 or 4 sentences in the second person that put the reader in this day, built only from the facts above"}
Leave a list empty when the source has nothing for it. At most 5 items a list.`;

/** The instructions for one war ("one day of World War I as it was lived..."). */
export const daySystem = (war: WarId) => (war === "ww2" ? DAY_SYSTEM : DAY_SYSTEM.replace("one day of World War II", `one day of ${warMeta(war).short}`).replace("someone reliving the war", `someone reliving ${warMeta(war).short}`));

const cleanList = (x: unknown) => (Array.isArray(x) ? x.map((s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 300)).filter((s) => s.length > 3).slice(0, 5) : []);
export function readDayLife(raw: string, date: string, source: string): WarDayLife | null {
  try {
    const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const out: WarDayLife = { date, headline: String(j.headline || "").slice(0, 140), war: cleanList(j.war), america: cleanList(j.america), britain: cleanList(j.britain), world: cleanList(j.world), culture: cleanList(j.culture), scene: String(j.scene || "").replace(/\s+/g, " ").trim().slice(0, 900), source };
    return out.headline && (out.war.length + out.america.length + out.britain.length + out.world.length + out.culture.length) > 0 ? out : null;
  } catch { return null; }
}

/** The site's AI, asked for JSON, cool and careful (it's retelling sources, not inventing). */
export const siteAsk: Ask = async (messages) => {
  if (!process.env.OPENAI_API_KEY) throw new Error("off");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1", temperature: 0.2, max_tokens: 2500, response_format: { type: "json_object" }, messages }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`ai ${res.status}`);
  const payload: any = await res.json().catch(() => null);
  return String(payload?.choices?.[0]?.message?.content || "").trim();
};

export function registerWartimeDayRoutes(app: Express, auth: RequestHandler, settings: Settings, deps: { ask?: Ask; fetch?: Fetch } = {}) {
  const get: Fetch = deps.fetch ?? ((u, i) => fetch(u, i));
  const ask: Ask = deps.ask ?? siteAsk;
  const pages = new Map<string, { at: number; text: string }>();
  const wikitext = async (title: string): Promise<string> => {
    const hit = pages.get(title);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.text;
    const r = await get(`https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&formatversion=2&page=${encodeURIComponent(title)}`, { headers: { "User-Agent": "AriseToDo/1.0 (arisetodo.com)" }, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) throw new Error(`wikipedia ${r.status}`);
    const text = String((await r.json())?.parse?.wikitext ?? "");
    if (pages.size > 40) pages.clear();
    pages.set(title, { at: Date.now(), text });
    return text;
  };
  const making = new Map<string, Promise<WarDayLife | null>>();
  const make = async (date: string, level: "family" | "full", war: WarId): Promise<WarDayLife | null> => {
    const key = war === "ww2" ? `wartime_day:v1:${level}:${date}` : `wartime_day:v1:${war}:${level}:${date}`;
    const saved = await settings.getSetting(key).catch(() => null);
    if (saved) { try { return JSON.parse(saved) as WarDayLife; } catch { /* write it again */ } }
    const [now, before] = await Promise.all([wikitext(monthPage(date)), wikitext(monthPage(prevMonth(date))).catch(() => "")]);
    const day = daySection(now, date);
    if (!day) return null;
    const culture = [cultureLines(now), before ? cultureLines(before) : ""].filter(Boolean).join("\n");
    const raw = await ask([
      { role: "system", content: daySystem(war) + (level === "family" ? "\nKeep it family-friendly: no graphic detail of violence or atrocities; say what happened plainly and gently." : "") },
      { role: "user", content: `The day: ${date}.\n\nWikipedia's entries for this day (${monthPage(date)}):\n${day}\n\nThe culture lines of this month and the month before:\n${culture || "(none)"}` },
    ], true, { careful: true });
    const life = readDayLife(raw, date, `https://en.wikipedia.org/wiki/${encodeURIComponent(monthPage(date).replace(/ /g, "_"))}`);
    if (life) await settings.upsertSetting(key, JSON.stringify(life)).catch(() => {});
    return life;
  };
  app.get("/api/wartime/day", auth, async (req: any, res) => {
    const date = String(req.query?.date || "");
    const level = req.query?.level === "full" && req.user?.role !== "student" ? "full" : "family";
    const war: WarId = isWarId(req.query?.war) ? req.query.war : "ww2";
    if (!inWarOf(war, date)) { const w = warMeta(war); return res.status(400).json({ message: `Pick a day between ${spelled(w.start)} and ${spelled(w.end)}.` }); }
    const k = `${war}:${level}:${date}`;
    try {
      let job = making.get(k);
      if (!job) { job = make(date, level, war).finally(() => making.delete(k)); making.set(k, job); }
      const life = await job;
      res.set("Cache-Control", "private, max-age=3600");
      res.json({ life });
    } catch (e: any) {
      console.error("[wartime] day:", e?.message);
      res.status(503).json({ message: "This day couldn't be loaded. Try again in a moment." });
    }
  });
}

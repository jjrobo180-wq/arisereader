// Arise Arcade's Road trip shelf (shared/arcade/roadTrip.ts, shared/arcade/roadside.ts), premium:
//
//   POST /api/road-trip/pack   { mode, difficulty, avoid }           a fresh round of questions, written by the AI
//   POST /api/road-trip/story  { lat, lon, themes, told, long, more } a story about the place you're driving through
//
// Both are metered like every AI call (plans.aiMeter: Todo Super App Unlimited, or Free's few tries). A story uses
// only real sources: where you are comes from OpenStreetMap's Nominatim (kept per rough spot, about a kilometer, and
// never stored with who asked), what's around you from Wikipedia (its nearby-articles search and the place's own
// article), and, for news, a web search. The AI may only retell what those say, and each story lists them.
import type { Express, RequestHandler } from "express";
import { cleanPack, packPrompt, type RoadMode } from "@shared/arcade/roadTrip";
import { cleanStory, isRoadTheme, nextTheme, placeWords, roughFix, storyPrompt, validFix, type Material, type RoadTheme, type Source, type Story } from "@shared/arcade/roadside";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { plainError } from "./plainError";

const UA = "AriseRoadTrip/1.0 (+https://arisetodo.com; Roadside History in Todo Super App)";
const MODES: readonly RoadMode[] = ["songs", "movies", "people", "history", "facts"];
export type RoadAsk = (system: string, user: string, maxTokens: number) => Promise<string>;
export type Where = { town: string; county: string; state: string; country: string };
export type RoadDeps = {
  aiMeter: RequestHandler;
  ask?: RoadAsk;
  /** Tests: stand-ins for Nominatim, Wikipedia and the web search. */
  fetchJson?: (url: string) => Promise<any>;
  news?: (place: string) => Promise<{ headline: string; when: string; summary: string; url: string }[]>;
  configured?: () => boolean;
};

const askOpenAI: RoadAsk = async (system, user, maxTokens) => {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1", temperature: 0.6, max_tokens: maxTokens, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "The AI is busy right now. Try again in a minute." : "The AI couldn't help with that right now.");
  const payload: any = await res.json().catch(() => null);
  return String(payload?.choices?.[0]?.message?.content || "");
};
const getJson = async (url: string) => {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
};
const webNews = async (place: string) => {
  const { webAsk } = await import("./aiProvider");
  const raw = await webAsk("You find real, recent local news. Use only real stories you found with search.",
    `Find up to 3 notable news stories from the last 12 months about ${place} (the town, its county or nearby). Skip crime involving private people and anything gory. JSON: {"stories":[{"headline":"","when":"month and year","summary":"two neutral sentences","url":"the article's address"}]}`,
    { json: true, timeoutMs: 25_000 });
  try { const j = JSON.parse(raw); return Array.isArray(j?.stories) ? j.stories : []; } catch { return []; }
};

/** Where a point is, from Nominatim, kept per rough spot (about a kilometer) for a day. */
const whereCache = new Map<string, { at: number; where: Where }>();
export async function whereIs(lat: number, lon: number, fetchJson: (url: string) => Promise<any> = getJson): Promise<Where> {
  const r = roughFix({ lat, lon }), key = `${r.lat},${r.lon}`;
  const hit = whereCache.get(key);
  if (hit && Date.now() - hit.at < 86_400_000) return hit.where;
  const j = await fetchJson(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&addressdetails=1&lat=${r.lat}&lon=${r.lon}`);
  const a = j?.address ?? {};
  const where: Where = { town: a.city || a.town || a.village || a.hamlet || a.municipality || a.suburb || "", county: a.county || a.state_district || "", state: a.state || a.region || "", country: a.country || "" };
  whereCache.set(key, { at: Date.now(), where });
  if (whereCache.size > 3000) whereCache.delete(whereCache.keys().next().value!);
  return where;
}

const WIKI = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*";
const pageUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
/** Wikipedia's articles about a spot and its place: the place's own article, its county's, and articles nearby. */
export async function wikiAround(lat: number, lon: number, where: Where, theme: RoadTheme, fetchJson: (url: string) => Promise<any> = getJson): Promise<{ title: string; text: string }[]> {
  const titles: string[] = [];
  const add = (t: unknown) => { const s = String(t || "").trim(); if (s && !titles.includes(s) && !/^List of /.test(s)) titles.push(s); };
  const search = async (q: string, n: number) => {
    const j = await fetchJson(`${WIKI}&action=query&list=search&srlimit=${n}&srsearch=${encodeURIComponent(q)}`).catch(() => null);
    for (const r of j?.query?.search ?? []) add(r.title);
  };
  const r = roughFix({ lat, lon });
  const near = await fetchJson(`${WIKI}&action=query&list=geosearch&gsradius=10000&gslimit=15&gscoord=${r.lat}%7C${r.lon}`).catch(() => null);
  if (where.town && where.state) await search(`${where.town}, ${where.state}`, 1);
  if (where.county && where.state) await search(`${where.county}, ${where.state}`, 1);
  for (const g of near?.query?.geosearch ?? []) add(g.title);
  const place = [where.town || where.county, where.state].filter(Boolean).join(" ");
  if (place) {
    if (theme === "civil_rights") await search(`${place} civil rights OR segregation OR lynching OR enslaved OR "Native American"`, 4);
    if (theme === "entertainment") await search(`${place} born musician OR actor OR singer OR athlete OR filmed`, 4);
    if (theme === "history") await search(`history of ${place}`, 2);
  }
  if (!titles.length) return [];
  // Wikipedia gives many articles' opening sections at once, but a whole article only one at a time: the first two
  // (the place and its county, or the nearest) are read further, into their history.
  const byTitle = new Map<string, string>();
  const keep = (pages: any[]) => { for (const p of pages ?? []) if (p?.extract) byTitle.set(String(p.title), String(p.extract).replace(/\n{2,}/g, "\n").trim()); };
  const intro = await fetchJson(`${WIKI}&action=query&prop=extracts&explaintext=1&exintro=1&exlimit=20&redirects=1&titles=${encodeURIComponent(titles.slice(0, 12).join("|"))}`).catch(() => null);
  keep(intro?.query?.pages);
  for (const t of titles.slice(0, 2)) {
    const full = await fetchJson(`${WIKI}&action=query&prop=extracts&explaintext=1&exchars=4500&redirects=1&titles=${encodeURIComponent(t)}`).catch(() => null);
    keep(full?.query?.pages);
  }
  // Keep the order: the place, its county, what's nearby, then the theme's search.
  const norm = (t: string) => t.toLowerCase();
  return titles.map((t) => [...byTitle.entries()].find(([k]) => norm(k) === norm(t))).filter((x): x is [string, string] => !!x && x[1].length > 200).map(([title, text]) => ({ title, text }));
}

const packLimits = createAttemptLimiter({ max: 40, windowMs: 10 * 60_000 });
const storyLimits = createAttemptLimiter({ max: 30, windowMs: 10 * 60_000 });
const list = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => String(x ?? "").slice(0, max)).filter(Boolean).slice(-n) : []);

export function registerRoadTripRoutes(app: Express, authMiddleware: RequestHandler, deps: RoadDeps) {
  const ask = deps.ask ?? askOpenAI, fetchJson = deps.fetchJson ?? getJson, news = deps.news ?? webNews;
  const configured = deps.configured ?? (() => !!process.env.OPENAI_API_KEY);
  const tooMany = (lim: typeof packLimits, req: any, res: any) => {
    const who = `u${req.user.id}`, wait = lim.retryAfter(who);
    if (wait > 0) { res.status(429).json({ message: `That's a lot in a short time. Try again in ${waitWords(wait)}.` }); return true; }
    lim.fail(who); return false;
  };

  app.post("/api/road-trip/pack", authMiddleware, deps.aiMeter, async (req: any, res) => {
    if (!req.user?.id) return res.status(401).json({ message: "Sign in first." });
    if (!configured()) return res.status(503).json({ message: "Fresh questions aren't set up on this site yet." });
    const mode = String(req.body?.mode || "") as RoadMode;
    if (!MODES.includes(mode)) return res.status(400).json({ message: "Unknown game." });
    const difficulty = ["easy", "medium", "hard"].includes(req.body?.difficulty) ? req.body.difficulty : "medium";
    const avoid = list(req.body?.avoid, 120, 120);
    if (tooMany(packLimits, req, res)) return;
    try {
      const p = packPrompt(mode, difficulty, avoid);
      const text = await ask(p.system, p.user, 3500);
      let raw: unknown; try { raw = JSON.parse(text); } catch { return res.status(502).json({ message: "The new questions couldn't be read. Keep playing, and try again in a bit." }); }
      res.json({ questions: cleanPack(raw, mode, avoid) });
    } catch (e: any) {
      res.status(502).json({ message: plainError(e, "New questions couldn't be made right now.") });
    }
  });

  app.post("/api/road-trip/story", authMiddleware, deps.aiMeter, async (req: any, res) => {
    if (!req.user?.id) return res.status(401).json({ message: "Sign in first." });
    if (!configured()) return res.status(503).json({ message: "Roadside History isn't set up on this site yet." });
    const fix = { lat: Number(req.body?.lat), lon: Number(req.body?.lon) };
    if (!validFix(fix)) return res.status(400).json({ message: "Your location didn't come through. Check that location is on for the app." });
    const themes = (Array.isArray(req.body?.themes) ? req.body.themes : []).filter(isRoadTheme) as RoadTheme[];
    const last = isRoadTheme(req.body?.lastTheme) ? req.body.lastTheme as RoadTheme : null;
    const theme: RoadTheme = isRoadTheme(req.body?.theme) ? req.body.theme : nextTheme(themes, last);
    const told = list(req.body?.told, 40, 90);
    const more = String(req.body?.more || "").slice(0, 90);
    const keep = list(req.body?.sources, 6, 200);
    if (tooMany(storyLimits, req, res)) return;
    try {
      const where = await whereIs(fix.lat, fix.lon, fetchJson).catch(() => ({ town: "", county: "", state: "", country: "" }));
      const place = placeWords(where) || "the open road";
      const sources: Source[] = [], material: Material[] = [];
      const push = (s: Source, text: string) => { sources.push(s); material.push({ n: sources.length, title: s.title, text }); };
      if (theme === "news" && !more) {
        for (const n of (await news(place).catch(() => [])).slice(0, 3)) {
          const url = /^https?:\/\//.test(String(n?.url)) ? String(n.url) : "";
          if (n?.headline && n?.summary) push({ title: String(n.headline).slice(0, 160), url, kind: "news" }, `${n.when ? `(${n.when}) ` : ""}${n.summary}`);
        }
      }
      const wiki = await wikiAround(fix.lat, fix.lon, where, theme, fetchJson);
      // "Tell me more": the articles the last story used come first.
      const ordered = keep.length ? [...wiki.filter((w) => keep.includes(w.title)), ...wiki.filter((w) => !keep.includes(w.title))] : wiki;
      for (const w of ordered.slice(0, 7)) push({ title: w.title, url: pageUrl(w.title), kind: "wikipedia" }, w.text);
      if (!material.length) return res.status(404).json({ message: "There's nothing written about this stretch of road yet. A story comes at the next town." , place });
      const p = storyPrompt({ place, theme, material, told, long: !!req.body?.long, more: more || undefined });
      const text = await ask(p.system, p.user, 1100);
      let raw: any; try { raw = JSON.parse(text); } catch { return res.status(502).json({ message: "That story couldn't be read. The next one is coming." }); }
      const story: Story | null = cleanStory(raw, sources, place, theme);
      if (!story) return res.status(502).json({ message: "That story didn't come out right. The next one is coming." });
      res.json({ story, where });
    } catch (e: any) {
      res.status(502).json({ message: plainError(e, "The next story couldn't be found right now.") });
    }
  });
}

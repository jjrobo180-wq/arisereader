// Arise Screen's server side (shared/screenFeed.ts has the algorithm). Titles, posters and trailers come from TMDB
// (themoviedb.org), with the key in TMDB_API_KEY (a v3 key or a v4 read token); the key never reaches the app.
// With no key, Apple's free catalog is used instead (server/screenApple.ts), so Screen works either way.
//   GET  /api/screen/status                 { ready }: whether a TMDB key is set
//   GET  /api/screen/list?lane=&kind=&genre=&from=&page=   a page of cards for one lane
//   GET  /api/screen/search?q=              movies and shows matching a search
//   GET  /api/screen/title/:key             trailer, runtime, cast, where to stream, rating
//   GET  /api/screen/player/:video          a small page that plays a YouTube trailer (the app's own origin can't
//                                           embed YouTube's player, so it embeds this page from ours)
//   GET/PUT /api/screen/profile             what the feed learned and the watchlist, on the account for every device
// Student accounts only get family-friendly titles, whatever they ask for.
import type { Express, RequestHandler } from "express";
import {
  GENRES, SAFE_GENRES, adultCert, bestTrailer, certOf, cleanProfile, isFamily, mergeProfiles, parseKey, runtimeText, toTitle,
  type GenreId, type ScreenDetails, type ScreenKind, type ScreenProfile, type ScreenTitle,
} from "../shared/screenFeed";
import { createAppleCatalog } from "./screenApple";

type Settings = { getSetting(key: string): Promise<string | null | undefined>; upsertSetting(key: string, value: string): Promise<unknown> };
const API = "https://api.themoviedb.org/3";
const parse = <T,>(s: string | null | undefined, d: T): T => { try { return s ? (JSON.parse(s) as T) : d; } catch { return d; } };

export const tmdbKey = () => (process.env.TMDB_API_KEY || process.env.TMDB_READ_TOKEN || "").trim();

/** A small cache, so a thousand people scrolling the same trending page cost one call. */
function cache<T>(max: number, ttl: number) {
  const m = new Map<string, { at: number; v: T }>();
  return {
    get(k: string, now = Date.now()) { const e = m.get(k); if (!e || now - e.at > ttl) return undefined; m.delete(k); m.set(k, e); return e.v; },
    set(k: string, v: T, now = Date.now()) { m.set(k, { at: now, v }); while (m.size > max) m.delete(m.keys().next().value as string); },
  };
}

export function registerScreenRoutes(app: Express, auth: RequestHandler, settings: Settings, fetcher: typeof fetch = fetch, now: () => number = Date.now) {
  const lists = cache<ScreenTitle[]>(3000, 6 * 3600_000);
  const details = cache<ScreenDetails & { adult: boolean }>(8000, 24 * 3600_000);
  const tmdb = async (path: string, query: Record<string, string | number | undefined> = {}) => {
    const key = tmdbKey();
    if (!key) throw Object.assign(new Error("not set up"), { status: 503 });
    const u = new URL(API + path);
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "") u.searchParams.set(k, String(v));
    u.searchParams.set("include_adult", "false");
    u.searchParams.set("language", "en-US");
    const bearer = key.length > 40;
    if (!bearer) u.searchParams.set("api_key", key);
    const r = await fetcher(u.toString(), { headers: { accept: "application/json", ...(bearer ? { authorization: `Bearer ${key}` } : {}) }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw Object.assign(new Error(`TMDB ${r.status}`), { status: r.status === 404 ? 404 : 502 });
    return r.json() as Promise<any>;
  };
  const isStudent = (req: any) => req.user?.role === "student";
  // No TMDB key on the server: Apple's free catalog (server/screenApple.ts) stands in, so Screen always works.
  const apple = createAppleCatalog(fetcher);
  const fail = (res: any, e: any) => res.status(e?.status === 503 ? 503 : e?.status === 404 ? 404 : 502).json({ message: e?.status === 503 ? "Arise Screen isn't set up yet." : "Couldn't load movies right now." });
  const tvOrMovie = (v: unknown): ScreenKind => (v === "tv" ? "tv" : "movie");
  const genreOf = (v: unknown) => GENRES.find((g) => g.id === v);
  const pageOf = (v: unknown) => Math.max(1, Math.min(50, Math.floor(Number(v)) || 1));

  app.get("/api/screen/status", (_req, res) => { res.set("Cache-Control", "no-store"); res.json({ ready: true, source: tmdbKey() ? "tmdb" : "apple" }); });

  app.get("/api/screen/list", auth, async (req: any, res) => {
    const lane = String(req.query.lane || "trend");
    let kind = tvOrMovie(req.query.kind);
    const page = pageOf(req.query.page);
    const student = isStudent(req);
    let g = genreOf(req.query.genre);
    if (student && g && !SAFE_GENRES.includes(g.id)) g = genreOf("family");
    if (g && !g[kind]) kind = kind === "movie" ? "tv" : "movie";
    const from = parseKey(String(req.query.from || ""));
    if (!tmdbKey()) {
      try { return res.json({ items: await apple.list({ lane, genre: g?.id, from: from ? String(req.query.from) : undefined, page, student }) }); } catch (e) { return fail(res, e); }
    }
    const cacheKey = `${lane}|${kind}|${g?.id || ""}|${from ? `${from.kind}${from.id}` : ""}|${page}|${student ? 1 : 0}`;
    const hit = lists.get(cacheKey, now());
    if (hit) return res.json({ items: hit });
    try {
      // Students: discover with the family genres and (for movies) PG-13 and under, for every lane.
      const safe = student ? { certification_country: kind === "movie" ? "US" : undefined, "certification.lte": kind === "movie" ? "PG-13" : undefined, with_genres: g ? g[kind] : (kind === "movie" ? "10751|16" : "10751|10762|16"), without_genres: "27|53|80|10752" } : {};
      let json: any;
      let k: ScreenKind | undefined = kind;
      if (lane === "seed" && from && !student) json = await tmdb(`/${from.kind}/${from.id}/recommendations`, { page }), k = from.kind;
      else if (lane === "trend" && !student) json = await tmdb(`/trending/${kind}/week`, { page }), k = kind;
      else json = await tmdb(`/discover/${kind}`, {
        page, sort_by: lane === "explore" && page % 3 === 0 ? "vote_average.desc" : "popularity.desc",
        "vote_count.gte": lane === "explore" ? 300 : 80, with_genres: g?.[kind] || undefined, ...safe,
      });
      let items = (Array.isArray(json?.results) ? json.results : []).map((r: any) => toTitle(r, k)).filter(Boolean) as ScreenTitle[];
      if (student) items = items.filter(isFamily);
      lists.set(cacheKey, items, now());
      res.json({ items });
    } catch (e) { fail(res, e); }
  });

  app.get("/api/screen/search", auth, async (req: any, res) => {
    const q = String(req.query.q || "").trim().slice(0, 100);
    if (!q) return res.json({ items: [] });
    if (!tmdbKey()) { try { return res.json({ items: await apple.search(q, isStudent(req)) }); } catch (e) { return fail(res, e); } }
    try {
      const json = await tmdb("/search/multi", { query: q, page: 1 });
      let items = (json?.results || []).map((r: any) => toTitle(r)).filter(Boolean) as ScreenTitle[];
      if (isStudent(req)) items = items.filter(isFamily);
      res.json({ items: items.slice(0, 20) });
    } catch (e) { fail(res, e); }
  });

  app.get("/api/screen/title/:key", auth, async (req: any, res) => {
    const k = parseKey(req.params.key);
    if (!k) return res.status(400).json({ message: "Which title?" });
    if (!tmdbKey()) {
      try { const d = await apple.details(req.params.key, isStudent(req)); return d ? res.json(d) : res.status(404).json({ message: "Not available." }); } catch (e) { return fail(res, e); }
    }
    let d = details.get(req.params.key, now());
    try {
      if (!d) {
        const extra = k.kind === "movie" ? "videos,credits,release_dates,watch/providers" : "videos,aggregate_credits,content_ratings,watch/providers";
        const json = await tmdb(`/${k.kind}/${k.id}`, { append_to_response: extra });
        const cert = certOf(k.kind, json);
        const credits = json?.credits?.cast || json?.aggregate_credits?.cast || [];
        const where = json?.["watch/providers"]?.results?.US?.flatrate || [];
        d = {
          trailer: bestTrailer(json?.videos), runtime: runtimeText(k.kind, json), cert, tagline: String(json?.tagline || "").slice(0, 200),
          cast: credits.slice(0, 6).map((c: any) => String(c?.name || "")).filter(Boolean),
          where: where.slice(0, 6).map((p: any) => String(p?.provider_name || "")).filter(Boolean),
          adult: !!json?.adult || adultCert(cert),
        };
        details.set(req.params.key, d, now());
      }
      if (isStudent(req) && d.adult) return res.status(404).json({ message: "Not available." });
      const { adult: _a, ...out } = d;
      res.json(out);
    } catch (e) { fail(res, e); }
  });

  // The trailer player. Only an 11-character YouTube id goes in, so nothing else can be put on the page.
  app.get("/api/screen/player/:video", (req, res) => {
    const v = String(req.params.video || "");
    if (!/^[A-Za-z0-9_-]{11}$/.test(v)) return res.status(400).end();
    const mute = req.query.mute === "0" ? 0 : 1;
    res.set("Content-Type", "text/html; charset=utf-8");
    res.set("Cache-Control", "public, max-age=86400");
    res.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.removeHeader("X-Frame-Options");
    res.set("Content-Security-Policy", "default-src 'none'; frame-src https://www.youtube-nocookie.com https://www.youtube.com; style-src 'unsafe-inline'; frame-ancestors *");
    res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trailer</title><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="https://www.youtube-nocookie.com/embed/${v}?autoplay=1&playsinline=1&mute=${mute}&rel=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Trailer"></iframe></body></html>`);
  });

  const uid = (req: any) => Number(req.user?.id) || 0;
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };
  app.get("/api/screen/profile", auth, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    const saved = await settings.getSetting(`screen_profile:${uid(req)}`).catch(() => "");
    const p = saved ? cleanProfile(parse(saved, null), now()) : null;
    if (p && isStudent(req)) p.familyOnly = true;
    res.json({ profile: p });
  });
  app.put("/api/screen/profile", auth, async (req: any, res) => {
    const mine = cleanProfile(req.body?.profile, now());
    if (isStudent(req)) mine.familyOnly = true;
    try {
      const out = await serial(async () => {
        const saved = await settings.getSetting(`screen_profile:${uid(req)}`);
        const merged: ScreenProfile = saved ? mergeProfiles(mine, cleanProfile(parse(saved, null), now())) : mine;
        await settings.upsertSetting(`screen_profile:${uid(req)}`, JSON.stringify(merged));
        return merged;
      });
      res.json({ profile: out });
    } catch { res.status(503).json({ message: "Couldn't save right now." }); }
  });
}

export type { GenreId };

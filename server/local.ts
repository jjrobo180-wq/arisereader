// Arise Local (shared/local.ts): places near you, Arise's own reviews, and plan-a-day with Ari.
//
//   GET    /api/local/nearby?lat&lon&cats&km   places of those kinds around a point, top rated first
//   GET    /api/local/search?q&lat&lon         places by name or kind near a point
//   GET    /api/local/where?q                  a city or address to search around
//   GET    /api/local/place/:id                one place, its rating and its reviews
//   POST   /api/local/reviews/:id              write or change your review of a place (1-5 stars and words)
//   DELETE /api/local/reviews/:id              take your review down
//   POST   /api/local/plan                     Ari plans a day from real places nearby
//
// Places are OpenStreetMap's (Overpass and Nominatim, kept a while so their free servers aren't asked twice).
// Dec 13, 2026 ("loads forever then says places couldn't load"): Overpass is often slow or busy, so its mirrors are
// asked one after another (not all at once), Nominatim answers if Overpass hasn't in a few seconds, places are kept
// in the shared store (both servers, and through restarts), and a place opens from Nominatim's quick lookup.
// Jan 1, 2027 ("it only shows 3 places I want everything Google offers and more"): many more kinds and tags per kind
// (shared/local.ts FILTERS), the search widens from 3 km to 8, 15 and 25 km until there are 40 places (up to 150 come
// back, one Overpass query per step, kept by area and kinds), a list from the Nominatim backup says more are coming
// (the app asks again) and Overpass is asked again for it in the background, and search finds kinds ("pizza", "gas",
// "pharmacy") as well as names, from Overpass and Nominatim together.
// Reviews are in the local_reviews table (migrations/arise_local.sql), one per person per place, checked
// for hate, threats and sexual content before they're shown.
import type { Express, RequestHandler } from "express";
import {
  answersSearch, boxAround, catsOfTags, cleanPlan, cleanPlanAsk, cleanReviewInput, dedupePlaces, isLocalCat, isPlaceId, authorName, kindWords, kmBetween,
  nameWords, nearbyQuery, placeFromOsm, placeQuery, placesFromOsm, planPrompt, quickEnough, rankPlaces, rankSearch, ratingSummary, searchIntent, searchQuery, widenSearch,
  ENOUGH_PLACES, EVERYDAY_CATS, LOCAL_CATS, MAX_PLACES, RADIUS_STEPS, type LocalCat, type Place, type Review,
} from "../shared/local";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { AUTO_HIDE_REPORTS, cleanCouponInput, cleanDealInput, cleanReport, rankCoupons, rankDeals, type Coupon, type Deal } from "../shared/localDeals";
import type { KV } from "./podcastDirectory";

export const OSM_CREDIT = "Places © OpenStreetMap contributors (ODbL)";
const UA = "AriseLocal/1.0 (+https://arisetodo.com; places for Todo Super App)";
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];

export type LocalDeps = {
  getAdminSupabase: () => any;
  nameOf: (userId: number) => Promise<string>;
  aiMeter: RequestHandler;
  /** Tests: stand-ins for OpenStreetMap, the words check and Ari. */
  overpass?: (q: string) => Promise<any>;
  /** How long a first-radius list must wait before any count is good enough to show (default 6 s), and how long the
   *  app's follow-up ask waits for the fuller list (default 10 s). Tests make them short. */
  quickAfterMs?: number; followUpWaitMs?: number;
  nominatim?: (url: string) => Promise<any>;
  moderate?: (text: string) => Promise<{ ok: boolean; reason?: string }>;
  plan?: (prompt: string) => Promise<any>;
  now?: () => number;
  /** Places kept where every server can read them (podcast_cache). Without it they're kept in memory only. */
  kv?: KV;
  /** How long Overpass gets before Nominatim is asked too (ms). */
  backupAfterMs?: number;
};

export const BUSY = "Places couldn't load right now. Try again in a minute.";
const hostOf = (url: string) => { try { return new URL(url).host; } catch { return url; } };
const why = (e: any) => String(e?.name === "AbortError" ? "stopped" : e?.message || e).slice(0, 120);

/** Asks the same thing of several servers, one after another: the next starts when one fails or after `stagger` ms,
 *  and the first answer wins (the rest are stopped). Fails with every server's reason, or after `deadline` ms. */
export function firstMirror<T>(urls: string[], ask: (url: string, signal: AbortSignal) => Promise<T>, opts: { stagger?: number; deadline?: number } = {}): Promise<T> {
  const stop = new AbortController(), reasons: string[] = [], timers: ReturnType<typeof setTimeout>[] = [];
  return new Promise<T>((resolve, reject) => {
    let next = 0, open = 0, done = false;
    const end = (fn: () => void) => { if (done) return; done = true; timers.forEach(clearTimeout); stop.abort(); fn(); };
    const launch = () => {
      if (done || next >= urls.length) return;
      const url = urls[next++]; open++;
      ask(url, stop.signal).then((v) => end(() => resolve(v)), (e) => {
        open--; if (done) return;
        reasons.push(`${hostOf(url)}: ${why(e)}`);
        if (next < urls.length) launch(); else if (!open) end(() => reject(new Error(reasons.join("; "))));
      });
    };
    launch();
    for (let i = 1; i < urls.length; i++) timers.push(setTimeout(launch, (opts.stagger ?? 2500) * i));
    timers.push(setTimeout(() => end(() => reject(new Error(`no answer in ${opts.deadline ?? 12_000}ms${reasons.length ? `; ${reasons.join("; ")}` : ""}`))), opts.deadline ?? 12_000));
  });
}

/** The main answer, unless it's slow: after `ms` (or as soon as main fails) the backup is asked too, and the first
 *  usable answer wins. Main's answer always counts (no places is an answer); the backup's must be `usable`. */
export function hedged<T>(main: Promise<T>, backup: () => Promise<T>, ms: number, usable: (v: T) => boolean): Promise<{ value: T; from: "main" | "backup" }> {
  return new Promise((resolve, reject) => {
    let done = false, started = false, mainErr: any = null, backupState: "waiting" | "empty" | "failed" = "waiting", spare: T | undefined;
    const timer = setTimeout(() => start(), Math.max(0, ms));
    const finish = (fn: () => void) => { if (done) return; done = true; clearTimeout(timer); fn(); };
    const start = () => {
      if (started || done) return; started = true;
      backup().then((v) => {
        if (usable(v)) return finish(() => resolve({ value: v, from: "backup" }));
        backupState = "empty"; spare = v;
        if (mainErr) finish(() => resolve({ value: v, from: "backup" }));
      }, () => { backupState = "failed"; if (mainErr) finish(() => reject(mainErr)); });
    };
    main.then((v) => finish(() => resolve({ value: v, from: "main" })), (e) => {
      mainErr = e || new Error(BUSY);
      if (!started) start();
      else if (backupState === "empty") finish(() => resolve({ value: spare as T, from: "backup" }));
      else if (backupState === "failed") finish(() => reject(mainErr));
    });
  });
}

async function overpassLive(q: string): Promise<any> {
  try {
    return await firstMirror(OVERPASS, async (url, signal) => {
      const r = await fetch(url, { method: "POST", headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ data: q }).toString(), signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (!Array.isArray(j?.elements)) throw new Error("bad answer");
      // A query that ran out of time or memory still answers 200, with a note and some or none of the places.
      if (/runtime error|timed out|out of memory/i.test(String(j?.remark || ""))) throw new Error(String(j.remark).slice(0, 120));
      return j;
    }, { stagger: 1500, deadline: 10_000 });
  } catch (e) {
    console.warn("[local] overpass:", String((e as any)?.message || e).slice(0, 400));
    throw new Error(BUSY);
  }
}
// Nominatim allows one request a second from the whole site; each server keeps to that.
let nominatimNext = 0;
async function nominatimLive(url: string): Promise<any> {
  const at = Date.now(), wait = Math.max(0, nominatimNext - at);
  if (wait > 8000) throw new Error("Search is busy. Try again in a few seconds.");
  nominatimNext = Math.max(at, nominatimNext) + 1100;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://arisetodo.com/" }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) { console.warn("[local] nominatim:", r.status); throw new Error("Search couldn't load right now. Try again in a minute."); }
  return r.json();
}
export async function planWithOpenAI(prompt: string): Promise<any> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1-mini", temperature: 0.4, max_tokens: 700, response_format: { type: "json_object" }, messages: [
      { role: "system", content: "You plan days out for families and friends. You choose only from the real places you are given, by their ids, and you never invent places, prices or deals." },
      { role: "user", content: prompt },
    ] }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "Ari is busy. Try again in a minute." : "Ari couldn't plan that. Try again.");
  const payload: any = await res.json().catch(() => null);
  return JSON.parse(String(payload?.choices?.[0]?.message?.content || "{}"));
}

/** Nominatim's answer as Places (it gives the OpenStreetMap id and kind of each): only real venues, the kinds we
 *  know or any shop, office, workshop, health or tourism place. `prefer`: the kinds asked for; `keep`: a search's test. */
export function placesFromNominatim(list: any, from: { lat: number; lon: number }, opts: { prefer?: LocalCat[]; keep?: (tags: Record<string, string>) => boolean } = {}): Place[] {
  const out: Place[] = [];
  for (const x of Array.isArray(list) ? list : []) {
    const type = x?.osm_type === "node" ? "node" : x?.osm_type === "way" ? "way" : x?.osm_type === "relation" ? "relation" : "";
    const cls = String(x?.class || x?.category || ""), kind = String(x?.type || "");
    if (!type || !/^[a-z_:]{2,30}$/.test(cls) || !kind) continue;
    const name = String(x?.namedetails?.name || x?.name || String(x?.display_name || "").split(",")[0] || "");
    const a = x?.address || {};
    const tags: Record<string, string> = {
      ...(x?.extratags && typeof x.extratags === "object" ? x.extratags : {}), name, [cls]: kind,
      ...(a.road ? { "addr:street": a.road } : {}), ...(a.house_number ? { "addr:housenumber": a.house_number } : {}), ...(a.city || a.town || a.village ? { "addr:city": a.city || a.town || a.village } : {}),
      ...(a.state ? { "addr:state": a.state } : {}), ...(a.postcode ? { "addr:postcode": a.postcode } : {}),
    };
    if (!catsOfTags(tags).length && !/^(shop|tourism|healthcare|office|craft|leisure|historic)$/.test(cls)) continue;
    if (opts.keep && !opts.keep(tags)) continue;
    const p = placeFromOsm({ type, id: Number(x?.osm_id), lat: Number(x?.lat), lon: Number(x?.lon), tags }, from, opts.prefer);
    if (p && !out.some((o) => o.id === p.id)) out.push(p);
  }
  return out.sort((a, b) => (a.km ?? 0) - (b.km ?? 0));
}

export function registerLocalRoutes(app: Express, authMiddleware: RequestHandler, deps: LocalDeps) {
  const now = deps.now ?? Date.now;
  const overpass = deps.overpass ?? overpassLive;
  const nominatim = deps.nominatim ?? nominatimLive;
  const moderate = deps.moderate ?? (async (t: string) => (await import("./socialModeration")).moderateText(t));
  const plan = deps.plan ?? (process.env.OPENAI_API_KEY ? planWithOpenAI : undefined);
  const db = () => deps.getAdminSupabase();
  const uid = (req: any): number | null => { const n = Number(req.user?.id); return Number.isSafeInteger(n) && n > 0 ? n : null; };
  const fail = (res: any, e: any, what: string) => { const msg = String(e?.message || ""); console.error(`[local] ${what}:`, msg); res.status(502).json({ message: /^[A-Z][^]{5,120}\.$/.test(msg) ? msg : "That didn't load. Try again in a minute." }); };

  // Answers from OpenStreetMap are kept 6 hours (places barely change) and shared by people asking at once.
  const cache = new Map<string, { at: number; body: any }>();
  const inflight = new Map<string, Promise<any>>();
  const cached = async (key: string, ms: number, get: () => Promise<any>) => {
    const hit = cache.get(key);
    if (hit && now() - hit.at < ms) return hit.body;
    if (!inflight.has(key)) inflight.set(key, get().then((body) => { cache.set(key, { at: now(), body }); if (cache.size > 3000) for (const k of Array.from(cache.keys()).slice(0, 500)) cache.delete(k); return body; }).finally(() => inflight.delete(key)));
    return inflight.get(key)!;
  };
  // Nominatim allows about one search a second for the whole site: each person gets 20 a minute.
  const searches = createAttemptLimiter({ max: 20, windowMs: 60_000, now });
  const writes = createAttemptLimiter({ max: 10, windowMs: 10 * 60_000, now });

  const point = (q: any) => { const lat = Number(q?.lat), lon = Number(q?.lon); return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null; };
  /** Arise ratings for some places, by id. */
  const ratingsFor = async (ids: string[]): Promise<Map<string, { avg: number; count: number }>> => {
    const out = new Map<string, { avg: number; count: number }>();
    if (!ids.length) return out;
    const { data, error } = await db().from("local_reviews").select("place_id, rating").in("place_id", ids.slice(0, 300)).eq("hidden", false);
    if (error) { console.error("[local] ratings:", error.message); return out; }
    const by = new Map<string, number[]>();
    for (const r of data || []) by.set(r.place_id, [...(by.get(r.place_id) || []), Number(r.rating)]);
    for (const [id, list] of Array.from(by)) { const s = ratingSummary(list); if (s.count) out.set(id, { avg: s.avg, count: s.count }); }
    return out;
  };
  const withRatings = async (list: Place[]) => { const r = await ratingsFor(list.map((p) => p.id)); return list.map((p) => (r.has(p.id) ? { ...p, rating: r.get(p.id)! } : p)); };
  // Places near a point (rounded to about 1 km) for some kinds, kept a day in memory and in the shared store; a list
  // from the backup counts as new for an hour (Overpass's fuller list replaces it when it comes).
  const HOUR = 3600_000, DAY = 24 * HOUR;
  /** `part`: the first radius's list, shown early while the search keeps widening (the full list replaces it). */
  type Kept = { places: Place[]; src: "osm" | "nominatim"; at: number; km: number; part?: boolean };
  const fresh = (k: Kept | null | undefined): boolean => !!k && now() - k.at < (k.part ? 2 * 60_000 : k.src === "osm" ? DAY : HOUR);
  /** The full widening search still running for a place, so the app's follow-up ask gets it instead of a new one. */
  const widenRun = new Map<string, Promise<Kept>>();
  const near = new Map<string, Kept>(), nearAsking = new Map<string, Promise<Kept>>();
  const keep = (key: string, k: Kept) => {
    const had = near.get(key);
    if ((k.src === "nominatim" || k.part) && had?.src === "osm" && !had.part && fresh(had)) return;
    near.set(key, k);
    if (k.part) return; // only the full list goes in the shared store
    if (near.size > 2000) for (const x of Array.from(near.keys()).slice(0, 300)) near.delete(x);
    void deps.kv?.set(key, { places: k.places, src: k.src, at: k.at, km: k.km }).catch(() => {});
  };
  const shared = async (key: string): Promise<Kept | null> => {
    const hit = await deps.kv?.get(key).catch(() => null);
    const v = hit?.value;
    return v && Array.isArray(v.places) ? { places: v.places, src: v.src === "nominatim" ? "nominatim" : "osm", at: Number(v.at) || hit!.at, km: Number(v.km) || 0 } : null;
  };
  /** The backup: Nominatim's search by kind ("[restaurant]") inside an 8 km box, a few words, one at a time. */
  const BACKUP_KM = 8;
  const byWords = async (cats: LocalCat[], c: { lat: number; lon: number }, over: () => boolean): Promise<Place[]> => {
    const [s, w, n, e] = boxAround(c.lat, c.lon, BACKUP_KM), out = new Map<string, Place>();
    let answered = false;
    for (const word of kindWords(cats, 6)) {
      if (over()) break; // Overpass answered after all
      try {
        const list = await nominatim(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: `[${word}]`, format: "jsonv2", limit: "50", bounded: "1", viewbox: `${w},${n},${e},${s}`, addressdetails: "1", extratags: "1", namedetails: "1" })}`);
        answered = true;
        for (const p of placesFromNominatim(list, c, { prefer: cats })) if (!out.has(p.id)) out.set(p.id, p);
      } catch { /* the next word may still answer */ }
    }
    if (!answered) throw new Error(BUSY);
    return dedupePlaces(Array.from(out.values()));
  };
  /** Overpass, wider and wider from `start` km until there are enough places (shared/local.ts widenSearch). */
  /** The full search, and an early answer: the first radius's list once it's good enough (shared/local.ts
   *  quickEnough), so the app shows places in seconds while the search keeps widening for the fuller list. */
  const widening = (kinds: LocalCat[], c: { lat: number; lon: number }, start: number): { full: Promise<Kept>; early: Promise<Kept> } => {
    const t0 = now();
    let early!: (k: Kept) => void;
    const earlyP = new Promise<Kept>((r) => { early = r; });
    const full = widenSearch((km) => overpass(nearbyQuery(kinds, c.lat, c.lon, km, MAX_PLACES)).then((a) => placesFromOsm(a, c, MAX_PLACES * 2, { prefer: kinds })),
      { start, enough: ENOUGH_PLACES, max: MAX_PLACES, budgetMs: 18_000, onStep: (r) => { if (quickEnough(r.places.length, now() - t0, deps.quickAfterMs ?? 6000)) early({ places: r.places, src: "osm", at: now(), km: r.km, part: true }); } })
      .then((r): Kept => ({ places: r.places, src: "osm", at: now(), km: r.km }));
    return { full, early: earlyP };
  };
  /** Asks the map servers for a fresh list (one ask per place at a time); keeps it when it comes. Without `backup`
   *  (a refresh nobody waits for) only Overpass is asked. */
  const live = (key: string, kinds: LocalCat[], c: { lat: number; lon: number }, start: number, backup = true): Promise<Kept> => {
    if (!nearAsking.has(key)) nearAsking.set(key, (async (): Promise<Kept> => {
      const run = widening(kinds, c, start);
      widenRun.set(key, run.full);
      run.full.then((k) => keep(key, k), () => {}).finally(() => { if (widenRun.get(key) === run.full) widenRun.delete(key); }); // even when an early list answers first, the full one is kept for next time
      if (!backup) return await run.full;
      // The first of: the full list, or the first radius's list once it's good enough.
      const main = Promise.race([run.full, run.early]);
      main.then((k) => { if (k.part) keep(key, k); }, () => {});
      let over = false;
      try {
        const { value } = await hedged(main, () => byWords(kinds, c, () => over).then((places): Kept => ({ places, src: "nominatim", at: now(), km: BACKUP_KM })), deps.backupAfterMs ?? 4000, (k) => k.places.length > 0);
        if (value.src === "nominatim") keep(key, value);
        return value;
      } catch (e) {
        console.error("[local] nearby:", String((e as any)?.message || e));
        throw new Error(BUSY);
      } finally { over = true; }
    })().finally(() => nearAsking.delete(key)));
    return nearAsking.get(key)!;
  };
  /** Places of some kinds around a point, nearest first (up to 150), how far the search reached, and whether a
   *  fuller list is on its way (the quick backup answered). */
  const nearby = async (cats: LocalCat[], at: { lat: number; lon: number }, start: number = RADIUS_STEPS[0]): Promise<{ places: Place[]; km: number; more: boolean }> => {
    const kinds = Array.from(new Set(cats)).sort() as LocalCat[];
    const c = { lat: Math.round(at.lat * 100) / 100, lon: Math.round(at.lon * 100) / 100 };
    const key = `local:n2:${kinds.join(",")}:${c.lat},${c.lon}:${start}`;
    let kept: Kept | undefined = near.get(key);
    // An early list, and the app's follow-up ask: wait a little for the full list that's still coming.
    if (kept?.part && widenRun.has(key)) {
      const full = await Promise.race([widenRun.get(key)!.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), deps.followUpWaitMs ?? 10_000))]);
      if (full) kept = full;
    }
    if (!kept || !fresh(kept)) {
      const stored = await shared(key);
      const old: Kept | undefined = [kept, stored].filter((k): k is Kept => !!k).sort((a, b) => b.at - a.at)[0];
      if (old) near.set(key, old);
      if (old && fresh(old)) kept = old;
      // A list from the last month shows right away (places barely change) while a fresh one is fetched for next time.
      else if (old && now() - old.at < 30 * DAY) { kept = old; live(key, kinds, c, start, false).catch(() => {}); }
      else kept = await live(key, kinds, c, start);
    }
    // The backup's short list: Overpass is asked again in the background (a minute on), for the app's next ask.
    if (kept.src === "nominatim" && now() - kept.at > 60_000 && !nearAsking.has(key)) live(key, kinds, c, start, false).catch(() => {});
    // Distances from where this person is, nearest first.
    const places = kept.places.map((p) => ({ ...p, km: Math.round(kmBetween(at, p) * 10) / 10 })).sort((a, b) => a.km - b.km).slice(0, MAX_PLACES);
    return { places, km: kept.km || start, more: kept.src === "nominatim" || !!kept.part };
  };

  app.get("/api/local/nearby", authMiddleware, async (req: any, res) => {
    const at = point(req.query);
    if (!at) return res.status(400).json({ message: "Pick a place to look around first." });
    const cats = String(req.query.cats || EVERYDAY_CATS.join(",")).split(",").filter(isLocalCat).slice(0, LOCAL_CATS.length) as LocalCat[];
    // Where the search starts (km); it widens by itself. Older apps ask for 4 or 10.
    const start = Math.min(25, Math.max(1, Number(req.query.km) || RADIUS_STEPS[0]));
    try {
      const found = await nearby(cats.length ? cats : EVERYDAY_CATS, at, start);
      const places = rankPlaces(await withRatings(found.places));
      res.set("Cache-Control", "no-store");
      res.json({ places, km: found.km, ...(found.more ? { more: true } : {}), credit: OSM_CREDIT });
    } catch (e) { fail(res, e, "nearby"); }
  });

  // Search: the kinds of places its words name ("pizza", "gas", "pharmacy") and places by name, from Overpass
  // (widening like nearby) and Nominatim together. Kept 6 hours when Overpass answered, 10 minutes when it didn't.
  const found = new Map<string, { at: number; places: Place[]; km: number; full: boolean }>();
  const findAsking = new Map<string, Promise<{ places: Place[]; km: number; full: boolean }>>();
  const findPlaces = (key: string, q: string, at: { lat: number; lon: number }) => {
    if (!findAsking.has(key)) findAsking.set(key, (async () => {
      const intent = searchIntent(q), words = nameWords(q);
      const over = widenSearch((km) => overpass(searchQuery(intent, q, at.lat, at.lon, km)).then((a) => placesFromOsm(a, at, MAX_PLACES, { prefer: intent.cats, keep: (t) => answersSearch(intent, t) })), { start: RADIUS_STEPS[0], enough: 25, max: MAX_PLACES, budgetMs: 18_000 });
      const d = 0.25;
      const nom = nominatim(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "jsonv2", limit: "40", addressdetails: "1", extratags: "1", namedetails: "1", bounded: "1", viewbox: `${at.lon - d},${at.lat + d},${at.lon + d},${at.lat - d}` })}`)
        .then((list) => placesFromNominatim(list, at, { prefer: intent.cats, keep: (t) => answersSearch(intent, t) || (words.length > 0 && words.some((w) => `${t.name || ""} ${t.brand || ""}`.toLowerCase().includes(w))) }));
      const save = (places: Place[], km: number, full: boolean) => { found.set(key, { at: now(), places, km, full }); if (found.size > 2000) for (const k of Array.from(found.keys()).slice(0, 300)) found.delete(k); };
      const [n] = await Promise.allSettled([nom]);
      const fromNom = n.status === "fulfilled" ? n.value : [];
      // Names Nominatim found show without waiting long on Overpass; Overpass's list is kept for the next ask.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<"late">((r) => { timer = setTimeout(() => r("late"), fromNom.length ? 6000 : 20_000); });
      const o = await Promise.race([over.then((v) => ({ ok: true as const, v }), (e) => ({ ok: false as const, e })), late]).finally(() => clearTimeout(timer));
      if (o === "late") {
        over.then((v) => save(dedupePlaces([...v.places, ...fromNom]), v.km, true), () => {});
        if (n.status === "rejected") throw new Error(BUSY);
        return { places: fromNom, km: 25, full: false };
      }
      if (!o.ok && n.status === "rejected") throw new Error(BUSY);
      const out = { places: dedupePlaces([...(o.ok ? o.v.places : []), ...fromNom]), km: o.ok ? o.v.km : 25, full: o.ok };
      return out;
    })().then((r) => { found.set(key, { at: now(), ...r }); return r; }).finally(() => findAsking.delete(key)));
    return findAsking.get(key)!;
  };

  app.get("/api/local/search", authMiddleware, async (req: any, res) => {
    const u = uid(req); const at = point(req.query);
    const q = String(req.query.q || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!u || !at || q.length < 2) return res.status(400).json({ message: "Type at least 2 letters." });
    const wait = searches.retryAfter(String(u));
    if (wait) return res.status(429).json({ message: `Too many searches. Try again in ${waitWords(wait)}.` });
    searches.fail(String(u));
    try {
      const key = `s2:${q.toLowerCase()}:${at.lat.toFixed(2)},${at.lon.toFixed(2)}`, hit = found.get(key);
      const r = hit && now() - hit.at < (hit.full ? 6 * 3600_000 : 10 * 60_000) ? hit : await findPlaces(key, q, at);
      const places = r.places.map((p) => ({ ...p, km: Math.round(kmBetween(at, p) * 10) / 10 }));
      res.set("Cache-Control", "no-store");
      res.json({ places: rankSearch(await withRatings(places), q).slice(0, MAX_PLACES), km: r.km, credit: OSM_CREDIT });
    } catch (e) { fail(res, e, "search"); }
  });

  app.get("/api/local/where", authMiddleware, async (req: any, res) => {
    const u = uid(req); const q = String(req.query.q || "").replace(/\s+/g, " ").trim().slice(0, 100);
    if (!u || q.length < 2) return res.status(400).json({ message: "Type a city or address." });
    const wait = searches.retryAfter(String(u));
    if (wait) return res.status(429).json({ message: `Too many searches. Try again in ${waitWords(wait)}.` });
    searches.fail(String(u));
    try {
      const list = await cached(`w:${q.toLowerCase()}`, 24 * 3600_000, () => nominatim(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "jsonv2", limit: "5" })}`));
      res.json({ places: (Array.isArray(list) ? list : []).map((x: any) => ({ label: String(x?.display_name || "").split(",").slice(0, 2).join(",").trim(), lat: Number(x?.lat), lon: Number(x?.lon) })).filter((x: any) => x.label && Number.isFinite(x.lat) && Number.isFinite(x.lon)) });
    } catch (e) { fail(res, e, "where"); }
  });

  const reviewsOf = async (placeId: string, me: number): Promise<Review[]> => {
    const { data, error } = await db().from("local_reviews").select("place_id, user_id, author, rating, body, created_at, updated_at, hidden").eq("place_id", placeId).order("updated_at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return (data || []).filter((r: any) => !r.hidden || Number(r.user_id) === me).map((r: any) => ({
      placeId: r.place_id, userId: Number(r.user_id), author: String(r.author || "Someone on Arise"), rating: Number(r.rating), body: String(r.body || ""),
      createdAt: r.created_at, updatedAt: r.updated_at, ...(Number(r.user_id) === me ? { mine: true } : {}),
    }));
  };
  /** One place: Nominatim's lookup by id is quick, Overpass is the backup. null when it's not on the map. */
  const details = async (id: string, q: string): Promise<Place | null> => {
    const m = /^osm:([nwr])(\d+)$/.exec(id)!;
    try {
      const list = await nominatim(`https://nominatim.openstreetmap.org/lookup?${new URLSearchParams({ osm_ids: `${m[1].toUpperCase()}${m[2]}`, format: "jsonv2", addressdetails: "1", extratags: "1", namedetails: "1" })}`);
      const p = placesFromNominatim(list, { lat: 0, lon: 0 }).find((x) => x.id === id);
      if (p) { delete p.km; void deps.kv?.set(`local:p:${id}`, p).catch(() => {}); return p; }
    } catch { /* Overpass next */ }
    const answer = await overpass(q);
    const p = (Array.isArray(answer?.elements) ? answer.elements : []).map((el: any) => placeFromOsm(el)).find(Boolean) as Place | undefined;
    if (p) void deps.kv?.set(`local:p:${id}`, p).catch(() => {});
    return p ?? null;
  };
  app.get("/api/local/place/:id", authMiddleware, async (req: any, res) => {
    const u = uid(req); const id = String(req.params.id || "");
    const q = placeQuery(id);
    if (!u || !q) return res.status(400).json({ message: "Unknown place." });
    try {
      const at = point(req.query) ?? undefined;
      // When the map servers can't answer, the place kept from before (or the one the app already has) still opens.
      let place: Place | null | undefined;
      try { place = await cached(`p:${id}`, 6 * 3600_000, () => details(id, q)); }
      catch { const old = await deps.kv?.get(`local:p:${id}`).catch(() => null); place = old?.value?.id === id ? (old.value as Place) : undefined; }
      if (place === null) return res.status(404).json({ message: "That place isn't on the map any more." });
      if (place && at) place = { ...place, km: Math.round(kmBetween(at, place) * 10) / 10 };
      const reviews = await reviewsOf(id, u);
      const s = ratingSummary(reviews.map((r) => r.rating));
      res.set("Cache-Control", "no-store");
      res.json({ place: place ? (s.count ? { ...place, rating: { avg: s.avg, count: s.count } } : place) : null, summary: s, reviews, credit: OSM_CREDIT });
    } catch (e) { fail(res, e, "place"); }
  });

  app.post("/api/local/reviews/:id", authMiddleware, async (req: any, res) => {
    const u = uid(req); const id = String(req.params.id || "");
    if (!u || !isPlaceId(id)) return res.status(400).json({ message: "Unknown place." });
    if (req.user?.role === "student") return res.status(403).json({ message: "Ask a grown-up to write reviews." });
    const input = cleanReviewInput(req.body);
    if (!input) return res.status(400).json({ message: "Pick 1 to 5 stars." });
    const wait = writes.retryAfter(String(u));
    if (wait) return res.status(429).json({ message: `That's a lot of reviews at once. Try again in ${waitWords(wait)}.` });
    writes.fail(String(u));
    try {
      if (input.body) {
        const verdict = await moderate(input.body);
        if (!verdict.ok) return res.status(422).json({ message: `That review can't be posted (${verdict.reason || "it breaks the rules"}). No hate, threats, harassment or sexual content.` });
      }
      const at = new Date(now()).toISOString();
      const lat = Number(req.body?.lat), lon = Number(req.body?.lon);
      const row = { place_id: id, user_id: u, author: authorName(await deps.nameOf(u).catch(() => "")), rating: input.rating, body: input.body,
        place_name: String(req.body?.placeName || "").slice(0, 100), lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null, updated_at: at, hidden: false };
      const { error } = await db().from("local_reviews").upsert(row, { onConflict: "place_id,user_id" });
      if (error) throw new Error(error.message);
      const reviews = await reviewsOf(id, u);
      res.json({ ok: true, reviews, summary: ratingSummary(reviews.map((r) => r.rating)) });
    } catch (e) { fail(res, e, "review"); }
  });
  app.delete("/api/local/reviews/:id", authMiddleware, async (req: any, res) => {
    const u = uid(req); const id = String(req.params.id || "");
    if (!u || !isPlaceId(id)) return res.status(400).json({ message: "Unknown place." });
    try {
      const { error } = await db().from("local_reviews").delete().eq("place_id", id).eq("user_id", u);
      if (error) throw new Error(error.message);
      const reviews = await reviewsOf(id, u);
      res.json({ ok: true, reviews, summary: ratingSummary(reviews.map((r) => r.rating)) });
    } catch (e) { fail(res, e, "review delete"); }
  });

  app.post("/api/local/plan", authMiddleware, deps.aiMeter, async (req: any, res) => {
    const ask = cleanPlanAsk(req.body);
    if (!ask) return res.status(400).json({ message: "Pick a day and a place to plan around." });
    if (!plan) return res.status(503).json({ message: "Ari isn't set up on this server yet." });
    try {
      const pool = rankPlaces(await withRatings((await nearby(ask.kids ? ["food", "family", "todo", "outdoors"] : ["food", "coffee", "todo", "outdoors", "nightlife"], ask)).places)).slice(0, 45);
      if (pool.length < 3) return res.status(404).json({ message: "There aren't enough places mapped around there to plan a day. Try a bigger town nearby." });
      const out = cleanPlan(await plan(planPrompt(ask, pool)), pool);
      if (!out.stops.length) return res.status(502).json({ message: "Ari couldn't plan that. Try again with fewer wishes." });
      res.json({ ...out, credit: OSM_CREDIT });
    } catch (e) { fail(res, e, "plan"); }
  });

  // ─── Deals and coupons (Dec 13, 2026; shared/localDeals.ts, migrations/arise_local_deals.sql) ─────────────
  //   GET    /api/local/deals?lat&lon&km      running deals near a point (and everywhere-deals) and coupon codes
  //   POST   /api/local/deals                 a business posts its deal (it says it's the business or has its OK)
  //   DELETE /api/local/deals/:id             the poster or the admin takes it down
  //   POST   /api/local/coupons               add a coupon code
  //   DELETE /api/local/coupons/:id           the poster or the admin takes it down
  //   POST   /api/local/coupons/:id/vote      { vote: 1 | -1 | 0 } "worked", "didn't work", or take yours back
  //   POST   /api/local/report                { kind, id, reason }; three reports hide it until the admin looks
  //   GET    /api/local/moderation            the admin: everything reported or hidden
  //   POST   /api/local/moderation            the admin: { kind, id, action: "show" | "hide" | "delete" }
  const isAdmin = (req: any) => !!req.user?.isAdmin;
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const NOT_READY = "Deals and coupons aren't switched on yet. Check back soon.";
  /** Supabase says a table is missing until migrations/arise_local_deals.sql has run. */
  const missing = (e: any) => /relation .* does not exist|could not find the table|schema cache/i.test(String(e?.message || e));
  const dealOut = (r: any, u: number | null, from?: { lat: number; lon: number }): Deal => ({
    id: r.id, kind: "deal", business: r.business, cat: isLocalCat(r.cat) ? r.cat : "shopping", title: r.title, terms: r.terms || "",
    ...(r.place_id ? { placeId: r.place_id } : {}), ...(r.lat != null && r.lon != null ? { lat: r.lat, lon: r.lon } : {}),
    ...(r.price_cents != null ? { price: r.price_cents } : {}), ...(r.was_cents != null ? { was: r.was_cents } : {}), ...(r.pct_off != null ? { pctOff: r.pct_off } : {}),
    ...(r.code ? { code: r.code } : {}), ...(r.url ? { url: r.url } : {}), ...(r.starts ? { starts: r.starts } : {}), expires: r.expires,
    ...(r.limit_note ? { limit: r.limit_note } : {}), postedBy: r.business, mine: r.user_id === u, createdAt: r.created_at,
    ...(from && r.lat != null && r.lon != null ? { km: Math.round(kmBetween(from, { lat: r.lat, lon: r.lon }) * 10) / 10 } : {}),
  });

  app.get("/api/local/deals", authMiddleware, async (req: any, res) => {
    const u = uid(req); const at = point(req.query);
    const km = Math.min(80, Math.max(2, Number(req.query?.km) || 40));
    try {
      let q = db().from("local_deals").select("*").eq("hidden", false).gte("expires", today()).order("expires", { ascending: true }).limit(300);
      if (at) { const [s, w, n, e] = boxAround(at.lat, at.lon, km); q = q.or(`lat.is.null,and(lat.gte.${s},lat.lte.${n},lon.gte.${w},lon.lte.${e})`); }
      const d = await q;
      if (d.error) throw d.error;
      const c = await db().from("local_coupons").select("*").eq("hidden", false).order("created_at", { ascending: false }).limit(300);
      if (c.error) throw c.error;
      const ids = (c.data || []).map((x: any) => x.id);
      const votes = ids.length ? await db().from("local_coupon_votes").select("coupon_id, user_id, vote").in("coupon_id", ids) : { data: [], error: null };
      if (votes.error) throw votes.error;
      const tally = new Map<string, { works: number; fails: number; mine: 1 | -1 | 0 }>();
      for (const v of votes.data || []) {
        const t = tally.get(v.coupon_id) || { works: 0, fails: 0, mine: 0 };
        if (v.vote > 0) t.works++; else t.fails++;
        if (v.user_id === u) t.mine = v.vote > 0 ? 1 : -1;
        tally.set(v.coupon_id, t);
      }
      const coupons: Coupon[] = rankCoupons((c.data || []).map((r: any): Coupon => {
        const t = tally.get(r.id) || { works: 0, fails: 0, mine: 0 as const };
        return { id: r.id, kind: "coupon", store: r.store, code: r.code, what: r.what, ...(r.url ? { url: r.url } : {}), ...(r.expires ? { expires: r.expires } : {}),
          ...(isLocalCat(r.cat) ? { cat: r.cat } : {}), works: t.works, fails: t.fails, myVote: t.mine, postedBy: "Arise member", mine: r.user_id === u, createdAt: r.created_at };
      }), today());
      res.set("Cache-Control", "no-store");
      res.json({ ready: true, deals: rankDeals((d.data || []).map((r: any) => dealOut(r, u, at || undefined)), today(), "near"), coupons, admin: isAdmin(req) });
    } catch (e: any) {
      if (missing(e)) return res.json({ ready: false, message: NOT_READY, deals: [], coupons: [], admin: isAdmin(req) });
      fail(res, e, "deals");
    }
  });

  /** A deal or coupon's words checked for hate, threats and sexual content. */
  const wordsOk = async (...parts: (string | undefined)[]) => { const t = parts.filter(Boolean).join("\n"); return t ? moderate(t) : { ok: true }; };
  const posting = (req: any, res: any): number | null => {
    const u = uid(req);
    if (!u) { res.status(401).json({ message: "Sign in first." }); return null; }
    if (req.user?.role === "student") { res.status(403).json({ message: "Ask a grown-up to post deals and coupons." }); return null; }
    const wait = writes.retryAfter(`deal:${u}`);
    if (wait) { res.status(429).json({ message: `That's a lot at once. Try again in ${waitWords(wait)}.` }); return null; }
    writes.fail(`deal:${u}`);
    return u;
  };

  app.post("/api/local/deals", authMiddleware, async (req: any, res) => {
    const out = cleanDealInput(req.body, today());
    if ("error" in out) return res.status(400).json({ message: out.error });
    const u = posting(req, res); if (!u) return;
    try {
      const v = await wordsOk(out.deal.title, out.deal.terms, out.deal.business);
      if (!v.ok) return res.status(422).json({ message: `That deal can't be posted (${v.reason || "it breaks the rules"}).` });
      const d = out.deal;
      const row = { user_id: u, business: d.business, place_id: d.placeId ?? null, cat: d.cat, lat: d.lat ?? null, lon: d.lon ?? null, title: d.title, terms: d.terms,
        price_cents: d.price ?? null, was_cents: d.was ?? null, pct_off: d.pctOff ?? null, code: d.code ?? "", url: d.url ?? "", starts: d.starts ?? null, expires: d.expires,
        limit_note: d.limit ?? "", owner_ok: true };
      const { data, error } = await db().from("local_deals").insert(row).select("*").single();
      if (error) throw error;
      res.json({ ok: true, deal: dealOut(data, u) });
    } catch (e: any) { if (missing(e)) return res.status(503).json({ message: NOT_READY }); fail(res, e, "deal post"); }
  });

  app.post("/api/local/coupons", authMiddleware, async (req: any, res) => {
    const out = cleanCouponInput(req.body, today());
    if ("error" in out) return res.status(400).json({ message: out.error });
    const u = posting(req, res); if (!u) return;
    try {
      const v = await wordsOk(out.coupon.what, out.coupon.store);
      if (!v.ok) return res.status(422).json({ message: `That coupon can't be posted (${v.reason || "it breaks the rules"}).` });
      const c = out.coupon;
      const { data, error } = await db().from("local_coupons").insert({ user_id: u, store: c.store, code: c.code, what: c.what, url: c.url ?? "", cat: c.cat ?? null, expires: c.expires ?? null }).select("*").single();
      if (error) throw error;
      res.json({ ok: true, coupon: { id: data.id, kind: "coupon", store: data.store, code: data.code, what: data.what, ...(data.url ? { url: data.url } : {}), ...(data.expires ? { expires: data.expires } : {}), works: 0, fails: 0, myVote: 0, postedBy: "Arise member", mine: true, createdAt: data.created_at } satisfies Coupon });
    } catch (e: any) { if (missing(e)) return res.status(503).json({ message: NOT_READY }); fail(res, e, "coupon post"); }
  });

  const takeDown = (table: "local_deals" | "local_coupons") => async (req: any, res: any) => {
    const u = uid(req); const id = String(req.params.id || "").toLowerCase();
    if (!u || !/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ message: "Unknown deal." });
    try {
      let q = db().from(table).delete().eq("id", id);
      if (!isAdmin(req)) q = q.eq("user_id", u);
      const { error } = await q;
      if (error) throw error;
      res.json({ ok: true });
    } catch (e: any) { if (missing(e)) return res.status(503).json({ message: NOT_READY }); fail(res, e, "take down"); }
  };
  app.delete("/api/local/deals/:id", authMiddleware, takeDown("local_deals"));
  app.delete("/api/local/coupons/:id", authMiddleware, takeDown("local_coupons"));

  app.post("/api/local/coupons/:id/vote", authMiddleware, async (req: any, res) => {
    const u = uid(req); const id = String(req.params.id || "").toLowerCase(); const vote = Number(req.body?.vote);
    if (!u || !/^[0-9a-f-]{36}$/.test(id) || ![1, -1, 0].includes(vote)) return res.status(400).json({ message: "Say if the code worked." });
    try {
      const r = vote === 0 ? await db().from("local_coupon_votes").delete().eq("coupon_id", id).eq("user_id", u)
        : await db().from("local_coupon_votes").upsert({ coupon_id: id, user_id: u, vote }, { onConflict: "coupon_id,user_id" });
      if (r.error) throw r.error;
      const all = await db().from("local_coupon_votes").select("vote").eq("coupon_id", id);
      if (all.error) throw all.error;
      const works = (all.data || []).filter((x: any) => x.vote > 0).length, fails = (all.data || []).length - works;
      res.json({ ok: true, works, fails, myVote: vote });
    } catch (e: any) { if (missing(e)) return res.status(503).json({ message: NOT_READY }); fail(res, e, "vote"); }
  });

  app.post("/api/local/report", authMiddleware, async (req: any, res) => {
    const u = uid(req); const r = cleanReport(req.body);
    if (!u || !r) return res.status(400).json({ message: "Unknown deal." });
    const table = r.kind === "deal" ? "local_deals" : "local_coupons";
    try {
      const add = await db().from("local_reports").upsert({ kind: r.kind, item_id: r.id, user_id: u, reason: r.reason }, { onConflict: "kind,item_id,user_id" });
      if (add.error) throw add.error;
      const n = await db().from("local_reports").select("user_id", { count: "exact", head: true }).eq("kind", r.kind).eq("item_id", r.id);
      const count = n.count || 0;
      const up = await db().from(table).update({ reports: count, ...(count >= AUTO_HIDE_REPORTS ? { hidden: true } : {}) }).eq("id", r.id);
      if (up.error) throw up.error;
      res.json({ ok: true, hidden: count >= AUTO_HIDE_REPORTS });
    } catch (e: any) { if (missing(e)) return res.status(503).json({ message: NOT_READY }); fail(res, e, "report"); }
  });

  app.get("/api/local/moderation", authMiddleware, async (req: any, res) => {
    if (!isAdmin(req)) return res.status(403).json({ message: "Only the admin can see this." });
    try {
      const d = await db().from("local_deals").select("*").or("hidden.eq.true,reports.gt.0").order("created_at", { ascending: false }).limit(200);
      const c = await db().from("local_coupons").select("*").or("hidden.eq.true,reports.gt.0").order("created_at", { ascending: false }).limit(200);
      if (d.error) throw d.error; if (c.error) throw c.error;
      const ids = [...(d.data || []).map((x: any) => x.id), ...(c.data || []).map((x: any) => x.id)];
      const why = ids.length ? await db().from("local_reports").select("kind, item_id, reason").in("item_id", ids) : { data: [] as any[] };
      const reasons = (id: string) => (why.data || []).filter((x: any) => x.item_id === id).map((x: any) => x.reason);
      res.json({
        deals: (d.data || []).map((r: any) => ({ ...dealOut(r, null), hidden: r.hidden, reports: r.reports, reasons: reasons(r.id) })),
        coupons: (c.data || []).map((r: any) => ({ id: r.id, kind: "coupon", store: r.store, code: r.code, what: r.what, hidden: r.hidden, reports: r.reports, reasons: reasons(r.id), createdAt: r.created_at })),
      });
    } catch (e: any) { if (missing(e)) return res.json({ deals: [], coupons: [] }); fail(res, e, "moderation"); }
  });
  app.post("/api/local/moderation", authMiddleware, async (req: any, res) => {
    if (!isAdmin(req)) return res.status(403).json({ message: "Only the admin can do that." });
    const r = cleanReport({ kind: req.body?.kind, id: req.body?.id }); const action = req.body?.action;
    if (!r || !["show", "hide", "delete"].includes(action)) return res.status(400).json({ message: "Unknown deal." });
    const table = r.kind === "deal" ? "local_deals" : "local_coupons";
    try {
      const q = action === "delete" ? db().from(table).delete().eq("id", r.id)
        : db().from(table).update(action === "show" ? { hidden: false, reports: 0 } : { hidden: true }).eq("id", r.id);
      const { error } = await q;
      if (error) throw error;
      if (action !== "hide") await db().from("local_reports").delete().eq("kind", r.kind).eq("item_id", r.id);
      res.json({ ok: true });
    } catch (e: any) { fail(res, e, "moderation"); }
  });
}

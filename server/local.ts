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
// Reviews are in the local_reviews table (migrations/arise_local.sql), one per person per place, checked
// for hate, threats and sexual content before they're shown.
import type { Express, RequestHandler } from "express";
import {
  cleanPlan, cleanPlanAsk, cleanReviewInput, isLocalCat, isPlaceId, authorName, nearbyQuery, placeFromOsm, placeQuery, placesFromOsm,
  planPrompt, rankPlaces, ratingSummary, LOCAL_CATS, type LocalCat, type Place, type Review,
} from "../shared/local";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";

export const OSM_CREDIT = "Places © OpenStreetMap contributors (ODbL)";
const UA = "AriseLocal/1.0 (+https://arisetodo.com; places for Arise To Do)";
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];

export type LocalDeps = {
  getAdminSupabase: () => any;
  nameOf: (userId: number) => Promise<string>;
  aiMeter: RequestHandler;
  /** Tests: stand-ins for OpenStreetMap, the words check and Ari. */
  overpass?: (q: string) => Promise<any>;
  nominatim?: (url: string) => Promise<any>;
  moderate?: (text: string) => Promise<{ ok: boolean; reason?: string }>;
  plan?: (prompt: string) => Promise<any>;
  now?: () => number;
};

async function overpassLive(q: string): Promise<any> {
  const stop = new AbortController();
  const ask = async (url: string) => {
    const r = await fetch(url, { method: "POST", headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ data: q }).toString(), signal: stop.signal });
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    const j = await r.json();
    if (!Array.isArray(j?.elements)) throw new Error("bad answer");
    return j;
  };
  const timer = setTimeout(() => stop.abort(), 22_000);
  try { return await Promise.any(OVERPASS.map(ask)); }
  catch { throw new Error("Places couldn't load right now. Try again in a minute."); }
  finally { clearTimeout(timer); stop.abort(); }
}
async function nominatimLive(url: string): Promise<any> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", Referer: "https://arisetodo.com/" }, signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error("Search couldn't load right now. Try again in a minute.");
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

/** Nominatim's answer as Places (it gives the OpenStreetMap id and kind of each). */
export function placesFromNominatim(list: any, from: { lat: number; lon: number }): Place[] {
  const out: Place[] = [];
  for (const x of Array.isArray(list) ? list : []) {
    const type = x?.osm_type === "node" ? "node" : x?.osm_type === "way" ? "way" : x?.osm_type === "relation" ? "relation" : "";
    const cls = String(x?.class || x?.category || ""), kind = String(x?.type || "");
    if (!type || !/^(amenity|tourism|leisure|shop)$/.test(cls)) continue;
    const name = String(x?.namedetails?.name || x?.name || String(x?.display_name || "").split(",")[0] || "");
    const a = x?.address || {};
    const p = placeFromOsm({ type, id: Number(x?.osm_id), lat: Number(x?.lat), lon: Number(x?.lon), tags: {
      name, [cls]: kind, ...(x?.extratags || {}),
      ...(a.road ? { "addr:street": a.road } : {}), ...(a.house_number ? { "addr:housenumber": a.house_number } : {}), ...(a.city || a.town ? { "addr:city": a.city || a.town } : {}),
    } }, from);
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
  const nearby = async (cats: LocalCat[], at: { lat: number; lon: number }, km: number) => {
    const lat = Math.round(at.lat * 100) / 100, lon = Math.round(at.lon * 100) / 100;
    const answer = await cached(`n:${cats.join(",")}:${lat},${lon}:${km}`, 6 * 3600_000, () => overpass(nearbyQuery(cats, lat, lon, km)));
    return placesFromOsm(answer, at, 120);
  };

  app.get("/api/local/nearby", authMiddleware, async (req: any, res) => {
    const at = point(req.query);
    if (!at) return res.status(400).json({ message: "Pick a place to look around first." });
    const cats = String(req.query.cats || "food,coffee,todo,outdoors").split(",").filter(isLocalCat).slice(0, LOCAL_CATS.length) as LocalCat[];
    const km = Math.min(15, Math.max(1, Number(req.query.km) || 4));
    try {
      const places = rankPlaces(await withRatings(await nearby(cats.length ? cats : ["food", "todo"], at, km)));
      res.set("Cache-Control", "no-store");
      res.json({ places, credit: OSM_CREDIT });
    } catch (e) { fail(res, e, "nearby"); }
  });

  app.get("/api/local/search", authMiddleware, async (req: any, res) => {
    const u = uid(req); const at = point(req.query);
    const q = String(req.query.q || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!u || !at || q.length < 2) return res.status(400).json({ message: "Type at least 2 letters." });
    const wait = searches.retryAfter(String(u));
    if (wait) return res.status(429).json({ message: `Too many searches. Try again in ${waitWords(wait)}.` });
    searches.fail(String(u));
    try {
      const d = 0.25;
      const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: "jsonv2", limit: "25", addressdetails: "1", extratags: "1", namedetails: "1", bounded: "1", viewbox: `${at.lon - d},${at.lat + d},${at.lon + d},${at.lat - d}` })}`;
      const list = await cached(`s:${q.toLowerCase()}:${at.lat.toFixed(2)},${at.lon.toFixed(2)}`, 6 * 3600_000, () => nominatim(url));
      res.json({ places: rankPlaces(await withRatings(placesFromNominatim(list, at))), credit: OSM_CREDIT });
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
  app.get("/api/local/place/:id", authMiddleware, async (req: any, res) => {
    const u = uid(req); const id = String(req.params.id || "");
    const q = placeQuery(id);
    if (!u || !q) return res.status(400).json({ message: "Unknown place." });
    try {
      const at = point(req.query) ?? undefined;
      const answer = await cached(`p:${id}`, 6 * 3600_000, () => overpass(q));
      const place = (Array.isArray(answer?.elements) ? answer.elements : []).map((el: any) => placeFromOsm(el, at)).find(Boolean) as Place | undefined;
      if (!place) return res.status(404).json({ message: "That place isn't on the map any more." });
      const reviews = await reviewsOf(id, u);
      const s = ratingSummary(reviews.map((r) => r.rating));
      res.set("Cache-Control", "no-store");
      res.json({ place: s.count ? { ...place, rating: { avg: s.avg, count: s.count } } : place, summary: s, reviews, credit: OSM_CREDIT });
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
      const pool = rankPlaces(await withRatings(await nearby(ask.kids ? ["food", "family", "todo", "outdoors"] : ["food", "coffee", "todo", "outdoors", "nightlife"], ask, 6))).slice(0, 45);
      if (pool.length < 3) return res.status(404).json({ message: "There aren't enough places mapped around there to plan a day. Try a bigger town nearby." });
      const out = cleanPlan(await plan(planPrompt(ask, pool)), pool);
      if (!out.stops.length) return res.status(502).json({ message: "Ari couldn't plan that. Try again with fewer wishes." });
      res.json({ ...out, credit: OSM_CREDIT });
    } catch (e) { fail(res, e, "plan"); }
  });
}

// Arise Local (Dec 12, 2026; the owner picked prototypes 1, 2 and 3 in one, then "first 2": places from a data
// provider plus our own reviews). shared/local.ts, server/local.ts, components/local/LocalApp.tsx.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import express from "express";
import {
  cleanLocalData, cleanPlan, cleanReviewInput, nearbyQuery, placeFromOsm, placeQuery, placesFromOsm, rankPlaces, ratingSummary, tripDays, stopsOn, authorName, milesText,
} from "../shared/local";
import { registerLocalRoutes, placesFromNominatim } from "../server/local";
import { PLUGINS, pluginTier, pluginShelf } from "../shared/pluginStore";

const HERE = { lat: 39.7392, lon: -104.9903 };
const OSM = { elements: [
  { type: "node", id: 1, lat: 39.74, lon: -104.99, tags: { name: "Sunset Ridge Taco Bar", amenity: "restaurant", cuisine: "mexican;tacos", "addr:housenumber": "12", "addr:street": "Larimer St", website: "https://tacos.example", opening_hours: "Mo-Su 11:00-22:00" } },
  { type: "way", id: 2, center: { lat: 39.75, lon: -104.98 }, tags: { name: "City Park", leisure: "park" } },
  { type: "node", id: 3, lat: 39.7393, lon: -104.9904, tags: { name: "Corner Coffee", amenity: "cafe" } },
  { type: "node", id: 4, lat: 39.74, lon: -104.99, tags: { amenity: "bench" } },
  { type: "node", id: 5, lat: 39.74, lon: -104.99, tags: { name: "Sunset Ridge Taco Bar", amenity: "restaurant" } },
] };

test("places from OpenStreetMap: named, one each, nearest first, with kind, address and hours", () => {
  const list = placesFromOsm(OSM, HERE);
  assert.deepEqual(list.map((p) => p.name), ["Corner Coffee", "Sunset Ridge Taco Bar", "City Park"]);
  const taco = list.find((p) => p.id === "osm:n1")!;
  assert.deepEqual([taco.cat, taco.kind, taco.address, taco.cuisine, taco.hours, taco.website], ["food", "Mexican restaurant", "12 Larimer St", "Mexican, Tacos", "Mo-Su 11:00-22:00", "https://tacos.example"]);
  assert.equal(list.find((p) => p.id === "osm:w2")!.cat, "outdoors");
  assert.equal(list[0].cat, "coffee");
  assert.equal(placeFromOsm({ type: "node", id: 9, lat: 1, lon: 1, tags: {} }), null, "no name, not a place");
  assert.match(nearbyQuery(["food", "coffee"], HERE.lat, HERE.lon, 4), /nwr\["amenity"~"\^\(restaurant\|fast_food\|food_court\|ice_cream\)\$"\]\["name"\]\(39\.70303,-105\.03703,39\.77537,-104\.94357\);/);
  assert.equal(placeQuery("osm:w2"), "[out:json][timeout:15];way(2);out center tags;");
  assert.equal(placeQuery("osm:x2; out"), null);
  assert.equal(milesText(1.609), "1.0 mi");
});

test("top rated first, then nearest; ratings and reviews are checked", () => {
  const list = placesFromOsm(OSM, HERE).map((p) => (p.id === "osm:w2" ? { ...p, rating: { avg: 4.8, count: 3 } } : p.id === "osm:n1" ? { ...p, rating: { avg: 4.2, count: 9 } } : p));
  assert.deepEqual(rankPlaces(list).map((p) => p.name), ["City Park", "Sunset Ridge Taco Bar", "Corner Coffee"]);
  assert.deepEqual(ratingSummary([5, 5, 4, 1]), { avg: 3.8, count: 4, bars: [2, 1, 0, 0, 1] });
  assert.equal(cleanReviewInput({ rating: 0 }), null);
  assert.deepEqual(cleanReviewInput({ rating: "4", body: "  Great\n\n\n\ntacos " }), { rating: 4, body: "Great\n\ntacos" });
  assert.equal(authorName("Priya Sharma"), "Priya S.");
});

test("trips: days, stops in time order, and anything bad thrown away", () => {
  const d = cleanLocalData({ trips: [{ id: "t1", name: "Denver weekend", start: "2026-12-18", end: "2026-12-20", budget: 600, stops: [
    { id: "a", name: "Tacos", cat: "food", day: "2026-12-19", time: "19:00", placeId: "osm:n1", lat: 39.7, lon: -104.9 },
    { id: "b", name: "Hike", cat: "outdoors", day: "2026-12-19", time: "08:00" },
    { id: "c", name: "Bad", day: "nope", time: "25:00" },
  ] }, { id: "bad id!", start: "x" }], saved: [{ placeId: "osm:n3", name: "Corner Coffee", cat: "coffee", lat: 39.7, lon: -104.9 }, { placeId: "nope" }], where: { lat: 39.7, lon: -104.9, label: "Denver" } });
  assert.equal(d.trips.length, 1);
  assert.deepEqual(tripDays(d.trips[0]), ["2026-12-18", "2026-12-19", "2026-12-20"]);
  assert.deepEqual(stopsOn(d.trips[0], "2026-12-19").map((s) => s.name), ["Hike", "Tacos"]);
  assert.equal(d.saved.length, 1);
  assert.equal(d.where?.label, "Denver");
});

test("Ari's plan keeps only real places from the list, at real times, in order", () => {
  const pool = placesFromOsm(OSM, HERE);
  const out = cleanPlan({ summary: "A good day.", stops: [
    { placeId: "osm:n1", time: "18:00", note: "Dinner" }, { placeId: "osm:n999", time: "12:00" }, { placeId: "osm:w2", time: "09:30" }, { placeId: "osm:w2", time: "10:00" }, { placeId: "osm:n3", time: "9am" },
  ] }, pool);
  assert.deepEqual(out.stops.map((s) => [s.place.name, s.time]), [["City Park", "09:30"], ["Sunset Ridge Taco Bar", "18:00"]]);
});

// A small stand-in for the Supabase table.
function fakeDb() {
  const rows: any[] = [];
  const q = (filters: [string, any][] = [], op: "select" | "delete" = "select") => {
    const run = () => { const hit = rows.filter((r) => filters.every(([k, v]) => (Array.isArray(v) ? v.includes(r[k]) : r[k] === v))); if (op === "delete") for (const h of hit) rows.splice(rows.indexOf(h), 1); return { data: op === "delete" ? null : hit.map((x) => ({ ...x })), error: null }; };
    const b: any = { select: () => b, order: () => b, limit: () => b, in: (k: string, v: any[]) => q([...filters, [k, v]], op), eq: (k: string, v: any) => q([...filters, [k, v]], op), then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad) };
    return b;
  };
  return { rows, client: { from: () => ({
    select: () => q(), delete: () => q([], "delete"),
    upsert: async (row: any) => { const i = rows.findIndex((r) => r.place_id === row.place_id && r.user_id === row.user_id); const full = { created_at: row.updated_at, ...row }; if (i >= 0) rows[i] = { ...rows[i], ...row }; else rows.push(full); return { error: null }; },
  }) } };
}

test("routes: nearby with Arise ratings, a place with reviews, writing and deleting a review, and Ari's plan", async (t) => {
  const db = fakeDb();
  const app = express(); app.use(express.json());
  const auth = (req: any, _res: any, next: any) => { req.user = { id: Number(req.headers["x-user"] || 7), role: req.headers["x-role"] || "parent" }; next(); };
  let asked = "";
  registerLocalRoutes(app, auth, {
    getAdminSupabase: () => db.client, nameOf: async (id) => (id === 7 ? "Priya Sharma" : "Sam Lee"), aiMeter: (_q, _r, next) => next(),
    overpass: async (q) => (q.includes("way(2)") ? { elements: [OSM.elements[1]] } : OSM),
    nominatim: async () => [{ osm_type: "node", osm_id: 3, lat: "39.7393", lon: "-104.9904", class: "amenity", type: "cafe", name: "Corner Coffee" }, { osm_type: "node", osm_id: 8, lat: "39.7", lon: "-104.9", class: "highway", type: "bus_stop", name: "Stop" }],
    moderate: async (text) => (/hate/.test(text) ? { ok: false, reason: "threats or hate" } : { ok: true }),
    plan: async (prompt) => { asked = prompt; return { summary: "Park then tacos.", stops: [{ placeId: "osm:w2", time: "10:00" }, { placeId: "osm:n1", time: "18:00" }] }; },
  });
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>((r) => server.once("listening", () => r())); t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const call = async (method: string, path: string, body?: any, user = 7, role = "parent") => { const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "x-user": String(user), "x-role": role }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() as any }; };

  assert.equal((await call("POST", "/api/local/reviews/osm:w2", { rating: 5, body: "Great for a picnic" })).status, 200);
  assert.equal((await call("POST", "/api/local/reviews/osm:w2", { rating: 4 }, 8)).status, 200);
  const near = await call("GET", `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=food,outdoors`);
  assert.equal(near.status, 200);
  assert.equal(near.body.places[0].name, "City Park", "top rated first");
  assert.deepEqual(near.body.places[0].rating, { avg: 4.5, count: 2 });
  assert.match(near.body.credit, /OpenStreetMap/);

  const place = await call("GET", "/api/local/place/osm:w2");
  assert.equal(place.body.reviews.length, 2);
  assert.equal(place.body.reviews.find((r: any) => r.mine).author, "Priya S.");
  // One review each: writing again changes it.
  await call("POST", "/api/local/reviews/osm:w2", { rating: 3, body: "Busy today" });
  assert.equal(db.rows.length, 2);
  assert.equal(db.rows.find((r) => r.user_id === 7).rating, 3);
  assert.equal((await call("POST", "/api/local/reviews/osm:w2", { rating: 5, body: "full of hate" })).status, 422, "checked before it's shown");
  assert.equal((await call("POST", "/api/local/reviews/osm:w2", { rating: 9 })).status, 400);
  assert.equal((await call("POST", "/api/local/reviews/osm:w2", { rating: 5 }, 9, "student")).status, 403);
  assert.equal((await call("DELETE", "/api/local/reviews/osm:w2")).body.reviews.length, 1);

  const s = await call("GET", `/api/local/search?q=coffee&lat=${HERE.lat}&lon=${HERE.lon}`);
  assert.deepEqual(s.body.places.map((p: any) => p.name), ["Corner Coffee"], "only real places, not bus stops");

  const plan = await call("POST", "/api/local/plan", { lat: HERE.lat, lon: HERE.lon, day: "2026-12-19", people: 4, kids: true });
  assert.equal(plan.status, 200, JSON.stringify(plan.body));
  assert.deepEqual(plan.body.stops.map((x: any) => x.place.name), ["City Park", "Sunset Ridge Taco Bar"]);
  assert.match(asked, /osm:w2 \| City Park \| Park \| .* \| Arise rating 4 \(1\)/);
  assert.match(asked, /Never invent places or prices/);
});

test("Nominatim results become places only for real venues", () => {
  const p = placesFromNominatim([{ osm_type: "way", osm_id: 2, lat: "39.75", lon: "-104.98", class: "leisure", type: "park", name: "City Park", address: { road: "Colorado Blvd", city: "Denver" } }], HERE);
  assert.deepEqual([p[0].id, p[0].cat, p[0].address], ["osm:w2", "outdoors", "Colorado Blvd, Denver"]);
});

test("Arise Local is a premium plugin in every hub that opens inside the hub", () => {
  for (const hub of ["life", "work"]) {
    const p = PLUGINS.find((x) => x.id === `${hub}-local`)!;
    assert.ok(p, hub);
    assert.deepEqual(p.target, { kind: "officeApp", id: `${hub}-local`, href: "#/pro?app=local" });
    assert.equal(pluginTier(p), "premium");
    assert.equal(pluginShelf(p), "Super apps");
  }
  const pro = readFileSync("client/src/pages/ProApps.tsx", "utf8");
  assert.match(pro, /if \(id === "local"\) return <Suspense[^\n]*<LocalApp \/><\/Suspense>;/);
  const ui = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  assert.match(ui, /loadLeaflet\(\)\.then/, "the map library is bundled, never loaded from the internet");
  assert.match(readFileSync("client/src/lib/baseMap.ts", "utf8"), /await import\("leaflet"\);/);
  assert.doesNotMatch(ui, /cdnjs|unpkg|<script/);
  assert.match(ui, /Places © OpenStreetMap contributors/);
  assert.doesNotMatch(ui, /\bdeal\b.*\$\d/i, "no made-up deals");
  assert.match(readFileSync("migrations/arise_local.sql", "utf8"), /create table if not exists public\.local_reviews/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerLocalRoutes\(app, authMiddleware, \{/);
});

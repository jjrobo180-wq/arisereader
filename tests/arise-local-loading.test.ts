// Arise Local loading (Dec 13, 2026, the owner: "arise local is slow when I choose my location it loads forever then
// says places couldn't load right now, fix and fix any other issues with that plugin"). Every nearby search waited
// 22 seconds on Overpass and failed. Now: a light box query, mirrors asked one after another, Nominatim's search by
// kind when Overpass is slow, places kept where both servers can read them, and places that open without Overpass.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boxAround, kindWords, nearbyQuery } from "../shared/local";
import { BUSY, firstMirror, hedged, registerLocalRoutes } from "../server/local";

const HERE = { lat: 39.7392, lon: -104.9903 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TACO = { osm_type: "node", osm_id: 1, lat: "39.7400", lon: "-104.9900", category: "amenity", type: "restaurant", name: "Sunset Ridge Taco Bar", extratags: { opening_hours: "Mo-Su 11:00-22:00" } };
const COFFEE = { osm_type: "node", osm_id: 3, lat: "39.7393", lon: "-104.9904", category: "amenity", type: "cafe", name: "Corner Coffee" };
const OSM = { elements: [{ type: "way", id: 2, center: { lat: 39.75, lon: -104.98 }, tags: { name: "City Park", leisure: "park" } }, { type: "node", id: 3, lat: 39.7393, lon: -104.9904, tags: { name: "Corner Coffee", amenity: "cafe" } }] };

/** Just enough of Express to call the routes without a network. */
function fakeApp() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    routes.push({ method, keys, handlers, re: new RegExp(`^${path.replace(/:(\w+)/g, (_m, k) => { keys.push(k); return "([^/]+)"; })}$`) });
  };
  const app: any = { get: add("GET"), post: add("POST"), delete: add("DELETE"), put: add("PUT") };
  const call = (method: string, url: string, body?: any) => new Promise<{ status: number; body: any }>((resolve) => {
    const u = new URL(url, "http://local.test");
    const r = routes.find((x) => x.method === method && x.re.test(u.pathname));
    if (!r) return resolve({ status: 404, body: null });
    const m = r.re.exec(u.pathname)!;
    const req: any = { method, query: Object.fromEntries(u.searchParams), params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), body: body ?? {}, headers: {}, user: { id: 7, role: "parent" } };
    let status = 200;
    const res: any = { status(n: number) { status = n; return res; }, json(b: any) { resolve({ status, body: b }); return res; }, set() { return res; } };
    let i = 0;
    const next = () => { const h = r.handlers[i++]; if (h) Promise.resolve(h(req, res, next)).catch((e) => resolve({ status: 500, body: { message: String(e) } })); };
    next();
  });
  return { app, call };
}
/** No reviews: every query answers an empty list. */
const noReviews = () => { const q: any = new Proxy({}, { get: (_t, k) => (k === "then" ? (ok: any) => Promise.resolve({ data: [], error: null }).then(ok) : () => q) }); return { from: () => q }; };
/** The shared store, as both servers see it. */
function sharedKV() {
  const m = new Map<string, { value: any; at: number }>();
  return { m, kv: { async get(k: string) { return m.get(k) ?? null; }, async set(k: string, value: any) { m.set(k, { value: JSON.parse(JSON.stringify(value)), at: Date.now() }); } } };
}
const server = (deps: Partial<Parameters<typeof registerLocalRoutes>[2]>) => {
  const a = fakeApp();
  registerLocalRoutes(a.app, (_q: any, _r: any, next: any) => next(), { getAdminSupabase: noReviews, nameOf: async () => "Priya Sharma", aiMeter: (_q: any, _r: any, next: any) => next(), ...deps } as any);
  return a;
};
const nearbyUrl = `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=food,coffee&km=4`;
const down = async (): Promise<any> => { throw new Error(BUSY); };

test("the nearby query is a light box query: no circle, each kind its own share, closest first", () => {
  const q = nearbyQuery(["food", "coffee"], HERE.lat, HERE.lon, 4);
  assert.match(q, /^\[out:json\]\[timeout:15\]\[maxsize:\d+\];/);
  assert.doesNotMatch(q, /around/, "a circle made every search time out");
  assert.match(q, /nwr\["amenity"~"\^\(restaurant\|fast_food\|food_court\|ice_cream\)\$"\]\["name"\]\(39\.70303,-105\.03703,39\.77537,-104\.94357\);/);
  assert.match(q, /nwr\["amenity"="cafe"\]\["name"\]\(39\.72835,-105\.00432,39\.75005,-104\.97628\);nwr\["shop"~"\^\(coffee\|tea\)\$"\]\["name"\]\(39\.72835,-105\.00432,39\.75005,-104\.97628\);\);out center tags 57;/, "the closest first");
  assert.equal(q.match(/out center tags/g)!.length, 4, "each kind: the closest, then the rest");
  assert.deepEqual(boxAround(0, 0, 111.32).map((n) => Math.round(n)), [-1, -1, 1, 1]);
  assert.deepEqual(kindWords(["food", "coffee", "todo", "outdoors"]), ["restaurant", "cafe", "museum", "park", "fast food"], "every kind gets its first word");
  assert.deepEqual(kindWords(["coffee"]), ["cafe"]);
});

test("mirrors are asked one after another: the next when one fails or is slow, and the first answer wins", async () => {
  const started: string[] = [], stopped: string[] = [];
  const ask = (plan: Record<string, { ms: number; ok: boolean }>) => (url: string, signal: AbortSignal) => {
    started.push(url);
    return new Promise<string>((resolve, reject) => {
      const t = setTimeout(() => (plan[url].ok ? resolve(url) : reject(new Error("HTTP 429"))), plan[url].ms);
      signal.addEventListener("abort", () => { clearTimeout(t); stopped.push(url); reject(new Error("stopped")); });
    });
  };
  // The first fails at once: the second starts straight away, without waiting its turn.
  const t0 = Date.now();
  assert.equal(await firstMirror(["a", "b", "c"], ask({ a: { ms: 5, ok: false }, b: { ms: 5, ok: true }, c: { ms: 5, ok: true } }), { stagger: 1000, deadline: 3000 }), "b");
  assert.ok(Date.now() - t0 < 500);
  assert.deepEqual(started, ["a", "b"], "c is never asked");
  // The first is slow: the second starts after the stagger and wins; the first is stopped.
  started.length = 0;
  assert.equal(await firstMirror(["a", "b", "c"], ask({ a: { ms: 2000, ok: true }, b: { ms: 10, ok: true }, c: { ms: 10, ok: true } }), { stagger: 40, deadline: 3000 }), "b");
  assert.deepEqual(started, ["a", "b"]);
  assert.ok(stopped.includes("a"));
  // Everyone fails: the error says why for each.
  await assert.rejects(firstMirror(["https://one.test/x", "https://two.test/x"], ask({ "https://one.test/x": { ms: 1, ok: false }, "https://two.test/x": { ms: 1, ok: false } }), { stagger: 1000 }), /one\.test: HTTP 429; two\.test: HTTP 429/);
  // Nobody answers: it gives up at the deadline, not 22 seconds later.
  const t1 = Date.now();
  await assert.rejects(firstMirror(["a"], ask({ a: { ms: 5000, ok: true } }), { deadline: 60 }), /no answer in 60ms/);
  assert.ok(Date.now() - t1 < 1000);
});

test("the backup is asked only when the main answer is slow or fails, and only a useful backup answer wins", async () => {
  const later = <T,>(ms: number, v: T, fail = false) => new Promise<T>((resolve, reject) => setTimeout(() => (fail ? reject(new Error("main down")) : resolve(v)), ms));
  let asked = 0;
  const backup = (v: string[], ms = 5, fail = false) => () => { asked++; return later(ms, v, fail); };
  const some = (v: string[]) => v.length > 0;
  assert.deepEqual(await hedged(later(5, ["main"]), backup(["backup"]), 100, some), { value: ["main"], from: "main" });
  assert.equal(asked, 0, "a quick main answer never asks the backup");
  assert.deepEqual(await hedged(later(400, ["main"]), backup(["backup"]), 20, some), { value: ["backup"], from: "backup" });
  assert.deepEqual(await hedged(later(80, ["main"]), backup([]), 20, some), { value: ["main"], from: "main" }, "an empty backup waits for main");
  const t0 = Date.now();
  assert.deepEqual(await hedged(later(5, [], true), backup(["backup"]), 5000, some), { value: ["backup"], from: "backup" });
  assert.ok(Date.now() - t0 < 1000, "main failing asks the backup at once");
  assert.deepEqual(await hedged(later(5, [], true), backup([]), 20, some), { value: [], from: "backup" }, "nothing there is an answer");
  await assert.rejects(hedged(later(5, [], true), backup([], 5, true), 20, some), /main down/);
});

test("Overpass down: Nominatim's search by kind fills in, and the other server reuses the list", async () => {
  const store = sharedKV(), asked: string[] = [];
  const nominatim = async (url: string) => { asked.push(url); const q = new URL(url).searchParams.get("q"); return q === "[restaurant]" ? [TACO] : q === "[cafe]" ? [COFFEE] : []; };
  const a = server({ overpass: down, nominatim, kv: store.kv, backupAfterMs: 20 });
  const r = await a.call("GET", nearbyUrl);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.places.map((p: any) => p.name), ["Corner Coffee", "Sunset Ridge Taco Bar"], "nearest first");
  assert.equal(r.body.places[1].hours, "Mo-Su 11:00-22:00");
  assert.deepEqual(asked.map((u) => new URL(u).searchParams.get("q")), ["[cafe]", "[restaurant]", "[fast food]", "[bakery]", "[ice cream]"]);
  for (const u of asked) { const p = new URL(u).searchParams; assert.equal(p.get("bounded"), "1"); assert.match(p.get("viewbox")!, /^-105\.\d+,39\.\d+,-104\.\d+,39\.\d+$/); }
  const kept = store.m.get("local:n2:coffee,food:39.74,-104.99:4")!.value;
  assert.equal(kept.src, "nominatim");
  assert.equal(r.body.more, true, "the app is told a fuller list is coming");
  // The other server (or this one after a restart): same list, nothing asked.
  let more = 0;
  const b = server({ overpass: async () => { more++; return OSM; }, nominatim: async () => { more++; return []; }, kv: store.kv });
  assert.deepEqual((await b.call("GET", nearbyUrl)).body.places.map((p: any) => p.name), ["Corner Coffee", "Sunset Ridge Taco Bar"]);
  assert.equal(more, 0);
});

test("Overpass slow: the backup answers first, and Overpass's fuller list is kept for next time", async () => {
  const store = sharedKV();
  const a = server({ overpass: async () => { await sleep(150); return OSM; }, nominatim: async (url) => (new URL(url).searchParams.get("q") === "[cafe]" ? [COFFEE] : []), kv: store.kv, backupAfterMs: 20 });
  const r = await a.call("GET", nearbyUrl);
  assert.deepEqual(r.body.places.map((p: any) => p.name), ["Corner Coffee"]);
  await sleep(900); // Overpass widens 4 km, 8, 15, 25 (few places here), 150 ms each
  const kept = store.m.get("local:n2:coffee,food:39.74,-104.99:4")!.value;
  assert.equal(kept.src, "osm");
  const again = await a.call("GET", nearbyUrl);
  assert.deepEqual(again.body.places.map((p: any) => p.name), ["Corner Coffee", "City Park"]);
  assert.equal(again.body.more, undefined);
  assert.equal(again.body.km, 25, "few places around: the search widened all the way");
});

test("a quick Overpass answer never asks Nominatim; a list from days ago shows at once while a new one is fetched", async () => {
  const store = sharedKV();
  let nom = 0, over = 0;
  const a = server({ overpass: async () => { over++; return OSM; }, nominatim: async () => { nom++; return []; }, kv: store.kv, backupAfterMs: 500 });
  assert.equal((await a.call("GET", nearbyUrl)).body.places.length, 2);
  assert.equal(nom, 0);
  // Two days later, with Overpass down: the kept list still shows, straight away.
  const key = "local:n2:coffee,food:39.74,-104.99:4";
  store.m.get(key)!.value.at = Date.now() - 2 * 24 * 3600_000;
  const before = over;
  const b = server({ overpass: async () => { over++; await sleep(300); return OSM; }, nominatim: async () => { nom++; return []; }, kv: store.kv, backupAfterMs: 3000 });
  const t0 = Date.now();
  const r = await b.call("GET", nearbyUrl);
  assert.equal(r.status, 200);
  assert.equal(r.body.places.length, 2);
  assert.ok(Date.now() - t0 < 1000, "no waiting on the map servers");
  assert.equal(over, before + 1, "a fresh list is being fetched for next time");
  assert.equal(nom, 0, "a refresh nobody waits for never asks Nominatim");
  // Nothing kept and nothing answering: a clear message, quickly.
  const c = server({ overpass: down, nominatim: down, kv: sharedKV().kv, backupAfterMs: 10 });
  const bad = await c.call("GET", nearbyUrl);
  assert.equal(bad.status, 502);
  assert.equal(bad.body.message, BUSY);
});

test("a place opens from Nominatim's lookup, from what was kept, or with just its reviews when the map is down", async () => {
  const store = sharedKV(), urls: string[] = [];
  const a = server({ overpass: down, nominatim: async (url) => { urls.push(url); return [TACO]; }, kv: store.kv });
  const r = await a.call("GET", `/api/local/place/osm:n1?lat=${HERE.lat}&lon=${HERE.lon}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.place.name, "Sunset Ridge Taco Bar");
  assert.equal(r.body.place.km, 0.1);
  assert.match(urls[0], /\/lookup\?osm_ids=N1&/);
  // Everything down: the place kept from before still opens.
  const b = server({ overpass: down, nominatim: down, kv: store.kv });
  assert.equal((await b.call("GET", "/api/local/place/osm:n1")).body.place.name, "Sunset Ridge Taco Bar");
  // Never seen and nothing answering: no place, but the reviews still come (the app shows the place it has).
  const c = server({ overpass: down, nominatim: down, kv: sharedKV().kv });
  const none = await c.call("GET", "/api/local/place/osm:n9");
  assert.equal(none.status, 200);
  assert.equal(none.body.place, null);
  assert.deepEqual(none.body.reviews, []);
  // Not on the map at all (both answered, nothing there): 404.
  const d = server({ overpass: async () => ({ elements: [] }), nominatim: async () => [], kv: sharedKV().kv });
  assert.equal((await d.call("GET", "/api/local/place/osm:n9")).status, 404);
});

test("the app: newest load wins, a timeout, a Try again button, quick tab switching, and places open from what it has", () => {
  const src = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  assert.match(src, /if \(ask\.current === n\) \{ setPlaces\(list\)/, "an older load that finishes late is dropped");
  assert.match(src, /timeoutMs = 30_000/);
  assert.match(src, /That's taking too long/);
  assert.match(src, /Still looking\. The map is busy/);
  assert.match(src, /onClick=\{\(\) => redo\.current\?\.\(\)\}>Try again</);
  assert.match(src, /10 \* 60_000/, "lists already loaded show again at once");
  assert.match(src, /from: knownPlace\(s\)/, "saved places and trip stops open even when details can't load");
  assert.match(src, /if \(r\.place\) setPlace\(r\.place\)/);
  assert.match(src, /timeoutMs: 75_000/, "Ari's plan gets longer");
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerLocalRoutes\(app, authMiddleware, \{\s*getAdminSupabase, aiMeter: plans\.aiMeter, kv: supabaseKV\(getAdminSupabase\)/);
});

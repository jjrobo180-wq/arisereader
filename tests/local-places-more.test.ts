// Arise Local shows many more places (Jan 1, 2027, the owner: "Add more stuff right now it only shows 3 places I want
// everything Google offers and more"; "Things to do" near Denver showed 3 museums). shared/local.ts, server/local.ts,
// components/local/LocalApp.tsx. Pure logic with stand-ins for Overpass and Nominatim (no network).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EVERYDAY_CATS, FILTERS, LOCAL_CATS, MAX_PLACES, RADIUS_STEPS, answersSearch, catFromTags, catsOfTags, featuresFromTags, filterClause, kindFromTags, kindWords,
  matchesFilter, nameOfTags, nearbyQuery, placeFromOsm, placesFromOsm, priceFromTags, radiusSteps, rankSearch, searchIntent, searchQuery, widenSearch, type LocalCat, type Place,
} from "../shared/local";
import { placesFromNominatim, registerLocalRoutes } from "../server/local";
import { PLUGINS } from "../shared/pluginStore";

const HERE = { lat: 39.7392, lon: -104.9903 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("every kind Google has: 17 chips, each with its own icon, its map tags and its backup words", () => {
  const ids = LOCAL_CATS.map((c) => c.id);
  for (const c of ["food", "coffee", "todo", "outdoors", "nightlife", "family", "groceries", "shopping", "gas", "hotels", "health", "banks", "services", "schools", "worship", "parking", "transit"]) assert.ok(ids.includes(c as LocalCat), c);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(LOCAL_CATS.map((c) => c.icon)).size, ids.length, "each its own icon");
  for (const c of ids) { assert.ok(FILTERS[c].length, c); assert.ok(kindWords([c], 1).length, c); }
  const ui = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  const icons = /const CAT_ICON: Record<LocalCat, typeof Utensils> = \{([^}]+)\}/.exec(ui)![1];
  for (const c of ids) assert.match(icons, new RegExp(`\\b${c}: [A-Z]\\w+`), `icon for ${c}`);
  assert.match(ui, /<Icon size=\{14\} aria-hidden="true" \/>\{c\.label\}/, "the icon is on the chip");
  assert.deepEqual(EVERYDAY_CATS.filter((c) => !ids.includes(c)), []);
});

test("category mapping: Things to do is far more than museums, and every kind's places land in it", () => {
  const todo = (t: Record<string, string>) => catsOfTags(t).includes("todo");
  for (const t of [{ tourism: "museum" }, { tourism: "gallery" }, { tourism: "attraction" }, { tourism: "zoo" }, { tourism: "aquarium" }, { tourism: "theme_park" }, { amenity: "theatre" },
    { amenity: "cinema" }, { leisure: "bowling_alley" }, { leisure: "amusement_arcade" }, { leisure: "escape_game" }, { leisure: "climbing" }, { leisure: "miniature_golf" },
    { historic: "monument" }, { tourism: "viewpoint" }, { amenity: "planetarium" }, { amenity: "library" }, { leisure: "stadium" }, { leisure: "sports_centre" }]) assert.ok(todo(t), JSON.stringify(t));
  const is = (t: Record<string, string>, c: LocalCat) => assert.equal(catFromTags(t), c, `${JSON.stringify(t)} → ${c}`);
  is({ amenity: "restaurant" }, "food"); is({ amenity: "fast_food" }, "food"); is({ amenity: "food_court" }, "food"); is({ shop: "bakery" }, "food"); is({ amenity: "ice_cream" }, "food"); is({ shop: "deli" }, "food");
  is({ amenity: "cafe" }, "coffee"); is({ shop: "coffee" }, "coffee");
  is({ leisure: "park" }, "outdoors"); is({ highway: "trailhead" }, "outdoors"); is({ leisure: "nature_reserve" }, "outdoors"); is({ leisure: "dog_park" }, "outdoors");
  is({ leisure: "garden" }, "outdoors"); is({ natural: "beach" }, "outdoors"); is({ tourism: "camp_site" }, "outdoors"); is({ tourism: "picnic_site" }, "outdoors");
  is({ leisure: "playground" }, "family");
  is({ amenity: "bar" }, "nightlife"); is({ amenity: "pub" }, "nightlife"); is({ amenity: "nightclub" }, "nightlife"); is({ amenity: "music_venue" }, "nightlife"); is({ craft: "brewery" }, "nightlife");
  is({ shop: "supermarket" }, "groceries"); is({ shop: "convenience" }, "groceries"); is({ shop: "greengrocer" }, "groceries");
  is({ shop: "mall" }, "shopping"); is({ shop: "clothes" }, "shopping"); is({ shop: "electronics" }, "shopping"); is({ shop: "hardware" }, "shopping"); is({ shop: "department_store" }, "shopping");
  is({ shop: "books" }, "shopping"); is({ shop: "anything_new" }, "shopping");
  is({ amenity: "fuel" }, "gas"); is({ amenity: "charging_station" }, "gas");
  is({ tourism: "hotel" }, "hotels"); is({ tourism: "motel" }, "hotels");
  is({ amenity: "pharmacy" }, "health"); is({ amenity: "hospital" }, "health"); is({ amenity: "clinic" }, "health"); is({ amenity: "doctors" }, "health"); is({ amenity: "dentist" }, "health");
  is({ amenity: "veterinary" }, "health"); is({ healthcare: "physiotherapist" }, "health"); is({ shop: "optician" }, "health");
  is({ amenity: "bank" }, "banks"); is({ amenity: "atm" }, "banks");
  is({ amenity: "post_office" }, "services"); is({ amenity: "car_wash" }, "services"); is({ shop: "car_repair" }, "services"); is({ shop: "laundry" }, "services");
  is({ shop: "hairdresser" }, "services"); is({ shop: "beauty" }, "services"); is({ leisure: "fitness_centre" }, "services"); is({ leisure: "spa" }, "services");
  is({ amenity: "school" }, "schools"); is({ amenity: "university" }, "schools"); is({ amenity: "kindergarten" }, "schools");
  is({ amenity: "place_of_worship", religion: "christian" }, "worship");
  is({ amenity: "parking" }, "parking");
  is({ highway: "bus_stop" }, "transit"); is({ railway: "station" }, "transit"); is({ aeroway: "aerodrome" }, "transit");
  // A place that fits more than one kind is the kind that was asked for.
  assert.equal(catFromTags({ tourism: "zoo" }), "todo");
  assert.equal(catFromTags({ tourism: "zoo" }, ["family"]), "family");
  assert.equal(catFromTags({ leisure: "playground" }, ["outdoors"]), "outdoors");
  // Shopping takes any shop, but not groceries, food, health or services shops.
  const shop = FILTERS.shopping[0];
  assert.ok(matchesFilter({ shop: "video_games" }, shop));
  for (const v of ["supermarket", "bakery", "hairdresser", "chemist", "vacant"]) assert.ok(!matchesFilter({ shop: v }, shop), v);
  assert.match(filterClause(shop), /^\["shop"\]\["shop"!~"\^\(bakery\|[^"]*supermarket[^"]*\)\$"\]\["name"\]$/);
  assert.equal(filterClause(FILTERS.gas[0]), '["amenity"~"^(fuel|charging_station)$"][~"^(name|brand|operator)$"~"."]', "gas stations are named by their brand");
});

test("one combined query per search: every filter of every kind asked for, closest first, in one request", () => {
  const q = nearbyQuery(["todo", "outdoors"], HERE.lat, HERE.lon, 8);
  assert.equal((q.match(/\[out:json\]/g) || []).length, 1, "one query");
  for (const c of ["todo", "outdoors"] as LocalCat[]) for (const f of FILTERS[c]) assert.ok(q.includes(`nwr${filterClause(f)}(`), `${c}: ${filterClause(f)}`);
  // Three rings each (1.2 km, 3.2 km, 8 km), so the closest come first and a big box can't crowd them out.
  assert.equal((q.match(/out center tags \d+;/g) || []).length, 6);
  const one = nearbyQuery(["food"], HERE.lat, HERE.lon, 3);
  assert.deepEqual(one.match(/out center tags (\d+);/g), ["out center tags 113;", "out center tags 225;"], "one kind: a big share");
  const all = nearbyQuery(EVERYDAY_CATS, HERE.lat, HERE.lon, 3);
  assert.deepEqual(Array.from(new Set(all.match(/out center tags (\d+);/g))), ["out center tags 15;", "out center tags 30;"], "every kind gets its own share");
  assert.match(q, /^\[out:json\]\[timeout:15\]\[maxsize:\d+\];/);
});

test("radius widening: 3 km, then 8, 15 and 25 until there are 40 places; a later failure keeps what's found", async () => {
  assert.deepEqual(RADIUS_STEPS, [3, 8, 15, 25]);
  assert.deepEqual(radiusSteps(), [3, 8, 15, 25]);
  assert.deepEqual(radiusSteps(4), [4, 8, 15, 25], "older apps start at 4 km");
  assert.deepEqual(radiusSteps(10), [10, 15, 25]);
  assert.deepEqual(radiusSteps(99), [25]);
  const fake = (n: number, km: number, tag = "p"): Place[] => Array.from({ length: n }, (_, i) => ({ id: `osm:n${tag}${i}`.replace(/[^\w:]/g, "") , name: `${tag} ${i}`, cat: "todo", kind: "Museum", lat: 39 + i / 1000, lon: -104 - km / 100, km: km * (i + 1) / (n + 1) }));
  const asked: number[] = [];
  const counts: Record<number, number> = { 3: 5, 8: 22, 15: 45, 25: 90 };
  const r = await widenSearch(async (km) => { asked.push(km); return fake(counts[km], km, `k${km}x`); });
  assert.deepEqual(asked, [3, 8, 15], "stops as soon as there are 40");
  assert.equal(r.km, 15); assert.equal(r.steps, 3);
  assert.equal(r.places.length, 5 + 22 + 45);
  assert.ok(r.places.every((p, i) => i === 0 || (r.places[i - 1].km ?? 0) <= (p.km ?? 0)), "nearest first");
  asked.length = 0;
  const busy = await widenSearch(async (km) => { asked.push(km); return fake(60, km, `b${km}x`); });
  assert.deepEqual(asked, [3], "a busy city needs one ask");
  assert.equal(busy.km, 3);
  asked.length = 0;
  const empty = await widenSearch(async (km) => { asked.push(km); return []; });
  assert.deepEqual(asked, [3, 8, 15, 25]); assert.equal(empty.km, 25); assert.deepEqual(empty.places, []);
  const partly = await widenSearch(async (km) => { if (km > 3) throw new Error("busy"); return fake(4, km); });
  assert.equal(partly.places.length, 4, "a later step failing keeps what the first found");
  await assert.rejects(widenSearch(async () => { throw new Error("down"); }), /down/, "the first failing is an error (the backup takes over)");
  let clock = 0;
  const slow = await widenSearch(async (km) => { clock += 15_000; return fake(1, km, `s${km}x`); }, { budgetMs: 20_000, now: () => clock });
  assert.equal(slow.steps, 2, "stops widening when time is up");
  const capped = await widenSearch(async (km) => fake(400, km, "c"), { max: MAX_PLACES });
  assert.equal(capped.places.length, MAX_PLACES);
  assert.equal(MAX_PLACES, 150);
});

test("detail parsing: address, hours, phone, website, cuisine, price, wheelchair, outdoor seating, takeout, Wi-Fi", () => {
  const p = placeFromOsm({ type: "node", id: 11, lat: 39.75, lon: -104.99, tags: {
    name: "Pizzeria Locale", amenity: "restaurant", cuisine: "pizza;italian", "addr:housenumber": "1730", "addr:street": "Pearl St", "addr:city": "Denver", "addr:state": "CO", "addr:postcode": "80203",
    opening_hours: "Mo-Su 11:00-22:00", "contact:phone": "+1 303-555-0100;+1 303-555-0101", website: "https://pizzerialocale.example", wheelchair: "yes", outdoor_seating: "yes",
    takeaway: "yes", delivery: "yes", internet_access: "wlan", "internet_access:fee": "no", "diet:vegetarian": "yes", price_range: "$$", description: "Neapolitan pizza.",
  } }, HERE)!;
  assert.equal(p.address, "1730 Pearl St, Denver, CO 80203");
  assert.equal(p.hours, "Mo-Su 11:00-22:00");
  assert.equal(p.phone, "+1 303-555-0100", "the first number");
  assert.equal(p.website, "https://pizzerialocale.example");
  assert.equal(p.cuisine, "Pizza, Italian");
  assert.equal(p.kind, "Pizza restaurant");
  assert.equal(p.price, "$$");
  assert.equal(p.wheelchair, "yes");
  assert.deepEqual(p.features, ["Outdoor seating", "Takeout", "Delivery", "Free Wi-Fi", "Vegetarian options"]);
  assert.equal(p.about, "Neapolitan pizza.");
  assert.equal(p.cat, "food");
  // Short type labels.
  assert.equal(kindFromTags({ amenity: "fuel" }), "Gas station");
  assert.equal(kindFromTags({ amenity: "charging_station" }), "EV charging");
  assert.equal(kindFromTags({ tourism: "hotel", stars: "3" }), "3-star hotel");
  assert.equal(kindFromTags({ amenity: "place_of_worship", religion: "muslim" }), "Mosque");
  assert.equal(kindFromTags({ amenity: "clinic", name: "Downtown Urgent Care" }), "Urgent care");
  assert.equal(kindFromTags({ shop: "hairdresser" }), "Hair salon");
  assert.equal(kindFromTags({ leisure: "escape_game" }), "Escape room");
  assert.equal(kindFromTags({ shop: "some_new_kind" }), "Some new kind");
  assert.equal(priceFromTags({ amenity: "fast_food" }), "$");
  assert.equal(priceFromTags({ amenity: "restaurant" }), undefined, "no guessing for restaurants");
  assert.equal(priceFromTags({ amenity: "restaurant", price_level: "3" }), "$$$");
  assert.deepEqual(featuresFromTags({ amenity: "parking", fee: "no" }), ["Free parking"]);
  assert.deepEqual(featuresFromTags({ amenity: "hospital", emergency: "yes", opening_hours: "24/7" }), ["Open 24 hours", "Emergency room"]);
  // Unnamed places are skipped; gas stations, ATMs and parking take their brand or operator as a name.
  assert.equal(placeFromOsm({ type: "node", id: 12, lat: 1, lon: 1, tags: { amenity: "restaurant" } }), null);
  assert.equal(placeFromOsm({ type: "node", id: 13, lat: 1, lon: 1, tags: { tourism: "museum", brand: "X" } }), null);
  assert.equal(nameOfTags({ amenity: "fuel", brand: "Shell" }), "Shell");
  assert.equal(nameOfTags({ amenity: "atm", operator: "Chase" }), "Chase ATM");
  assert.equal(nameOfTags({ amenity: "parking", operator: "Denver Parking" }), "Denver Parking");
  assert.equal(placeFromOsm({ type: "node", id: 14, lat: 1, lon: 1, tags: { amenity: "charging_station", operator: "ChargePoint", "socket:type1_combo": "2" } })!.features?.[0], "CCS fast charging");
});

test("result limits: up to 150 places, one each, nearest first; Nominatim's venues of every kind", () => {
  const els = Array.from({ length: 400 }, (_, i) => ({ type: "node", id: 1000 + i, lat: HERE.lat + i / 20000, lon: HERE.lon, tags: { name: `Place ${i}`, amenity: i % 2 ? "cafe" : "restaurant" } }));
  els.push({ type: "way", id: 5, lat: HERE.lat, lon: HERE.lon, tags: { name: "Place 0", amenity: "restaurant" } } as any);
  const list = placesFromOsm({ elements: els }, HERE, MAX_PLACES);
  assert.equal(list.length, 150);
  assert.equal(list[0].name, "Place 0");
  assert.equal(list.filter((p) => p.name === "Place 0").length, 1, "the same place mapped twice shows once");
  const nom = placesFromNominatim([
    { osm_type: "node", osm_id: 1, lat: "39.74", lon: "-104.99", class: "amenity", type: "fuel", name: "Shell" },
    { osm_type: "node", osm_id: 2, lat: "39.74", lon: "-104.99", class: "amenity", type: "bench", name: "A bench" },
    { osm_type: "node", osm_id: 3, lat: "39.74", lon: "-104.99", class: "healthcare", type: "physiotherapist", name: "Move PT", address: { road: "Main St", house_number: "5", city: "Denver", state: "Colorado", postcode: "80202" } },
    { osm_type: "way", osm_id: 4, lat: "39.74", lon: "-104.99", class: "place", type: "city", name: "Denver" },
  ], HERE);
  assert.deepEqual(nom.map((p) => [p.name, p.cat]), [["Shell", "gas"], ["Move PT", "health"]]);
  assert.equal(nom[1].address, "5 Main St, Denver, Colorado 80202");
});

test("search by type words across every kind, and by name", () => {
  const cats = (q: string) => searchIntent(q).cats;
  assert.deepEqual(cats("pizza"), ["food"]);
  assert.deepEqual(cats("gas"), ["gas"]);
  assert.deepEqual(cats("gas station"), ["gas"], "not also Transit");
  assert.deepEqual(cats("ev charging station"), ["gas"]);
  assert.deepEqual(cats("pharmacy"), ["health"]);
  assert.deepEqual(cats("park"), ["outdoors"]);
  assert.deepEqual(cats("parking"), ["parking"]);
  assert.deepEqual(cats("coffee shop"), ["coffee"], "not also every shop");
  assert.deepEqual(cats("hotel"), ["hotels"]);
  assert.deepEqual(cats("atm"), ["banks"]);
  assert.deepEqual(cats("hair salon"), ["services"]);
  assert.deepEqual(cats("grocery store"), ["groceries"]);
  assert.deepEqual(cats("bowling"), ["todo"]);
  assert.deepEqual(cats("school"), ["schools"]);
  assert.deepEqual(cats("church"), ["worship"]);
  assert.deepEqual(cats("bus stop"), ["transit"]);
  assert.deepEqual(cats("Tattered Cover"), [], "a name, not a kind");
  const pizza = searchIntent("pizza");
  assert.ok(answersSearch(pizza, { amenity: "restaurant", cuisine: "pizza;italian", name: "Locale" }));
  assert.ok(answersSearch(pizza, { shop: "convenience", name: "Pizza Corner Store" }), "the name has the word");
  assert.ok(!answersSearch(pizza, { amenity: "restaurant", cuisine: "mexican", name: "Tacos" }));
  assert.ok(answersSearch(searchIntent("tattered cover"), { shop: "books", name: "Tattered Cover Book Store" }));
  assert.ok(answersSearch(searchIntent("gas"), { amenity: "fuel", brand: "Shell" }));
  const q = searchQuery(pizza, "pizza", HERE.lat, HERE.lon, 3);
  assert.match(q, /nwr\["amenity"~"\^\(restaurant\|fast_food\|food_court\|cafe\)\$"\]\["cuisine"~"pizza",i\]\["name"\]\(/);
  assert.match(q, /nwr\["name"~"pizza",i\]\["shop"\]\(/);
  const odd = searchQuery(searchIntent(`Joe's "best" (pizza)`), `Joe's "best" (pizza)`, HERE.lat, HERE.lon, 3);
  assert.ok(odd.includes('["name"~"Joe\'s \\"best\\" \\\\(pizza\\\\)",i]'), "quotes and regex signs are made plain");
  const ranked = rankSearch([
    { id: "osm:n1", name: "Locale", cat: "food", kind: "Pizza restaurant", lat: 0, lon: 0, km: 0.2 },
    { id: "osm:n2", name: "Pizza Hut", cat: "food", kind: "Pizza quick bite", lat: 0, lon: 0.1, km: 2 },
  ], "pizza");
  assert.deepEqual(ranked.map((p) => p.name), ["Pizza Hut", "Locale"], "names with the words first");
});

/** Just enough of Express to call the routes without a network. */
function fakeApp() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    routes.push({ method, keys, handlers, re: new RegExp(`^${path.replace(/:(\w+)/g, (_m, k) => { keys.push(k); return "([^/]+)"; })}$`) });
  };
  const app: any = { get: add("GET"), post: add("POST"), delete: add("DELETE"), put: add("PUT") };
  const call = (method: string, url: string) => new Promise<{ status: number; body: any }>((resolve) => {
    const u = new URL(url, "http://local.test");
    const r = routes.find((x) => x.method === method && x.re.test(u.pathname))!;
    const req: any = { method, query: Object.fromEntries(u.searchParams), params: {}, body: {}, headers: {}, user: { id: 7, role: "parent" } };
    let status = 200;
    const res: any = { status(n: number) { status = n; return res; }, json(b: any) { resolve({ status, body: b }); return res; }, set() { return res; } };
    let i = 0;
    const next = () => { const h = r.handlers[i++]; if (h) Promise.resolve(h(req, res, next)).catch((e) => resolve({ status: 500, body: { message: String(e) } })); };
    next();
  });
  return { app, call };
}
const noReviews = () => { const q: any = new Proxy({}, { get: (_t, k) => (k === "then" ? (ok: any) => Promise.resolve({ data: [], error: null }).then(ok) : () => q) }); return { from: () => q }; };
const server = (deps: any) => { const a = fakeApp(); registerLocalRoutes(a.app, (_q: any, _r: any, next: any) => next(), { getAdminSupabase: noReviews, nameOf: async () => "Sam", aiMeter: (_q: any, _r: any, next: any) => next(), ...deps }); return a; };
/** The box a query asks about, widest first: how far it reaches in km (north-south). */
const reach = (q: string) => Math.max(...Array.from(q.matchAll(/\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/g)).map((m) => Math.round(((Number(m[3]) - Number(m[1])) / 2) * 110.574)));
/** A city with `n` named museums, galleries, parks... spread out to `spread` km. */
const city = (n: number, spread: number) => Array.from({ length: n }, (_, i) => ({ type: "node", id: 5000 + i, lat: HERE.lat + ((i + 1) / n) * (spread / 110.574), lon: HERE.lon,
  tags: { name: `Spot ${i}`, ...[{ tourism: "museum" }, { amenity: "cinema" }, { leisure: "bowling_alley" }, { tourism: "gallery" }, { historic: "monument" }][i % 5] } }));

test("routes: Things to do widens until there are 40 places, asks Overpass once per step, and caches by area and kinds", async () => {
  const asked: number[] = [];
  const elements = city(120, 20); // a few near, most farther out
  const a = server({ overpass: async (q: string) => { const km = reach(q); asked.push(km); return { elements: q.includes('["tourism"') ? elements.filter((e) => (e.lat - HERE.lat) * 110.574 <= km) : [] }; }, nominatim: async () => [], backupAfterMs: 5000 });
  // Jan 1, 2027 ("takes forever to load"): the 18 within 3 km show at once, marked more-coming, while it widens.
  const first = await a.call("GET", `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=todo`);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.km, 3); assert.equal(first.body.more, true); assert.ok(first.body.places.length >= 12);
  // The app's follow-up ask gets the full list from the same search (no new one).
  const r = await a.call("GET", `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=todo`);
  assert.deepEqual(asked, [3, 8], "3 km had 18, 8 km had 48: stop there");
  assert.equal(r.body.km, 8); assert.equal(r.body.more, undefined);
  assert.ok(r.body.places.length >= 40, String(r.body.places.length));
  assert.deepEqual(Array.from(new Set(r.body.places.map((p: any) => p.kind))).sort(), ["Art gallery", "Bowling", "Monument", "Movie theater", "Museum"]);
  assert.ok(r.body.places.every((p: any) => p.cat === "todo"));
  assert.match(r.body.credit, /OpenStreetMap/);
  await a.call("GET", `/api/local/nearby?lat=${HERE.lat + 0.001}&lon=${HERE.lon}&cats=todo`);
  assert.equal(asked.length, 2, "the same area and kinds: no new ask");
  await a.call("GET", `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=food`);
  assert.equal(asked.length, 6, "another kind is its own ask (and finds nothing here, so widens to 25 km)");
  // A busy downtown: 300 places within 3 km, one ask, 150 back.
  const dense = city(300, 2.5);
  let n = 0;
  const b = server({ overpass: async () => { n++; return { elements: dense }; }, nominatim: async () => [] });
  const d = await b.call("GET", `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=todo`);
  assert.equal(n, 1); assert.equal(d.body.km, 3); assert.equal(d.body.places.length, 150);
});

test("routes: the quick backup says more are coming; search finds pizza places by kind and by name", async () => {
  const a = server({
    overpass: async (q: string) => { await sleep(120); return { elements: [
      { type: "node", id: 1, lat: 39.74, lon: -104.99, tags: { name: "Locale", amenity: "restaurant", cuisine: "pizza" } },
      { type: "node", id: 2, lat: 39.745, lon: -104.99, tags: { name: "Tacos Tacos", amenity: "restaurant", cuisine: "mexican" } },
      { type: "node", id: 3, lat: 39.76, lon: -104.99, tags: { name: "Pizza Hut", amenity: "fast_food" } },
      { type: "node", id: 4, lat: 39.75, lon: -104.99, tags: { name: "Shell", amenity: "fuel", opening_hours: "24/7" } },
    ].filter(() => !q.includes("nothing")) }; },
    nominatim: async (url: string) => { const q = new URL(url).searchParams.get("q"); return q === "[fuel]" ? [{ osm_type: "node", osm_id: 4, lat: "39.75", lon: "-104.99", class: "amenity", type: "fuel", name: "Shell" }] : []; },
    backupAfterMs: 20,
  });
  const gas = await a.call("GET", `/api/local/nearby?lat=${HERE.lat}&lon=${HERE.lon}&cats=gas`);
  assert.deepEqual(gas.body.places.map((p: any) => p.name), ["Shell"]);
  assert.equal(gas.body.more, true, "the app asks again for the fuller list");
  const s = await a.call("GET", `/api/local/search?q=pizza&lat=${HERE.lat}&lon=${HERE.lon}`);
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.deepEqual(s.body.places.map((p: any) => p.name), ["Pizza Hut", "Locale"], "the name first, then the kind; no tacos");
  const g = await a.call("GET", `/api/local/search?q=gas&lat=${HERE.lat}&lon=${HERE.lon}`);
  assert.deepEqual(g.body.places.map((p: any) => [p.name, p.kind, p.features?.[0]]), [["Shell", "Gas station", "Open 24 hours"]]);
});

test("the app: 50 at a time with Show more, the reach, more coming, and richer details, in every hub", () => {
  const ui = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  assert.match(ui, /const PAGE = 50;/);
  assert.match(ui, /shownPlaces\.slice\(0, shown\)/);
  assert.match(ui, /data-testid="local-show-more"/);
  assert.match(ui, /within \$\{milesText\(reach\)\} of/);
  assert.match(ui, /if \(!r\.more \|\| followUp\) return;/, "asks once more when the quick list came");
  assert.doesNotMatch(ui, /&km=\$\{c === "outdoors"/, "the server picks and widens the radius");
  for (const f of ["place.phone", "place.website", "place.cuisine", "place.price", "WHEEL[place.wheelchair]", "place.features", "place.about"]) assert.ok(ui.includes(f), f);
  assert.match(ui, /Places © OpenStreetMap contributors/);
  // Every hub: LifeHub and FamilyHub (life-local) and WorkHub (work-local) open the same component.
  for (const hub of ["life", "work"]) assert.equal(PLUGINS.find((x) => x.id === `${hub}-local`)?.target?.href, "#/pro?app=local");
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /if \(id === "local"\) return <Suspense[^\n]*<LocalApp \/><\/Suspense>;/);
});

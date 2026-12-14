// Arise Local (Dec 12, 2026; the owner picked prototypes 1, 2 and 3 "in one", then "first 2": places from a data
// provider plus our own reviews). A plugin in every hub to find places near you, read and write reviews, and plan trips.
//   - Places come from OpenStreetMap (free, open data, ODbL: shown with its credit) through Arise's server.
//   - Ratings and reviews are Arise's own, written by people on Arise (server/local.ts, table local_reviews).
//   - Trips and saved places are the person's own (useAppData "local"), with stops by day and time.
// Deals and coupons (Dec 13, 2026) are posted by businesses and people (shared/localDeals.ts); nothing is made up.
import { cleanSavedOffers, cleanUsedOffers, type SavedOffer, type UsedOffer } from "./localDeals";

export type LocalCat = "food" | "coffee" | "todo" | "outdoors" | "nightlife" | "family" | "shopping";
export const LOCAL_CATS: { id: LocalCat; label: string; color: string; icon: string }[] = [
  { id: "food", label: "Food", color: "#c2410c", icon: "utensils" },
  { id: "coffee", label: "Coffee", color: "#92400e", icon: "coffee" },
  { id: "todo", label: "Things to do", color: "#2f7de1", icon: "ticket" },
  { id: "outdoors", label: "Outdoors", color: "#0f6b55", icon: "trees" },
  { id: "nightlife", label: "Nightlife", color: "#7c3aed", icon: "wine" },
  { id: "family", label: "With kids", color: "#db2777", icon: "baby" },
  { id: "shopping", label: "Shopping", color: "#0891b2", icon: "bag" },
];
export const isLocalCat = (v: unknown): v is LocalCat => typeof v === "string" && LOCAL_CATS.some((c) => c.id === v);
export const catOf = (id: string) => LOCAL_CATS.find((c) => c.id === id) ?? LOCAL_CATS[2];

/** The OpenStreetMap tags each kind of place has: a key and its values, one Overpass filter each. */
const FILTERS: Record<LocalCat, [string, string][]> = {
  food: [["amenity", "restaurant|fast_food|food_court|ice_cream"]],
  coffee: [["amenity", "cafe"]],
  todo: [["tourism", "attraction|museum|gallery|zoo|aquarium|theme_park"], ["leisure", "bowling_alley|escape_game|miniature_golf|amusement_arcade|ice_rink|water_park|trampoline_park"], ["amenity", "theatre|cinema|arts_centre"]],
  outdoors: [["leisure", "park|nature_reserve|garden"], ["tourism", "viewpoint"]],
  nightlife: [["amenity", "bar|pub|biergarten|nightclub"]],
  family: [["leisure", "playground|water_park|miniature_golf|trampoline_park"], ["tourism", "zoo|aquarium|theme_park"], ["amenity", "library"]],
  shopping: [["shop", "mall|department_store|books|gift|toys|outdoor|sports"], ["amenity", "marketplace"]],
};
/** A box reaching `km` from a point each way: south, west, north, east. */
export function boxAround(lat: number, lon: number, km: number): [number, number, number, number] {
  const dLat = km / 110.574, dLon = km / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  const f = (n: number) => Math.round(n * 1e5) / 1e5;
  return [f(Math.max(-90, lat - dLat)), f(Math.max(-180, lon - dLon)), f(Math.min(90, lat + dLat)), f(Math.min(180, lon + dLon))];
}
/** Places of these kinds within about `km` of a point, with names, as one light Overpass query (Dec 13, 2026: the
 *  old circle search timed out on every server). A box is much quicker than a circle; each kind gets its own share,
 *  the closest first (a small box) and then the rest, so one busy kind can't crowd out the others. */
export function nearbyQuery(cats: LocalCat[], lat: number, lon: number, km: number, limit = 120): string {
  const k = Math.min(25, Math.max(0.5, km)), kinds = Array.from(new Set(cats)).filter((c) => FILTERS[c]);
  const near = boxAround(lat, lon, Math.min(k, 1.2)).join(","), far = boxAround(lat, lon, k).join(",");
  const each = Math.min(150, Math.max(25, Math.ceil((Math.min(300, Math.max(10, limit)) * 1.5) / Math.max(1, kinds.length))));
  const blocks = kinds.map((c) => {
    const tags = FILTERS[c].map(([key, values]) => `["${key}"${values.includes("|") ? `~"^(${values})$"` : `="${values}"`}]["name"]`);
    const set = (box: string, n: number) => `(${tags.map((t) => `nwr${t}(${box});`).join("")});out center tags ${n};`;
    return set(near, Math.ceil(each / 2)) + set(far, each);
  });
  return `[out:json][timeout:12][maxsize:134217728];${blocks.join("")}`;
}
/** Words Nominatim knows for each kind ("[restaurant]"), most useful first: the backup when Overpass is busy. */
const KIND_WORDS: Record<LocalCat, string[]> = {
  food: ["restaurant", "fast food", "ice cream"], coffee: ["cafe"], todo: ["museum", "attraction", "cinema"],
  outdoors: ["park", "nature reserve", "viewpoint"], nightlife: ["bar", "pub", "nightclub"],
  family: ["playground", "library", "zoo"], shopping: ["mall", "department store", "marketplace"],
};
/** Up to `max` of those words for some kinds, taking turns so every kind gets its first word. */
export function kindWords(cats: LocalCat[], max = 5): string[] {
  const out: string[] = [], kinds = Array.from(new Set(cats)).filter((c) => KIND_WORDS[c]);
  for (let i = 0; i < 3; i++) for (const c of kinds) { const w = KIND_WORDS[c][i]; if (w && out.length < max && !out.includes(w)) out.push(w); }
  return out;
}
/** One place's details, by its id ("osm:n123", "osm:w45", "osm:r6"). */
export function placeQuery(id: string): string | null {
  const m = /^osm:([nwr])(\d{1,15})$/.exec(id);
  if (!m) return null;
  const t = { n: "node", w: "way", r: "relation" }[m[1] as "n" | "w" | "r"];
  return `[out:json][timeout:15];${t}(${m[2]});out center tags;`;
}
export const isPlaceId = (v: unknown): v is string => typeof v === "string" && /^osm:[nwr]\d{1,15}$/.test(v);

export type Place = {
  id: string; name: string; cat: LocalCat; kind: string; lat: number; lon: number;
  address?: string; cuisine?: string; website?: string; phone?: string; hours?: string;
  /** Arise's own rating, from people on Arise: average and how many. */
  rating?: { avg: number; count: number };
  /** Kilometres from where the search was centred. */
  km?: number;
};

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const word = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
/** Which of our kinds an OpenStreetMap place is, from its tags. */
export function catFromTags(t: Record<string, string>): LocalCat {
  const a = t.amenity, l = t.leisure, to = t.tourism;
  if (a === "cafe") return "coffee";
  if (/^(restaurant|fast_food|food_court|ice_cream)$/.test(a || "")) return "food";
  if (/^(bar|pub|biergarten|nightclub)$/.test(a || "")) return "nightlife";
  if (/^(playground)$/.test(l || "") || a === "library") return "family";
  if (/^(park|nature_reserve|garden)$/.test(l || "") || to === "viewpoint") return "outdoors";
  if (t.shop || a === "marketplace") return "shopping";
  return "todo";
}
/** What kind of place it is, in words ("Mexican restaurant", "Museum", "Park"). */
export function kindFromTags(t: Record<string, string>): string {
  const base = t.amenity || t.tourism || t.leisure || t.shop || "place";
  const cuisine = clip(t.cuisine, 40).split(/[;,]/)[0];
  if ((t.amenity === "restaurant" || t.amenity === "fast_food") && cuisine) return `${word(cuisine)} ${t.amenity === "fast_food" ? "quick bite" : "restaurant"}`;
  return word(base === "fast_food" ? "quick bite" : base === "attraction" ? "attraction" : base);
}
/** Great-circle distance in km. */
export function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** An Overpass element as a Place, or null when it has no name or position. */
export function placeFromOsm(el: any, from?: { lat: number; lon: number }): Place | null {
  const t: Record<string, string> = el?.tags && typeof el.tags === "object" ? el.tags : {};
  const name = clip(t.name, 100);
  const lat = Number(el?.lat ?? el?.center?.lat), lon = Number(el?.lon ?? el?.center?.lon);
  const type = el?.type === "node" ? "n" : el?.type === "way" ? "w" : el?.type === "relation" ? "r" : "";
  if (!name || !type || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isSafeInteger(Number(el?.id))) return null;
  const street = [clip(t["addr:housenumber"], 12), clip(t["addr:street"], 60)].filter(Boolean).join(" ");
  const address = [street, clip(t["addr:city"], 40)].filter(Boolean).join(", ");
  const site = clip(t.website || t["contact:website"], 200);
  const p: Place = {
    id: `osm:${type}${el.id}`, name, cat: catFromTags(t), kind: kindFromTags(t), lat, lon,
    ...(address ? { address } : {}),
    ...(t.cuisine ? { cuisine: clip(t.cuisine, 60).split(/[;,]/).map((c) => word(c.trim())).join(", ") } : {}),
    ...(/^https?:\/\//i.test(site) ? { website: site } : {}),
    ...(clip(t.phone || t["contact:phone"], 30) ? { phone: clip(t.phone || t["contact:phone"], 30) } : {}),
    ...(clip(t.opening_hours, 120) ? { hours: clip(t.opening_hours, 120) } : {}),
  };
  if (from) p.km = Math.round(kmBetween(from, p) * 10) / 10;
  return p;
}
/** Places from an Overpass answer: named, one each, nearest first, at most `max`. */
export function placesFromOsm(answer: any, from: { lat: number; lon: number }, max = 80): Place[] {
  const seen = new Set<string>(), out: Place[] = [];
  for (const el of Array.isArray(answer?.elements) ? answer.elements : []) {
    const p = placeFromOsm(el, from);
    const key = p ? `${p.name.toLowerCase()}|${p.lat.toFixed(3)}|${p.lon.toFixed(3)}` : "";
    if (!p || seen.has(p.id) || seen.has(key)) continue;
    seen.add(p.id); seen.add(key); out.push(p);
  }
  return out.sort((a, b) => (a.km ?? 0) - (b.km ?? 0)).slice(0, max);
}
/** Top rated first (places with Arise reviews, best average, then more reviews), then the rest nearest first. */
export function rankPlaces(list: Place[]): Place[] {
  return [...list].sort((a, b) => {
    const ra = a.rating?.count ? 1 : 0, rb = b.rating?.count ? 1 : 0;
    if (ra !== rb) return rb - ra;
    if (ra && rb) return (b.rating!.avg - a.rating!.avg) || (b.rating!.count - a.rating!.count) || ((a.km ?? 0) - (b.km ?? 0));
    return (a.km ?? 0) - (b.km ?? 0);
  });
}
/** "0.4 mi" (US miles, the app's audience). */
export const milesText = (km?: number) => (typeof km === "number" ? `${(km * 0.621371).toFixed(km * 0.621371 < 10 ? 1 : 0)} mi` : "");

// ─── Reviews ─────────────────────────────────────────────────────────────────────────────────────
export const REVIEW_MAX = 1500;
export type Review = { placeId: string; userId: number; author: string; rating: number; body: string; createdAt: string; updatedAt: string; mine?: boolean };
/** A review as typed: 1 to 5 stars, and words (optional, up to 1,500 characters). */
export function cleanReviewInput(v: any): { rating: number; body: string } | null {
  const rating = Math.round(Number(v?.rating));
  if (!(rating >= 1 && rating <= 5)) return null;
  return { rating, body: String(v?.body ?? "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, REVIEW_MAX) };
}
/** Average (one decimal) and count of some ratings. */
export function ratingSummary(ratings: number[]): { avg: number; count: number; bars: number[] } {
  const ok = ratings.filter((r) => r >= 1 && r <= 5);
  const bars = [5, 4, 3, 2, 1].map((s) => ok.filter((r) => Math.round(r) === s).length);
  return { avg: ok.length ? Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 10) / 10 : 0, count: ok.length, bars };
}
/** A reviewer's name as shown: first name and last initial. */
export function authorName(display: unknown): string {
  const w = String(display || "").trim().split(/\s+/).filter(Boolean);
  return w.length > 1 ? `${w[0]} ${w[w.length - 1][0].toUpperCase()}.` : w[0] || "Someone on Arise";
}

// ─── Trips and saved places (the person's own, useAppData "local") ───────────────────────────────
export type TripStop = { id: string; placeId?: string; name: string; cat: LocalCat; lat?: number; lon?: number; day: string; time: string; note?: string };
export type Trip = { id: string; name: string; start: string; end: string; budget?: number; stops: TripStop[] };
export type SavedPlace = { placeId: string; name: string; cat: LocalCat; lat: number; lon: number; kind?: string; savedAt: string };
/** `offers`: deals and coupons you saved; `used`: what you used and saved (shared/localDeals.ts, Dec 13, 2026). */
export type LocalData = { trips: Trip[]; saved: SavedPlace[]; where?: { lat: number; lon: number; label: string }; offers: SavedOffer[]; used: UsedOffer[] };

const DAY = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const okId = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v);
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined; };
/** The days a trip covers, first to last (at most 14). */
export function tripDays(t: Pick<Trip, "start" | "end">): string[] {
  const out: string[] = [];
  const a = new Date(`${t.start}T12:00:00Z`), b = new Date(`${t.end}T12:00:00Z`);
  if (Number.isNaN(+a) || Number.isNaN(+b) || b < a) return DAY.test(t.start) ? [t.start] : [];
  for (let d = a; d <= b && out.length < 14; d = new Date(+d + 864e5)) out.push(d.toISOString().slice(0, 10));
  return out;
}
/** A day's stops, earliest first. */
export const stopsOn = (t: Trip, day: string) => t.stops.filter((s) => s.day === day).sort((a, b) => a.time.localeCompare(b.time));
export function cleanLocalData(raw: any): LocalData {
  const trips: Trip[] = (Array.isArray(raw?.trips) ? raw.trips : []).slice(0, 50).flatMap((t: any): Trip[] => {
    if (!okId(t?.id) || !DAY.test(t?.start) || !DAY.test(t?.end)) return [];
    const stops: TripStop[] = (Array.isArray(t.stops) ? t.stops : []).slice(0, 200).flatMap((s: any): TripStop[] => {
      if (!okId(s?.id) || !DAY.test(s?.day) || !TIME.test(s?.time) || !clip(s?.name, 100)) return [];
      const lat = num(s.lat, -90, 90), lon = num(s.lon, -180, 180);
      return [{ id: s.id, name: clip(s.name, 100), cat: isLocalCat(s.cat) ? s.cat : "todo", day: s.day, time: s.time,
        ...(isPlaceId(s.placeId) ? { placeId: s.placeId } : {}), ...(lat !== undefined && lon !== undefined ? { lat, lon } : {}), ...(clip(s.note, 300) ? { note: clip(s.note, 300) } : {}) }];
    });
    const budget = num(t.budget, 0, 1_000_000);
    return [{ id: t.id, name: clip(t.name, 80) || "My trip", start: t.start, end: t.end < t.start ? t.start : t.end, stops, ...(budget !== undefined ? { budget } : {}) }];
  });
  const saved: SavedPlace[] = (Array.isArray(raw?.saved) ? raw.saved : []).slice(0, 500).flatMap((s: any): SavedPlace[] => {
    const lat = num(s?.lat, -90, 90), lon = num(s?.lon, -180, 180);
    if (!isPlaceId(s?.placeId) || !clip(s?.name, 100) || lat === undefined || lon === undefined) return [];
    return [{ placeId: s.placeId, name: clip(s.name, 100), cat: isLocalCat(s.cat) ? s.cat : "todo", lat, lon, savedAt: typeof s.savedAt === "string" ? s.savedAt.slice(0, 30) : "", ...(clip(s.kind, 60) ? { kind: clip(s.kind, 60) } : {}) }];
  });
  const wl = num(raw?.where?.lat, -90, 90), wn = num(raw?.where?.lon, -180, 180);
  return { trips, saved, offers: cleanSavedOffers(raw?.offers), used: cleanUsedOffers(raw?.used), ...(wl !== undefined && wn !== undefined ? { where: { lat: wl, lon: wn, label: clip(raw.where.label, 80) || "Here" } } : {}) };
}
export const emptyLocalData = (): LocalData => ({ trips: [], saved: [], offers: [], used: [] });

// ─── Plan a day with Ari ─────────────────────────────────────────────────────────────────────────
export type PlanAsk = { lat: number; lon: number; day: string; people: number; kids: boolean; wants: string; start: string; end: string };
export function cleanPlanAsk(v: any): PlanAsk | null {
  const lat = num(v?.lat, -90, 90), lon = num(v?.lon, -180, 180);
  if (lat === undefined || lon === undefined || !DAY.test(String(v?.day))) return null;
  return { lat, lon, day: v.day, people: Math.round(num(v?.people, 1, 20) ?? 2), kids: v?.kids === true, wants: clip(v?.wants, 300),
    start: TIME.test(v?.start) ? v.start : "09:00", end: TIME.test(v?.end) ? v.end : "21:00" };
}
/** What Ari is told: the ask and the real places to choose from (it may pick only these). */
export function planPrompt(ask: PlanAsk, places: Place[]): string {
  const list = places.map((p) => `${p.id} | ${p.name} | ${p.kind} | ${milesText(p.km)}${p.rating?.count ? ` | Arise rating ${p.rating.avg} (${p.rating.count})` : ""}${p.hours ? ` | hours ${p.hours}` : ""}`).join("\n");
  return `Plan ${ask.day} from ${ask.start} to ${ask.end} for ${ask.people} ${ask.people === 1 ? "person" : "people"}${ask.kids ? ", with kids" : ""}.${ask.wants ? ` They want: ${ask.wants}.` : ""}
Pick 3 to 6 stops ONLY from these real places (id | name | kind | distance | rating | hours). Prefer higher Arise ratings, keep travel short, include a meal around noon and one around 6 PM, and respect opening hours when given.
${list}
Answer as JSON: {"summary": "one short sentence", "stops": [{"placeId": "<id from the list>", "time": "HH:MM", "note": "why, in a few words"}]}. Never invent places or prices.`;
}
/** Ari's answer, kept only where it names real places from the list, at real times, in order. */
export function cleanPlan(raw: any, places: Place[]): { summary: string; stops: { place: Place; time: string; note: string }[] } {
  const byId = new Map(places.map((p) => [p.id, p]));
  const used = new Set<string>();
  const stops = (Array.isArray(raw?.stops) ? raw.stops : []).flatMap((s: any) => {
    const p = byId.get(String(s?.placeId)); const time = String(s?.time || "");
    if (!p || used.has(p.id) || !TIME.test(time)) return [];
    used.add(p.id);
    return [{ place: p, time, note: clip(s?.note, 120) }];
  }).sort((a: any, b: any) => a.time.localeCompare(b.time)).slice(0, 8);
  return { summary: clip(raw?.summary, 200), stops };
}

// Arise Local (Dec 12, 2026; the owner picked prototypes 1, 2 and 3 "in one", then "first 2": places from a data
// provider plus our own reviews). A plugin in every hub to find places near you, read and write reviews, and plan trips.
//   - Places come from OpenStreetMap (free, open data, ODbL: shown with its credit) through Arise's server.
//   - Ratings and reviews are Arise's own, written by people on Arise (server/local.ts, table local_reviews).
//   - Trips and saved places are the person's own (useAppData "local"), with stops by day and time.
// Deals and coupons (Dec 13, 2026) are posted by businesses and people (shared/localDeals.ts); nothing is made up.
//
// Jan 1, 2027 (the owner: "Add more stuff right now it only shows 3 places I want everything Google offers and more"):
// "Things to do" near Denver showed 3 museums. Each kind looked for only a few OpenStreetMap tags in a 4 km box, and when
// Overpass was slow the Nominatim backup (three words, e.g. "[museum]") won and was kept. Now every kind takes many
// more tags (any shop for Shopping, any healthcare for Health...), there are Google-style kinds (Groceries, Gas & EV,
// Hotels, Health, Banks, Services, Schools, Worship, Parking, Transit), the search widens from 3 km to 8, 15 and 25 km
// until there are at least 40 places (up to 150 come back), places carry more details (hours, phone, website, price
// hints, wheelchair access, outdoor seating, takeout, delivery, Wi-Fi...), and search understands kinds of places
// ("pizza", "gas", "pharmacy", "park") as well as names.
import { cleanSavedOffers, cleanUsedOffers, type SavedOffer, type UsedOffer } from "./localDeals";

export type LocalCat = "food" | "coffee" | "todo" | "outdoors" | "nightlife" | "family" | "groceries" | "shopping" | "gas"
  | "hotels" | "health" | "banks" | "services" | "schools" | "worship" | "parking" | "transit";
/** The kinds of places, in the order the chips show. `icon` names the picture (LocalApp's CAT_ICON draws it). */
export const LOCAL_CATS: { id: LocalCat; label: string; color: string; icon: string }[] = [
  { id: "food", label: "Food", color: "#c2410c", icon: "utensils" },
  { id: "coffee", label: "Coffee", color: "#92400e", icon: "coffee" },
  { id: "todo", label: "Things to do", color: "#2f7de1", icon: "ticket" },
  { id: "outdoors", label: "Outdoors", color: "#0f6b55", icon: "trees" },
  { id: "nightlife", label: "Nightlife", color: "#7c3aed", icon: "wine" },
  { id: "family", label: "With kids", color: "#db2777", icon: "baby" },
  { id: "groceries", label: "Groceries", color: "#16a34a", icon: "shopping-cart" },
  { id: "shopping", label: "Shopping", color: "#0891b2", icon: "bag" },
  { id: "gas", label: "Gas & EV charging", color: "#334155", icon: "fuel" },
  { id: "hotels", label: "Hotels", color: "#4f46e5", icon: "bed" },
  { id: "health", label: "Health", color: "#dc2626", icon: "heart-pulse" },
  { id: "banks", label: "Banks & ATMs", color: "#a16207", icon: "landmark" },
  { id: "services", label: "Services", color: "#57534e", icon: "wrench" },
  { id: "schools", label: "Schools", color: "#0369a1", icon: "graduation-cap" },
  { id: "worship", label: "Worship", color: "#9d174d", icon: "hand-heart" },
  { id: "parking", label: "Parking", color: "#1e40af", icon: "parking" },
  { id: "transit", label: "Transit", color: "#0d9488", icon: "bus" },
];
export const isLocalCat = (v: unknown): v is LocalCat => typeof v === "string" && LOCAL_CATS.some((c) => c.id === v);
export const catOf = (id: string) => LOCAL_CATS.find((c) => c.id === id) ?? LOCAL_CATS[2];
/** What "All" looks for: the everyday kinds (parking, transit, schools and worship have their own chips). */
export const EVERYDAY_CATS: LocalCat[] = ["food", "coffee", "todo", "outdoors", "nightlife", "family", "groceries", "shopping"];

/** One OpenStreetMap filter: a key and its values ("a|b", or "*" for any value), values left out (`not`), one more tag
 *  it needs (`and`: key and a pattern), and whether a brand or operator counts as its name (gas stations, ATMs, parking). */
export type OsmFilter = { k: string; v: string; not?: string; and?: [string, string]; brand?: true };
const F = (k: string, v: string, more: Partial<OsmFilter> = {}): OsmFilter => ({ k, v, ...more });

const SHOP_FOOD = "bakery|pastry|deli|confectionery|chocolate|ice_cream|coffee|tea";
const SHOP_GROCERY = "supermarket|convenience|greengrocer|butcher|seafood|grocery|health_food|organic|farm|frozen_food|alcohol|wine|beverages|cheese|dairy|spices|food";
const SHOP_HEALTH = "chemist|medical_supply|optician|hearing_aids|herbalist";
const SHOP_SERVICE = "hairdresser|beauty|massage|nails|tattoo|laundry|dry_cleaning|car_repair|tyres|copyshop|travel_agency|funeral_directors|locksmith|tailor|shoe_repair|pet_grooming|storage_rental|printing";

/** The OpenStreetMap tags each kind of place has, one Overpass filter each. */
export const FILTERS: Record<LocalCat, OsmFilter[]> = {
  food: [F("amenity", "restaurant|fast_food|food_court|ice_cream"), F("shop", "bakery|pastry|deli|confectionery|chocolate|ice_cream")],
  coffee: [F("amenity", "cafe"), F("shop", "coffee|tea")],
  todo: [
    F("tourism", "attraction|museum|gallery|zoo|aquarium|theme_park|viewpoint"),
    F("leisure", "bowling_alley|escape_game|miniature_golf|amusement_arcade|ice_rink|water_park|trampoline_park|sports_centre|stadium|golf_course|disc_golf_course|horse_riding|climbing"),
    F("amenity", "theatre|cinema|arts_centre|planetarium|library|community_centre|events_venue|exhibition_centre"),
    F("historic", "monument|castle|fort|ruins|archaeological_site|battlefield|ship|aircraft|locomotive|manor|city_gate"),
  ],
  outdoors: [
    F("leisure", "park|nature_reserve|garden|dog_park|playground|recreation_ground|common|beach_resort|marina|fishing"),
    F("tourism", "viewpoint|camp_site|caravan_site|picnic_site"),
    F("natural", "beach|peak"), F("waterway", "waterfall"), F("highway", "trailhead"), F("boundary", "national_park"),
  ],
  nightlife: [F("amenity", "bar|pub|biergarten|nightclub|music_venue|karaoke_box"), F("craft", "brewery|winery|distillery"), F("leisure", "dance")],
  family: [
    F("leisure", "playground|water_park|miniature_golf|trampoline_park|amusement_arcade|indoor_play|ice_rink"),
    F("tourism", "zoo|aquarium|theme_park"), F("amenity", "library"), F("shop", "toys"),
  ],
  groceries: [F("shop", SHOP_GROCERY), F("amenity", "marketplace")],
  shopping: [F("shop", "*", { not: `${SHOP_FOOD}|${SHOP_GROCERY}|${SHOP_HEALTH}|${SHOP_SERVICE}|gas|vacant|no` }), F("amenity", "marketplace")],
  gas: [F("amenity", "fuel|charging_station", { brand: true }), F("shop", "gas")],
  hotels: [F("tourism", "hotel|motel|hostel|guest_house|apartment|chalet|alpine_hut")],
  health: [F("amenity", "pharmacy|hospital|clinic|doctors|dentist|veterinary"), F("healthcare", "*"), F("shop", SHOP_HEALTH)],
  banks: [F("amenity", "bank|atm|bureau_de_change|money_transfer|payment_centre", { brand: true })],
  services: [
    F("amenity", "post_office|car_wash|car_rental|bicycle_rental|townhall|police|fire_station|courthouse|vehicle_inspection|animal_boarding|animal_shelter|public_bath", { brand: true }),
    F("shop", SHOP_SERVICE), F("leisure", "fitness_centre|sauna|spa"),
    F("office", "lawyer|insurance|estate_agent|accountant|tax_advisor|notary|employment_agency|travel_agent"),
    F("craft", "*", { not: "brewery|winery|distillery" }),
  ],
  schools: [F("amenity", "school|college|university|kindergarten|childcare|language_school|music_school|driving_school|dancing_school|prep_school")],
  worship: [F("amenity", "place_of_worship")],
  parking: [F("amenity", "parking", { brand: true })],
  transit: [
    F("public_transport", "station"), F("railway", "station|halt|tram_stop"), F("amenity", "bus_station|ferry_terminal|taxi"),
    F("aeroway", "aerodrome|terminal"), F("highway", "bus_stop"),
  ],
};
/** Which kind a place is when it fits more than one and nobody asked for a kind (a zoo is a thing to do before it's for kids). */
const PRIMARY: LocalCat[] = ["coffee", "food", "nightlife", "groceries", "gas", "hotels", "health", "banks", "schools", "worship", "parking", "transit", "todo", "family", "outdoors", "shopping", "services"];

const rxCache = new Map<string, RegExp>();
const rx = (src: string, flags = "") => { const key = `${flags}/${src}`; let r = rxCache.get(key); if (!r) { r = new RegExp(src, flags); rxCache.set(key, r); } return r; };
/** Does a place with these tags pass this filter? (The same test Overpass makes.) */
export function matchesFilter(t: Record<string, string>, f: OsmFilter): boolean {
  const v = t[f.k];
  if (!v) return false;
  if (f.v !== "*" && !rx(`^(${f.v})$`).test(v)) return false;
  if (f.not && rx(`^(${f.not})$`).test(v)) return false;
  if (f.and && !rx(f.and[1], "i").test(t[f.and[0]] || "")) return false;
  return true;
}
/** Every kind a place with these tags is, in chip order. */
export const catsOfTags = (t: Record<string, string>): LocalCat[] => LOCAL_CATS.map((c) => c.id).filter((c) => FILTERS[c].some((f) => matchesFilter(t, f)));
/** Which of our kinds an OpenStreetMap place is, from its tags: the first of `prefer` it fits (the kinds asked for), else its main kind. */
export function catFromTags(t: Record<string, string>, prefer: LocalCat[] = []): LocalCat {
  const fits = catsOfTags(t);
  const pick = prefer.find((c) => fits.includes(c)) ?? PRIMARY.find((c) => fits.includes(c));
  if (pick) return pick;
  if (t.shop) return "shopping";
  if (t.healthcare) return "health";
  if (t.amenity || t.office || t.craft) return "services";
  if (t.leisure || t.natural) return "outdoors";
  if (t.public_transport || t.railway || t.aeroway) return "transit";
  return "todo";
}

// ─── Asking Overpass ─────────────────────────────────────────────────────────────────────────────
/** How far a search reaches (km): it starts near and widens until there are enough places. */
export const RADIUS_STEPS = [3, 8, 15, 25];
/** Widen until at least this many places. */
export const ENOUGH_PLACES = 40;
/** Enough places in the first radius to show right away while the search widens in the background (the owner, Jan 1,
 *  2027: Local Places "takes forever to load"): the list comes in a few seconds instead of after every radius. */
export const QUICK_PLACES = 12;
/** Whether a radius's list is good enough to show now: enough places, or any once `waitedMs` is past `patienceMs`. */
export const quickEnough = (count: number, waitedMs: number, patienceMs = 6000) => count >= QUICK_PLACES || (count > 0 && waitedMs >= patienceMs);
/** The key a device keeps a list under: the spot rounded to about 100 m, and the kind. */
export const nearKey = (lat: number, lon: number, cat: string) => `${lat.toFixed(3)},${lon.toFixed(3)}:${cat}`;
/** At most this many places come back for one search. */
export const MAX_PLACES = 150;

/** A box reaching `km` from a point each way: south, west, north, east. */
export function boxAround(lat: number, lon: number, km: number): [number, number, number, number] {
  const dLat = km / 110.574, dLon = km / (111.32 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  const f = (n: number) => Math.round(n * 1e5) / 1e5;
  return [f(Math.max(-90, lat - dLat)), f(Math.max(-180, lon - dLon)), f(Math.min(90, lat + dLat)), f(Math.min(180, lon + dLon))];
}
/** A value as an Overpass string (inside "..."). */
const qlString = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
/** One filter as Overpass tag tests: `["amenity"~"^(bar|pub)$"]["name"]`. */
export function filterClause(f: OsmFilter): string {
  const key = f.v === "*" ? `["${f.k}"]` : f.v.includes("|") ? `["${f.k}"~"^(${f.v})$"]` : `["${f.k}"="${f.v}"]`;
  const not = f.not ? `["${f.k}"!~"^(${f.not})$"]` : "";
  const and = f.and ? `["${f.and[0]}"~"${qlString(f.and[1])}",i]` : "";
  return `${key}${not}${and}${f.brand ? `[~"^(name|brand|operator)$"~"."]` : `["name"]`}`;
}
/** The boxes one search asks for, smallest first, each with its share: the closest places come first, so a busy kind
 *  or a big box can't crowd them out (Overpass hands back the first places it has, not the nearest). */
function rings(km: number, each: number): [number, number][] {
  const out: [number, number][] = [];
  if (km > 1.2) out.push([1.2, Math.ceil(each / 2)]);
  if (km > 5) out.push([Math.round((km / 2.5) * 10) / 10, Math.ceil(each * 0.75)]);
  out.push([km, each]);
  return out;
}
/** Places of these kinds within about `km` of a point, with names, as one Overpass query (Dec 13, 2026: the old
 *  circle search timed out on every server; a box is much quicker). Each kind gets its own share. */
export function nearbyQuery(cats: LocalCat[], lat: number, lon: number, km: number, limit = MAX_PLACES): string {
  const k = Math.min(25, Math.max(0.5, km)), kinds = Array.from(new Set(cats)).filter((c) => FILTERS[c]);
  const each = Math.min(250, Math.max(30, Math.ceil((Math.min(300, Math.max(10, limit)) * 1.5) / Math.max(1, kinds.length))));
  const blocks = kinds.map((c) => rings(k, each).map(([r, n]) => {
    const box = boxAround(lat, lon, r).join(",");
    return `(${FILTERS[c].map((f) => `nwr${filterClause(f)}(${box});`).join("")});out center tags ${n};`;
  }).join(""));
  return `[out:json][timeout:15][maxsize:134217728];${blocks.join("")}`;
}
/** The search steps from `start` km: [3, 8, 15, 25], or from wherever the person asked to start. */
export function radiusSteps(start = RADIUS_STEPS[0]): number[] {
  const s = Math.min(25, Math.max(0.5, Number(start) || RADIUS_STEPS[0]));
  return [s, ...RADIUS_STEPS.filter((k) => k > s)];
}
/** Asks for places wider and wider (`ask(km)`) until there are `enough`, the steps run out, or the time is up.
 *  Only the first step failing is an error; a later one failing keeps what's found. Nearest first, at most `max`. */
export async function widenSearch(ask: (km: number) => Promise<Place[]>, opts: { start?: number; enough?: number; max?: number; budgetMs?: number; now?: () => number;
  /** Told after each radius, with every place found so far (Local Places answers early with the first usable list). */ onStep?: (r: { places: Place[]; km: number }) => void } = {}): Promise<{ places: Place[]; km: number; steps: number }> {
  const now = opts.now ?? Date.now, t0 = now(), enough = opts.enough ?? ENOUGH_PLACES;
  let found: Place[] = [], km = radiusSteps(opts.start)[0], steps = 0;
  for (const step of radiusSteps(opts.start)) {
    if (steps && now() - t0 > (opts.budgetMs ?? 20_000)) break;
    let list: Place[];
    try { list = await ask(step); } catch (e) { if (!steps) throw e; break; }
    steps++; km = step;
    found = dedupePlaces([...found, ...list]);
    try { opts.onStep?.({ places: found.slice(0, opts.max ?? MAX_PLACES), km }); } catch { /* a listener's slip never stops the search */ }
    if (found.length >= enough) break;
  }
  return { places: found.sort((a, b) => (a.km ?? 0) - (b.km ?? 0)).slice(0, opts.max ?? MAX_PLACES), km, steps };
}

/** Words Nominatim knows for each kind ("[restaurant]"), most useful first: the backup when Overpass is busy. */
const KIND_WORDS: Record<LocalCat, string[]> = {
  food: ["restaurant", "fast food", "bakery", "ice cream"], coffee: ["cafe"],
  todo: ["museum", "attraction", "cinema", "theatre", "gallery", "bowling alley"],
  outdoors: ["park", "nature reserve", "viewpoint", "playground", "camp site"], nightlife: ["bar", "pub", "nightclub", "brewery"],
  family: ["playground", "library", "zoo"], groceries: ["supermarket", "convenience store"], shopping: ["mall", "department store", "clothes shop", "marketplace"],
  gas: ["fuel", "charging station"], hotels: ["hotel", "motel", "hostel"], health: ["pharmacy", "hospital", "clinic", "doctors", "dentist"],
  banks: ["bank", "atm"], services: ["post office", "hairdresser", "car wash", "fitness centre"], schools: ["school", "college", "university"],
  worship: ["place of worship"], parking: ["parking"], transit: ["bus station", "railway station", "bus stop"],
};
/** Up to `max` of those words for some kinds, taking turns so every kind gets its first word. */
export function kindWords(cats: LocalCat[], max = 5): string[] {
  const out: string[] = [], kinds = Array.from(new Set(cats)).filter((c) => KIND_WORDS[c]);
  for (let i = 0; i < 6; i++) for (const c of kinds) { const w = KIND_WORDS[c][i]; if (w && out.length < max && !out.includes(w)) out.push(w); }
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
  /** A price hint from the map ("$" to "$$$$"); only when the map says so, or for quick bites. */
  price?: string;
  wheelchair?: "yes" | "limited" | "no";
  /** What the map says it has, in words: "Outdoor seating", "Takeout", "Delivery", "Free Wi-Fi"... */
  features?: string[];
  /** A line about it, when the map has one. */
  about?: string;
  /** Arise's own rating, from people on Arise: average and how many. */
  rating?: { avg: number; count: number };
  /** Kilometres from where the search was centred. */
  km?: number;
};

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const word = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
/** Kinds whose brand or operator is their name when the map has no name ("Shell", "Chase ATM", "Denver Parking"). */
const BRAND_NAMED = /^(fuel|charging_station|atm|bank|bureau_de_change|money_transfer|payment_centre|parking|post_office|car_wash|car_rental|bicycle_rental)$/;
/** A place's name: its own, or for gas stations, ATMs, parking and the like, its brand or operator. */
export function nameOfTags(t: Record<string, string>): string {
  const n = clip(t.name, 100);
  if (n) return n;
  if (!BRAND_NAMED.test(t.amenity || "")) return "";
  const b = clip(t.brand || t.operator, 80);
  return b ? (t.amenity === "atm" && !/\batm\b/i.test(b) ? `${b} ATM` : t.amenity === "charging_station" && !/charg/i.test(b) ? `${b} charging` : t.amenity === "parking" && !/park/i.test(b) ? `${b} parking` : b) : "";
}

/** Short words for each kind of place ("Gas station", "Hair salon"); anything else is its tag in words. */
const LABELS: Record<string, string> = {
  "amenity=fast_food": "Quick bite", "amenity=food_court": "Food court", "amenity=ice_cream": "Ice cream", "amenity=cafe": "Cafe",
  "amenity=bar": "Bar", "amenity=pub": "Pub", "amenity=biergarten": "Beer garden", "amenity=nightclub": "Nightclub", "amenity=music_venue": "Music venue", "amenity=karaoke_box": "Karaoke",
  "amenity=theatre": "Theater", "amenity=cinema": "Movie theater", "amenity=arts_centre": "Arts center", "amenity=planetarium": "Planetarium", "amenity=library": "Library",
  "amenity=community_centre": "Community center", "amenity=events_venue": "Event venue", "amenity=exhibition_centre": "Exhibition center", "amenity=marketplace": "Market",
  "amenity=fuel": "Gas station", "amenity=charging_station": "EV charging", "amenity=pharmacy": "Pharmacy", "amenity=hospital": "Hospital", "amenity=clinic": "Clinic",
  "amenity=doctors": "Doctor", "amenity=dentist": "Dentist", "amenity=veterinary": "Vet", "amenity=bank": "Bank", "amenity=atm": "ATM", "amenity=bureau_de_change": "Currency exchange",
  "amenity=money_transfer": "Money transfer", "amenity=payment_centre": "Payment center", "amenity=post_office": "Post office", "amenity=car_wash": "Car wash", "amenity=car_rental": "Car rental",
  "amenity=bicycle_rental": "Bike rental", "amenity=townhall": "City hall", "amenity=police": "Police", "amenity=fire_station": "Fire station", "amenity=courthouse": "Courthouse",
  "amenity=vehicle_inspection": "Vehicle inspection", "amenity=animal_boarding": "Pet boarding", "amenity=animal_shelter": "Animal shelter", "amenity=public_bath": "Bathhouse",
  "amenity=school": "School", "amenity=college": "College", "amenity=university": "University", "amenity=kindergarten": "Preschool", "amenity=childcare": "Childcare",
  "amenity=language_school": "Language school", "amenity=music_school": "Music school", "amenity=driving_school": "Driving school", "amenity=dancing_school": "Dance school", "amenity=prep_school": "Tutoring",
  "amenity=place_of_worship": "Place of worship", "amenity=parking": "Parking", "amenity=bus_station": "Bus station", "amenity=ferry_terminal": "Ferry terminal", "amenity=taxi": "Taxi stand",
  "tourism=attraction": "Attraction", "tourism=museum": "Museum", "tourism=gallery": "Art gallery", "tourism=zoo": "Zoo", "tourism=aquarium": "Aquarium", "tourism=theme_park": "Theme park",
  "tourism=viewpoint": "Viewpoint", "tourism=camp_site": "Campground", "tourism=caravan_site": "RV park", "tourism=picnic_site": "Picnic area", "tourism=hotel": "Hotel", "tourism=motel": "Motel",
  "tourism=hostel": "Hostel", "tourism=guest_house": "Guest house", "tourism=apartment": "Vacation rental", "tourism=chalet": "Cabin", "tourism=alpine_hut": "Mountain hut",
  "leisure=park": "Park", "leisure=playground": "Playground", "leisure=dog_park": "Dog park", "leisure=garden": "Garden", "leisure=nature_reserve": "Nature reserve", "leisure=recreation_ground": "Recreation area",
  "leisure=common": "Park", "leisure=beach_resort": "Beach", "leisure=marina": "Marina", "leisure=fishing": "Fishing spot", "leisure=bowling_alley": "Bowling", "leisure=escape_game": "Escape room",
  "leisure=miniature_golf": "Mini golf", "leisure=amusement_arcade": "Arcade", "leisure=ice_rink": "Ice rink", "leisure=water_park": "Water park", "leisure=trampoline_park": "Trampoline park",
  "leisure=sports_centre": "Sports center", "leisure=stadium": "Stadium", "leisure=golf_course": "Golf course", "leisure=disc_golf_course": "Disc golf", "leisure=horse_riding": "Horse riding",
  "leisure=climbing": "Climbing", "leisure=indoor_play": "Indoor play", "leisure=fitness_centre": "Gym", "leisure=sauna": "Sauna", "leisure=spa": "Spa", "leisure=dance": "Dance hall",
  "natural=beach": "Beach", "natural=peak": "Peak", "waterway=waterfall": "Waterfall", "highway=trailhead": "Trailhead", "boundary=national_park": "National park",
  "historic=monument": "Monument", "historic=castle": "Castle", "historic=fort": "Fort", "historic=ruins": "Ruins", "historic=archaeological_site": "Historic site", "historic=battlefield": "Battlefield",
  "historic=ship": "Historic ship", "historic=aircraft": "Historic aircraft", "historic=locomotive": "Historic train", "historic=manor": "Historic house", "historic=city_gate": "City gate",
  "shop=supermarket": "Grocery store", "shop=convenience": "Convenience store", "shop=greengrocer": "Produce market", "shop=butcher": "Butcher", "shop=seafood": "Seafood market",
  "shop=alcohol": "Liquor store", "shop=wine": "Wine shop", "shop=beverages": "Drinks store", "shop=health_food": "Health food store", "shop=farm": "Farm shop", "shop=bakery": "Bakery",
  "shop=pastry": "Pastry shop", "shop=deli": "Deli", "shop=confectionery": "Candy store", "shop=chocolate": "Chocolate shop", "shop=ice_cream": "Ice cream", "shop=coffee": "Coffee shop", "shop=tea": "Tea shop",
  "shop=mall": "Shopping mall", "shop=department_store": "Department store", "shop=clothes": "Clothing store", "shop=boutique": "Boutique", "shop=shoes": "Shoe store", "shop=electronics": "Electronics store",
  "shop=computer": "Computer store", "shop=mobile_phone": "Phone store", "shop=hardware": "Hardware store", "shop=doityourself": "Home improvement store", "shop=books": "Bookstore", "shop=toys": "Toy store",
  "shop=gift": "Gift shop", "shop=sports": "Sporting goods", "shop=outdoor": "Outdoor gear", "shop=furniture": "Furniture store", "shop=jewelry": "Jewelry store", "shop=pet": "Pet store", "shop=florist": "Florist",
  "shop=garden_centre": "Garden center", "shop=variety_store": "Dollar store", "shop=second_hand": "Thrift store", "shop=charity": "Thrift store", "shop=car": "Car dealer", "shop=bicycle": "Bike shop",
  "shop=cosmetics": "Beauty supply", "shop=video_games": "Video game store", "shop=music": "Music store", "shop=art": "Art store", "shop=craft": "Craft store", "shop=stationery": "Office supplies",
  "shop=chemist": "Drugstore", "shop=optician": "Optician", "shop=medical_supply": "Medical supply", "shop=hearing_aids": "Hearing aids", "shop=hairdresser": "Hair salon", "shop=beauty": "Beauty salon",
  "shop=nails": "Nail salon", "shop=massage": "Massage", "shop=tattoo": "Tattoo", "shop=laundry": "Laundromat", "shop=dry_cleaning": "Dry cleaner", "shop=car_repair": "Auto repair", "shop=tyres": "Tire shop",
  "shop=copyshop": "Print shop", "shop=printing": "Print shop", "shop=travel_agency": "Travel agency", "shop=funeral_directors": "Funeral home", "shop=locksmith": "Locksmith", "shop=tailor": "Tailor",
  "shop=shoe_repair": "Shoe repair", "shop=pet_grooming": "Pet grooming", "shop=storage_rental": "Storage", "shop=gas": "Propane",
  "craft=brewery": "Brewery", "craft=winery": "Winery", "craft=distillery": "Distillery",
  "office=lawyer": "Lawyer", "office=insurance": "Insurance", "office=estate_agent": "Real estate", "office=accountant": "Accountant", "office=tax_advisor": "Tax preparer", "office=notary": "Notary",
  "office=employment_agency": "Staffing agency", "office=travel_agent": "Travel agency",
  "healthcare=doctor": "Doctor", "healthcare=dentist": "Dentist", "healthcare=clinic": "Clinic", "healthcare=hospital": "Hospital", "healthcare=pharmacy": "Pharmacy", "healthcare=centre": "Health center",
  "healthcare=physiotherapist": "Physical therapy", "healthcare=laboratory": "Lab", "healthcare=psychotherapist": "Therapist", "healthcare=optometrist": "Eye doctor", "healthcare=alternative": "Wellness",
  "public_transport=station": "Station", "railway=station": "Train station", "railway=halt": "Train stop", "railway=tram_stop": "Light rail stop", "highway=bus_stop": "Bus stop",
  "aeroway=aerodrome": "Airport", "aeroway=terminal": "Airport terminal",
};
const KIND_KEYS = ["amenity", "shop", "tourism", "leisure", "healthcare", "craft", "office", "historic", "natural", "waterway", "highway", "railway", "public_transport", "aeroway", "boundary"];
const FAITH: Record<string, string> = { christian: "Church", muslim: "Mosque", jewish: "Synagogue", buddhist: "Temple", hindu: "Temple", sikh: "Gurdwara", jain: "Temple", shinto: "Shrine" };
/** What kind of place it is, in words ("Mexican restaurant", "Museum", "Gas station", "3-star hotel"). */
export function kindFromTags(t: Record<string, string>): string {
  const cuisine = clip(t.cuisine, 40).split(/[;,]/)[0].trim();
  if ((t.amenity === "restaurant" || t.amenity === "fast_food") && cuisine) return `${word(cuisine)} ${t.amenity === "fast_food" ? "quick bite" : "restaurant"}`;
  if (t.amenity === "place_of_worship") return FAITH[t.religion] || "Place of worship";
  if ((t.amenity === "clinic" || t.healthcare === "clinic") && (t.urgent_care === "yes" || /urgent care/i.test(t.name || ""))) return "Urgent care";
  const stars = /^([1-7])/.exec(t.stars || "");
  if (t.tourism === "hotel" && stars) return `${stars[1]}-star hotel`;
  for (const k of KIND_KEYS) if (t[k] && t[k] !== "yes") { const l = LABELS[`${k}=${t[k]}`]; if (l) return l; }
  const base = KIND_KEYS.map((k) => t[k]).find((v) => v && v !== "yes") || "place";
  return word(base);
}
/** A price hint: the map's own ("$$", or 1 to 4), or "$" for quick bites. */
export function priceFromTags(t: Record<string, string>): string | undefined {
  const raw = clip(t["price:range"] || t.price_range || t.price_level || t["price:level"], 10);
  if (/^\${1,4}$/.test(raw)) return raw;
  if (/^[1-4]$/.test(raw)) return "$".repeat(Number(raw));
  if (/^(fast_food|food_court|ice_cream)$/.test(t.amenity || "")) return "$";
  return undefined;
}
const yes = (v?: string) => v === "yes" || v === "only" || v === "designated";
/** What the map says a place has, in words, at most 10. */
export function featuresFromTags(t: Record<string, string>): string[] {
  const out: string[] = [], add = (ok: unknown, s: string) => { if (ok && !out.includes(s)) out.push(s); };
  add((t.opening_hours || "").trim() === "24/7", "Open 24 hours");
  add(yes(t.outdoor_seating), "Outdoor seating");
  add(t.takeaway === "only", "Takeout only"); add(t.takeaway === "yes", "Takeout");
  add(yes(t.delivery), "Delivery");
  add(yes(t.drive_through), "Drive-through");
  add(/^(yes|required|recommended)$/.test(t.reservation || ""), "Takes reservations");
  const wifi = /^(wlan|yes|wifi|public)$/.test(t.internet_access || "");
  add(wifi && t["internet_access:fee"] === "no", "Free Wi-Fi"); add(wifi && t["internet_access:fee"] !== "no", "Wi-Fi");
  add(yes(t["diet:vegan"]), "Vegan options"); add(yes(t["diet:vegetarian"]), "Vegetarian options"); add(yes(t["diet:gluten_free"]), "Gluten-free options");
  const parking = t.amenity === "parking";
  add(t.fee === "no", parking ? "Free parking" : "Free entry"); add(t.fee === "yes", parking ? "Paid parking" : "Entry fee");
  add(yes(t.emergency) && (t.amenity === "hospital" || t.healthcare === "hospital"), "Emergency room");
  add(t.amenity === "bank" && yes(t.atm), "ATM");
  add(t.amenity === "pharmacy" && yes(t.dispensing), "Fills prescriptions");
  add(yes(t["fuel:diesel"]), "Diesel"); add(yes(t["fuel:e85"]), "E85"); add(yes(t.compressed_air), "Air pump");
  add(yes(t["socket:tesla_supercharger"]) || Number(t["socket:tesla_supercharger"]) > 0, "Tesla Supercharger");
  add(Number(t["socket:type1_combo"]) > 0 || Number(t["socket:type2_combo"]) > 0, "CCS fast charging");
  add(Number(t["socket:chademo"]) > 0, "CHAdeMO"); add(Number(t["socket:type1"]) > 0, "J1772");
  add(yes(t.toilets), "Restrooms");
  add(/^(yes|leashed)$/.test(t.dog || ""), "Dogs allowed");
  add(yes(t.changing_table), "Baby changing");
  add(yes(t.air_conditioning), "Air-conditioned");
  return out.slice(0, 10);
}
/** Great-circle distance in km. */
export function kmBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** An Overpass element as a Place, or null when it has no name or position. `prefer`: the kinds asked for. */
export function placeFromOsm(el: any, from?: { lat: number; lon: number }, prefer: LocalCat[] = []): Place | null {
  const t: Record<string, string> = el?.tags && typeof el.tags === "object" ? el.tags : {};
  const name = nameOfTags(t);
  const lat = Number(el?.lat ?? el?.center?.lat), lon = Number(el?.lon ?? el?.center?.lon);
  const type = el?.type === "node" ? "n" : el?.type === "way" ? "w" : el?.type === "relation" ? "r" : "";
  if (!name || !type || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isSafeInteger(Number(el?.id))) return null;
  const street = [clip(t["addr:housenumber"], 12), clip(t["addr:street"], 60)].filter(Boolean).join(" ") || clip(t["addr:full"], 100);
  const region = [clip(t["addr:state"], 30), clip(t["addr:postcode"], 12)].filter(Boolean).join(" ");
  const address = [street, clip(t["addr:city"], 40), street ? region : ""].filter(Boolean).join(", ");
  const site = clip(t.website || t["contact:website"] || t.url, 200);
  const phone = clip(t.phone || t["contact:phone"] || t["contact:mobile"], 30).split(";")[0].trim();
  const price = priceFromTags(t), features = featuresFromTags(t);
  const wheel = t.wheelchair === "yes" || t.wheelchair === "designated" ? "yes" : t.wheelchair === "limited" ? "limited" : t.wheelchair === "no" ? "no" : undefined;
  const about = clip(t.description, 200);
  const p: Place = {
    id: `osm:${type}${el.id}`, name, cat: catFromTags(t, prefer), kind: kindFromTags(t), lat, lon,
    ...(address ? { address } : {}),
    ...(t.cuisine ? { cuisine: clip(t.cuisine, 60).split(/[;,]/).map((c) => word(c.trim())).filter(Boolean).join(", ") } : {}),
    ...(/^https?:\/\//i.test(site) ? { website: site } : {}),
    ...(phone ? { phone } : {}),
    ...(clip(t.opening_hours, 120) ? { hours: clip(t.opening_hours, 120) } : {}),
    ...(price ? { price } : {}), ...(wheel ? { wheelchair: wheel } : {}), ...(features.length ? { features } : {}), ...(about ? { about } : {}),
  };
  if (from) p.km = Math.round(kmBetween(from, p) * 10) / 10;
  return p;
}
/** One each: the same id, or the same name at the same spot (a shop mapped as a point and as a building). */
export function dedupePlaces(list: Place[]): Place[] {
  const seen = new Set<string>(), out: Place[] = [];
  for (const p of list) {
    const key = `${p.name.toLowerCase()}|${p.lat.toFixed(3)}|${p.lon.toFixed(3)}`;
    if (seen.has(p.id) || seen.has(key)) continue;
    seen.add(p.id); seen.add(key); out.push(p);
  }
  return out;
}
/** Places from an Overpass answer: named, one each, nearest first, at most `max`. `prefer`: the kinds asked for;
 *  `keep`: only places whose tags pass (a search's words). */
export function placesFromOsm(answer: any, from: { lat: number; lon: number }, max = 80, opts: { prefer?: LocalCat[]; keep?: (tags: Record<string, string>) => boolean } = {}): Place[] {
  const out: Place[] = [];
  for (const el of Array.isArray(answer?.elements) ? answer.elements : []) {
    if (opts.keep && !opts.keep(el?.tags && typeof el.tags === "object" ? el.tags : {})) continue;
    const p = placeFromOsm(el, from, opts.prefer);
    if (p) out.push(p);
  }
  return dedupePlaces(out).sort((a, b) => (a.km ?? 0) - (b.km ?? 0)).slice(0, max);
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

// ─── Search: names and kinds of places ("pizza", "gas", "pharmacy", "park") ──────────────────────
const CUISINE = (words: string) => [F("amenity", "restaurant|fast_food|food_court|cafe", { and: ["cuisine", words] })];
/** Words people type for kinds of places, and what they mean on the map (no filters: the whole kind). */
const SEARCH_WORDS: [RegExp, LocalCat, OsmFilter[]?, "weak"?][] = [
  [/\b(ev |electric )?charging stations?\b|\bev charg(er|ers|ing)\b|\b(ev|electric)\b|\bcharg(er|ers|ing)\b|\bsuperchargers?\b/, "gas", [F("amenity", "charging_station", { brand: true })]],
  [/\bgas stations?\b|\bgas\b|\bfuel\b|\bpetrol\b|\bdiesel\b/, "gas", [F("amenity", "fuel", { brand: true })]],
  [/\bpizz(a|as|eria|erias)\b/, "food", CUISINE("pizza")],
  [/\bburgers?\b|\bhamburgers?\b/, "food", CUISINE("burger")],
  [/\bsushi\b/, "food", CUISINE("sushi|japanese")],
  [/\bmexican\b|\btacos?\b|\bburritos?\b|\btaqueria\b/, "food", CUISINE("mexican|tex-mex|taco|burrito")],
  [/\bchinese\b|\bdim sum\b/, "food", CUISINE("chinese|dim_sum|cantonese|sichuan")],
  [/\bthai\b/, "food", CUISINE("thai")], [/\bindian\b|\bcurry\b/, "food", CUISINE("indian|curry|nepalese")],
  [/\bitalian\b|\bpasta\b/, "food", CUISINE("italian|pasta")], [/\bjapanese\b/, "food", CUISINE("japanese|sushi|ramen")],
  [/\bkorean\b/, "food", CUISINE("korean")], [/\bvietnamese\b|\bpho\b|\bbanh mi\b/, "food", CUISINE("vietnamese")],
  [/\bramen\b|\bnoodles?\b/, "food", CUISINE("ramen|noodle")], [/\bbbq\b|\bbarbecue\b|\bbarbeque\b/, "food", CUISINE("barbecue|bbq")],
  [/\bsteaks?\b|\bsteakhouses?\b/, "food", CUISINE("steak")], [/\bseafood\b|\bfish\b/, "food", CUISINE("seafood|fish")],
  [/\bsandwich(es)?\b|\bsubs?\b/, "food", CUISINE("sandwich|sub")], [/\bbreakfast\b|\bbrunch\b|\bdiners?\b/, "food", CUISINE("breakfast|brunch|diner")],
  [/\bchicken\b|\bwings\b/, "food", CUISINE("chicken|wings")], [/\bmediterranean\b|\bgreek\b|\bgyros?\b|\bfalafel\b/, "food", CUISINE("mediterranean|greek|kebab|falafel|middle_eastern|lebanese")],
  [/\bvegan\b|\bvegetarian\b/, "food", [F("amenity", "restaurant|fast_food|cafe", { and: ["diet:vegan", "yes|only"] }), F("amenity", "restaurant|fast_food|cafe", { and: ["diet:vegetarian", "yes|only"] }), ...CUISINE("vegan|vegetarian")]],
  [/\bdonuts?\b|\bdoughnuts?\b/, "food", [...CUISINE("donut|doughnut"), F("shop", "bakery|pastry", { and: ["name", "donut|doughnut"] })]],
  [/\bice cream\b|\bgelato\b|\bfroyo\b|\bfrozen yogurt\b/, "food", [F("amenity", "ice_cream"), F("shop", "ice_cream"), ...CUISINE("ice_cream|frozen_yogurt|gelato")]],
  [/\bbaker(y|ies)\b|\bdesserts?\b|\bpastr(y|ies)\b|\bcakes?\b/, "food", [F("shop", "bakery|pastry|confectionery")]],
  [/\bdelis?\b/, "food", [F("shop", "deli"), ...CUISINE("deli")]],
  [/\bboba\b|\bbubble tea\b/, "coffee", [...CUISINE("bubble_tea"), F("shop", "tea")]],
  [/\bfast food\b|\brestaurants?\b|\bfood\b|\beat\b|\bdinner\b|\blunch\b|\bdining\b|\btakeout\b/, "food"],
  [/\bcoffee shops?\b|\bcoffee\b|\bcaf(e|é)s?\b|\bespresso\b|\blatte\b|\btea\b/, "coffee"],
  [/\bbars?\b|\bpubs?\b|\bbrewer(y|ies)\b|\bbeer\b|\bcocktails?\b|\bnightclubs?\b|\bclubs?\b|\bnightlife\b|\btaprooms?\b|\bkaraoke\b|\bwinery\b|\blive music\b/, "nightlife"],
  [/\bpharmac(y|ies)\b|\bdrug ?stores?\b|\bchemists?\b|\bprescriptions?\b/, "health", [F("amenity", "pharmacy"), F("shop", "chemist"), F("healthcare", "pharmacy")]],
  [/\banimal hospitals?\b|\bvets?\b|\bveterinar(y|ian|ians)\b/, "health", [F("amenity", "veterinary")]],
  [/\bhospitals?\b|\bemergency\b|\ber\b/, "health", [F("amenity", "hospital"), F("healthcare", "hospital")]],
  [/\burgent care\b|\bwalk[- ]in\b|\bclinics?\b/, "health", [F("amenity", "clinic|doctors"), F("healthcare", "clinic|centre")]],
  [/\bdoctors?\b|\bphysicians?\b|\bpediatricians?\b/, "health", [F("amenity", "doctors|clinic"), F("healthcare", "doctor|clinic")]],
  [/\bdentists?\b|\bdental\b|\borthodontists?\b/, "health", [F("amenity", "dentist"), F("healthcare", "dentist")]],
  [/\boptician\b|\beye doctor\b|\boptometrist\b|\bglasses\b/, "health", [F("shop", "optician"), F("healthcare", "optometrist")]],
  [/\bhealth\b|\bmedical\b/, "health", undefined, "weak"],
  [/\batms?\b|\bcash\b/, "banks", [F("amenity", "atm", { brand: true }), F("amenity", "bank", { brand: true, and: ["atm", "yes"] })]],
  [/\bbanks?\b|\bcredit unions?\b/, "banks", [F("amenity", "bank", { brand: true })]],
  [/\bhotels?\b|\bmotels?\b|\blodging\b|\bhostels?\b|\binns?\b|\bplaces? to stay\b|\bb&b\b|\bbed and breakfast\b|\bresorts?\b/, "hotels"],
  [/\bgrocery stores?\b|\bgrocer(y|ies)\b|\bsupermarkets?\b|\bproduce\b/, "groceries", [F("shop", "supermarket|grocery|greengrocer|health_food|organic|food")]],
  [/\bconvenience\b|\bcorner stores?\b|\bbodegas?\b/, "groceries", [F("shop", "convenience")]],
  [/\bliquor\b|\balcohol\b|\bwine (shop|store)s?\b|\bbeer store\b/, "groceries", [F("shop", "alcohol|wine|beverages")]],
  [/\bfarmers markets?\b|\bmarkets?\b/, "groceries", [F("amenity", "marketplace"), F("shop", "supermarket|greengrocer|farm")]],
  [/\bmalls?\b|\bshopping cent(er|re)s?\b/, "shopping", [F("shop", "mall")]],
  [/\bdepartment stores?\b/, "shopping", [F("shop", "department_store")]],
  [/\bcloth(es|ing)\b|\bapparel\b|\bboutiques?\b|\bfashion\b/, "shopping", [F("shop", "clothes|boutique|fashion")]],
  [/\bshoes?\b|\bsneakers?\b/, "shopping", [F("shop", "shoes")]],
  [/\belectronics?\b|\bcomputers?\b|\bphones?\b|\bcell phones?\b/, "shopping", [F("shop", "electronics|computer|mobile_phone")]],
  [/\bhardware\b|\bhome improvement\b|\btools?\b|\blumber\b/, "shopping", [F("shop", "hardware|doityourself|trade")]],
  [/\bbook ?stores?\b|\bbookshops?\b|\bbooks?\b/, "shopping", [F("shop", "books")]],
  [/\btoy stores?\b|\btoys?\b/, "shopping", [F("shop", "toys")]],
  [/\bpet stores?\b|\bpet supplies\b|\bpets?\b/, "shopping", [F("shop", "pet")]],
  [/\bflorists?\b|\bflowers?\b/, "shopping", [F("shop", "florist")]],
  [/\bfurniture\b|\bmattress(es)?\b/, "shopping", [F("shop", "furniture|bed")]],
  [/\bthrift\b|\bsecond[- ]hand\b|\bvintage\b|\bconsignment\b/, "shopping", [F("shop", "second_hand|charity")]],
  [/\bdollar stores?\b|\bvariety stores?\b/, "shopping", [F("shop", "variety_store")]],
  [/\bjewel(ry|lery)\b/, "shopping", [F("shop", "jewelry")]],
  [/\bbikes?\b|\bbicycles?\b|\bcycling\b/, "shopping", [F("shop", "bicycle"), F("amenity", "bicycle_rental", { brand: true })]],
  [/\bshopping\b|\bshops?\b|\bstores?\b/, "shopping", undefined, "weak"],
  [/\bparking\b|\bpark and ride\b|\bcar parks?\b|\bparking garages?\b|\bgarages?\b/, "parking"],
  [/\btheme parks?\b|\bamusement parks?\b|\bwater parks?\b/, "todo", [F("tourism", "theme_park"), F("leisure", "water_park")]],
  [/\btrampoline parks?\b|\btrampolines?\b/, "todo", [F("leisure", "trampoline_park")]],
  [/\brv parks?\b|\bcamp(ing|ground|grounds|site|sites)?\b/, "outdoors", [F("tourism", "camp_site|caravan_site")]],
  [/\bfire stations?\b|\bpolice( stations?)?\b|\bcity hall\b|\btown hall\b/, "services", [F("amenity", "fire_station|police|townhall")]],
  [/\bdog parks?\b/, "outdoors", [F("leisure", "dog_park")]],
  [/\bplaygrounds?\b/, "family", [F("leisure", "playground")]],
  [/\bparks?\b/, "outdoors", [F("leisure", "park|nature_reserve|recreation_ground|common|dog_park"), F("boundary", "national_park")]],
  [/\btrailheads?\b|\btrails?\b|\bhik(e|es|ing)\b/, "outdoors", [F("highway", "trailhead"), F("leisure", "nature_reserve"), F("boundary", "national_park")]],
  [/\bgardens?\b|\bbotanic(al)?\b/, "outdoors", [F("leisure", "garden")]],
  [/\bbeach(es)?\b/, "outdoors", [F("natural", "beach"), F("leisure", "beach_resort")]],
  [/\bpicnics?\b/, "outdoors", [F("tourism", "picnic_site"), F("leisure", "park")]],
  [/\bviewpoints?\b|\bviews?\b|\bscenic\b|\blookouts?\b|\boverlooks?\b/, "outdoors", [F("tourism", "viewpoint")]],
  [/\boutdoors?\b|\bnature\b/, "outdoors"],
  [/\bmuseums?\b/, "todo", [F("tourism", "museum")]], [/\bzoos?\b/, "todo", [F("tourism", "zoo")]], [/\baquariums?\b/, "todo", [F("tourism", "aquarium")]],
  [/\bmovie theat(er|re)s?\b|\bmovies?\b|\bcinemas?\b|\bfilms?\b/, "todo", [F("amenity", "cinema")]],
  [/\btheat(er|re)s?\b|\bplays?\b|\bshows?\b|\bconcerts?\b/, "todo", [F("amenity", "theatre|arts_centre|music_venue|events_venue")]],
  [/\bbowling\b/, "todo", [F("leisure", "bowling_alley")]], [/\barcades?\b/, "todo", [F("leisure", "amusement_arcade")]],
  [/\bescape rooms?\b/, "todo", [F("leisure", "escape_game")]],
  [/\bclimbing\b|\bbouldering\b|\brock gym\b/, "todo", [F("leisure", "sports_centre|climbing", { and: ["sport", "climbing"] }), F("leisure", "climbing")]],
  [/\bmini ?golf\b|\bputt\b/, "todo", [F("leisure", "miniature_golf")]], [/\bgolf\b/, "todo", [F("leisure", "golf_course|miniature_golf|disc_golf_course")]],
  [/\bgaller(y|ies)\b|\bart\b/, "todo", [F("tourism", "gallery"), F("amenity", "arts_centre")]],
  [/\blibrar(y|ies)\b/, "todo", [F("amenity", "library")]],
  [/\bskating\b|\bice rinks?\b/, "todo", [F("leisure", "ice_rink")]],
  [/\bstadiums?\b|\barenas?\b|\bsports?\b/, "todo", [F("leisure", "stadium|sports_centre")]],
  [/\bplanetariums?\b/, "todo", [F("amenity", "planetarium")]],
  [/\bhistor(y|ic|ical)\b|\bmonuments?\b|\blandmarks?\b/, "todo", [F("historic", "*"), F("tourism", "attraction")]],
  [/\bthings to do\b|\battractions?\b|\bfun\b|\bactivit(y|ies)\b/, "todo"],
  [/\bgyms?\b|\bfitness\b|\bworkout\b|\byoga\b|\bcrossfit\b|\bpilates\b/, "services", [F("leisure", "fitness_centre|sports_centre")]],
  [/\bspas?\b|\bmassages?\b|\bsaunas?\b/, "services", [F("leisure", "sauna|spa"), F("shop", "massage|beauty"), F("amenity", "public_bath")]],
  [/\bsalons?\b|\bhair\b|\bhaircuts?\b|\bbarbers?\b|\bbarbershops?\b/, "services", [F("shop", "hairdresser|beauty")]],
  [/\bnails?\b|\bmanicures?\b|\bpedicures?\b/, "services", [F("shop", "nails|beauty")]],
  [/\blaundr(y|omat|omats)\b|\bdry clean(er|ers|ing)\b/, "services", [F("shop", "laundry|dry_cleaning")]],
  [/\bcar wash(es)?\b/, "services", [F("amenity", "car_wash", { brand: true })]],
  [/\bcar repair\b|\bmechanics?\b|\bauto (repair|shop|service)\b|\boil change\b|\btires?\b|\btyres?\b/, "services", [F("shop", "car_repair|tyres")]],
  [/\bpost offices?\b|\busps\b|\bmail\b|\bshipping\b/, "services", [F("amenity", "post_office", { brand: true })]],
  [/\bcar rentals?\b|\brent a car\b/, "services", [F("amenity", "car_rental", { brand: true })]],
  [/\blawyers?\b|\battorneys?\b/, "services", [F("office", "lawyer")]], [/\binsurance\b/, "services", [F("office", "insurance")]],
  [/\breal estate\b|\brealtors?\b/, "services", [F("office", "estate_agent")]],
  [/\bservices?\b/, "services", undefined, "weak"],
  [/\bdaycares?\b|\bpreschools?\b|\bchildcare\b|\bkindergartens?\b/, "schools", [F("amenity", "kindergarten|childcare")]],
  [/\bcolleges?\b|\buniversit(y|ies)\b|\bcampus\b/, "schools", [F("amenity", "college|university")]],
  [/\bschools?\b|\belementary\b|\bhigh schools?\b|\bmiddle schools?\b/, "schools", [F("amenity", "school")]],
  [/\bchurch(es)?\b|\bchapels?\b|\bcathedrals?\b/, "worship", [F("amenity", "place_of_worship", { and: ["religion", "christian"] })]],
  [/\bmosques?\b|\bmasjid\b/, "worship", [F("amenity", "place_of_worship", { and: ["religion", "muslim"] })]],
  [/\bsynagogues?\b/, "worship", [F("amenity", "place_of_worship", { and: ["religion", "jewish"] })]],
  [/\btemples?\b|\bgurdwaras?\b|\bworship\b|\bshrines?\b/, "worship"],
  [/\bbus stations?\b|\bbus stops?\b|\bbus(es)?\b/, "transit", [F("amenity", "bus_station"), F("highway", "bus_stop")]],
  [/\btrain stations?\b|\blight rail\b|\btrains?\b|\bstations?\b|\brail\b|\bsubway\b|\bmetro\b|\btrams?\b/, "transit", [F("railway", "station|halt|tram_stop"), F("public_transport", "station")]],
  [/\bairports?\b/, "transit", [F("aeroway", "aerodrome|terminal")]], [/\btaxis?\b|\bcabs?\b/, "transit", [F("amenity", "taxi")]],
  [/\btransit\b|\btransport(ation)?\b/, "transit"],
  [/\bkids?\b|\bchildren\b|\bfamily\b/, "family"],
];
export type SearchIntent = { cats: LocalCat[]; filters: OsmFilter[]; name: string };
/** What a search means: the kinds of places its words name (and their map filters), and the words as a name. */
export function searchIntent(q: string): SearchIntent {
  const name = String(q || "").toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  const cats: LocalCat[] = [], filters: OsmFilter[] = [], seen = new Set<string>();
  // Longer words first, and each word counts once: "gas station" is gas, not also transit; "shop" or "store" next
  // to another word ("coffee shop", "book store") adds nothing.
  let text = ` ${name} `;
  for (const [re, cat, fs, weak] of [...SEARCH_WORDS.filter((w) => !w[3]), ...SEARCH_WORDS.filter((w) => w[3])]) {
    if (weak && cats.length) break;
    if (!re.test(text)) continue;
    text = text.replace(new RegExp(re.source, "g"), " ");
    if (!cats.includes(cat)) cats.push(cat);
    for (const f of fs ?? FILTERS[cat]) { const k = JSON.stringify(f); if (!seen.has(k)) { seen.add(k); filters.push(f); } }
    if (filters.length >= 16) break;
  }
  return { cats, filters, name };
}
const NAME_KEYS = ["amenity", "shop", "tourism", "leisure", "healthcare", "office", "craft", "historic"];
const STOP = /^(the|and|near|me|in|at|of|for|a|an|to|on|my|best|good|open|now|cheap|place|places|store|shop)$/;
/** The words of a search that can be part of a name (3 letters or more, not "the", "near", "me"...). */
export const nameWords = (q: string) => String(q || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9&]+/).filter((w) => w.length >= 3 && !STOP.test(w)).slice(0, 6);
/** A search's words as an Overpass pattern: every special sign made plain. */
const namePattern = (q: string) => qlString(String(q || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60).replace(/[\\^$.|?*+()[\]{}]/g, "\\$&"));
/** One Overpass query for a search around a point: the kinds it names, and places whose name has its words. */
export function searchQuery(intent: SearchIntent, q: string, lat: number, lon: number, km: number): string {
  const k = Math.min(25, Math.max(0.5, km)), pat = namePattern(q);
  const sets = rings(k, 120).map(([r, n]) => {
    const box = boxAround(lat, lon, r).join(",");
    const kinds = intent.filters.map((f) => `nwr${filterClause(f)}(${box});`);
    const names = pat.length >= 3 ? NAME_KEYS.map((key) => `nwr["name"~"${pat}",i]["${key}"](${box});`) : [];
    return `(${[...kinds, ...names].join("")});out center tags ${n};`;
  });
  return `[out:json][timeout:15][maxsize:134217728];${sets.join("")}`;
}
/** Does a place (its tags) answer a search? It's the kind asked for, or its name has the words. */
export function answersSearch(intent: SearchIntent, tags: Record<string, string>): boolean {
  if (intent.filters.some((f) => matchesFilter(tags, f))) return true;
  const name = `${tags.name || ""} ${tags.brand || ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (intent.name.length >= 2 && name.includes(intent.name.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))) return true;
  const words = nameWords(intent.name);
  return words.length > 0 && words.every((w) => name.includes(w));
}
/** Search results: names that have the words first, then the kinds asked for; nearest first in each. */
export function rankSearch(list: Place[], q: string): Place[] {
  const words = nameWords(q), whole = String(q || "").toLowerCase().trim();
  const named = (p: Place) => { const n = p.name.toLowerCase(); return n.includes(whole) || (words.length > 0 && words.every((w) => n.includes(w))) ? 1 : 0; };
  return dedupePlaces(list).sort((a, b) => (named(b) - named(a)) || ((a.km ?? 0) - (b.km ?? 0)));
}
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

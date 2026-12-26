// Roadside History (Dec 21, 2026): a tour guide for wherever you're driving. The phone follows your location; every
// few miles the server (server/roadTrip.ts, POST /api/road-trip/story) finds where you are (OpenStreetMap), reads what
// Wikipedia has about the places around you and, for news, what's been in the news there, and writes one short story
// to read aloud, using only those sources. Each story names its sources on screen. Nothing is made up: a place with
// little written about it gets its county's or state's story instead.
// Dec 22, 2026 (the owner: "a live gps … showing the user as they drive … like a tour guide like saying - coming up
// you'll notice this"): the screen is a live map that follows the car, with pins for the places around it, and the
// stories look ahead. The phone sends which way it's heading; the server finds what's ahead (Wikipedia's articles
// with a location), works out for each how far it is and on which side (placeNote), and the guide talks about what's
// coming up: "Coming up on your right, in about a mile…".

export type RoadTheme = "history" | "civil_rights" | "entertainment" | "news" | "landmarks";
export const ROAD_THEMES: readonly { id: RoadTheme; name: string; note: string }[] = [
  { id: "history", name: "History", note: "How the place began, who lived here, what happened" },
  { id: "civil_rights", name: "Civil rights and racism history", note: "Slavery, segregation, Native nations, the people who fought back" },
  { id: "entertainment", name: "Famous people and entertainment", note: "Stars, musicians, athletes, movies filmed here" },
  { id: "news", name: "News stories", note: "What's been in the news here lately" },
  { id: "landmarks", name: "Landmarks and nature", note: "Rivers, parks, buildings and odd roadside sights" },
];
export const isRoadTheme = (v: unknown): v is RoadTheme => ROAD_THEMES.some((t) => t.id === v);
/** How far between stories, in miles: the choices, and the default. */
export const STORY_MILES = [3, 5, 10, 20] as const;
export const DEFAULT_MILES = 5;
export type Fix = { lat: number; lon: number };
export const validFix = (f: unknown): f is Fix => !!f && typeof (f as any).lat === "number" && typeof (f as any).lon === "number"
  && Math.abs((f as any).lat) <= 90 && Math.abs((f as any).lon) <= 180 && Number.isFinite((f as any).lat) && Number.isFinite((f as any).lon);

/** Miles between two points (haversine). */
export function milesBetween(a: Fix, b: Fix): number {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** The compass direction from a to b, 0 to 360 (0 is north, 90 east). */
export function bearingTo(a: Fix, b: Fix): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** The point `miles` from a, heading `deg`. */
export function pointAhead(a: Fix, deg: number, miles: number): Fix {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180, d = miles / R, th = rad(deg), la = rad(a.lat), lo = rad(a.lon);
  const lat = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(th));
  const lon = lo + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat));
  return { lat: (lat * 180) / Math.PI, lon: ((((lon * 180) / Math.PI) + 540) % 360) - 180 };
}
export const validHeading = (h: unknown): h is number => typeof h === "number" && Number.isFinite(h) && h >= 0 && h < 360;
/** Where a place is from the car, as the guide says it ("about 1.5 miles ahead, on your right"), and whether it's
 *  still ahead. Without a heading, just how far. */
export function placeNote(car: Fix, heading: number | null, place: Fix): { words: string; ahead: boolean; miles: number } {
  const miles = milesBetween(car, place);
  const far = miles < 0.3 ? "right around you" : `about ${miles < 1 ? "half a mile" : miles < 1.5 ? "a mile" : `${Math.round(miles)} miles`}`;
  if (heading === null) return { words: miles < 0.3 ? "right around you" : `${far} from you`, ahead: true, miles };
  const rel = ((bearingTo(car, place) - heading + 540) % 360) - 180;
  if (miles < 0.3) return { words: "right where you are now", ahead: true, miles };
  if (Math.abs(rel) > 110) return { words: `${far} behind you`, ahead: false, miles };
  const side = rel > 0 ? "right" : "left";
  if (Math.abs(rel) <= 20) return { words: `${far} ahead`, ahead: true, miles };
  if (Math.abs(rel) <= 60) return { words: `${far} ahead, on your ${side}`, ahead: true, miles };
  return { words: `${far} off to your ${side}`, ahead: true, miles };
}
/** Which way the car is going, from two fixes far enough apart (about 100 meters), or null. */
export function headingBetween(a: Fix | null, b: Fix): number | null {
  if (!a || milesBetween(a, b) < 0.06) return null;
  return bearingTo(a, b);
}

/** Whether it's time for the next story: far enough from where the last one was told. */
export const timeForStory = (last: Fix | null, now: Fix, miles: number) => !last || milesBetween(last, now) >= miles;
/** The theme to tell next: the chosen ones in turn, starting after the last one told. */
export function nextTheme(chosen: readonly RoadTheme[], last: RoadTheme | null): RoadTheme {
  const list = chosen.length ? chosen : (["history"] as RoadTheme[]);
  const i = last ? list.indexOf(last) : -1;
  return list[(i + 1) % list.length];
}
/** Where a fix is, kept rough (about a kilometer) so the server can keep what it looked up, and never more exact. */
export const roughFix = (f: Fix): Fix => ({ lat: Math.round(f.lat * 100) / 100, lon: Math.round(f.lon * 100) / 100 });

export type Source = { title: string; url: string; kind: "wikipedia" | "news"; lat?: number; lon?: number };
/** A place to pin on the map (from Wikipedia's articles with a location). */
export type Pin = { title: string; lat: number; lon: number; url: string };
export type Story = { title: string; place: string; theme: RoadTheme; text: string; sources: Source[]; topic: string };
const str = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** A story from the server's AI, checked: spoken words only (no markdown or links), its sources picked from the ones
 *  the server gave it, never made up. Null when it isn't usable. */
export function cleanStory(raw: any, given: readonly Source[], place: string, theme: RoadTheme): Story | null {
  const text = str(raw?.text, 3000).replace(/\*\*|__|`|#+\s*/g, "").replace(/\[(\d+)\]/g, "").replace(/https?:\/\/\S+/g, "").trim();
  if (text.split(" ").length < 25) return null;
  const idx: number[] = Array.isArray(raw?.sources) ? raw.sources.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n) && n >= 1 && n <= given.length) : [];
  const sources = [...new Set(idx)].map((n) => given[n - 1]);
  if (!sources.length) return null;
  return { title: str(raw?.title, 90) || place, place, theme: isRoadTheme(raw?.theme) ? raw.theme : theme, text, sources, topic: str(raw?.topic, 90) || str(raw?.title, 90) };
}
/** The place, said the way a guide would: "Selma, Dallas County, Alabama". */
export function placeWords(a: { town?: string; county?: string; state?: string; country?: string }): string {
  const parts = [a.town, a.county, a.state].map((x) => str(x, 80)).filter(Boolean);
  const out = parts.filter((p, i) => parts.indexOf(p) === i);
  if (!out.length && a.country) out.push(str(a.country, 80));
  return out.join(", ");
}
export type Material = { n: number; title: string; text: string; /** Where it is from the car (placeNote). */ where?: string };
const THEME_HOW: Record<RoadTheme, string> = {
  history: "the place's history: how it began, who lived here first, what happened here and why it matters",
  civil_rights: "civil rights and racism history: slavery, segregation, lynchings, sundown towns, the removal of Native nations, internment, and the people who resisted and changed things. Tell it honestly and plainly: name what happened and who it happened to. Be respectful, not graphic, never sensational, and don't soften it either",
  entertainment: "famous people and entertainment: stars, musicians, writers, athletes born or made here, movies and shows filmed here",
  news: "a recent news story from this area: say roughly when it happened, keep it neutral and factual, no politics or opinions of your own",
  landmarks: "landmarks and nature: rivers, mountains, parks, buildings, bridges, odd roadside sights",
};
/** How the guide talks (the owner, Dec 22, 2026: "like a tour guide like saying - coming up you'll notice this"). */
const GUIDE = `Talk like a tour guide riding along: about what's coming up and what they're passing. "Coming up on your right, in about a mile, is…", "Just ahead…", "You're coming into…", "Off to your left, a few miles away…". A source's position note in brackets says where that place is from the car right now: use it exactly, and never make up a direction or a distance. Places ahead come first; something behind them is "back there" or "you just passed". Never promise they'll see something from the road: "keep an eye out" only for something big, like a river, a bridge, a lake or a mountain. Don't ask them to look away from the road.`;
/** What the server asks the AI for one story (JSON: { title, theme, text, sources: [numbers], topic }). */
export function storyPrompt(o: { place: string; theme: RoadTheme; material: readonly Material[]; told: readonly string[]; long: boolean; more?: string; moving?: boolean }): { system: string; user: string } {
  const words = o.long || o.more ? "220 to 300" : "110 to 170";
  const system = `You are Roadside History, a warm, vivid tour guide talking to people in a car as they drive. Your words are read aloud.
Use ONLY facts found in the SOURCES below. Never add a name, date, number or event that isn't in them. If the sources don't support something, leave it out.
Write ${words} words of natural spoken English: no lists, no headings, no markdown, no links, no source numbers in the text. ${o.moving ? "Start with what's coming up or where they're coming into." : "Start by saying where they are in a few words."}
${GUIDE}
${o.more ? `Go deeper into the topic "${o.more}" you just told them about, with new details from the sources.` : `Tell one story about ${THEME_HOW[o.theme]}. If the sources have nothing for that, tell the most interesting true story they do have, and set "theme" to fit it.`}
Don't repeat any of these, already told on this drive: ${o.told.slice(-30).join("; ") || "nothing yet"}.
Reply with JSON only: {"title":"a short title","theme":"history|civil_rights|entertainment|news|landmarks","text":"the story","sources":[numbers of the sources you used],"topic":"a few words naming what it was about"}`;
  const user = `They're driving through: ${o.place}\n\nSOURCES:\n${o.material.map((m) => `[${m.n}] ${m.title}${m.where ? ` [${m.where}]` : ""}\n${m.text}`).join("\n\n")}`;
  return { system, user };
}

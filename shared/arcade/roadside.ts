// Roadside History (Dec 21, 2026): a tour guide for wherever you're driving. The phone follows your location; every
// few miles the server (server/roadTrip.ts, POST /api/road-trip/story) finds where you are (OpenStreetMap), reads what
// Wikipedia has about the places around you and, for news, what's been in the news there, and writes one short story
// to read aloud, using only those sources. Each story names its sources on screen. Nothing is made up: a place with
// little written about it gets its county's or state's story instead.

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

export type Source = { title: string; url: string; kind: "wikipedia" | "news" };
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
export type Material = { n: number; title: string; text: string };
const THEME_HOW: Record<RoadTheme, string> = {
  history: "the place's history: how it began, who lived here first, what happened here and why it matters",
  civil_rights: "civil rights and racism history: slavery, segregation, lynchings, sundown towns, the removal of Native nations, internment, and the people who resisted and changed things. Tell it honestly and plainly: name what happened and who it happened to. Be respectful, not graphic, never sensational, and don't soften it either",
  entertainment: "famous people and entertainment: stars, musicians, writers, athletes born or made here, movies and shows filmed here",
  news: "a recent news story from this area: say roughly when it happened, keep it neutral and factual, no politics or opinions of your own",
  landmarks: "landmarks and nature: rivers, mountains, parks, buildings, bridges, odd roadside sights",
};
/** What the server asks the AI for one story (JSON: { title, theme, text, sources: [numbers], topic }). */
export function storyPrompt(o: { place: string; theme: RoadTheme; material: readonly Material[]; told: readonly string[]; long: boolean; more?: string }): { system: string; user: string } {
  const words = o.long || o.more ? "220 to 300" : "110 to 170";
  const system = `You are Roadside History, a warm, vivid tour guide talking to people in a car as they drive. Your words are read aloud.
Use ONLY facts found in the SOURCES below. Never add a name, date, number or event that isn't in them. If the sources don't support something, leave it out.
Write ${words} words of natural spoken English: no lists, no headings, no markdown, no links, no source numbers in the text. Start by saying where they are in a few words.
${o.more ? `Go deeper into the topic "${o.more}" you just told them about, with new details from the sources.` : `Tell one story about ${THEME_HOW[o.theme]}. If the sources have nothing for that, tell the most interesting true story they do have, and set "theme" to fit it.`}
Don't repeat any of these, already told on this drive: ${o.told.slice(-30).join("; ") || "nothing yet"}.
Reply with JSON only: {"title":"a short title","theme":"history|civil_rights|entertainment|news|landmarks","text":"the story","sources":[numbers of the sources you used],"topic":"a few words naming what it was about"}`;
  const user = `They're driving through: ${o.place}\n\nSOURCES:\n${o.material.map((m) => `[${m.n}] ${m.title}\n${m.text}`).join("\n\n")}`;
  return { system, user };
}

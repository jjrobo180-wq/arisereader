// The Weather plugin's saved settings, the same in every hub (LifeHub and FamilyHub keep them in family.weather,
// WorkHub in workspace.weather): the town, °F or °C, how the page looks, and other places to switch to.
//   style   "simple" (the Quiet page) or "poster" (big poster type and color, like the Marquee look). Blank until the
//           person picks: then Marquee hubs show Poster and every other look shows Simple (the owner, Dec 30, 2026:
//           "allow the user to choose between simple and fun theme weather easily").
//   places  up to 6 more towns, to switch between with one tap.
//   alert   tomorrow's morning heads-up (rain, snow, real cold or heat), written by the page when it reads the
//           forecast (shared/weatherPlan.ts morningHeadsUp), sent at the morning time by the hub's reminders.
import { cleanWeatherNotify, type WeatherNotify } from "./weatherNotify";

export type WeatherStyle = "simple" | "poster";
export type WeatherHeadsUp = { date: string; title: string; body: string };
//   notify  the Weather notifications chosen on the page (shared/weatherNotify.ts); the server sends them. When on, the
//           older morning heads-up (alert) is not sent as well.
export type WeatherPrefs = { place: string; unit: "F" | "C"; style?: WeatherStyle; places?: string[]; alert?: WeatherHeadsUp; notify?: WeatherNotify };

export const WEATHER_STYLES: readonly { id: WeatherStyle; label: string }[] = [
  { id: "simple", label: "Simple" },
  { id: "poster", label: "Poster" },
];
export const MAX_WEATHER_PLACES = 6;

/** The style to show: the person's pick, or Poster in the Marquee look and Simple everywhere else. */
export const weatherStyleFor = (prefs: Pick<WeatherPrefs, "style"> | undefined, look?: string | null): WeatherStyle =>
  prefs?.style ?? (look === "marquee" ? "poster" : "simple");

const placeOk = (v: unknown) => typeof v === "string" && v.trim().length > 0;

/** Kept from whatever was saved: never more than the fields above, places trimmed, deduped and capped. */
export function cleanWeatherPrefs(raw: unknown): WeatherPrefs {
  const w = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const place = typeof w.place === "string" ? w.place.slice(0, 80) : "";
  const out: WeatherPrefs = { place, unit: w.unit === "C" ? "C" : "F" };
  if (w.style === "simple" || w.style === "poster") out.style = w.style;
  if (Array.isArray(w.places)) {
    const seen = new Set([place.trim().toLowerCase()]);
    const places = w.places.filter(placeOk).map((p) => String(p).trim().replace(/\s+/g, " ").slice(0, 80))
      .filter((p) => { const k = p.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, MAX_WEATHER_PLACES);
    if (places.length) out.places = places;
  }
  const a = w.alert && typeof w.alert === "object" ? (w.alert as Record<string, unknown>) : null;
  if (a && typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && typeof a.title === "string" && a.title.trim())
    out.alert = { date: a.date, title: a.title.slice(0, 80), body: typeof a.body === "string" ? a.body.slice(0, 160) : "" };
  if (w.notify && typeof w.notify === "object") out.notify = cleanWeatherNotify(w.notify);
  return out;
}

/** Switch the main town to one of the saved places; the old main town takes its spot in the list. */
export function switchWeatherPlace(prefs: WeatherPrefs, to: string): WeatherPrefs {
  if (!to || to === prefs.place) return prefs;
  const rest = (prefs.places ?? []).filter((p) => p !== to);
  return cleanWeatherPrefs({ ...prefs, place: to, places: prefs.place ? [prefs.place, ...rest] : rest });
}
/** Add a town to the saved places (not the main one, not twice). */
export const addWeatherPlace = (prefs: WeatherPrefs, place: string): WeatherPrefs => cleanWeatherPrefs({ ...prefs, places: [...(prefs.places ?? []), place] });
export const removeWeatherPlace = (prefs: WeatherPrefs, place: string): WeatherPrefs => cleanWeatherPrefs({ ...prefs, places: (prefs.places ?? []).filter((p) => p !== place) });

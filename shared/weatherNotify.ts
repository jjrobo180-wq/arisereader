// Weather notifications (the owner, Dec 31, 2026: "Add Notifications for weather plugin with the ability to do daily
// notifications, storms, etc etc snow etc"). The server sends them (server/weatherNotify.ts) from the forecast it reads
// itself, so they come even when the app hasn't been opened, in every hub. Each person picks what they get on the
// Weather page (Notifications): the daily forecast at a time they choose, and alerts for official warnings,
// thunderstorms, snow, rain on the way, real cold, heat and strong wind. Plain logic, so it's tested.
import { weatherCode, type Forecast } from "./lifePlugins";
import { bring } from "./weatherPlan";

export type WeatherAlertKind = "severe" | "storms" | "snow" | "rain" | "cold" | "heat" | "wind";
export type WeatherNotify = { on: boolean; daily: boolean; time: string } & Record<WeatherAlertKind, boolean>;
export type WeatherNotifyHub = "life" | "family" | "work";
/** What the server keeps for each person (settings weather_notify_<id>): the choices, the town, the unit, the phone's
 *  time zone and the hub whose Weather page a tap opens. */
export type WeatherNotifySaved = WeatherNotify & { place: string; unit: "F" | "C"; tz: string; hub: WeatherNotifyHub };

export const WEATHER_ALERT_KINDS: readonly { id: WeatherAlertKind; label: string; detail: string }[] = [
  { id: "severe", label: "Official warnings", detail: "Tornado, winter storm, flood and other warnings (US)" },
  { id: "storms", label: "Thunderstorms", detail: "When storms are on the way today" },
  { id: "snow", label: "Snow", detail: "When snow is coming, and about how much" },
  { id: "rain", label: "Rain starting", detail: "A heads-up an hour or so before rain" },
  { id: "cold", label: "Freezing cold", detail: "Bitter cold and wind chill" },
  { id: "heat", label: "Heat", detail: "Very hot days" },
  { id: "wind", label: "Strong wind", detail: "Gusty days" },
];

export const WEATHER_NOTIFY_DEFAULT: WeatherNotify = {
  on: false, daily: true, time: "07:00", severe: true, storms: true, snow: true, rain: false, cold: true, heat: true, wind: true,
};

const hm = (v: unknown) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

export function cleanWeatherNotify(raw: unknown): WeatherNotify {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = WEATHER_NOTIFY_DEFAULT;
  const out = { on: bool(r.on, d.on), daily: bool(r.daily, d.daily), time: hm(r.time) ? String(r.time) : d.time } as WeatherNotify;
  for (const k of WEATHER_ALERT_KINDS) out[k.id] = bool(r[k.id], d[k.id]);
  return out;
}

export function cleanWeatherNotifySaved(raw: unknown): WeatherNotifySaved | null {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!r) return null;
  const place = typeof r.place === "string" ? r.place.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  const tz = typeof r.tz === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(r.tz) ? r.tz : "America/Chicago";
  const hub: WeatherNotifyHub = r.hub === "family" || r.hub === "work" ? r.hub : "life";
  return { ...cleanWeatherNotify(r), place, unit: r.unit === "C" ? "C" : "F", tz, hub };
}

/** The page a tap opens: that hub's Weather. */
export const weatherNotifyUrl = (hub: WeatherNotifyHub) => `/#/${hub === "work" ? "workhub" : hub === "family" ? "familyhub" : "lifehub"}?go=weather`;

const isWet = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
const isSnow = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;
const town = (w: Forecast) => w.place.split(",")[0] || "your town";
/** "5 PM" from "2026-12-31T17:00". */
const hourOf = (time: string) => { const h = Number(time.slice(11, 13)); return h === 0 ? "midnight" : h === 12 ? "noon" : `${h % 12} ${h < 12 ? "AM" : "PM"}`; };

export type WeatherNote = { kind: WeatherAlertKind | "daily"; key: string; title: string; body: string };

/** The alerts the forecast calls for right now, most pressing first (official warnings come separately, nwsNotes). */
export function weatherWatch(w: Forecast): WeatherNote[] {
  const t = w.days[0], f = w.unit === "F", date = t?.date ?? "", hs = (w.hours ?? []).slice(0, 12), out: WeatherNote[] = [];
  if (!t) return out;
  const storm = hs.find((h) => h.code >= 95 && h.rain >= 40);
  if (storm || (t.code >= 95 && t.rain >= 50))
    out.push({ kind: "storms", key: `storms:${date}`, title: `Thunderstorms ${storm ? `around ${hourOf(storm.time)}` : "today"}`, body: `${t.rain}% chance in ${town(w)}. Head inside when you hear thunder.` });
  const snowHour = hs.find((h) => isSnow(h.code) && h.rain >= 50);
  const snowMuch = (t.snow ?? 0) >= (f ? 1 : 2);
  if (snowHour || (isSnow(t.code) && (t.rain >= 60 || snowMuch))) {
    const much = t.snow && t.snow > 0 ? ` About ${t.snow} ${f ? "in" : "cm"} today.` : "";
    out.push({ kind: "snow", key: `snow:${date}`, title: snowHour ? (hs.indexOf(snowHour) === 0 ? "Snowing now" : `Snow starts around ${hourOf(snowHour.time)}`) : "Snow today", body: `${much.trim() || `${t.rain}% chance in ${town(w)}.`} Leave a little early and dress warm.` });
  }
  const rainIdx = hs.slice(0, 3).findIndex((h) => h.rain >= 60 && isWet(h.code) && h.code < 95);
  if (rainIdx >= 0 && !isWet(w.current.code))
    out.push({ kind: "rain", key: `rain:${date}`, title: rainIdx === 0 ? "Rain starting now" : `Rain around ${hourOf(hs[rainIdx].time)}`, body: `${hs[rainIdx].rain}% chance in ${town(w)}. Bring an umbrella.` });
  if (w.current.feels <= (f ? 0 : -18) || t.low <= (f ? 5 : -15))
    out.push({ kind: "cold", key: `cold:${date}`, title: `Freezing cold · ${Math.min(w.current.feels, t.low)}°`, body: "Cover your skin outside: a hat, gloves and a warm coat. Bring pets in." });
  if (t.high >= (f ? 95 : 35))
    out.push({ kind: "heat", key: `heat:${date}`, title: `Hot day · up to ${t.high}°`, body: "Drink water, find shade, and check on anyone who feels the heat." });
  if ((t.windMax ?? 0) >= (f ? 35 : 56))
    out.push({ kind: "wind", key: `wind:${date}`, title: `Strong wind · gusts near ${t.windMax} ${f ? "mph" : "km/h"}`, body: "Bring in anything loose outside, and take care on the road." });
  return out;
}

/** The morning forecast: "Denver: 34° / 18° · Snow" and what to bring, with the day's alerts in a few words. */
export function dailyNote(w: Forecast): WeatherNote | null {
  const t = w.days[0];
  if (!t) return null;
  const sky = weatherCode(t.code).text;
  const wet = t.rain >= 30 ? ` · ${t.rain}% ${isSnow(t.code) ? "snow" : "rain"}` : "";
  const gear = bring(w).kind;
  const tip = gear === "umbrella" ? "Bring an umbrella." : gear === "snow" ? "Boots and a warm coat." : gear === "coat" ? "Wear a warm coat." : gear === "jacket" ? "Bring a jacket." : "";
  const watch = weatherWatch(w).filter((n) => n.kind !== "rain").map((n) => n.title.split(" · ")[0]);
  const body = [`${sky}${wet}.`, watch.length ? `${watch.join(", ")}.` : "", tip].filter(Boolean).join(" ");
  return { kind: "daily", key: `daily:${t.date}`, title: `${town(w)} today: ${t.high}° / ${t.low}°`, body };
}

/** Official US warnings (api.weather.gov alerts for a point): only Severe or Extreme ones, newest first. */
export type NwsNote = WeatherNote & { kind: "severe"; ends?: string };
export function nwsNotes(json: unknown): NwsNote[] {
  const feats = (json as { features?: unknown[] } | null)?.features;
  if (!Array.isArray(feats)) return [];
  const out: NwsNote[] = [];
  for (const f of feats) {
    const p = (f as { properties?: Record<string, unknown> })?.properties;
    if (!p || typeof p.event !== "string" || typeof p.id !== "string") continue;
    if (p.severity !== "Severe" && p.severity !== "Extreme") continue;
    if (p.status && p.status !== "Actual") continue;
    if (p.messageType === "Cancel") continue;
    const head = typeof p.headline === "string" ? p.headline : typeof p.description === "string" ? p.description : "";
    const ends = typeof p.ends === "string" ? p.ends : typeof p.expires === "string" ? p.expires : undefined;
    out.push({ kind: "severe", key: `nws:${p.id}`, title: p.event.slice(0, 80), body: head.replace(/\s+/g, " ").trim().slice(0, 200) || "Open Weather for the details.", ends });
  }
  return out;
}

/** Quiet hours for everyday alerts: only 7 AM to 9 PM on the phone's clock. Official warnings come any time. */
export const ALERT_FROM = 7 * 60, ALERT_UNTIL = 21 * 60;
/** The daily forecast goes in the hour after the chosen time (the server checks every 5 minutes). */
export const DAILY_WINDOW = 60;

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** What to send now, and the keys to mark sent: the daily forecast once in its hour, then each chosen alert once a
 *  day (once ever for an official warning). The alerts the morning forecast names are marked sent with it, so the
 *  same storm or snow doesn't buzz twice; one that turns up later in the day still comes. `sent` is the keys sent. */
export function weatherDue(prefs: WeatherNotify, w: Forecast, minutes: number, sent: ReadonlySet<string>, nws: NwsNote[] = []): { send: WeatherNote[]; mark: string[] } {
  const send: WeatherNote[] = [], mark: string[] = [];
  if (!prefs.on) return { send, mark };
  if (prefs.severe) for (const n of nws) if (!sent.has(n.key)) { send.push(n); mark.push(n.key); }
  const from = toMin(prefs.time);
  const daily = prefs.daily ? dailyNote(w) : null;
  const watch = weatherWatch(w);
  if (daily && minutes >= from && minutes < from + DAILY_WINDOW && !sent.has(daily.key)) {
    send.push(daily); mark.push(daily.key);
    for (const n of watch) if (n.kind !== "rain") mark.push(n.key);
    return { send, mark };
  }
  if (minutes >= ALERT_FROM && minutes < ALERT_UNTIL)
    for (const n of watch) if (prefs[n.kind as WeatherAlertKind] && !sent.has(n.key)) { send.push(n); mark.push(n.key); }
  return { send, mark };
}

// Weather notifications (shared/weatherNotify.ts has the rules). Every five minutes this reads who turned them on
// (settings weather_notify_<id>, saved from the Weather page in any hub), reads each town's forecast (cached, so a
// town is fetched once for everyone in it) and, in the US, the official warnings from the National Weather Service,
// and sends what's due through notifyUser. What went out is kept by day (settings weather_notify_sent_<id>), so
// nothing is sent twice.
//
// GET /api/me/weather-notify   the person's choices (or the defaults)
// PUT /api/me/weather-notify   save them, with the town, °F or °C, the phone's time zone and the hub
import type { Express, RequestHandler } from "express";
import { supabase } from "./supabase";
import { notifyUser } from "./pushNotifications";
import { fetchAll } from "./adminStats";
import { forecastFor, whereIs } from "./lifehubPlugins";
import { localNow } from "../shared/autoNotify";
import {
  WEATHER_NOTIFY_DEFAULT, cleanWeatherNotifySaved, nwsNotes, weatherDue, weatherNotifyUrl,
  type NwsNote, type WeatherNotifySaved,
} from "../shared/weatherNotify";

const KEY = "weather_notify_";
const SENT = "weather_notify_sent_";
const keyFor = (id: number) => `${KEY}${id}`;
type Sent = { day: string; keys: string[]; nws: string[] };

async function read<T>(key: string): Promise<T | null> {
  const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  try { return data?.value ? (JSON.parse(String(data.value)) as T) : null; } catch { return null; }
}
async function save(key: string, value: unknown) {
  const { error } = await supabase.from("settings").upsert({ key, value: JSON.stringify(value) }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

const nwsCache = new Map<string, { at: number; notes: NwsNote[] }>();
/** Official warnings for a point, from api.weather.gov (US only; anywhere else answers nothing). */
async function officialWarnings(place: string): Promise<NwsNote[]> {
  const where = await whereIs(place).catch(() => null);
  if (!where || where.lat < 17 || where.lat > 72 || where.lon > -64 || where.lon < -180) return [];
  const k = `${where.lat.toFixed(2)},${where.lon.toFixed(2)}`;
  const hit = nwsCache.get(k);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.notes;
  try {
    const r = await fetch(`https://api.weather.gov/alerts/active?point=${k}`, {
      headers: { "User-Agent": "Todo Super App (support@arisetodo.com)", Accept: "application/geo+json" }, signal: AbortSignal.timeout(8000),
    });
    const notes = r.ok ? nwsNotes(await r.json()) : [];
    nwsCache.set(k, { at: Date.now(), notes });
    return notes;
  } catch { return hit?.notes ?? []; }
}

export async function weatherNotifyPass(now = Date.now()): Promise<number> {
  const rows = await fetchAll<any>((a, b) => supabase.from("settings").select("key, value").like("key", `${KEY}%`).range(a, b));
  let count = 0;
  for (const row of rows) {
    const id = Number(String(row.key).slice(KEY.length));
    if (!(id > 0)) continue; // weather_notify_sent_… rows share the prefix
    let prefs: WeatherNotifySaved | null = null;
    try { prefs = cleanWeatherNotifySaved(JSON.parse(String(row.value))); } catch { prefs = null; }
    if (!prefs?.on || !prefs.place) continue;
    try {
      const { day, minutes } = localNow(now, prefs.tz);
      const [w, nws] = await Promise.all([forecastFor(prefs.place, prefs.unit), prefs.severe ? officialWarnings(prefs.place) : Promise.resolve([])]);
      const log = (await read<Sent>(`${SENT}${id}`)) ?? { day, keys: [], nws: [] };
      const keys = log.day === day ? log.keys : [];
      const sent = new Set([...keys, ...(log.nws ?? [])]);
      const { send, mark } = weatherDue(prefs, w, minutes, sent, nws);
      if (!mark.length) continue;
      const url = weatherNotifyUrl(prefs.hub);
      for (const n of send) {
        await notifyUser(id, { title: n.title, body: n.body, url, tag: `weather-${n.kind}` }).catch(() => 0);
        count++;
      }
      const nwsKeys = mark.filter((k) => k.startsWith("nws:"));
      await save(`${SENT}${id}`, { day, keys: [...keys, ...mark.filter((k) => !k.startsWith("nws:"))].slice(-40), nws: [...(log.nws ?? []), ...nwsKeys].slice(-40) });
    } catch (e: any) {
      if (e?.status !== 404) console.error("[weather-notify]", id, e?.message);
    }
  }
  return count;
}

let running = false;
export function startWeatherNotify() {
  const t = setInterval(async () => {
    if (running) return;
    running = true;
    try { await weatherNotifyPass(); } catch (e: any) { console.error("[weather-notify] pass failed", e?.message); }
    finally { running = false; }
  }, 5 * 60_000);
  t.unref?.();
}

export function registerWeatherNotifyRoutes(app: Express, auth: RequestHandler) {
  app.get("/api/me/weather-notify", auth, async (req: any, res) => {
    const id = Number(req.user?.id);
    if (!(id > 0)) return res.status(401).json({ message: "Sign in first." });
    const saved = cleanWeatherNotifySaved(await read(keyFor(id)));
    return res.json(saved ?? { ...WEATHER_NOTIFY_DEFAULT, place: "", unit: "F", tz: "", hub: "life" });
  });
  app.put("/api/me/weather-notify", auth, async (req: any, res) => {
    const id = Number(req.user?.id);
    if (!(id > 0)) return res.status(401).json({ message: "Sign in first." });
    const next = cleanWeatherNotifySaved(req.body);
    if (!next) return res.status(400).json({ message: "Those settings weren't readable." });
    if (next.on && !next.place) return res.status(400).json({ message: "Pick your town first." });
    try { await save(keyFor(id), next); return res.json(next); }
    catch { return res.status(503).json({ message: "That couldn't be saved. Try again in a minute." }); }
  });
}

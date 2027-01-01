// Automatic notifications (shared/autoNotify.ts has the rules). Every five minutes this reads who has notifications on
// (push_subscriptions, with each phone's time zone), the days each person opened the app (the admin's activity
// records, settings activity_day_*), their name and sign-up day, and sends what's due through notifyUser. Every send
// is written to a log by day (settings auto_notify_log_<day>), so a person never gets the same kind twice in a day and
// the admin sees what went out.
//
// GET  /api/admin/auto-notify         the admin: settings, the next 14 days kind by kind, and the last 14 days sent
// PUT  /api/admin/auto-notify         the admin: switch everything or one kind on or off, and change the words
// POST /api/admin/auto-notify/test    the admin: send one kind to the admin's own devices
// GET  /api/me/reminders              a person: whether they get reminders and streaks
// PUT  /api/me/reminders              a person: turn them off or on (Notifications › Reminders and streaks)
import type { Express, RequestHandler } from "express";
import { supabase } from "./supabase";
import { notifyUser } from "./pushNotifications";
import { appleTopic, isAppleDevice } from "./applePush";
import { ACTIVITY_KEY_PREFIX, fetchAll, isDemoUsername, parseActivityDay } from "./adminStats";
import {
  CAMPAIGN_IDS, cleanAutoConfig, dueNow, fill, localNow, pick, planDays, plusDays,
  type AutoConfig, type CampaignId, type Person,
} from "../shared/autoNotify";

const CONFIG_KEY = "auto_notify_config";
const LOG_PREFIX = "auto_notify_log_";
const OFF_PREFIX = "auto_notify_off_";
/** Who has had the widgets message (sent once ever; the daily logs are too short-lived to know). */
const TOLD_WIDGETS = "auto_notify_widgets_";
/** The admin's own day (the owner is in Chicago): the log and the plan go by it. */
const ADMIN_TZ = "America/Chicago";
const adminDay = (ms = Date.now()) => localNow(ms, ADMIN_TZ).day;

export type LogEntry = { u: number; n: string; c: CampaignId; t: string; b: string; at: number; d: string; ok: number };

async function readSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  try { return data?.value ? (JSON.parse(String(data.value)) as T) : fallback; } catch { return fallback; }
}
async function saveSetting(key: string, value: unknown) {
  const { error } = await supabase.from("settings").upsert({ key, value: JSON.stringify(value) }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
export const readConfig = async (): Promise<AutoConfig> => cleanAutoConfig(await readSetting(CONFIG_KEY, null));

// ---------- the people ----------
type Loaded = { at: number; people: (Person & { tz: string; url: string })[]; optedOut: number };
let cache: Loaded | null = null;

export async function loadPeople(force = false): Promise<Loaded> {
  if (!force && cache && Date.now() - cache.at < 4 * 60_000) return cache;
  const devices = await fetchAll<any>((a, b) => supabase.from("push_subscriptions").select("user_id, time_zone, endpoint").order("id").range(a, b));
  const tzOf = new Map<number, string>();
  for (const d of devices) { const id = Number(d.user_id); if (id > 0 && (!tzOf.has(id) || (!tzOf.get(id) && d.time_zone))) tzOf.set(id, String(d.time_zone || "")); }
  const iphones = new Set(devices.filter((d) => isAppleDevice(String(d.endpoint || "")) && !appleTopic(String(d.endpoint || ""))).map((d) => Number(d.user_id)));
  const ids = Array.from(tzOf.keys());
  const users: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("users").select("id, username, display_name, role, is_admin, created_at, archived_at").in("id", ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    users.push(...(data || []));
  }
  const offRows = await fetchAll<any>((a, b) => supabase.from("settings").select("key, value").like("key", `${OFF_PREFIX}%`).range(a, b));
  const off = new Set(offRows.filter((r) => String(r.value) === "true").map((r) => Number(String(r.key).slice(OFF_PREFIX.length))));
  const toldRows = await fetchAll<any>((a, b) => supabase.from("settings").select("key").like("key", `${TOLD_WIDGETS}%`).range(a, b));
  const told = new Set(toldRows.map((r) => Number(String(r.key).slice(TOLD_WIDGETS.length))));
  // Arise Reader parents: how many children are on each account (settings parent_student_links).
  const links = await readSetting<Record<string, unknown>>("parent_student_links", {});
  const kidsOf = (id: number) => { const v = links?.[String(id)]; return Array.isArray(v) ? new Set(v.map(Number).filter((n) => n > 0)).size : 0; };
  const first = plusDays(adminDay(), -40);
  const dayRows = await fetchAll<any>((a, b) => supabase.from("settings").select("key, value").like("key", `${ACTIVITY_KEY_PREFIX}%`).gte("key", ACTIVITY_KEY_PREFIX + first).order("key").range(a, b));
  const visits = new Map<number, [number, number][]>();
  for (const row of dayRows) for (const [id, pair] of Object.entries(parseActivityDay(row.value))) {
    const n = Number(id);
    if (tzOf.has(n)) (visits.get(n) ?? visits.set(n, []).get(n)!).push(pair);
  }
  const people: Loaded["people"] = [];
  for (const u of users) {
    const id = Number(u.id);
    if (u.is_admin === true || u.role === "admin" || u.archived_at || isDemoUsername(u.username) || off.has(id)) continue;
    const tz = tzOf.get(id) || "America/Denver";
    const days = new Set<string>(), hours: [string, number][] = [];
    for (const [f, l] of visits.get(id) ?? []) {
      const a = localNow(f, tz), b = localNow(l, tz);
      days.add(a.day); days.add(b.day);
      hours.push([a.day, Math.floor(a.minutes / 60)]);
    }
    const recent = hours.sort((x, y) => y[0].localeCompare(x[0])).slice(0, 14).map((h) => h[1]).sort((x, y) => x - y);
    const signed = u.created_at ? localNow(Date.parse(u.created_at), tz).day : "";
    const earliest = Array.from(days).sort()[0] ?? "";
    people.push({
      userId: id, name: String(u.display_name || ""), days, tz, iphone: iphones.has(id), toldWidgets: told.has(id),
      role: String(u.role || ""), kids: u.role === "parent" ? kidsOf(id) : 0,
      firstDay: [signed, earliest].filter(Boolean).sort()[0] || adminDay(),
      usualHour: recent.length >= 3 ? recent[Math.floor(recent.length / 2)] : null,
      // Arise Reader's students open their Library, and parents their Reader page.
      url: u.role === "teacher" ? "/#/workhub" : u.role === "student" ? "/#/library" : u.role === "parent" ? "/#/reader" : "/#/lifehub",
    });
  }
  cache = { at: Date.now(), people, optedOut: off.size };
  return cache;
}

// ---------- the log ----------
const logCache = new Map<string, LogEntry[]>();
async function readLog(day: string): Promise<LogEntry[]> {
  const hit = logCache.get(day);
  if (hit) return hit;
  const list = await readSetting<LogEntry[]>(LOG_PREFIX + day, []);
  const clean = Array.isArray(list) ? list : [];
  logCache.set(day, clean);
  return clean;
}
async function addLog(e: LogEntry) {
  const day = adminDay(e.at);
  const list = await readLog(day);
  list.push(e);
  if (list.length > 5000) list.splice(0, list.length - 5000);
  await saveSetting(LOG_PREFIX + day, list);
  if (logCache.size > 20) for (const k of Array.from(logCache.keys()).sort().slice(0, logCache.size - 20)) logCache.delete(k);
}

/** One pass: what's due for each person, now, in their own time. Returns how many were sent. */
export async function autoNotifyPass(now = Date.now()): Promise<number> {
  const config = await readConfig();
  if (!config.on) return 0;
  const { people } = await loadPeople();
  // A person's own day can straddle two of the admin's days: read both logs.
  const today = adminDay(now);
  const recent = [...(await readLog(plusDays(today, -1))), ...(await readLog(today)), ...(await readLog(plusDays(today, 1)))];
  let sent = 0;
  for (const p of people) {
    const local = localNow(now, p.tz);
    const done = recent.filter((e) => e.u === p.userId && e.d === local.day).map((e) => e.c);
    const due = dueNow(config, p, local, done);
    if (!due) continue;
    let ok = 0;
    // Marked before it's sent: if marking fails it waits, so nobody ever gets it twice.
    if (due.id === "widgets") { try { await saveSetting(`${TOLD_WIDGETS}${p.userId}`, now); p.toldWidgets = true; } catch { continue; } }
    // The widgets message opens the Widgets page of the Plugin Store, which says how to add them.
    const url = due.id === "widgets" ? `${p.url}?go=store&plugin=${p.url.endsWith("workhub") ? "work" : "life"}-widgets` : p.url;
    try { ok = await notifyUser(p.userId, { title: due.msg.title, body: due.msg.body, url, tag: `auto-${due.id}` }); }
    catch (e: any) { console.error("[auto-notify] send failed", p.userId, e?.message); }
    const entry: LogEntry = { u: p.userId, n: p.name.slice(0, 60), c: due.id, t: due.msg.title, b: due.msg.body, at: now, d: local.day, ok };
    recent.push(entry);
    await addLog(entry).catch((e) => console.error("[auto-notify] log failed", e?.message));
    if (ok) sent++;
  }
  return sent;
}

let running = false;
export function startAutoNotify() {
  const t = setInterval(async () => {
    if (running) return;
    running = true;
    try { await autoNotifyPass(); } catch (e: any) { console.error("[auto-notify] pass failed", e?.message); }
    finally { running = false; }
  }, 5 * 60_000);
  t.unref?.();
}

// ---------- routes ----------
export function registerAutoNotifyRoutes(app: Express, auth: RequestHandler) {
  const admin: RequestHandler = (req: any, res, next) => (req.user?.isAdmin === true ? next() : res.status(403).json({ message: "Only the admin can do this." }));

  app.get("/api/admin/auto-notify", auth, admin, async (_req, res) => {
    try {
      const [config, loaded] = await Promise.all([readConfig(), loadPeople()]);
      const today = adminDay();
      const log = [];
      for (let i = 0; i < 14; i++) {
        const day = plusDays(today, -i);
        const list = await readLog(day);
        const by: Record<string, number> = {};
        for (const e of list) by[e.c] = (by[e.c] ?? 0) + 1;
        log.push({ day, total: list.length, delivered: list.filter((e) => e.ok > 0).length, by, items: list.slice(-300).reverse().map((e) => ({ name: e.n, c: e.c, title: e.t, body: e.b, at: e.at, ok: e.ok })) });
      }
      res.set("Cache-Control", "no-store").json({ config, plan: planDays(config, loaded.people, today, 14), log, reach: loaded.people.length, optedOut: loaded.optedOut, today });
    } catch (e: any) {
      console.error("[auto-notify] admin read failed", e?.message);
      res.status(503).json({ message: "The automatic notifications couldn't be read. Try again in a minute." });
    }
  });

  app.put("/api/admin/auto-notify", auth, admin, async (req, res) => {
    try { const config = cleanAutoConfig(req.body?.config); await saveSetting(CONFIG_KEY, config); res.json({ config }); }
    catch { res.status(503).json({ message: "Couldn't save. Try again in a minute." }); }
  });

  app.post("/api/admin/auto-notify/test", auth, admin, async (req: any, res) => {
    const id = String(req.body?.id || "") as CampaignId;
    if (!CAMPAIGN_IDS.includes(id)) return res.status(400).json({ message: "Pick a kind." });
    const config = await readConfig();
    const step = Number.isInteger(req.body?.step) ? Number(req.body.step) : undefined;
    const m = fill(pick(config, id, adminDay(), step), { name: String(req.user?.displayName || req.user?.display_name || ""), streak: 5, days: id === "weekly" ? 4 : step ?? 3 });
    const delivered = await notifyUser(Number(req.user.id), { title: m.title, body: m.body, url: "/#/lifehub", tag: `auto-test-${id}` }).catch(() => 0);
    res.json({ delivered, title: m.title, body: m.body });
  });

  app.get("/api/me/reminders", auth, async (req: any, res) => {
    const off = await readSetting<boolean>(`${OFF_PREFIX}${Number(req.user.id)}`, false);
    res.set("Cache-Control", "no-store").json({ on: off !== true });
  });
  app.put("/api/me/reminders", auth, async (req: any, res) => {
    const id = Number(req.user?.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ message: "Sign in first." });
    try { await saveSetting(`${OFF_PREFIX}${id}`, req.body?.on === false); cache = null; res.json({ on: req.body?.on !== false }); }
    catch { res.status(503).json({ message: "Couldn't save. Try again in a minute." }); }
  });
}

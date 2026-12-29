// The admin's own messages to people, with no app build and no one else needed (shared/appUpdate.ts):
//
// GET  /api/app-update/todo       the "update the app" pop-up: the App Store's newest version (from Apple) and the
//                                 admin's settings for it. Anyone may ask; the iPhone app asks on start and on return.
// GET  /api/admin/app-messages    the admin: the pop-up's settings, Apple's version, how many devices a notification
//                                 reaches, and the last notifications sent
// PUT  /api/admin/app-update      the admin: switch the pop-up on or off, a line about what's new, a must-update version
// POST /api/admin/notify          the admin: send a notification to every device that turned them on (or to the
//                                 admin's own first, `test: true`)
import type { Express, RequestHandler } from "express";
import { supabase } from "./supabase";
import { broadcast, deviceCounts } from "./pushNotifications";
import { cleanNotifyDraft, cleanUpdateSettings, DEFAULT_UPDATE, isVersion, type UpdateInfo, type UpdateSettings } from "../shared/appUpdate";

const TODO_BUNDLE = "com.arisereader.arisetodo";
const TODO_STORE_URL = "https://apps.apple.com/us/app/arise-to-do-super-app/id6828284417";
const UPDATE_KEY = "todo_update_prompt";
const SENT_KEY = "admin_notifications_sent";
const STORE_TTL = 30 * 60 * 1000;

type Sent = { at: string; title: string; body: string; path: string; to: string; delivered: number; people: number };

async function readSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  try { return data?.value ? (JSON.parse(String(data.value)) as T) : fallback; } catch { return fallback; }
}
const saveSetting = async (key: string, value: unknown) => {
  const { error } = await supabase.from("settings").upsert({ key, value: JSON.stringify(value) }, { onConflict: "key" });
  if (error) throw new Error(error.message);
};

// Apple's own record of the app on the App Store: its version and page. Asked at most every half hour.
let store: { at: number; version: string; url: string } | null = null;
export async function appStoreVersion(fetchImpl: typeof fetch = fetch): Promise<{ version: string; url: string } | null> {
  if (store && Date.now() - store.at < STORE_TTL) return store;
  try {
    const r = await fetchImpl(`https://itunes.apple.com/lookup?bundleId=${TODO_BUNDLE}&country=us&t=${Date.now()}`, { signal: AbortSignal.timeout(8000) });
    const j: any = await r.json();
    const hit = Array.isArray(j?.results) ? j.results[0] : null;
    if (hit && isVersion(hit.version)) { store = { at: Date.now(), version: String(hit.version), url: String(hit.trackViewUrl || TODO_STORE_URL) }; return store; }
  } catch (e: any) { console.warn("[app-update] could not ask the App Store", e?.message); }
  return store; // the last answer, if Apple doesn't answer now
}

export function registerAppMessageRoutes(app: Express, auth: RequestHandler) {
  const admin: RequestHandler = (req: any, res, next) => (req.user?.isAdmin === true ? next() : res.status(403).json({ message: "Only the admin can do this." }));

  app.get("/api/app-update/todo", async (_req, res) => {
    const settings = cleanUpdateSettings(await readSetting<UpdateSettings>(UPDATE_KEY, DEFAULT_UPDATE));
    const s = await appStoreVersion();
    const info: UpdateInfo | null = s ? { ...settings, version: s.version, url: s.url } : null;
    res.set("Cache-Control", "no-store").json({ update: info });
  });

  app.get("/api/admin/app-messages", auth, admin, async (_req, res) => {
    const [update, s, devices, sent] = await Promise.all([readSetting(UPDATE_KEY, DEFAULT_UPDATE), appStoreVersion(), deviceCounts(), readSetting<Sent[]>(SENT_KEY, [])]);
    res.json({ update: cleanUpdateSettings(update), appStore: s ? { version: s.version, url: s.url } : null, devices, sent: Array.isArray(sent) ? sent.slice(0, 20) : [] });
  });

  app.put("/api/admin/app-update", auth, admin, async (req, res) => {
    const raw = req.body || {};
    if (raw.minVersion && !isVersion(raw.minVersion)) return res.status(400).json({ message: "Write the version as numbers and dots, like 1.0.16." });
    const update = cleanUpdateSettings(raw);
    await saveSetting(UPDATE_KEY, update);
    res.json({ update });
  });

  let lastSend = 0;
  app.post("/api/admin/notify", auth, admin, async (req: any, res) => {
    const draft = cleanNotifyDraft(req.body);
    if ("error" in draft) return res.status(400).json({ message: draft.error });
    const test = req.body?.test === true;
    // One send to everyone a minute, so a double tap never sends it twice.
    if (!test && Date.now() - lastSend < 60_000) return res.status(429).json({ message: "You just sent one. Wait a minute before sending another." });
    if (!test) lastSend = Date.now();
    const message = { title: draft.title, body: draft.body, url: draft.path, tag: `arise-news-${Date.now()}` };
    const result = await broadcast(message, test ? "all" : draft.to, test ? Number(req.user.id) : undefined);
    if (!test) {
      const sent = await readSetting<Sent[]>(SENT_KEY, []);
      const entry: Sent = { at: new Date().toISOString(), title: draft.title, body: draft.body, path: draft.path, to: draft.to, delivered: result.delivered, people: result.people };
      await saveSetting(SENT_KEY, [entry, ...(Array.isArray(sent) ? sent : [])].slice(0, 30)).catch(() => {});
    }
    res.json({ ...result, test });
  });
}

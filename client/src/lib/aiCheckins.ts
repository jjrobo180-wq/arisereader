// Arise Intelligence's check-ins on the iPhone (shared/aiCheckins.ts words them): a few friendly notifications a day,
// scheduled on the phone like the hubs' reminders (lib/nativeReminders.ts). Tapping one opens Arise Intelligence with
// its question already asked. Turned off in Arise Intelligence's settings ("Check-ins"); iPhone's notification
// permission is asked the first time Arise Intelligence opens, or when Check-ins is turned on.
import { planCheckins, type CheckinInfo } from "@shared/aiCheckins";
import { hasNativePlugin, isNativeApp, nativeCall, nativeListen } from "@/lib/nativeApp";
import { openAi } from "@/lib/duoLinks";

const PLUGIN = /localnotif/i;
const NAME = "LocalNotifications";
/** Their own id range, apart from the hubs' reminders. */
const BASE_ID = 990_001;
const MOST = 6;
export const CHECKIN_COUNT_KEY = "arise-ai-checkin-count";
const ASKED_KEY = "arise-ai-checkin-asked";
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine */ } };
const call = (method: string, options?: unknown) => nativeCall(PLUGIN, NAME, method, options);

export const checkinsAvailable = () => isNativeApp() && hasNativePlugin(PLUGIN);
async function allowed(): Promise<boolean> { try { const r: any = await call("checkPermissions"); return String(r?.display) === "granted"; } catch { return false; } }

/** Asks iPhone for notifications (once on its own; again when they turn Check-ins on). */
export async function askForCheckins(force = false): Promise<boolean> {
  if (!checkinsAvailable()) return false;
  if (await allowed()) return true;
  if (!force && get(ASKED_KEY)) return false;
  set(ASKED_KEY, "1");
  try { const r: any = await call("requestPermissions"); return String(r?.display) === "granted"; } catch { return false; }
}

let last = "";
/** Puts the next two days of check-ins on the phone (or takes them off when `on` is false). */
export async function scheduleCheckins(info: CheckinInfo, on: boolean): Promise<void> {
  if (!checkinsAvailable()) return;
  const ids = Array.from({ length: MOST }, (_, i) => ({ id: BASE_ID + i }));
  if (!on || !(await allowed())) { if (last !== "off") { await call("cancel", { notifications: ids }).catch(() => {}); set(CHECKIN_COUNT_KEY, "0"); last = "off"; } return; }
  const plan = planCheckins(info, new Date()).slice(0, MOST);
  const notifications = plan.map((c, i) => ({ id: BASE_ID + i, title: c.title, body: c.body, threadIdentifier: "arise-intelligence",
    schedule: { at: new Date(c.at), allowWhileIdle: true }, extra: { checkin: c.kind, opener: c.opener } }));
  const sig = JSON.stringify(notifications);
  if (sig === last) return;
  await call("cancel", { notifications: ids }).catch(() => {});
  if (notifications.length) await call("schedule", { notifications }).catch(() => {});
  set(CHECKIN_COUNT_KEY, String(notifications.length));
  last = sig;
}

let installed = false;
/** Tapping a check-in opens Arise Intelligence, which says its question first. */
export function installCheckinTaps(): void {
  if (installed || !isNativeApp()) return;
  installed = true;
  void nativeListen("LocalNotifications", "localNotificationActionPerformed", (e: any) => {
    const x = e?.notification?.extra;
    if (x?.checkin && typeof x.opener === "string") openAi({ opener: x.opener.slice(0, 400) });
  });
}

// Prevention & Health Screenings on the iPhone (shared/prevention.ts plans and words them): one notification a day at
// the hour picked, a week ahead: what's due on Mondays, a tip from a real study the other days. Scheduled again each
// time the plugin opens or its settings change. The website can't send these.
import { planPreventionNotifications, type PreventionData } from "@shared/prevention";
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";

const PLUGIN = /localnotif/i;
const NAME = "LocalNotifications";
/** Their own id range, apart from the hubs' reminders, the check-ins and Famous Quotes. */
const BASE_ID = 992_001;
const MOST = 7;
/** How many are waiting, so the hubs' reminders leave room (lib/nativeReminders.ts mostFor). */
export const PREVENTION_COUNT_KEY = "arise-prevention-count";
const call = (method: string, options?: unknown) => nativeCall(PLUGIN, NAME, method, options);
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine */ } };

export const preventionNotifyAvailable = () => isNativeApp() && hasNativePlugin(PLUGIN);

/** True once iPhone allows notifications (asks the first time). */
export async function allowPreventionNotify(): Promise<boolean> {
  if (!preventionNotifyAvailable()) return false;
  try {
    const r: any = await call("checkPermissions");
    if (String(r?.display) === "granted") return true;
    const q: any = await call("requestPermissions");
    return String(q?.display) === "granted";
  } catch { return false; }
}

let last = "";
/** Puts the next week on the phone, or takes it off. */
export async function schedulePrevention(d: PreventionData): Promise<void> {
  if (!preventionNotifyAvailable()) return;
  const ids = Array.from({ length: MOST }, (_, i) => ({ id: BASE_ID + i }));
  let granted = false;
  try { const r: any = await call("checkPermissions"); granted = String(r?.display) === "granted"; } catch { granted = false; }
  const plan = granted && (d.notify.tip || d.notify.due) ? planPreventionNotifications(d, new Date(), MOST) : [];
  const notifications = plan.map((p, i) => ({ id: BASE_ID + i, title: p.title, body: p.body, threadIdentifier: "prevention",
    schedule: { at: p.at, allowWhileIdle: true }, extra: { prevention: p.kind } }));
  const sig = JSON.stringify(notifications.map((x) => [x.id, x.title, x.body, x.schedule.at.getTime()]));
  if (sig === last) return;
  await call("cancel", { notifications: ids }).catch(() => {});
  if (notifications.length) await call("schedule", { notifications }).catch(() => {});
  set(PREVENTION_COUNT_KEY, String(notifications.length));
  last = sig;
}

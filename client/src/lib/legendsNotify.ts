// Famous Quotes & Life Lessons' daily quote on the iPhone (shared/legends.ts picks and words it): one notification a day at the
// hour the person picks, a week ahead, scheduled on the phone like Arise Intelligence's check-ins (lib/aiCheckins.ts).
// Scheduled again each time the plugin opens or its settings change, so it keeps going. The website can't send these.
import { planLegendNotifications, type LegendNotify } from "@shared/legends";
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";

const PLUGIN = /localnotif/i;
const NAME = "LocalNotifications";
/** Their own id range, apart from the hubs' reminders and the check-ins. */
const BASE_ID = 991_001;
const MOST = 7;
/** How many are waiting, so the hubs' reminders leave room (lib/nativeReminders.ts mostFor). */
export const LEGENDS_COUNT_KEY = "arise-drake-count";
const call = (method: string, options?: unknown) => nativeCall(PLUGIN, NAME, method, options);
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine */ } };

export const legendsNotifyAvailable = () => isNativeApp() && hasNativePlugin(PLUGIN);

/** True once iPhone allows notifications (asks the first time). */
export async function allowLegendsNotify(): Promise<boolean> {
  if (!legendsNotifyAvailable()) return false;
  try {
    const r: any = await call("checkPermissions");
    if (String(r?.display) === "granted") return true;
    const q: any = await call("requestPermissions");
    return String(q?.display) === "granted";
  } catch { return false; }
}

let last = "";
/** Puts the next week's quotes on the phone, or takes them off. */
export async function scheduleLegends(n: LegendNotify): Promise<void> {
  if (!legendsNotifyAvailable()) return;
  const ids = Array.from({ length: MOST }, (_, i) => ({ id: BASE_ID + i }));
  let granted = false;
  try { const r: any = await call("checkPermissions"); granted = String(r?.display) === "granted"; } catch { granted = false; }
  const plan = granted ? planLegendNotifications(n, new Date(), MOST) : [];
  const notifications = plan.map((p, i) => ({ id: BASE_ID + i, title: p.title, body: p.body, threadIdentifier: "legends",
    schedule: { at: p.at, allowWhileIdle: true }, extra: { drakeQuote: p.quote.id } }));
  const sig = JSON.stringify(notifications.map((x) => [x.id, x.body, x.schedule.at.getTime()]));
  if (sig === last) return;
  await call("cancel", { notifications: ids }).catch(() => {});
  if (notifications.length) await call("schedule", { notifications }).catch(() => {});
  set(LEGENDS_COUNT_KEY, String(notifications.length));
  last = sig;
}


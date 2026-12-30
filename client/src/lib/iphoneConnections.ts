// Whether each iPhone connection is on, wherever it was turned on (Dec 30, 2026: the owner, "I don't think it actually
// updates when I already connected something"). The iPhone setup page (components/AppWalkthrough.tsx IphoneSetup) and
// first-run setup (components/DuoSetup.tsx) both read this, so connecting Apple Health from Prevention, Life Score or
// Health & Fitness, or the calendar from Calendar, shows as On here too.
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import { nativeRemindersOn, type ReminderKind } from "@/lib/nativeReminders";

export type IphoneConnection = "notify" | "health" | "calendar" | "reminders";
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

/** Every place that asks Apple Health for permission leaves one of these (HealthKit never says what was allowed). */
export const HEALTH_KEYS = ["arise-apple-health-asked", "arise-lifescore-health", "arise-lifescore-health-v2", "arise-fit-health-asked-v2"];
export function healthConnected(): boolean {
  if (HEALTH_KEYS.some((k) => get(k) === "1")) return true;
  try { for (let i = 0; i < localStorage.length; i++) if ((localStorage.key(i) || "").startsWith("arise_native_health_key:")) return true; } catch { /* none */ }
  return false;
}

/** What iOS says about Calendar and Reminders ("granted" for each that's allowed). */
async function calendarPermissions(): Promise<{ calendar: boolean; reminders: boolean }> {
  try {
    const r: any = await nativeCall(/calendar/i, "CapacitorCalendar", "checkAllPermissions");
    const all = r?.result ?? r ?? {};
    const yes = (...keys: string[]) => keys.some((k) => String(all?.[k] ?? "") === "granted");
    return { calendar: yes("readCalendar", "calendar", "fullCalendar"), reminders: yes("readReminders", "reminders", "fullReminders") };
  } catch { return { calendar: false, reminders: false }; }
}
async function notifyGranted(): Promise<boolean> {
  try { const r: any = await nativeCall(/localnotif/i, "LocalNotifications", "checkPermissions"); return String(r?.display ?? "") === "granted"; } catch { return false; }
}

/** Right away, from what this phone remembers. */
export function connectionsNow(hub: ReminderKind): Record<IphoneConnection, boolean> {
  return {
    notify: nativeRemindersOn(hub),
    health: healthConnected(),
    calendar: get("arise-iphone-calendar-on") === "1",
    reminders: get("arise-apple-reminders-on") === "1",
  };
}

/** The same, checked with iOS too. Reminders allowed in iPhone Settings count as on (unless turned off in the app);
 *  the calendar is on once its events have been read into a hub (lib/nativeCalendar.ts readIphoneEvents). */
export async function connectionsChecked(hub: ReminderKind): Promise<Record<IphoneConnection, boolean>> {
  const now = connectionsNow(hub);
  if (!isNativeApp()) return now;
  const [perm, notify] = await Promise.all([calendarPermissions(), notifyGranted()]);
  // Reminders already allowed: connect them, so LifeHub reads them (no new question from iOS).
  if (perm.reminders && get("arise-apple-reminders-on") === null) { try { localStorage.setItem("arise-apple-reminders-on", "1"); } catch { /* next time */ } window.dispatchEvent(new Event("arise:apple-reminders-connected")); }
  return {
    // Notifications are on only when the hub's reminders are on and iOS allows them.
    notify: now.notify && notify,
    health: now.health,
    calendar: now.calendar,
    reminders: get("arise-apple-reminders-on") === "0" ? false : now.reminders || perm.reminders,
  };
}

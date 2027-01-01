// Night Clock's wake-up alarm (Dec 31, 2026): a time and the days it rings. On the phone it's a notification with a
// sound on each of those days (kept by the phone, so it rings with the app closed); with Night Clock open it's a
// sunrise on the screen and a soft chime that gets louder, with Snooze (9 minutes) and Stop.
export type NightAlarm = { on: boolean; time: string; days: number[] };
export const ALARM_DEFAULT: NightAlarm = { on: false, time: "06:30", days: [1, 2, 3, 4, 5] };
export const SNOOZE_MIN = 9;

export function cleanAlarm(raw: unknown): NightAlarm {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const days = Array.isArray(r.days) ? [...new Set(r.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : ALARM_DEFAULT.days;
  return { on: r.on === true, time: typeof r.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : ALARM_DEFAULT.time, days: days.length ? days : [...ALARM_DEFAULT.days] };
}

/** The next time it rings after `now`, or null when it's off. */
export function nextAlarm(a: NightAlarm, now = new Date()): Date | null {
  if (!a.on || !a.days.length) return null;
  const [h, m] = a.time.split(":").map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i); d.setHours(h, m, 0, 0);
    if (d > now && a.days.includes(d.getDay())) return d;
  }
  return null;
}

/** Whether it should be ringing now: within 30 minutes after today's time, not stopped today, and not snoozed past now. */
export function ringingNow(a: NightAlarm, now: Date, stoppedDay: string, snoozeUntil: number): boolean {
  if (!a.on || !a.days.includes(now.getDay())) return false;
  if (stoppedDay === now.toLocaleDateString("en-CA")) return false;
  if (snoozeUntil > now.getTime()) return false;
  const [h, m] = a.time.split(":").map(Number);
  const at = new Date(now); at.setHours(h, m, 0, 0);
  const since = now.getTime() - at.getTime();
  return since >= 0 && since < 30 * 60_000;
}

/** "in 7 hr 12 min". */
export function untilText(next: Date, now = new Date()): string {
  const mins = Math.max(0, Math.round((next.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `in ${h} hr${m ? ` ${m} min` : ""}` : `in ${m} min`;
}

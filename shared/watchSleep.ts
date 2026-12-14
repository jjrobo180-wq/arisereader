// Sleep Score on the Apple Watch (Dec 13, 2026): what the watch shows (last night, the week, tonight's bedtime) and
// what it can do (Going to sleep, I'm awake, cancel), saved to the same Sleep data as the phone (shared/fitSleep.ts),
// so a night started on the watch shows as asleep on the phone and a night ended on either is the same night.
// Times are sent as moments (milliseconds); the watch shows them in its own time zone, and says which day it is.
import { addNight, emptySleep, nightHours, scoreWord, sleepScore, type Sleep } from "./fitSleep";

export type WatchSleepAction = { type: "start" | "awake" | "cancel" | "rate"; day: string; q?: number };

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const shift = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const r1 = (x: number) => Math.round(x * 10) / 10;

/** The watch's Sleep page, for the day the watch is on. */
export function watchSleepPart(s: Sleep | undefined, today: string) {
  const sl = s ?? emptySleep();
  const last = [...sl.nights].reverse().find((n) => n.date <= today);
  const sc = last ? sleepScore(last, sl) : null;
  const week = Array.from({ length: 7 }, (_, i) => { const d = shift(today, i - 6); const n = sl.nights.find((x) => x.date === d); return n ? r1(nightHours(n)) : 0; });
  const logged = week.filter((h) => h > 0);
  return {
    goalH: sl.goalH,
    ...(sl.asleepAt ? { asleepAt: sl.asleepAt } : {}),
    last: last && sc ? { date: last.date, isToday: last.date === today, hours: r1(nightHours(last)), score: sc.score, word: scoreWord(sc.score), bed: last.bed, wake: last.wake, rated: !!last.q } : null,
    week,
    avg: logged.length ? r1(logged.reduce((a, b) => a + b, 0) / logged.length) : 0,
    ...(sl.schedule ? { bed: sl.schedule.bed, wake: sl.schedule.wake } : {}),
  };
}

/** A tap on the watch. Null when it changes nothing (no sleep started, a bad day). `said` is what the watch shows. */
export function applyWatchSleep(s: Sleep | undefined, a: WatchSleepAction, now: number): { sleep: Sleep; said: string } | null {
  const sl = s ?? emptySleep();
  if (!isDay(a.day)) return null;
  if (a.type === "start") return { sleep: { ...sl, asleepAt: now }, said: "Sleep well." };
  if (a.type === "cancel") return sl.asleepAt ? { sleep: { ...sl, asleepAt: undefined }, said: "Stopped." } : null;
  if (a.type === "rate") {
    const q = Math.round(Number(a.q));
    if (!(q >= 1 && q <= 5) || !sl.nights.some((n) => n.date === a.day)) return null;
    return { sleep: { ...sl, nights: sl.nights.map((n) => (n.date === a.day ? { ...n, q } : n)) }, said: "Thanks." };
  }
  // I'm awake: the night from "Going to sleep" until now, if it was long enough to be a night (as on the phone).
  const at = sl.asleepAt;
  if (!at || at > now) return null;
  if (now - at < 30 * 60_000) return { sleep: { ...sl, asleepAt: undefined }, said: "Under 30 minutes, so it wasn't saved." };
  if (now - at > 20 * 3_600_000) return { sleep: { ...sl, asleepAt: undefined }, said: "That was over 20 hours, so it wasn't saved. Log it on your iPhone." };
  const h = (now - at) / 3_600_000;
  return { sleep: addNight(sl, at, now, a.q && a.q >= 1 && a.q <= 5 ? Math.round(a.q) : undefined, { src: "watch", date: a.day }), said: `Good morning. ${Math.floor(h)}h ${Math.round((h % 1) * 60)}m of sleep.` };
}

// Workouts' week (Dec 7, 2026; the owner picked prototype 4, "Agenda"): this week, Monday to Sunday, one row a day.
// Days before today show the workouts finished that day. Today shows today's workout to start (the UI fills it in:
// the program's next day when one is on, otherwise the built-for-you workout). Days after today show the program's
// next days in order, spread over the days left so the week holds its days-per-week, and rest days between them;
// with no program they stay blank (the owner: "Done + program days").
import { PROGRAM_BY_ID, dayKey, nextProgramDay, type FitData, type ProgramDay } from "./fit";

export type WeekDone = { id: string; name: string; secs: number };
export type WeekPlan = { kind: "program"; day: ProgramDay; mins: number } | { kind: "rest" };
export type WeekDay = {
  key: string; dow: string; date: number; today: boolean; past: boolean;
  /** Workouts finished that day (meditation isn't a workout). */
  done: WeekDone[];
  /** A day after today: the program day planned for it, or a rest day. None without a program. */
  plan?: WeekPlan;
};

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** About how long a program day takes: each set with its rest and about 45 seconds of work. */
export const programDayMins = (d: ProgramDay) => Math.round(d.items.reduce((t, i) => t + i.sets * (i.rest + 45), 0) / 60);
const isWorkout = (w: FitData["workouts"][number]) => w.programId !== "session-meditation";

/** Monday of the week `now` is in. */
export function weekStart(now: Date): Date {
  const m = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

/** "Dec 7–13", or "Nov 30 – Dec 6" across months. */
export function weekRange(now: Date): string {
  const a = weekStart(now), b = new Date(a); b.setDate(a.getDate() + 6);
  const mon = (d: Date) => d.toLocaleDateString("en-US", { month: "short" });
  return mon(a) === mon(b) ? `${mon(a)} ${a.getDate()}–${b.getDate()}` : `${mon(a)} ${a.getDate()} – ${mon(b)} ${b.getDate()}`;
}

/** Where `slots` workouts go among `free` days: spread out, the last on the last day. */
export function spread(free: number, slots: number): number[] {
  const n = Math.max(0, Math.min(free, slots));
  if (!n) return [];
  const step = free / n;
  return Array.from({ length: n }, (_, i) => Math.round((i + 1) * step) - 1);
}

export function weekAgenda(data: FitData, now = new Date()): WeekDay[] {
  const start = weekStart(now), today = dayKey(now);
  const byDay = new Map<string, WeekDone[]>();
  for (const w of data.workouts) {
    if (!isWorkout(w)) continue;
    const k = dayKey(new Date(w.date));
    byDay.set(k, [...(byDay.get(k) ?? []), { id: w.id, name: w.name, secs: w.secs }]);
  }
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = dayKey(d);
    return { key, dow: DOW[d.getDay()], date: d.getDate(), today: key === today, past: key < today, done: byDay.get(key) ?? [] };
  });
  const prog = data.program ? PROGRAM_BY_ID.get(data.program.id) : undefined;
  if (!prog || !data.program) return days;
  // Program days already done this week (today's included), and today's still to do if none is done today.
  const weekKeys = new Set(days.map((d) => d.key));
  const doneThisWeek = data.program.done.filter((x) => weekKeys.has(x.split("@")[1] ?? "")).length;
  const doneToday = data.program.done.some((x) => x.split("@")[1] === today);
  const later = days.filter((d) => !d.past && !d.today);
  const slots = prog.daysPerWeek - doneThisWeek - (doneToday ? 0 : 1);
  const at = new Set(spread(later.length, slots));
  let n = data.program.done.length + (doneToday ? 0 : 1);
  later.forEach((d, i) => {
    if (at.has(i)) { const day = nextProgramDay(prog, Array(n).fill("")).day; d.plan = { kind: "program", day, mins: programDayMins(day) }; n++; }
    else d.plan = { kind: "rest" };
  });
  return days;
}

// Cooked "Period tracker" plugin: log flow and symptoms by day, see the cycle day, the next period and
// the fertile window. Predictions reuse LifeHub's calendar method (shared/familyCycle.ts); they are
// estimates for planning, not birth control or medical advice. Kept with a person's Cooked data.
import { cycleSummary, SYMPTOMS, type CycleSummary } from "./familyCycle";
import { FLOWS, type CycleLog, type Flow } from "./familyHub";

export { SYMPTOMS, FLOWS };
export type CycleEntry = { date: string; flow: Flow; symptoms: string[]; note: string };
export type FitCycle = { entries: CycleEntry[]; /** Remind me a couple of days before the next period. */ remind: boolean; /** And when the fertile window starts (Dec 31, 2026). */ remindFertile?: boolean };

const isDay = (k: unknown): k is string => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k);

export function cleanCycle(raw: any): FitCycle | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const seen = new Set<string>();
  const entries: CycleEntry[] = (Array.isArray(raw.entries) ? raw.entries : []).filter((e: any) => isDay(e?.date)).map((e: any): CycleEntry => ({
    date: e.date, flow: (["none", ...FLOWS] as string[]).includes(e.flow) ? e.flow : "none",
    symptoms: (Array.isArray(e.symptoms) ? e.symptoms : []).filter((s: unknown): s is string => typeof s === "string" && SYMPTOMS.includes(s)).slice(0, 12),
    note: typeof e.note === "string" ? e.note.trim().slice(0, 300) : "",
  })).filter((e: CycleEntry) => (seen.has(e.date) ? false : (seen.add(e.date), true))).filter(entryUsed).sort((a: CycleEntry, b: CycleEntry) => a.date.localeCompare(b.date)).slice(-1500);
  return entries.length || raw.remind || raw.remindFertile ? { entries, remind: !!raw.remind, ...(raw.remindFertile ? { remindFertile: true } : {}) } : undefined;
}

export const entryUsed = (e: CycleEntry) => e.flow !== "none" || e.symptoms.length > 0 || !!e.note;

/** Save one day's entry (an empty one removes the day). */
export function setEntry(c: FitCycle | undefined, entry: CycleEntry): FitCycle {
  const cur = c ?? { entries: [], remind: false };
  const rest = cur.entries.filter((e) => e.date !== entry.date);
  return { ...cur, entries: (entryUsed(entry) ? [...rest, entry] : rest).sort((a, b) => a.date.localeCompare(b.date)) };
}

export const entryOn = (c: FitCycle | undefined, day: string): CycleEntry => c?.entries.find((e) => e.date === day) ?? { date: day, flow: "none", symptoms: [], note: "" };

/** The cycle so far: length, the next period and the fertile window. */
export function summaryOf(c: FitCycle | undefined, today: string): CycleSummary {
  const logs: CycleLog[] = (c?.entries ?? []).map((e) => ({ id: e.date, memberId: "me", date: e.date, flow: e.flow, symptoms: e.symptoms, note: e.note }));
  return cycleSummary(logs, "me", today);
}

// ─── Up to standard (Dec 31, 2026): history, patterns and reminders ───
import { addDays as plusDays, daysBetween as between } from "./familyHub";

/** Each past cycle: when it started, how long the period lasted, and how long the cycle ran (to the next start). */
export function cycleHistory(s: CycleSummary): { start: string; periodDays: number; cycleDays: number | null }[] {
  return s.periods.map((p, i) => ({ start: p.start, periodDays: p.days, cycleDays: s.periods[i + 1] ? between(p.start, s.periods[i + 1].start) : null })).reverse();
}

/** The symptoms logged most, and on which cycle days they usually come ("days 1–2"). */
export function symptomPatterns(c: FitCycle | undefined, s: CycleSummary): { symptom: string; count: number; days: string }[] {
  const starts = s.periods.map((p) => p.start);
  const by = new Map<string, number[]>();
  for (const e of c?.entries ?? []) {
    if (!e.symptoms.length) continue;
    const start = [...starts].reverse().find((x) => x <= e.date);
    const day = start ? between(start, e.date) + 1 : null;
    for (const sym of e.symptoms) { if (!by.has(sym)) by.set(sym, []); if (day && day <= 60) by.get(sym)!.push(day); else by.get(sym)!.push(0); }
  }
  return Array.from(by.entries()).map(([symptom, days]: [string, number[]]) => {
    const known = days.filter((d) => d > 0).sort((a, b) => a - b);
    const lo = known[Math.floor(known.length * 0.25)], hi = known[Math.floor(known.length * 0.75)];
    return { symptom, count: days.length, days: known.length ? (lo === hi ? `day ${lo}` : `days ${lo}–${hi}`) : "" };
  }).sort((a, b) => b.count - a.count).slice(0, 6);
}

export type CycleReminder = { id: number; date: string; title: string; body: string };
/** The reminders to put on the phone: two days before the next period, the day it's due, and the fertile window. */
export function cycleReminders(c: FitCycle | undefined, s: CycleSummary, today: string): CycleReminder[] {
  const out: CycleReminder[] = [];
  if (!s.nextStart || s.late) return out;
  if (c?.remind) {
    const before = plusDays(s.nextStart, -2);
    if (before > today) out.push({ id: 950_001, date: before, title: "Period in about 2 days", body: "A heads-up from Period Tracker, so you're ready." });
    if (s.nextStart > today) out.push({ id: 950_002, date: s.nextStart, title: "Period expected today", body: "Tap to log it when it starts." });
  }
  if (c?.remindFertile && s.fertileStart && s.fertileStart > today) out.push({ id: 950_003, date: s.fertileStart, title: "Fertile window starts today", body: `Through ${new Date(`${s.fertileEnd}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })}. An estimate, not birth control.` });
  return out;
}

// ── The owner's pick, layout D (Dec 31, 2026): the cycle as a ring with where you are today ──
export type RingArc = { from: number; to: number; kind: "period" | "follicular" | "fertile" | "luteal" };
/** The ring's arcs, as fractions of the cycle from day 1 at the top, and today's place on it (null before any period). */
export function cycleRing(s: { cycleLength: number; periodLength: number; lastStart: string | null; dayOfCycle: number | null; fertileStart: string | null; fertileEnd: string | null }): { arcs: RingArc[]; at: number | null } {
  const L = Math.max(15, s.cycleLength), P = Math.min(Math.max(1, s.periodLength), L - 1);
  const dayOf = (d: string | null) => (d && s.lastStart ? Math.round((Date.parse(`${d}T12:00:00`) - Date.parse(`${s.lastStart}T12:00:00`)) / 864e5) % L : null);
  // The fertile window: from the prediction when there is one, else the usual days 10 to 15 of a cycle, scaled.
  let fs = dayOf(s.fertileStart), fe = dayOf(s.fertileEnd);
  if (fs === null || fe === null || fe < fs || fs < P) { fs = Math.round(L - 14 - 5); fe = Math.round(L - 14); }
  fs = Math.max(P, fs); fe = Math.min(L - 1, Math.max(fs, fe));
  const arcs: RingArc[] = [{ from: 0, to: P / L, kind: "period" }, { from: P / L, to: fs / L, kind: "follicular" }, { from: fs / L, to: (fe + 1) / L, kind: "fertile" }, { from: (fe + 1) / L, to: 1, kind: "luteal" }].filter((a) => a.to > a.from) as RingArc[];
  const at = s.dayOfCycle ? Math.min(1, ((s.dayOfCycle - 0.5) % L) / L) : null;
  return { arcs, at };
}

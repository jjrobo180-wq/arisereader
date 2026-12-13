// Sleep Score, beyond one night (Dec 13, 2026): what helps and hurts your sleep (the tags you add to a night),
// your chronotype and "social jet lag", how regular your sleep is, sleep debt, bedtimes worked out from sleep cycles,
// a wind-down routine, a month of scores, and a short weekly read. All worked out from the nights saved in
// Health & Fitness (shared/fitSleep.ts), so it's the same on the website, the phone and in tests.
import { clockOf, nightHours, sleepScore, type Sleep, type SleepNight } from "./fitSleep";

/** Things that change how people sleep. Tagging a night with them is how Sleep Score learns what matters for you. */
export const SLEEP_TAGS: { id: string; name: string; good: boolean }[] = [
  { id: "caffeine", name: "Caffeine after 2 pm", good: false },
  { id: "alcohol", name: "Alcohol", good: false },
  { id: "late-meal", name: "Late meal", good: false },
  { id: "screens", name: "Screens in bed", good: false },
  { id: "stress", name: "Stressed", good: false },
  { id: "late-workout", name: "Late workout", good: false },
  { id: "nap", name: "Napped", good: false },
  { id: "sick", name: "Sick", good: false },
  { id: "travel", name: "Travel", good: false },
  { id: "noise", name: "Noisy", good: false },
  { id: "kids", name: "Woken by kids", good: false },
  { id: "exercise", name: "Exercised", good: true },
  { id: "reading", name: "Read before bed", good: true },
  { id: "meditation", name: "Meditated", good: true },
  { id: "shower", name: "Warm shower", good: true },
  { id: "sunlight", name: "Morning sunlight", good: true },
  { id: "no-phone", name: "Phone out of bedroom", good: true },
  { id: "magnesium", name: "Magnesium", good: true },
];
export const tagName = (id: string) => SLEEP_TAGS.find((t) => t.id === id)?.name ?? id;

/** A wind-down routine to start from. */
export const DEFAULT_ROUTINE = ["Dim the lights", "Phone on the charger, away from the bed", "Set out tomorrow's things", "Warm shower or wash up", "Read or stretch for 10 minutes", "Slow breathing in bed"];

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const recent = (s: Sleep | undefined, days: number, now: Date) => {
  const from = new Date(now); from.setDate(from.getDate() - days + 1); const k = dayKey(from);
  return (s?.nights ?? []).filter((n) => n.date >= k && n.date <= dayKey(now));
};
/** Minutes after midnight of the middle of a night, on a clock running from noon (so 3 AM is 900, not 180 next to 1380). */
const midNoon = (n: SleepNight) => { const mid = new Date((n.bed + n.wake) / 2); return ((mid.getHours() + 12) % 24) * 60 + mid.getMinutes(); };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sd = (xs: number[]) => { if (xs.length < 2) return 0; const m = avg(xs); return Math.sqrt(avg(xs.map((x) => (x - m) ** 2))); };

/** How each tag goes with your sleep score, from nights with and without it (needs a few of each). Most telling first. */
export function tagImpact(s: Sleep | undefined, minNights = 3): { tag: string; name: string; with: number; without: number; diff: number; n: number }[] {
  const nights = s?.nights ?? [];
  if (nights.length < minNights * 2) return [];
  const scored = nights.map((n) => ({ n, score: sleepScore(n, s).score }));
  const out: { tag: string; name: string; with: number; without: number; diff: number; n: number }[] = [];
  for (const t of SLEEP_TAGS) {
    const yes = scored.filter((x) => x.n.tags?.includes(t.id)), no = scored.filter((x) => !x.n.tags?.includes(t.id));
    if (yes.length < minNights || no.length < minNights) continue;
    const w = Math.round(avg(yes.map((x) => x.score))), wo = Math.round(avg(no.map((x) => x.score)));
    out.push({ tag: t.id, name: t.name, with: w, without: wo, diff: w - wo, n: yes.length });
  }
  return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

/** Early bird, in between or night owl, from the middle of your sleep on nights before a day off (Fri and Sat
 *  nights, when an alarm doesn't decide), or all nights when there aren't enough of those. */
export function chronotype(s: Sleep | undefined, now = new Date()): { label: "Early bird" | "In between" | "Night owl"; mid: string; free: boolean } | null {
  const nights = recent(s, 60, now);
  if (nights.length < 5) return null;
  const free = nights.filter((n) => [0, 6].includes(new Date(n.wake).getDay()));
  const use = free.length >= 3 ? free : nights;
  const m = avg(use.map(midNoon)) - 720; // back to minutes after midnight
  const mins = (m + 1440) % 1440;
  return { label: mins < 3 * 60 + 15 ? "Early bird" : mins > 4 * 60 + 45 ? "Night owl" : "In between", mid: clockOf(mins), free: use === free };
}

/** "Social jet lag": how far the middle of your sleep moves between workdays and days off, in hours. */
export function socialJetLag(s: Sleep | undefined, now = new Date()): number | null {
  const nights = recent(s, 28, now);
  const off = nights.filter((n) => [0, 6].includes(new Date(n.wake).getDay())), work = nights.filter((n) => ![0, 6].includes(new Date(n.wake).getDay()));
  if (off.length < 2 || work.length < 3) return null;
  return Math.round((Math.abs(avg(off.map(midNoon)) - avg(work.map(midNoon))) / 60) * 10) / 10;
}

/** How regular your sleep is, 0 to 100: steady bedtimes and wake times score high (the last two weeks). */
export function regularity(s: Sleep | undefined, now = new Date()): number | null {
  const nights = recent(s, 14, now);
  if (nights.length < 4) return null;
  const bed = sd(nights.map((n) => { const d = new Date(n.bed); return ((d.getHours() + 12) % 24) * 60 + d.getMinutes(); }));
  const wake = sd(nights.map((n) => { const d = new Date(n.wake); return d.getHours() * 60 + d.getMinutes(); }));
  // 0 minutes of spread is 100; an hour and a half on average is 0.
  return Math.max(0, Math.min(100, Math.round(100 - ((bed + wake) / 2 / 90) * 100)));
}

/** Hours short of your goal over the last `days` nights you logged. */
export function sleepDebt(s: Sleep | undefined, days = 14, now = new Date()): number {
  const goal = s?.goalH ?? 8;
  return Math.round(recent(s, days, now).reduce((a, n) => a + Math.max(0, goal - nightHours(n)), 0) * 10) / 10;
}

/** When to go to bed to wake at `wake` ("06:30") after whole 90-minute sleep cycles, with `fallAsleep` minutes to drift
 *  off: 6, 5 and 4 cycles. */
export function bedtimesFor(wake: string, fallAsleep = 15): { cycles: number; hours: number; bed: string }[] {
  const [h, m] = wake.split(":").map(Number);
  const w = (h || 0) * 60 + (m || 0);
  return [6, 5, 4].map((c) => ({ cycles: c, hours: c * 1.5, bed: clockOf(w - c * 90 - fallAsleep) }));
}
/** When you'd wake after whole cycles if you went to sleep now. */
export function wakeTimesFrom(nowMin: number, fallAsleep = 15): { cycles: number; hours: number; wake: string }[] {
  return [4, 5, 6].map((c) => ({ cycles: c, hours: c * 1.5, wake: clockOf(nowMin + fallAsleep + c * 90) }));
}

/** Tonight, from your bedtime schedule: the wind-down reminder (30 minutes before bed, as the phone sends it), bedtime,
 *  and the latest to be asleep for your goal before your wake time (with 15 minutes to drift off). */
export function tonight(s: Sleep | undefined): { bedtime: string; windDown: string; ideal: string } | null {
  const sc = s?.schedule;
  if (!sc) return null;
  const [bh, bm] = sc.bed.split(":").map(Number), [wh, wm] = sc.wake.split(":").map(Number);
  const bed = bh * 60 + bm;
  return { bedtime: clockOf(bed), windDown: clockOf(bed - 30), ideal: clockOf(wh * 60 + wm - Math.round((s?.goalH ?? 8) * 60) - 15) };
}

/** A month of sleep scores by day ("2026-12-01" → 82), for the calendar. */
export function monthScores(s: Sleep | undefined, year: number, month: number): Map<string, number> {
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  return new Map((s?.nights ?? []).filter((n) => n.date.startsWith(prefix)).map((n) => [n.date, sleepScore(n, s).score]));
}

/** The best and the hardest night of the last month. */
export function bestWorst(s: Sleep | undefined, now = new Date()): { best: SleepNight; bestScore: number; worst: SleepNight; worstScore: number } | null {
  const nights = recent(s, 30, now);
  if (nights.length < 3) return null;
  const scored = nights.map((n) => ({ n, sc: sleepScore(n, s).score })).sort((a, b) => b.sc - a.sc);
  return { best: scored[0].n, bestScore: scored[0].sc, worst: scored[scored.length - 1].n, worstScore: scored[scored.length - 1].sc };
}

/** Average score over the last `days` nights, and how it compares to the `days` before. */
export function scoreTrend(s: Sleep | undefined, days = 7, now = new Date()): { now: number; before: number | null } | null {
  const a = recent(s, days, now);
  if (!a.length) return null;
  const prev = new Date(now); prev.setDate(prev.getDate() - days);
  const b = recent(s, days, prev);
  const sc = (xs: SleepNight[]) => Math.round(avg(xs.map((n) => sleepScore(n, s).score)));
  return { now: sc(a), before: b.length >= 3 ? sc(b) : null };
}

/** Tonight's wind-down: which steps are done this evening. */
export const routineToday = (s: Sleep | undefined, date: string): number[] => s?.routineDone?.find((x) => x.date === date)?.idx ?? [];
export function toggleRoutine(s: Sleep, date: string, i: number): Sleep {
  const done = routineToday(s, date);
  const idx = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
  return { ...s, routineDone: [...(s.routineDone ?? []).filter((x) => x.date !== date), { date, idx }].slice(-60) };
}
/** Evenings in a row the whole routine was done, counting back from `date` (today still open doesn't break it). */
export function routineStreak(s: Sleep | undefined, date: string): number {
  const steps = s?.routine?.length ?? 0;
  if (!steps) return 0;
  let n = 0;
  const d = new Date(`${date}T12:00:00`);
  for (let i = 0; i < 60; i++) {
    const k = dayKey(d);
    const full = routineToday(s, k).length >= steps;
    if (full) n++; else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** One sentence about the week, the most useful thing first. */
export function weekRead(s: Sleep | undefined, now = new Date()): string {
  const nights = recent(s, 7, now);
  if (nights.length < 3) return "Log a few more nights and Sleep Score will tell you what it sees.";
  const goal = s?.goalH ?? 8;
  const hrs = avg(nights.map(nightHours));
  const debt = sleepDebt(s, 7, now);
  const reg = regularity(s, now);
  const top = tagImpact(s)[0];
  if (debt >= 5) return `You're ${debt} hours short of your goal this week. Going to bed 30 minutes earlier for four nights would pay most of it back.`;
  if (reg != null && reg < 50) return "Your bedtime and wake time move around a lot. Keeping them within half an hour, weekends too, is one of the best things you can do for your sleep.";
  if (top && Math.abs(top.diff) >= 6) return top.diff < 0 ? `Nights with “${top.name.toLowerCase()}” score ${-top.diff} points lower for you. Worth skipping before bed.` : `Nights with “${top.name.toLowerCase()}” score ${top.diff} points higher for you. Keep it up.`;
  if (hrs >= goal - 0.25) return `You averaged ${Math.floor(hrs)}h ${Math.round((hrs % 1) * 60)}m and hit your goal. Keep the same bedtime and you'll keep feeling it.`;
  return `You averaged ${Math.floor(hrs)}h ${Math.round((hrs % 1) * 60)}m, a little under your ${goal}-hour goal. A wind-down routine helps you fall asleep sooner.`;
}

/** Turns a tag on or off for one night. */
export function toggleNightTag(s: Sleep, date: string, tag: string): Sleep {
  return { ...s, nights: s.nights.map((n) => {
    if (n.date !== date) return n;
    const tags = n.tags?.includes(tag) ? n.tags.filter((t) => t !== tag) : [...(n.tags ?? []), tag].slice(0, 12);
    const { tags: _old, ...rest } = n;
    return tags.length ? { ...rest, tags } : rest;
  }) };
}
/** Sets the note (or dream) for one night; an empty note removes it. */
export function setNightNote(s: Sleep, date: string, note: string): Sleep {
  const t = note.trim().slice(0, 600);
  return { ...s, nights: s.nights.map((n) => {
    if (n.date !== date) return n;
    const { note: _old, ...rest } = n;
    return t ? { ...rest, note: t } : rest;
  }) };
}

/** What the Sleep widget on the Home Screen shows (shared/lifeWidgets.ts SleepWidget). */
export function sleepWidget(s: Sleep | undefined, now = new Date()) {
  const today = dayKey(now);
  const last = s?.nights.find((n) => n.date === today);
  const score = last ? sleepScore(last, s).score : 0;
  const hmOf = (h: number) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60) % 60).padStart(2, "0")}m`;
  const tClock = (t: number) => { const d = new Date(t); return clockOf(d.getHours() * 60 + d.getMinutes()); };
  const week: number[] = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(now); d.setDate(d.getDate() - i); const n = s?.nights.find((x) => x.date === dayKey(d)); week.push(n ? Math.round(nightHours(n) * 10) / 10 : 0); }
  const t = tonight(s);
  const debt = sleepDebt(s, 7, now);
  const reg = regularity(s, now);
  const tip = !s?.nights.length ? "Tap Going to sleep tonight to start."
    : debt >= 5 ? "Go to bed 30 min earlier tonight." : reg != null && reg < 50 ? "Keep the same bedtime, weekends too."
    : t ? `Start winding down at ${t.windDown}.` : "Set a bedtime for a wind-down nudge.";
  return { score, label: last ? (score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 55 ? "Fair" : "Poor") : "Not logged",
    hours: last ? hmOf(nightHours(last)) : "", bed: last ? tClock(last.bed) : "", wake: last ? tClock(last.wake) : "",
    week, goalH: s?.goalH ?? 8, debt: debt ? `${debt}h short` : "On track", windDown: t?.windDown ?? "", bedtime: t?.bedtime ?? "", tip };
}

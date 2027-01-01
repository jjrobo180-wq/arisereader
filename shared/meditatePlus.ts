// Meditate, brought up to standard (Dec 31, 2026): guided meditations spoken step by step (the guided sessions in
// shared/fitSessions.ts), short courses taken a session a day, a pick for right now, and progress over time.
// Every session is logged in family.meditations (kind "guided-<id>" or "course-<course>-<day>"), so the streak counts all.
import { SESSIONS, sessionSecs, type Session } from "./fitSessions";
import type { MeditationLog } from "./familyHub";

export const GUIDED: Session[] = SESSIONS.filter((s) => s.category === "meditation");
export const guidedById = (id: string) => GUIDED.find((s) => s.id === id);
export const guidedMins = (s: Session) => Math.max(1, Math.round(sessionSecs(s) / 60));

export type Course = { id: string; name: string; blurb: string; days: string[] };
export const COURSES: Course[] = [
  { id: "calm7", name: "7 days of calm", blurb: "The basics, one short session a day: breathing, the body, letting thoughts pass.", days: ["med-sigh", "med-box", "med-scan", "med-coherent", "med-focus", "med-gratitude", "med-stoic"] },
  { id: "sleep5", name: "Sleep better", blurb: "Five nights of winding down: long exhales, a body scan and 4-7-8.", days: ["med-sleep", "med-scan", "med-478", "med-sleep", "med-coherent"] },
  { id: "focus5", name: "Focus at work", blurb: "Five days to sharpen attention before work, study or a big moment.", days: ["med-focus", "med-box", "med-prelift", "med-stoic", "med-focus"] },
];

/** How far into a course: the day to do next (1-based), or done. */
export function courseProgress(logs: MeditationLog[], c: Course): { next: number; done: number; finished: boolean } {
  const done = new Set(logs.filter((l) => l.kind.startsWith(`course-${c.id}-`)).map((l) => Number(l.kind.slice(`course-${c.id}-`.length))).filter((n) => n >= 1 && n <= c.days.length));
  let next = 1; while (done.has(next)) next++;
  return { next: Math.min(next, c.days.length), done: done.size, finished: done.size >= c.days.length };
}

/** What suits right now: focus in the morning, a reset in the day, winding down at night. Varies by day. */
export function pickNow(hour: number, date: string): Session {
  const pool = hour < 11 ? ["med-focus", "med-box", "med-coherent", "med-gratitude"] : hour < 18 ? ["med-sigh", "med-stoic", "med-box", "med-scan"] : ["med-sleep", "med-478", "med-scan", "med-coherent"];
  const n = Math.floor(Date.parse(`${date}T12:00:00Z`) / 864e5);
  return guidedById(pool[n % pool.length]) ?? GUIDED[0];
}

const plus = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Minutes a day for the last `days` days, oldest first. */
export function minutesByDay(logs: MeditationLog[], today: string, days = 14): { date: string; minutes: number }[] {
  const m = new Map<string, number>(); for (const l of logs) m.set(l.date, (m.get(l.date) ?? 0) + l.minutes);
  return Array.from({ length: days }, (_, i) => { const d = plus(today, i - days + 1); return { date: d, minutes: m.get(d) ?? 0 }; });
}
export function streaks(logs: MeditationLog[], today: string): { current: number; longest: number } {
  const days = [...new Set(logs.map((l) => l.date))].sort();
  let longest = 0, run = 0, prev = "";
  for (const d of days) { run = prev && plus(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  const set = new Set(days); let current = 0;
  for (let d = set.has(today) ? today : plus(today, -1); set.has(d); d = plus(d, -1)) current++;
  return { current, longest };
}

// ─── Breathing & Meditation in Fitness (the one in the Plugin Store): courses and a reminder, kept with the
//     person's fitness data (FitData.mind); sessions are its workouts with programId "session-meditation". ───
export type MindPlan = { courses: Record<string, number[]>; remind?: { on: boolean; time: string } };
export function cleanMindPlan(raw: unknown): MindPlan | undefined {
  const r = raw && typeof raw === "object" ? (raw as Record<string, any>) : null;
  if (!r) return undefined;
  const courses: Record<string, number[]> = {};
  for (const c of COURSES) { const v = r.courses?.[c.id]; if (Array.isArray(v)) { const days = [...new Set(v.map(Number).filter((n: number) => Number.isInteger(n) && n >= 1 && n <= c.days.length))].sort((a, b) => a - b); if (days.length) courses[c.id] = days; } }
  const remind = r.remind && typeof r.remind === "object" ? { on: r.remind.on === true, time: typeof r.remind.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.remind.time) ? r.remind.time : "21:00" } : undefined;
  return Object.keys(courses).length || remind ? { courses, ...(remind ? { remind } : {}) } : undefined;
}
/** A course's next day, from the days marked done. */
export function mindCourseNext(plan: MindPlan | undefined, c: Course): { next: number; done: number; finished: boolean } {
  const done = new Set(plan?.courses[c.id] ?? []);
  let next = 1; while (done.has(next)) next++;
  return { next: Math.min(next, c.days.length), done: done.size, finished: done.size >= c.days.length };
}

// ── The owner's pick, layout C (Dec 31, 2026): courses as big calm cards, and a silent timer from the round button ──
/** A quiet sit with no voice: a minute to settle, the time you picked in stillness, and a bell to end. */
export function silentSit(minutes: number): Session {
  const m = Math.max(1, Math.min(120, Math.round(minutes)));
  return { id: `med-silent-${m}`, name: `Silent sit, ${m} min`, category: "meditation", level: "Beginner", equipment: "None", blurb: "Just the timer and a bell.",
    phases: [{ name: "Settle in", secs: 30, kind: "still", cue: "Sit comfortably. Let your breath find its own pace." }, { name: "Stillness", secs: m * 60 - 30 > 0 ? m * 60 - 30 : 30, kind: "still", cue: "When your mind wanders, come back to the breath." }] };
}
/** The course to show first: one under way, else the first not finished. */
export function courseFirst(plan: MindPlan | undefined): Course {
  const started = COURSES.find((c) => { const p = mindCourseNext(plan, c); return p.done > 0 && !p.finished; });
  return started ?? COURSES.find((c) => !mindCourseNext(plan, c).finished) ?? COURSES[0];
}

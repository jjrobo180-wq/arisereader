// Accountability, joined up with the trackers (Dec 13, 2026). A to-do can be linked to food, workouts, water, a
// habit or weighing in: it checks itself off when the person logs there, and the one who asked sees how far along
// they are ("2 of 3 meals logged"). Goals go a step further: "4 workouts a week", "under my calories 5 days a
// week", "drink my water every day", "meditate 6 days a week", "get to 170 lb by March". Each person's progress is
// worked out from what they log in Health & Fitness (shared/fit.ts) and Habits (shared/familyHub.ts), so nobody
// types numbers twice, and the partner is told when a goal slips or is reached.
//
// Everything here is plain logic shared by the server (server/accountability.ts) and the app, and tested.
import { goals, type FitData } from "./fit";
import { addDays, localNow, newId, weekdayOf } from "./accountability";

/** What one person did on one day, read from their trackers. Small on purpose: it is all a partner can see. */
export type DaySnap = {
  day: string;
  /** Meals and snacks logged (breakfast, lunch, dinner, snack each count once). */
  meals: number;
  kcal: number;
  /** Their calorie goal that day (0 when they haven't set one up). */
  kcalGoal: number;
  protein: number;
  workouts: number;
  /** Minutes of workouts, runs, walks and rides. */
  moveMin: number;
  waterMl: number;
  waterGoalMl: number;
  weighedIn: boolean;
  /** Their weight that day or the last one before it, in kg (0: never weighed in). */
  kg: number;
  /** Habits checked off that day, by name, lower case. */
  habits: string[];
  /** Hours slept the night before (0: not logged). */
  sleepH: number;
};

export const emptySnap = (day: string): DaySnap => ({ day, meals: 0, kcal: 0, kcalGoal: 0, protein: 0, workouts: 0, moveMin: 0, waterMl: 0, waterGoalMl: 0, weighedIn: false, kg: 0, habits: [], sleepH: 0 });

/** The tracker a to-do can be linked to (besides Potty Training, shared/accountability.ts). */
export type TrackKind = "food" | "workout" | "water" | "habit" | "weight" | "sleep";
export const TRACKS: { id: TrackKind; name: string; does: string; title: string; goal?: { label: string; unit: string; min: number; max: number; def: number; step: number } }[] = [
  { id: "food", name: "Food", does: "Checks itself off when enough meals are logged in Food", title: "Log my meals", goal: { label: "Meals logged", unit: "meals", min: 1, max: 4, def: 3, step: 1 } },
  { id: "workout", name: "Workouts", does: "Checks itself off when a workout, run or walk is logged", title: "Work out", goal: { label: "At least", unit: "min", min: 0, max: 240, def: 20, step: 5 } },
  { id: "water", name: "Water", does: "Checks itself off when they reach their water goal", title: "Drink my water" },
  { id: "habit", name: "Habit", does: "Checks itself off when that habit is ticked in Habits", title: "Do my habit" },
  { id: "weight", name: "Weigh in", does: "Checks itself off when they weigh in", title: "Weigh in" },
  { id: "sleep", name: "Sleep", does: "Checks itself off when last night's sleep is logged and long enough", title: "Sleep enough", goal: { label: "At least", unit: "hours", min: 4, max: 12, def: 7, step: 0.5 } },
];
export const isTrack = (v: unknown): v is TrackKind => TRACKS.some((t) => t.id === v);
export const trackOf = (id: unknown) => TRACKS.find((t) => t.id === id);

const dayIn = (iso: string, tz: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? localNow(t, tz).day : ""; };
const round = (n: number) => Math.round(n);

/** One day, read from Health & Fitness and Habits. `tz` is the person's time zone (workouts are saved with a time). */
export function snapFrom(input: { fit?: FitData | null; habits?: { name: string; days: string[] }[] | null; kcalGoal?: number }, day: string, tz: string): DaySnap {
  const s = emptySnap(day);
  const fit = input.fit;
  if (fit) {
    const foods = (fit.foods || []).filter((f) => f.date === day);
    s.meals = new Set(foods.map((f) => f.meal)).size;
    s.kcal = round(foods.reduce((n, f) => n + (Number(f.kcal) || 0) * (Number(f.servings) || 1), 0));
    s.protein = round(foods.reduce((n, f) => n + (Number(f.p) || 0) * (Number(f.servings) || 1), 0));
    s.kcalGoal = Math.max(0, round(input.kcalGoal ?? 0));
    const moves = (fit.workouts || []).filter((w) => w.programId !== "session-meditation" && dayIn(w.date, tz) === day);
    const runs = (fit.runs || []).filter((r) => dayIn(r.date, tz) === day);
    s.workouts = moves.length + runs.length;
    s.moveMin = round(([...moves, ...runs] as { secs: number }[]).reduce((n, w) => n + (Number(w.secs) || 0), 0) / 60);
    s.waterMl = round(Number(fit.water?.[day]) || 0);
    s.waterGoalMl = round(Number(fit.profile?.waterGoalMl) || 2500);
    const ws = [...(fit.weights || [])].filter((w) => w.date <= day).sort((a, b) => a.date.localeCompare(b.date));
    s.weighedIn = ws.some((w) => w.date === day);
    s.kg = ws.length ? Math.round(ws[ws.length - 1].kg * 10) / 10 : 0;
    const night = (fit.sleep?.nights || []).find((n) => n?.date === day);
    const mins = night ? (Number(night.asleepMin) || (Number(night.wake) - Number(night.bed)) / 60_000) : 0;
    s.sleepH = Number.isFinite(mins) && mins > 0 && mins < 24 * 60 ? Math.round((mins / 60) * 10) / 10 : 0;
    if (!s.kcalGoal && fit.profile) { try { s.kcalGoal = goals(fit.profile, s.kg || undefined, new Date(`${day}T12:00:00`)).kcal; } catch { /* no goal */ } }
  }
  s.habits = (input.habits || []).filter((h) => Array.isArray(h.days) && h.days.includes(day)).map((h) => String(h.name || "").trim().toLowerCase()).filter(Boolean).slice(0, 40);
  return s;
}

/** The last `n` days ending on `day`, oldest first. */
export function snapsFor(input: Parameters<typeof snapFrom>[0], day: string, tz: string, n = 7): DaySnap[] {
  return Array.from({ length: n }, (_, i) => snapFrom(input, addDays(day, i - n + 1), tz));
}

export type LinkSpec = { link: TrackKind; goal?: number; ref?: string };
export type LinkState = { met: boolean; now: number; goal: number; unit: string; text: string };

/** Where a linked to-do stands today, from that day's snapshot. */
export function linkState(spec: LinkSpec, s: DaySnap): LinkState {
  const t = trackOf(spec.link);
  const goal = t?.goal ? Math.min(t.goal.max, Math.max(t.goal.min, Number(spec.goal ?? t.goal.def) || t.goal.def)) : 0;
  switch (spec.link) {
    case "food": return { met: s.meals >= goal, now: s.meals, goal, unit: "meals", text: `${s.meals} of ${goal} meals logged${s.kcal ? ` · ${s.kcal.toLocaleString("en-US")} cal` : ""}` };
    case "workout": {
      const met = s.workouts > 0 && s.moveMin >= goal;
      return { met, now: s.moveMin, goal, unit: "min", text: s.workouts ? `${s.workouts} workout${s.workouts === 1 ? "" : "s"} · ${s.moveMin} min${goal ? ` of ${goal}` : ""}` : "No workout logged yet" };
    }
    case "water": {
      const oz = (ml: number) => Math.round(ml / 29.5735);
      return { met: s.waterGoalMl > 0 && s.waterMl >= s.waterGoalMl, now: s.waterMl, goal: s.waterGoalMl, unit: "ml", text: `${oz(s.waterMl)} of ${oz(s.waterGoalMl)} oz` };
    }
    case "habit": {
      const name = String(spec.ref || "").trim().toLowerCase();
      const met = !!name && s.habits.includes(name);
      return { met, now: met ? 1 : 0, goal: 1, unit: "", text: name ? (met ? `“${spec.ref}” ticked today` : `“${spec.ref}” not ticked yet`) : "Pick a habit" };
    }
    case "weight": return { met: s.weighedIn, now: s.weighedIn ? 1 : 0, goal: 1, unit: "", text: s.weighedIn ? "Weighed in today" : "Not weighed in yet" };
    case "sleep": return { met: s.sleepH >= goal, now: s.sleepH, goal, unit: "h", text: s.sleepH ? `${s.sleepH} h slept · goal ${goal} h` : "Last night's sleep isn't logged yet" };
  }
}

// ---- goals ----

export type GoalMetric = "workouts" | "moveMin" | "foodDays" | "calorieDays" | "waterDays" | "habitDays" | "sleepDays" | "weighIns" | "weight";
export const GOAL_METRICS: { id: GoalMetric; name: string; unit: string; per: "week" | "total"; def: number; min: number; max: number; step: number; hint: string }[] = [
  { id: "workouts", name: "Workouts a week", unit: "workouts", per: "week", def: 4, min: 1, max: 14, step: 1, hint: "Workouts, runs and walks logged in Health & Fitness" },
  { id: "moveMin", name: "Active minutes a week", unit: "min", per: "week", def: 150, min: 30, max: 1200, step: 10, hint: "Minutes of every workout, run and walk added up" },
  { id: "foodDays", name: "Days logging every meal", unit: "days", per: "week", def: 6, min: 1, max: 7, step: 1, hint: "Breakfast, lunch and dinner logged in Food" },
  { id: "calorieDays", name: "Days within my calories", unit: "days", per: "week", def: 5, min: 1, max: 7, step: 1, hint: "Food logged and no more than their calorie goal" },
  { id: "waterDays", name: "Days hitting my water", unit: "days", per: "week", def: 6, min: 1, max: 7, step: 1, hint: "Their water goal reached in Water" },
  { id: "habitDays", name: "Days doing a habit", unit: "days", per: "week", def: 5, min: 1, max: 7, step: 1, hint: "A habit ticked in Habits" },
  { id: "sleepDays", name: "Nights of enough sleep", unit: "nights", per: "week", def: 5, min: 1, max: 7, step: 1, hint: "At least 7 hours logged in Sleep" },
  { id: "weighIns", name: "Weigh-ins a week", unit: "weigh-ins", per: "week", def: 3, min: 1, max: 7, step: 1, hint: "Weight logged in Health & Fitness" },
  { id: "weight", name: "Reach a weight", unit: "lb", per: "total", def: 170, min: 60, max: 600, step: 0.5, hint: "Their latest weigh-in against the target" },
];
export const goalMetric = (id: unknown) => GOAL_METRICS.find((m) => m.id === id);

export type AcctGoal = {
  id: string; spaceId: string;
  /** Whose goal it is, and who set it (they can be the same: a goal you set yourself, that your partner can see). */
  who: number; by: number;
  title: string; metric: GoalMetric; target: number;
  /** The habit's name, for habitDays. */
  ref: string;
  /** For "weight": where they started (kg) and the date to reach it by (optional). */
  startKg: number; until: string;
  /** What the one doing it gets when they make it, written by whoever set it ("Dinner out on me"). */
  reward: string;
  createdAt: string; archived: boolean;
};

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LB = 0.45359237;

/** A goal as the app sent it, cleaned; null when it can't be used. Weight targets come in pounds or kg (`unit`) and
 *  are kept in kg. */
export function cleanGoal(v: any, members: number[], by: number, spaceId: string, nowIso: string, startKg = 0): AcctGoal | null {
  const m = goalMetric(v?.metric);
  const who = Number(v?.who);
  if (!m || !members.includes(who)) return null;
  let target = Number(v?.target);
  if (m.id === "weight") {
    const kg = v?.unit === "kg" ? target : target * LB;
    if (!Number.isFinite(kg) || kg < 25 || kg > 300) return null;
    target = Math.round(kg * 10) / 10;
  } else {
    if (!Number.isFinite(target)) target = m.def;
    target = Math.min(m.max, Math.max(m.min, Math.round(target / m.step) * m.step));
  }
  const ref = m.id === "habitDays" ? str(v?.ref, 60) : "";
  if (m.id === "habitDays" && !ref) return null;
  const until = typeof v?.until === "string" && DAY.test(v.until) ? v.until : "";
  return {
    id: typeof v?.id === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(v.id) ? v.id : newId(), spaceId, who, by,
    title: str(v?.title, 80) || goalTitle(m.id, target, ref), metric: m.id, target, ref,
    startKg: m.id === "weight" ? Math.round((Number(v?.startKg) || startKg || 0) * 10) / 10 : 0, until,
    reward: str(v?.reward, 120), createdAt: typeof v?.createdAt === "string" && v.createdAt ? v.createdAt : nowIso, archived: v?.archived === true,
  };
}

export function goalTitle(metric: GoalMetric, target: number, ref = ""): string {
  switch (metric) {
    case "workouts": return `${target} workout${target === 1 ? "" : "s"} a week`;
    case "moveMin": return `${target} active minutes a week`;
    case "foodDays": return `Log every meal ${target} day${target === 1 ? "" : "s"} a week`;
    case "calorieDays": return `Within my calories ${target} day${target === 1 ? "" : "s"} a week`;
    case "waterDays": return `Drink my water ${target} day${target === 1 ? "" : "s"} a week`;
    case "habitDays": return `${ref || "A habit"} ${target} day${target === 1 ? "" : "s"} a week`;
    case "sleepDays": return `7+ hours of sleep ${target} night${target === 1 ? "" : "s"} a week`;
    case "weighIns": return `Weigh in ${target} time${target === 1 ? "" : "s"} a week`;
    case "weight": return `Reach ${Math.round(target / LB)} lb`;
  }
}

/** The week a day falls in, Monday to Sunday. */
export function weekOf(day: string): string[] {
  const w = weekdayOf(day); const monday = addDays(day, -((w + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export type GoalState = {
  now: number; target: number; pct: number;
  /** Where they should be by today to make it (weekly goals), and whether they're there. */
  expected: number; onTrack: boolean; reached: boolean;
  /** The days of this week with whether each counted, Monday first (weekly goals). */
  days: { day: string; counted: boolean; future: boolean }[];
  text: string; unit: string;
};

/** How a goal stands on `today`, from that person's snapshots (any days; the ones in this week are used). */
export function goalState(g: AcctGoal, snaps: DaySnap[], today: string, units: "lb" | "kg" = "lb"): GoalState {
  const m = goalMetric(g.metric)!;
  if (g.metric === "weight") {
    const latest = [...snaps].filter((s) => s.kg > 0 && s.day <= today).sort((a, b) => a.day.localeCompare(b.day)).pop();
    const now = latest?.kg ?? 0, start = g.startKg || now, target = g.target;
    const span = Math.abs(start - target), done = start && now ? Math.abs(start - now) * (Math.sign(start - target) === Math.sign(start - now) ? 1 : -1) : 0;
    const pct = span ? Math.max(0, Math.min(1, done / span)) : now && Math.abs(now - target) < 0.3 ? 1 : 0;
    const reached = !!now && (start >= target ? now <= target + 0.05 : now >= target - 0.05);
    const show = (kg: number) => (units === "lb" ? `${Math.round(kg / LB)} lb` : `${Math.round(kg * 10) / 10} kg`);
    const left = now ? Math.abs(now - target) : 0;
    let onTrack = true;
    if (g.until && now && !reached && start) {
      const total = Math.max(1, (Date.parse(`${g.until}T12:00:00Z`) - Date.parse(`${g.createdAt.slice(0, 10)}T12:00:00Z`)) / 86_400_000);
      const gone = Math.max(0, (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${g.createdAt.slice(0, 10)}T12:00:00Z`)) / 86_400_000);
      onTrack = pct + 0.1 >= Math.min(1, gone / total);
    }
    return { now, target, pct, expected: 0, onTrack, reached, days: [], unit: units,
      text: !now ? "No weigh-in yet" : reached ? `Reached ${show(target)}` : `${show(now)} now · ${show(left)} to go${g.until ? ` by ${new Date(`${g.until}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}` : ""}` };
  }
  const week = weekOf(today);
  const byDay = new Map(snaps.map((s) => [s.day, s]));
  const counts = (s: DaySnap | undefined): number => {
    if (!s) return 0;
    switch (g.metric) {
      case "workouts": return s.workouts;
      case "moveMin": return s.moveMin;
      case "foodDays": return s.meals >= 3 ? 1 : 0;
      case "calorieDays": return s.meals >= 2 && s.kcalGoal > 0 && s.kcal <= s.kcalGoal ? 1 : 0;
      case "waterDays": return s.waterGoalMl > 0 && s.waterMl >= s.waterGoalMl ? 1 : 0;
      case "habitDays": return s.habits.includes(g.ref.trim().toLowerCase()) ? 1 : 0;
      case "sleepDays": return s.sleepH >= 7 ? 1 : 0;
      case "weighIns": return s.weighedIn ? 1 : 0;
      default: return 0;
    }
  };
  const days = week.map((day) => ({ day, counted: counts(byDay.get(day)) > 0, future: day > today }));
  const now = week.filter((d) => d <= today).reduce((n, d) => n + counts(byDay.get(d)), 0);
  const target = g.target;
  const passed = week.filter((d) => d <= today).length;
  // Days left this week, after today: what can still be done.
  const left = 7 - passed;
  const expected = Math.round((target * passed) / 7 * 10) / 10;
  const reached = now >= target;
  // Off track once it can't be made any more, or it's well behind with half the week gone.
  const perDay = m.unit === "min" ? Infinity : 1;
  const stillPossible = perDay === Infinity ? true : now + (left + (counts(byDay.get(today)) ? 0 : 1)) * perDay >= target;
  const onTrack = reached || (stillPossible && (passed < 4 || now >= expected - (m.unit === "min" ? target * 0.15 : 1)));
  const unit = m.unit;
  return { now, target, pct: target ? Math.min(1, now / target) : 0, expected, onTrack, reached, days, unit,
    text: reached ? `Done this week · ${now} of ${target} ${unit}` : `${now} of ${target} ${unit} this week${!stillPossible ? " · can't be made this week" : !onTrack ? " · behind" : ""}` };
}

/** What the partner hears. `kind`: the goal slipped this week, or was reached. */
export function goalAlertText(g: AcctGoal, who: string, kind: "behind" | "reached" | "missed", st: GoalState): { title: string; body: string } {
  const name = who || "Your partner";
  if (kind === "reached") return { title: `🎯 ${name} reached a goal`, body: `${g.title}: ${st.text}.${g.reward ? ` Reward: ${g.reward}` : ""}` };
  if (kind === "missed") return { title: `${name} didn't make a goal this week`, body: `${g.title}: ${st.now} of ${st.target} ${st.unit}. A new week starts Monday.` };
  return { title: `${name} is behind on a goal`, body: `${g.title}: ${st.text}. A quick message could help.` };
}

/** When the person whose goal it is hears it's slipping (their own reminder). */
export function goalNudgeText(g: AcctGoal, asker: string, st: GoalState): { title: string; body: string } {
  return { title: `Goal check: ${g.title}`, body: `${st.text}.${asker ? ` ${asker} is cheering you on.` : ""}` };
}

/** The Sunday-evening summary for a space: how each person did on their goals and to-dos. */
export function weeklyReport(people: { name: string; goals: { title: string; st: GoalState }[]; rate: number; done: number; due: number }[]): { title: string; body: string } {
  const lines = people.map((p) => {
    const made = p.goals.filter((g) => g.st.reached).length;
    return `${p.name}: ${p.due ? `${p.done}/${p.due} to-dos (${p.rate}%)` : "no to-dos"}${p.goals.length ? `, ${made} of ${p.goals.length} goal${p.goals.length === 1 ? "" : "s"} made` : ""}`;
  });
  return { title: "Your week in Accountability", body: lines.join(" · ").slice(0, 300) || "A quiet week. Set a goal for next week?" };
}

/** Goals kept with a space are cleaned and limited when read back. */
export function cleanGoalList(v: unknown, spaceId: string): AcctGoal[] {
  if (!Array.isArray(v)) return [];
  return v.filter((g) => g && typeof g === "object" && goalMetric(g.metric) && Number.isSafeInteger(g.who)).slice(0, 60)
    .map((g) => ({ ...g, spaceId, title: str(g.title, 80), ref: str(g.ref, 60), reward: str(g.reward, 120), until: typeof g.until === "string" && DAY.test(g.until) ? g.until : "", archived: g.archived === true, startKg: Number(g.startKg) || 0, target: Number(g.target) || 0 })) as AcctGoal[];
}
export const GOALS_PER_SPACE = 40;

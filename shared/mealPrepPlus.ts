// Meal Prep & Grocery List, brought up to standard (Dec 31, 2026). On top of shared/fitMealPrep.ts:
//   - a recipe planned with its ingredients (from the Recipe Box or the Healthy recipes), so the grocery list buys what
//     the recipe needs, not "2 × serving of Chicken stir-fry";
//   - Prep day: what to cook in bulk, added up across the week;
//   - a weekly prep-day reminder.
import type { FitData, FoodEntry, Meal } from "./fit";
import { aisleOf, groceryFromPrep } from "./fitMealPrep";

/** The plugin's name in the Plugin Store; inside it, the title. */
export const MEAL_PREP_NAME = "Meal Prep & Grocery List";
export type PrepIngredients = Record<string, string[]>;
export type PrepReminder = { on: boolean; day: number; time: string };
export const PREP_REMINDER_DEFAULT: PrepReminder = { on: false, day: 0, time: "16:00" };

export function cleanPrepIngredients(raw: unknown, foodIds: Set<string>): PrepIngredients | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: PrepIngredients = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!foodIds.has(k) || !Array.isArray(v)) continue;
    const lines = v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 160)).filter(Boolean).slice(0, 40);
    if (lines.length) out[k] = lines;
  }
  return Object.keys(out).length ? out : undefined;
}
export function cleanPrepReminder(raw: unknown): PrepReminder | undefined {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!r) return undefined;
  const day = Number(r.day);
  return { on: r.on === true, day: Number.isInteger(day) && day >= 0 && day <= 6 ? day : 0, time: typeof r.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : PREP_REMINDER_DEFAULT.time };
}

/** Plans a recipe on a day of the week: one entry with its numbers for one serving, and its ingredients kept with it. */
export function planRecipe<T extends FitData>(data: T, start: string, r: { id: string; title: string; kcal: number; p: number; c: number; f: number; ingredients: string[]; date: string; meal: Meal; servings: number }): T {
  const cur = data.prep && data.prep.start === start ? data.prep : { start, foods: [] as FoodEntry[] };
  const entry: FoodEntry = { id: r.id, date: r.date, meal: r.meal, name: r.title.slice(0, 120) || "Recipe", kcal: Math.max(0, r.kcal), p: Math.max(0, r.p), c: Math.max(0, r.c), f: Math.max(0, r.f), servings: Math.max(0.25, Math.min(50, r.servings || 1)), serving: "1 serving" };
  const ingredients = { ...((cur as { ingredients?: PrepIngredients }).ingredients ?? {}), ...(r.ingredients.length ? { [r.id]: r.ingredients.slice(0, 40) } : {}) };
  return { ...data, prep: { ...cur, foods: [...cur.foods, entry], ...(Object.keys(ingredients).length ? { ingredients } : {}) } };
}

const plainLine = (l: string) => l.replace(/\s+/g, " ").trim();
/** The week's shopping: a recipe's ingredients (once for each day it's planned), and every other food as before. */
export function groceryFromPlan(prep: { foods: FoodEntry[]; ingredients?: PrepIngredients }) {
  const withList = new Set(Object.keys(prep.ingredients ?? {}));
  const rest = groceryFromPrep(prep.foods.filter((f) => !withList.has(f.id)));
  const lines = new Map<string, { name: string; n: number }>();
  for (const f of prep.foods) for (const l of prep.ingredients?.[f.id] ?? []) {
    const k = plainLine(l).toLowerCase(); const cur = lines.get(k) ?? { name: plainLine(l), n: 0 }; cur.n++; lines.set(k, cur);
  }
  let seq = 0;
  const fromRecipes = [...lines.values()].map((x) => ({ id: `r${Date.now().toString(36)}${(seq++).toString(36)}`, name: x.name.slice(0, 80), qty: x.n > 1 ? `× ${x.n}` : "", aisle: aisleOf(x.name), done: false }));
  return [...rest, ...fromRecipes].sort((a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
}

/** Prep day: each food planned more than once (or in more than one serving), with how much to make and for which days. */
export function prepBatches(foods: FoodEntry[]): { name: string; servings: number; days: string[]; kcal: number }[] {
  const m = new Map<string, { name: string; servings: number; days: Set<string>; kcal: number }>();
  for (const f of foods) { const k = f.name.toLowerCase(); const cur = m.get(k) ?? { name: f.name, servings: 0, days: new Set<string>(), kcal: f.kcal }; cur.servings += f.servings; cur.days.add(f.date); m.set(k, cur); }
  return [...m.values()].filter((x) => x.days.size > 1 || x.servings >= 2).map((x) => ({ name: x.name, servings: Math.round(x.servings * 4) / 4, days: [...x.days].sort(), kcal: x.kcal }))
    .sort((a, b) => b.servings - a.servings || a.name.localeCompare(b.name));
}

/** The next prep-day reminder after `now` (local time), for showing "Next: Sunday at 4:00 PM". */
export function nextPrepReminder(r: PrepReminder, now = new Date()): Date | null {
  if (!r.on) return null;
  const [h, m] = r.time.split(":").map(Number);
  const d = new Date(now); d.setHours(h, m, 0, 0);
  const ahead = (r.day - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + ahead);
  if (d <= now) d.setDate(d.getDate() + 7);
  return d;
}

// ── Prep day as a guided timer (layout D, the owner's pick, Dec 31, 2026) ─────────────────────────────────────────────

/** One step of prep day. `mins` 0: no timer in the recipe; the clock counts up instead. */
export type PrepStep = { id: string; text: string; dish: string; mins: number; done?: boolean };
/** Prep day under way, saved with the rest so it carries on after the app closes. `endsAt`: the step's timer is
 *  running and ends then (ms); `left`: seconds left while paused; `since`: an untimed step's clock started then (ms). */
export type PrepRun = { day: string; steps: PrepStep[]; at: number; endsAt?: number; left?: number; since?: number };
export const MAX_PREP_STEPS = 40;

/** The minutes a recipe step says to wait ("for 2 minutes", "20–25 min", "1 hour"), the longest if a range; 0 if none.
 *  "Overnight" and "at least 4 hours" in the fridge are not timed: nobody stands over those. */
export function stepMinutes(text: string): number {
  const t = text.toLowerCase();
  if (/overnight|refrigerate|at least \d+ hours?/.test(t)) return 0;
  const h = t.match(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(?:hours?|hrs?)\b/);
  const m = t.match(/(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\s*(?:minutes?|mins?)\b/);
  const mins = (h ? Number(h[2] ?? h[1]) * 60 : 0) + (m ? Number(m[2] ?? m[1]) : 0);
  return Math.min(600, Math.round(mins));
}

/** Prep day's steps from the week's plan: each planned recipe once, with its own steps (and how many servings to make),
 *  then each other food planned on more than one day or in more than one serving, then portioning it all out. */
export function prepSteps(prep: { foods: FoodEntry[]; ingredients?: PrepIngredients } | undefined, recipes: readonly { name: string; steps: string[] }[]): PrepStep[] {
  if (!prep?.foods.length) return [];
  const byName = new Map(recipes.map((r) => [r.name.toLowerCase(), r]));
  const servings = new Map<string, number>();
  for (const f of prep.foods) servings.set(f.name.toLowerCase(), (servings.get(f.name.toLowerCase()) ?? 0) + f.servings);
  const out: PrepStep[] = [];
  const seen = new Set<string>();
  const amount = (n: number) => (n >= 2 ? ` (${Math.round(n * 4) / 4} servings)` : "");
  for (const f of prep.foods) {
    const k = f.name.toLowerCase();
    if (seen.has(k)) continue;
    const r = byName.get(k);
    if (!r && !prep.ingredients?.[f.id]) continue;
    seen.add(k);
    const steps = r?.steps.length ? r.steps : [`Make ${f.name}`];
    steps.forEach((s, i) => out.push({ id: `${k}:${i}`, text: i === 0 ? `${s.replace(/\.$/, "")}${amount(servings.get(k)!)}` : s.replace(/\.$/, ""), dish: f.name, mins: stepMinutes(s) }));
  }
  for (const b of prepBatches(prep.foods)) if (!seen.has(b.name.toLowerCase())) { seen.add(b.name.toLowerCase()); out.push({ id: `${b.name.toLowerCase()}:batch`, text: `Make ${b.name}, ${b.servings} servings`, dish: b.name, mins: 0 }); }
  if (!out.length) return [];
  const boxes = prep.foods.filter((f) => seen.has(f.name.toLowerCase())).reduce((t, f) => t + Math.ceil(f.servings), 0);
  out.push({ id: "portion", text: `Portion into ${boxes} container${boxes === 1 ? "" : "s"}`, dish: "", mins: 0 });
  return out.slice(0, MAX_PREP_STEPS);
}

/** "about 2 hours", "about 45 min", or "" when no step is timed. */
export function prepLength(steps: readonly PrepStep[]): string {
  const m = steps.reduce((t, s) => t + s.mins, 0);
  if (!m) return "";
  if (m < 60) return `about ${m} min`;
  const h = Math.round(m / 30) / 2;
  return `about ${h} hour${h === 1 ? "" : "s"}`;
}

/** The dishes of prep day, for "Chili, chicken, rice · about 2 hours". */
export const prepDishes = (steps: readonly PrepStep[]) => [...new Set(steps.map((s) => s.dish).filter(Boolean))];

export function startPrep(steps: PrepStep[], day: string, now = Date.now()): PrepRun {
  const s = steps.map((x) => ({ ...x, done: false }));
  return { day, steps: s, at: 0, ...(s[0]?.mins ? { left: s[0].mins * 60 } : { since: now }) };
}

/** Where the current step's clock is: seconds left (timed) or seconds gone (untimed), and whether it's running. */
export function prepClock(run: PrepRun, now = Date.now()): { step: PrepStep | undefined; timed: boolean; secs: number; running: boolean; over: boolean; total: number } {
  const step = run.steps[run.at];
  const timed = !!step && (step.mins > 0 || run.endsAt !== undefined || run.left !== undefined) && run.since === undefined;
  if (!step) return { step, timed: false, secs: 0, running: false, over: false, total: 0 };
  if (!timed) return { step, timed, secs: run.since ? Math.max(0, Math.floor((now - run.since) / 1000)) : 0, running: !!run.since, over: false, total: 0 };
  const total = Math.max(step.mins * 60, run.left ?? 0, run.endsAt ? Math.ceil((run.endsAt - now) / 1000) : 0);
  const secs = run.endsAt !== undefined ? Math.max(0, Math.ceil((run.endsAt - now) / 1000)) : (run.left ?? step.mins * 60);
  return { step, timed, secs, running: run.endsAt !== undefined && secs > 0, over: run.endsAt !== undefined && secs === 0, total };
}

/** Start or pause the current step's timer (an untimed step's clock keeps counting; it only starts). */
export function togglePrep(run: PrepRun, now = Date.now()): PrepRun {
  const c = prepClock(run, now);
  if (!c.timed) return run.since ? run : { ...run, since: now };
  if (run.endsAt !== undefined) { const { endsAt: _e, ...rest } = run; return { ...rest, left: c.secs }; }
  const { left: _l, ...rest } = run;
  return { ...rest, endsAt: now + (c.secs || 60) * 1000 };
}

/** +1 min on a timed step; on an untimed one it starts a timer of that many minutes. */
export function addPrepMinutes(run: PrepRun, mins: number, now = Date.now()): PrepRun {
  const c = prepClock(run, now);
  if (!c.timed) { const { since: _s, ...rest } = run; return { ...rest, endsAt: now + mins * 60_000 }; }
  if (run.endsAt !== undefined) return { ...run, endsAt: Math.max(run.endsAt, now) + mins * 60_000 };
  return { ...run, left: c.secs + mins * 60 };
}

/** Marks the current step done and moves to the next one not done; its timer waits to be started. */
export function nextPrep(run: PrepRun, now = Date.now()): PrepRun {
  const steps = run.steps.map((s, i) => (i === run.at ? { ...s, done: true } : s));
  const at = steps.findIndex((s) => !s.done);
  const { endsAt: _e, left: _l, since: _s, ...rest } = run;
  if (at < 0) return { ...rest, steps, at: steps.length };
  return { ...rest, steps, at, ...(steps[at].mins ? { left: steps[at].mins * 60 } : { since: now }) };
}

/** Tapping a step in the list: done ↔ not done, or jump to it. */
export function checkPrepStep(run: PrepRun, i: number, now = Date.now()): PrepRun {
  if (i === run.at) return nextPrep(run, now);
  const steps = run.steps.map((s, j) => (j === i ? { ...s, done: !s.done } : s));
  if (run.at >= steps.length && !steps[i].done) { const { endsAt: _e, left: _l, since: _s, ...rest } = run; return { ...rest, steps, at: i, ...(steps[i].mins ? { left: steps[i].mins * 60 } : { since: now }) }; }
  return { ...run, steps };
}

export function cleanPrepRun(raw: unknown): PrepRun | undefined {
  const r = raw && typeof raw === "object" ? (raw as Record<string, any>) : null;
  if (!r || !Array.isArray(r.steps) || typeof r.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) return undefined;
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const steps: PrepStep[] = r.steps.slice(0, MAX_PREP_STEPS).filter((s: any) => s && typeof s.text === "string" && s.text.trim())
    .map((s: any, i: number) => ({ id: str(s.id, 160) || String(i), text: str(s.text, 240), dish: str(s.dish, 120), mins: Math.max(0, Math.min(600, Math.round(Number(s.mins) || 0))), ...(s.done === true ? { done: true } : {}) }));
  if (!steps.length) return undefined;
  const at = Math.max(0, Math.min(steps.length, Math.round(Number(r.at) || 0)));
  const ms = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 1e12 && Number(v) < 1e13 ? Math.round(Number(v)) : undefined);
  const endsAt = ms(r.endsAt), since = ms(r.since);
  const left = Number.isFinite(Number(r.left)) && Number(r.left) >= 0 ? Math.min(36000, Math.round(Number(r.left))) : undefined;
  return { day: r.day, steps, at, ...(endsAt ? { endsAt } : left !== undefined ? { left } : since ? { since } : {}) };
}

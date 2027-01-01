// Meal Prep & Grocery List, brought up to standard (Dec 31, 2026). On top of shared/fitMealPrep.ts:
//   - a recipe planned with its ingredients (from the Recipe Box or the Healthy recipes), so the grocery list buys what
//     the recipe needs, not "2 × serving of Chicken stir-fry";
//   - Prep day: what to cook in bulk, added up across the week;
//   - a weekly prep-day reminder.
import type { FitData, FoodEntry, Meal } from "./fit";
import { aisleOf, groceryFromPrep } from "./fitMealPrep";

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

// Food Diary, brought up to standard (the owner, Dec 31, 2026: "keep food diary plugin separate from recipes but the
// ability to send recipes from the recipe plugin to food diary for tracking, allow users to edit and make it a daily
// meal etc / I want more features than my fitness pal"). Plain logic on FitData (shared/fit.ts), tested:
//   - daily meals: food that logs itself on the days picked (a breakfast you have every weekday), never twice a day;
//   - editing an entry: name, servings, the numbers for one serving, and which meal;
//   - a recipe from the Recipe Box as a diary entry, with its numbers for one serving.
import type { FitData, FoodEntry, FoodNutrients, Meal, SavedMeal } from "./fit";

export type DailyMeal = { id: string; name: string; meal: Meal; items: SavedMeal["items"]; days: number[]; on: boolean };
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;
export const MAX_DAILY_MEALS = 30;
const MEAL_IDS: readonly Meal[] = ["breakfast", "lunch", "dinner", "snack"];

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const num = (v: unknown, lo: number, hi: number, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x * 10) / 10)) : d; };
const item = (f: any): SavedMeal["items"][number] => ({ name: str(f?.name, 120) || "Food", kcal: num(f?.kcal, 0, 10000), p: num(f?.p, 0, 1000), c: num(f?.c, 0, 1500), f: num(f?.f, 0, 1000), servings: num(f?.servings, 0.05, 50, 1), ...(f?.serving ? { serving: str(f.serving, 60) } : {}) });

export function cleanDailyMeals(raw: unknown): DailyMeal[] {
  if (!Array.isArray(raw)) return [];
  const out: DailyMeal[] = [], ids = new Set<string>();
  for (const r of raw) {
    const id = str(r?.id, 40);
    if (!id || ids.has(id) || !Array.isArray(r?.items) || !r.items.length) continue;
    ids.add(id);
    const days = Array.isArray(r.days) ? [...new Set(r.days.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() as number[] : [...ALL_DAYS];
    out.push({ id, name: str(r.name, 60) || "Daily meal", meal: MEAL_IDS.includes(r.meal) ? r.meal : "breakfast", items: r.items.slice(0, 30).map(item), days: days.length ? days : [...ALL_DAYS], on: r.on !== false });
    if (out.length >= MAX_DAILY_MEALS) break;
  }
  return out;
}

const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay();
/** The entry id a daily meal's item gets on a day, so it is only ever logged once that day (and not again if deleted). */
export const dailyEntryId = (mealId: string, date: string, i: number) => `dm-${mealId}-${date}-${i}`;

/** What the daily meals add on `date`: each one that's on, for that weekday, not logged (or deleted) there yet. */
export function dailyMealsDue(data: Pick<FitData, "foods"> & { dailyMeals?: DailyMeal[]; dailySkipped?: string[] }, date: string): FoodEntry[] {
  const have = new Set(data.foods.map((f) => f.id));
  const skipped = new Set(data.dailySkipped ?? []);
  const wd = weekday(date), out: FoodEntry[] = [];
  for (const m of data.dailyMeals ?? []) {
    if (!m.on || !m.days.includes(wd)) continue;
    m.items.forEach((it, i) => { const id = dailyEntryId(m.id, date, i); if (!have.has(id) && !skipped.has(id)) out.push({ ...it, id, date, meal: m.meal }); });
  }
  return out;
}
/** Logs today's daily meals (null when there's nothing to add). */
export function withDailyMeals<T extends FitData & { dailyMeals?: DailyMeal[]; dailySkipped?: string[] }>(data: T, date: string): T | null {
  const due = dailyMealsDue(data, date);
  return due.length ? { ...data, foods: [...data.foods, ...due] } : null;
}
/** Deleting a daily meal's entry remembers it for that day, so it doesn't come straight back. */
export function removeEntry<T extends FitData & { dailySkipped?: string[] }>(data: T, id: string): T {
  const skip = id.startsWith("dm-") ? { dailySkipped: [...(data.dailySkipped ?? []), id].slice(-200) } : {};
  return { ...data, ...skip, foods: data.foods.filter((f) => f.id !== id) };
}

export type EntryPatch = Partial<Pick<FoodEntry, "name" | "kcal" | "p" | "c" | "f" | "servings" | "serving" | "meal">>;
export function editEntry<T extends FitData>(data: T, id: string, patch: EntryPatch): T {
  return { ...data, foods: data.foods.map((f) => (f.id !== id ? f : {
    ...f,
    ...(patch.name !== undefined ? { name: str(patch.name, 120) || f.name } : {}),
    ...(patch.kcal !== undefined ? { kcal: num(patch.kcal, 0, 10000) } : {}),
    ...(patch.p !== undefined ? { p: num(patch.p, 0, 1000) } : {}),
    ...(patch.c !== undefined ? { c: num(patch.c, 0, 1500) } : {}),
    ...(patch.f !== undefined ? { f: num(patch.f, 0, 1000) } : {}),
    ...(patch.servings !== undefined ? { servings: num(patch.servings, 0.05, 50, f.servings) } : {}),
    ...(patch.serving !== undefined ? { serving: str(patch.serving, 60) || undefined } : {}),
    ...(patch.meal && MEAL_IDS.includes(patch.meal) ? { meal: patch.meal } : {}),
  })) };
}

/** Makes an entry (or a recipe) a daily meal on the days picked. */
export function addDailyMeal<T extends FitData & { dailyMeals?: DailyMeal[] }>(data: T, m: Omit<DailyMeal, "on"> & { on?: boolean }): T {
  const list = cleanDailyMeals([...(data.dailyMeals ?? []).filter((x) => x.id !== m.id), { ...m, on: m.on ?? true }]);
  return { ...data, dailyMeals: list };
}

/** A recipe's numbers for one serving, read from tags like "420 cal a serving", "32 g protein" when it has them. */
export function recipeNumbers(tags: readonly string[]): { kcal?: number; p?: number; c?: number; f?: number } {
  const t = tags.join(" · ");
  const get = (re: RegExp) => { const m = re.exec(t); return m ? Number(m[1]) : undefined; };
  return { kcal: get(/(\d+(?:\.\d+)?)\s*cal\b/i), p: get(/(\d+(?:\.\d+)?)\s*g protein/i), c: get(/(\d+(?:\.\d+)?)\s*g carbs/i), f: get(/(\d+(?:\.\d+)?)\s*g fat/i) };
}

/** A recipe as a diary entry: its name, the servings eaten, and the numbers for one serving. */
export function entryFromRecipe(r: { title: string; kcal: number; p: number; c: number; f: number }, opts: { id: string; date: string; meal: Meal; servings: number }): FoodEntry {
  return { id: opts.id, date: opts.date, meal: MEAL_IDS.includes(opts.meal) ? opts.meal : "dinner", name: str(r.title, 120) || "Recipe", kcal: num(r.kcal, 0, 10000), p: num(r.p, 0, 1000), c: num(r.c, 0, 1500), f: num(r.f, 0, 1000), servings: num(opts.servings, 0.05, 50, 1), serving: "1 serving" };
}

/** The meal a time of day suggests, for a recipe sent to the diary. */
export const mealNow = (h = new Date().getHours()): Meal => (h < 11 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack");

// ── Food Diary, layout B (the owner's pick, Dec 31, 2026: "must beat MyFitnessPal") ──────────────────────────────

/** Every nutrient the diary shows, with its daily value (FDA 2020 labels). `limit`: stay under it. */
export const NUTRIENTS: { key: keyof FoodNutrients; label: string; unit: "g" | "mg" | "µg"; dv: number; limit?: boolean; pct?: boolean }[] = [
  { key: "fiber", label: "Fiber", unit: "g", dv: 28 },
  { key: "sugar", label: "Sugar", unit: "g", dv: 50, limit: true },
  { key: "sodium", label: "Sodium", unit: "mg", dv: 2300, limit: true },
  { key: "satFat", label: "Saturated fat", unit: "g", dv: 20, limit: true },
  { key: "potassium", label: "Potassium", unit: "mg", dv: 4700 },
  { key: "vitC", label: "Vitamin C", unit: "mg", dv: 90, pct: true },
  { key: "vitD", label: "Vitamin D", unit: "µg", dv: 20, pct: true },
  { key: "calcium", label: "Calcium", unit: "mg", dv: 1300, pct: true },
  { key: "iron", label: "Iron", unit: "mg", dv: 18, pct: true },
];

/** The day's nutrients from everything logged that carries them, and how many of the day's foods had a label. */
export function dayNutrients(foods: readonly FoodEntry[], date: string): { total: FoodNutrients; known: number; of: number } {
  const day = foods.filter((f) => f.date === date);
  const total: FoodNutrients = {};
  let known = 0;
  for (const f of day) {
    if (!f.n) continue;
    known++;
    for (const [k, v] of Object.entries(f.n) as [keyof FoodNutrients, number][]) total[k] = Math.round(((total[k] ?? 0) + v * f.servings) * 10) / 10;
  }
  return { total, known, of: day.length };
}

/** "18 g", "1,640 mg", "88%". */
export function nutrientText(key: keyof FoodNutrients, v: number | undefined): string {
  const n = NUTRIENTS.find((x) => x.key === key)!;
  if (v === undefined) return "—";
  if (n.pct) return `${Math.round((v / n.dv) * 100)}%`;
  return `${Math.round(v).toLocaleString("en-US")} ${n.unit}`;
}

const MET: Record<string, number> = { run: 9.8, walk: 3.5, hike: 6, bike: 7.5, ride: 7.5, swim: 7 };
/** Calories burned by the day's workouts and GPS runs, walks and hikes (MET × kg × hours), added back to the day's
 *  budget like MyFitnessPal does. Strength workouts count 5 METs. */
export function exerciseKcal(data: Pick<FitData, "workouts"> & { runs?: { date: string; kind: string; secs: number }[] }, date: string, kg = 75): number {
  const w = data.workouts.filter((x) => x.date.slice(0, 10) === date).reduce((t, x) => t + 5 * kg * (x.secs / 3600), 0);
  const r = (data.runs ?? []).filter((x) => x.date.slice(0, 10) === date).reduce((t, x) => t + (MET[x.kind] ?? 6) * kg * (x.secs / 3600), 0);
  return Math.round(w + r);
}

/** Goal − food + exercise: what's left today. */
export const caloriesLeft = (goal: number, food: number, exercise: number) => Math.round(goal - food + exercise);

/** The calories eaten each of the 7 days ending on `end` (oldest first), for the week report. */
export function weekCalories(foods: readonly FoodEntry[], end: string): { date: string; kcal: number }[] {
  const out: { date: string; kcal: number }[] = [];
  const e = new Date(`${end}T12:00:00Z`);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(e); d.setUTCDate(e.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    out.push({ date: key, kcal: Math.round(foods.filter((f) => f.date === key).reduce((t, f) => t + f.kcal * f.servings, 0)) });
  }
  return out;
}

/** Days in a row with something logged, counting back from today (or yesterday, if today has nothing yet). */
export function logStreak(foods: readonly FoodEntry[], today: string): number {
  const days = new Set(foods.map((f) => f.date));
  const d = new Date(`${today}T12:00:00Z`);
  if (!days.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (days.has(d.toISOString().slice(0, 10)) && n < 3650) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}

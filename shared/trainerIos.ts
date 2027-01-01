// What Personal Trainer Hub's client page shows (layouts D and C, Dec 31, 2026): this week's program, steps and weight.
import { fromKg, type Units } from "./fit";
import type { Assigned } from "./coach";

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The workouts on the client's calendar this week (Sunday to Saturday), in order. */
export function weekProgram(assigned: Assigned[], now = new Date()): Assigned[] {
  const start = new Date(now); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() - start.getDay());
  const end = new Date(start); end.setDate(end.getDate() + 6);
  const a = key(start), b = key(end);
  return assigned.filter((w) => w.date >= a && w.date <= b).sort((x, y) => x.date.localeCompare(y.date));
}

/** "Squat 5×5, RDL 3×8": the first exercises of a workout. */
export function workoutLine(w: { items: { name: string; sets: number; reps: string }[] }, max = 2): string {
  return w.items.slice(0, max).map((i) => `${i.name} ${i.sets}×${i.reps}`).join(", ") + (w.items.length > max ? ` +${w.items.length - max}` : "");
}

/** Average daily steps over the last `days` days that have any, or null. */
export function stepsAverage(steps: Record<string, number>, days = 7, now = new Date()): number | null {
  const since = new Date(now); since.setDate(since.getDate() - days + 1);
  const vals = Object.entries(steps).filter(([d, n]) => d >= key(since) && n > 0).map(([, n]) => n);
  return vals.length ? Math.round(vals.reduce((t, n) => t + n, 0) / vals.length) : null;
}

/** "7.2k" for 7,240. */
export const shortCount = (n: number) => (n >= 1000 ? `${(Math.round(n / 100) / 10).toString().replace(/\.0$/, "")}k` : String(n));

/** Weight change over the last `days` days in the client's units (+1.2 or -3.4), or null without two weigh-ins. */
export function weightChange(weights: { date: string; kg: number }[], units: Units, days = 30, now = new Date()): number | null {
  const since = new Date(now); since.setDate(since.getDate() - days);
  const w = weights.filter((x) => x.date >= key(since)).sort((x, y) => x.date.localeCompare(y.date));
  if (w.length < 2) return null;
  return Math.round(fromKg(w[w.length - 1].kg - w[0].kg, units) * 10) / 10;
}

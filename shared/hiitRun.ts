// HIIT & Intervals (layout C) and Running & Trails (layout B), the owner's picks on the canvas, Jan 1, 2027: what each
// card and dashboard says, worked out from the sessions, timers and runs themselves.
import type { Session } from "./fitSessions";
import type { IntervalTimer } from "./fitTimers";

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/** A treadmill workout's line: "9.0 / 3.5 mph", "Incline to 12%", or "6.0 → 9.0 → 6.0 mph". */
export function hiitLine(s: Session): string {
  const work = s.phases.filter((p) => p.kind === "work"), rest = s.phases.filter((p) => p.kind === "rest");
  const inclines = s.phases.map((p) => p.incline ?? 0), topIncline = Math.max(0, ...inclines);
  const speeds = work.map((p) => p.speed ?? 0).filter(Boolean);
  if (topIncline >= 5 && (!speeds.length || new Set(speeds).size <= 1)) return `Incline to ${topIncline}%`;
  if (speeds.length && new Set(speeds).size > 2) { const lo = Math.min(...speeds), hi = Math.max(...speeds); return `${one(lo)} → ${one(hi)} → ${one(lo)} mph`; }
  const fast = speeds.length ? Math.max(...speeds) : 0, slow = rest.find((p) => p.speed)?.speed ?? 0;
  return fast ? (slow ? `${one(fast)} / ${one(slow)} mph` : `${one(fast)} mph`) : s.equipment;
}

/** An interval timer's line: "8 × 20s / 10s", "Every minute, 12", "3 × 6 rounds". */
export function timerLine(t: IntervalTimer): string {
  if (!t.rest && t.work === 60) return `Every minute, ${t.rounds}`;
  if (t.sets > 1) return `${t.sets} × ${t.rounds} rounds`;
  return `${t.rounds} × ${t.work}s${t.rest ? ` / ${t.rest}s` : ""}`;
}

export const METERS_PER_MILE = 1609.344;
/** Miles (or km) run in the 7 days up to now. */
export function weekDistance(runs: { date: string; meters: number }[], unit: "mi" | "km", now = Date.now()): number {
  const from = now - 7 * 864e5;
  const m = runs.filter((r) => Date.parse(r.date) >= from).reduce((t, r) => t + r.meters, 0);
  return m / (unit === "mi" ? METERS_PER_MILE : 1000);
}

/** The next Couch to 5K run: the first one not done, in order (week, then day). */
export function nextC25k(list: Session[], done: Set<string>): Session | undefined {
  return [...list].sort((a, b) => (a.week ?? 0) - (b.week ?? 0) || (a.day ?? 0) - (b.day ?? 0)).find((s) => !done.has(s.id));
}

/** "Run 90 s, walk 2 min × 6": a Couch to 5K run's pattern from its phases. */
export function c25kPattern(s: Session): string {
  const work = s.phases.filter((p) => p.kind === "work"), rest = s.phases.filter((p) => p.kind === "rest");
  if (!work.length) return s.blurb;
  const t = (secs: number) => (secs % 60 ? (secs < 60 ? `${secs} s` : `${Math.floor(secs / 60)} min ${secs % 60} s`) : `${secs / 60} min`);
  const same = work.every((p) => p.secs === work[0].secs);
  if (same && rest.length) return `Run ${t(work[0].secs)}, walk ${t(rest[0].secs)} × ${work.length}`;
  if (work.length === 1) return `Run ${t(work[0].secs)}`;
  return work.map((p) => t(p.secs)).join(", ") + " runs";
}

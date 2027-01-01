// Yoga, brought up to standard (Dec 31, 2026). On top of the guided flows (shared/fitSessions.ts):
//   - Build a flow: pick how long, a focus and a level, and a new flow is put together from the poses of the flows
//     that fit, left and right sides kept together, opening with breath and ending in rest;
//   - a 30-day challenge, one flow a day, in an order that builds;
//   - favorite flows, and a daily yoga reminder at a chosen time.
import { SESSION_BY_ID, sessionSecs, type Phase, type Session } from "./fitSessions";

export type YogaFocus = "all" | "hips" | "back" | "core" | "flexibility" | "energy" | "relax";
export type YogaPlan = { favs: string[]; challenge?: { start: string }; remind?: { on: boolean; time: string } };
export const YOGA_FOCUS: readonly { id: YogaFocus; label: string; flows: string[] }[] = [
  { id: "all", label: "Full body", flows: ["yoga-morning", "yoga-flex", "yoga-power", "yoga-hips", "yoga-back", "yoga-core"] },
  { id: "hips", label: "Hips", flows: ["yoga-hips", "yoga-runner"] },
  { id: "back", label: "Back", flows: ["yoga-back", "yoga-lifter"] },
  { id: "core", label: "Core", flows: ["yoga-core", "yoga-power"] },
  { id: "flexibility", label: "Flexibility", flows: ["yoga-flex", "yoga-runner", "yoga-hips"] },
  { id: "energy", label: "Energy", flows: ["yoga-morning", "yoga-power"] },
  { id: "relax", label: "Relax", flows: ["yoga-bedtime", "yoga-back", "yoga-flex"] },
];
export const YOGA_LENGTHS = [10, 20, 30, 45] as const;

/** A day's number, for a different flow each day with the same choices. */
const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T12:00:00Z`) / 864e5);
const isSide = (name: string) => /, (left|right)$/i.test(name);
const baseOf = (name: string) => name.replace(/, (left|right)$/i, "");

/** Poses from the flows that fit the focus, as groups (a left and its right together), without repeats. */
function poseGroups(focus: YogaFocus): Phase[][] {
  const flows = (YOGA_FOCUS.find((f) => f.id === focus) ?? YOGA_FOCUS[0]).flows.map((id) => SESSION_BY_ID.get(id)).filter(Boolean) as Session[];
  const seen = new Set<string>(), groups: Phase[][] = [];
  for (const s of flows) for (let i = 0; i < s.phases.length; i++) {
    const p = s.phases[i];
    // Rest and breathing poses open and close a flow; they don't go in the middle.
    if (p.kind !== "pose" || seen.has(baseOf(p.name)) || /corpse|savasana|final rest|breathing|legs up/i.test(p.name)) continue;
    seen.add(baseOf(p.name));
    if (!isSide(p.name)) { groups.push([p]); continue; }
    // Both sides, always: the other side from the flow it's in, or the same pose mirrored.
    const side = /left$/i.test(p.name) ? "left" : "right", other = side === "left" ? "right" : "left";
    const twin = s.phases.find((x) => x.kind === "pose" && x.name.toLowerCase() === `${baseOf(p.name)}, ${other}`.toLowerCase());
    const mirror: Phase = twin ?? { ...p, name: `${baseOf(p.name)}, ${other}`, cue: "Same on the other side." };
    groups.push(side === "left" ? [p, mirror] : [mirror, p].map((x, j) => (j === 0 && !twin ? { ...x, cue: p.cue } : j === 1 && !twin ? { ...x, cue: "Same on the other side." } : x)));
  }
  return groups;
}

/** A new flow for the length, focus and level picked. Same choices on the same day give the same flow. */
export function buildFlow(opts: { minutes: number; focus: YogaFocus; level: Session["level"]; date: string }): Session {
  const target = Math.max(5, Math.min(90, opts.minutes)) * 60;
  const hold = opts.level === "Beginner" ? 0.85 : opts.level === "Advanced" ? 1.25 : 1;
  const groups = poseGroups(opts.focus);
  const open: Phase = { name: "Seated breathing", secs: 60, kind: "pose", cue: "Sit tall. Breathe in slowly through your nose, and out a little longer." };
  const rest: Phase = { name: "Final rest", secs: target >= 1800 ? 180 : 120, kind: "still", cue: "Lie on your back, arms by your sides. Let everything go." };
  const phases: Phase[] = [open];
  let used = open.secs + rest.secs;
  const start = groups.length ? dayNumber(opts.date) % groups.length : 0;
  for (let k = 0; groups.length && used < target - 20 && k < groups.length * 4; k++) {
    const g = groups[(start + k) % groups.length].map((p) => ({ ...p, secs: Math.round((p.secs * hold) / 5) * 5 }));
    const secs = g.reduce((n, p) => n + p.secs, 0);
    if (used + secs > target + 30 && phases.length > 3) break;
    phases.push(...g); used += secs;
  }
  phases.push(rest);
  const focus = YOGA_FOCUS.find((f) => f.id === opts.focus)?.label ?? "Full body";
  return { id: `yoga-built-${opts.focus}-${opts.minutes}-${opts.level.toLowerCase()}-${opts.date}`, name: `${focus} flow`, category: "yoga", level: opts.level, equipment: "Mat",
    blurb: `${Math.round(used / 60)} minutes for your ${focus.toLowerCase()}, made for you today.`, phases };
}
export const builtMinutes = (s: Session) => Math.round(sessionSecs(s) / 60);

/** The 30-day challenge: gentle first, longer and stronger as it goes, with rest-style days in between. */
export const CHALLENGE_ORDER = ["yoga-morning", "yoga-back", "yoga-hips", "yoga-bedtime", "yoga-flex", "yoga-core", "yoga-runner", "yoga-morning", "yoga-lifter", "yoga-bedtime",
  "yoga-hips", "yoga-power", "yoga-back", "yoga-flex", "yoga-bedtime", "yoga-core", "yoga-runner", "yoga-power", "yoga-hips", "yoga-bedtime",
  "yoga-flex", "yoga-lifter", "yoga-core", "yoga-morning", "yoga-bedtime", "yoga-power", "yoga-hips", "yoga-flex", "yoga-core", "yoga-power"] as const;

/** Where the challenge is: today's day number (1–30), the flow for it, and which days are done. A day counts when a
 *  yoga flow was finished on it. */
export function challengeDay(plan: YogaPlan | undefined, doneDays: Set<string>, today: string): { day: number; flow: string; done: number; finished: boolean } | null {
  const start = plan?.challenge?.start;
  if (!start || start > today) return null;
  let done = 0;
  for (let i = 0; i < 30; i++) { const d = new Date(`${start}T12:00:00`); d.setDate(d.getDate() + i); const k = d.toLocaleDateString("en-CA"); if (k > today) break; if (doneDays.has(k)) done++; }
  const day = Math.min(30, done + (doneDays.has(today) ? 0 : 1));
  return { day, flow: CHALLENGE_ORDER[day - 1], done, finished: done >= 30 };
}

export function cleanYogaPlan(raw: unknown): YogaPlan | undefined {
  const r = raw && typeof raw === "object" ? (raw as Record<string, any>) : null;
  if (!r) return undefined;
  const favs = Array.isArray(r.favs) ? [...new Set(r.favs.filter((x: unknown): x is string => typeof x === "string" && /^yoga-[\w-]{1,60}$/.test(x)))].slice(0, 40) as string[] : [];
  const challenge = r.challenge && typeof r.challenge.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.challenge.start) ? { start: r.challenge.start } : undefined;
  const remind = r.remind && typeof r.remind === "object" ? { on: r.remind.on === true, time: typeof r.remind.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.remind.time) ? r.remind.time : "07:00" } : undefined;
  return favs.length || challenge || remind ? { favs, ...(challenge ? { challenge } : {}), ...(remind ? { remind } : {}) } : undefined;
}

// ── The owner's pick, Dec 31, 2026: D as home (today's flow) and C as the menu (flows by time of day) ──
export type YogaShelf = "morning" | "stretch" | "strength" | "sleep";
/** C's chips: flows by the part of the day they're for. */
export const YOGA_SHELVES: Record<YogaShelf, string[]> = {
  morning: ["yoga-morning", "yoga-power"],
  stretch: ["yoga-flex", "yoga-hips", "yoga-back", "yoga-runner", "yoga-lifter"],
  strength: ["yoga-power", "yoga-core"],
  sleep: ["yoga-bedtime"],
};
/** The flow for right now: the challenge's day, else one that fits the time of day (a favorite at midday). */
export function yogaToday(list: Session[], challengeFlow: string | undefined, hour: number, favs: string[]): Session {
  if (challengeFlow && SESSION_BY_ID.get(challengeFlow)) return SESSION_BY_ID.get(challengeFlow)!;
  const id = hour < 11 ? "yoga-morning" : hour >= 20 ? "yoga-bedtime" : favs.find((f) => list.some((x) => x.id === f)) ?? (hour < 16 ? "yoga-back" : "yoga-flex");
  return list.find((x) => x.id === id) ?? list[0];
}

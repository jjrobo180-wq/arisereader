// The program library (Dec 11, 2026; the owner: "add 100 more high quality programs categorized by gender,
// goals, experience, length, using YouTube videos, instructions"). 30 for women, 30 for men, 40 for anyone.
// Every exercise is from the catalog, so each one plays its YouTube form video and shows its cues; each
// program has "how" instructions (warm-up, progression, deloads). Programs' filters are below.
// Dec 12, 2026 (the owner: "add 200 more different, quality, fill in every category"): 50 more for women,
// 50 more for men and 100 more for anyone, across every goal, level and length.
import type { Program, ProgramFor, ProgramGoal } from "./fit";
import { WOMEN_PROGRAMS } from "./fitProgramsWomen";
import { MEN_PROGRAMS } from "./fitProgramsMen";
import { ANYONE_PROGRAMS } from "./fitProgramsAnyone";
import { WOMEN_PROGRAMS_2 } from "./fitProgramsWomen2";
import { MEN_PROGRAMS_2 } from "./fitProgramsMen2";
import { ANYONE_PROGRAMS_2 } from "./fitProgramsAnyone2";
import { ANYONE_PROGRAMS_3 } from "./fitProgramsAnyone3";

export const MORE_PROGRAMS: Program[] = [...WOMEN_PROGRAMS, ...MEN_PROGRAMS, ...ANYONE_PROGRAMS,
  ...WOMEN_PROGRAMS_2, ...MEN_PROGRAMS_2, ...ANYONE_PROGRAMS_2, ...ANYONE_PROGRAMS_3];

/** The goal the first 13 programs (written before the library) are filed under. */
const FIRST_GOALS: Record<string, ProgramGoal> = {
  "iron-progression": "Build muscle", "starter-strength": "Get stronger", "five-by-five": "Get stronger", ppl: "Build muscle", "upper-lower": "Build muscle",
  "hypertrophy-4": "Build muscle", "dumbbell-only": "Get fit", "home-bodyweight": "Get fit", "glutes-legs": "Glutes & legs", powerbuilding: "Get stronger",
  kettlebell: "Lose fat", "run-5k": "Cardio", "core-mobility": "Mobility & core",
};
export const programGoal = (p: Program): ProgramGoal => p.focus ?? FIRST_GOALS[p.id] ?? "Get fit";

export type ProgramLength = "short" | "mid" | "long";
export const PROGRAM_LENGTHS: { id: ProgramLength; label: string }[] = [
  { id: "short", label: "4–6 weeks" }, { id: "mid", label: "8–10 weeks" }, { id: "long", label: "12+ weeks" },
];
export const programLength = (p: Program): ProgramLength => (p.weeks <= 6 ? "short" : p.weeks <= 10 ? "mid" : "long");

/** "Women", "Men" or "Anyone" (no `for`). */
export const programFor = (p: Program): ProgramFor | "Anyone" => p.for ?? "Anyone";

export type ProgramFilter = { who?: ProgramFor | "Anyone"; goal?: ProgramGoal; level?: Program["level"]; length?: ProgramLength };
export function filterPrograms(list: Program[], f: ProgramFilter): Program[] {
  return list.filter((p) => (!f.who || programFor(p) === f.who) && (!f.goal || programGoal(p) === f.goal)
    && (!f.level || p.level === f.level) && (!f.length || programLength(p) === f.length));
}

/** The line over a program's name: "For women · Beginner · Glutes & legs". */
export const programTag = (p: Program) => `${p.for ? `For ${p.for.toLowerCase()} · ` : ""}${p.level} · ${p.goal}`;

/** "1200s" → "20 min", "45s" → "45 sec"; anything else as it is. */
export function fmtReps(reps: string): string {
  const m = /^(\d+)s$/.exec(reps); if (!m) return reps;
  const n = Number(m[1]);
  return n >= 120 && n % 60 === 0 ? `${n / 60} min` : n >= 120 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")} min` : `${n} sec`;
}

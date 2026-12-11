// How the program library (shared/fitPrograms*.ts) is written: one line per workout day,
// "exercise setsxreps rest | note", so a hundred programs stay readable and easy to check.
//   "back-squat 4x6-8 150 | 2 reps left in the tank; bulgarian-split-squat 3x10 90 | each leg"
// Reps are a number ("5"), a range ("8-12"), a time ("45s") or "AMRAP" (shared/fit.ts repRange reads them).
// Rest is in seconds (90 when left out). Every exercise is one in the catalog (shared/fit.ts), so every one
// has its YouTube form video (shared/fitVideos.ts) and written cues; tests/fit-programs.test.ts checks all of it.
import type { Program, ProgramFor, ProgramGoal, ProgramItem } from "./fit";

export type ProgramSpec = {
  id: string; name: string; for?: ProgramFor; level: Program["level"]; focus: ProgramGoal;
  weeks: number; perWeek: number; gear: string; blurb: string;
  /** How to run it: warm-up, how to progress week to week, deloads, what matters most. */
  how: string[];
  /** [day name, "exercise setsxreps rest | note; ..."] */
  days: [string, string][];
};

/** Lines that didn't read (a test fails if there are any). */
export const PROGRAM_SPEC_ERRORS: string[] = [];

const ITEM = /^([a-z0-9-]+) (\d+)x(\d+|\d+-\d+|\d+s|AMRAP)(?: (\d+))?$/;

export function parseItems(line: string, where = ""): ProgramItem[] {
  const out: ProgramItem[] = [];
  for (const raw of line.split(";")) {
    const t = raw.trim(); if (!t) continue;
    const [main, ...rest] = t.split("|");
    const m = ITEM.exec(main.trim());
    if (!m) { PROGRAM_SPEC_ERRORS.push(`${where}: ${t}`); continue; }
    const note = rest.join("|").trim();
    out.push({ exId: m[1], sets: Number(m[2]), reps: m[3], rest: m[4] ? Number(m[4]) : 90, ...(note ? { note } : {}) });
  }
  return out;
}

export function program(s: ProgramSpec): Program {
  return {
    id: s.id, name: s.name, blurb: s.blurb, level: s.level, goal: s.focus, focus: s.focus, daysPerWeek: s.perWeek, weeks: s.weeks, equipment: s.gear,
    ...(s.for ? { for: s.for } : {}), how: s.how,
    days: s.days.map(([name, line], i) => ({ id: `d${i + 1}`, name, items: parseItems(line, `${s.id} · ${name}`) })),
  };
}

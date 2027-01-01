// Program days on the weekdays you pick, moved or changed (the owner, Jan 1, 2027: "Allow users to choose what days
// of the week they want to do each day of the program, and move days or edit after and before").
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanFit, emptyFit, defaultProgramDays, startProgram, pauseProgram, PROGRAMS } from "../shared/fit";
import { weekAgenda, trainingDates, moveProgramDay, programDayOn, trainsOn } from "../shared/fitWeek";

const prog = PROGRAMS.find((p) => p.daysPerWeek === 3)!;
const mon = new Date("2027-01-04T09:00:00"); // a Monday
const fit = (program: any) => ({ ...emptyFit(), program });

test("the program's days land on the weekdays picked, in order", () => {
  const d = startProgram(emptyFit(), prog.id, mon, [1, 3, 5]);
  assert.deepEqual(d.program!.days, [1, 3, 5]);
  const week = weekAgenda(d, mon);
  const plans = week.map((x) => (x.plan?.kind === "program" ? x.plan.day.id : x.plan?.kind ?? "-"));
  assert.deepEqual(plans, [prog.days[0].id, "rest", prog.days[1 % prog.days.length].id, "rest", prog.days[2 % prog.days.length].id, "rest", "rest"]);
});

test("moving a day, moving it back, and skipping one", () => {
  const p = { days: [1, 3, 5] };
  const week = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"];
  let m = moveProgramDay(p, "2027-01-06", "2027-01-07");
  assert.deepEqual([...trainingDates(m, week)].sort(), ["2027-01-04", "2027-01-07", "2027-01-08"]);
  m = moveProgramDay(m, "2027-01-07", "2027-01-09");
  assert.deepEqual(m.moves, { "2027-01-06": "2027-01-09" }, "moved on from its first date");
  m = moveProgramDay(m, "2027-01-09", "2027-01-06");
  assert.deepEqual(m.moves, {}, "moved back");
  assert.equal(trainsOn(moveProgramDay(p, "2027-01-04", ""), "2027-01-04", week), false, "skipped");
  assert.equal(trainsOn({}, "2027-01-05", week), true, "no days picked: any day");
});

test("a day's workout changed before doing it shows on that date only; order stays right after a move", () => {
  const items = [{ exId: "squat", sets: 5, reps: "5", rest: 120 }];
  const d = fit({ id: prog.id, started: mon.toISOString(), done: [], days: [1, 3, 5], custom: { "2027-01-06": items }, moves: { "2027-01-04": "2027-01-05" } });
  const week = weekAgenda(d, mon);
  assert.equal(week[0].plan, undefined, "today, moved away: nothing due");
  assert.equal(week[1].plan?.kind === "program" && week[1].plan.day.id, prog.days[0].id, "the first day is on Tuesday now");
  assert.ok(week[2].plan?.kind === "program" && week[2].plan.custom && week[2].plan.day.items[0].exId === "squat");
  assert.equal(programDayOn({}, prog.days[0], "2027-01-06"), prog.days[0]);
});

test("saved, cleaned, and paused programs have nothing due", () => {
  const raw = { ...emptyFit(), program: { id: prog.id, started: "x", done: [], days: [5, 1, 1, 9, "3"], moves: { "2027-01-04": "2027-01-05", bad: "x", "2027-01-06": "" }, custom: { "2027-01-06": [{ exId: "a", sets: 99, reps: "5" }], nope: [] } } };
  const c = cleanFit(raw as any).program!;
  assert.deepEqual(c.days, [1, 3, 5]);
  assert.deepEqual(c.moves, { "2027-01-04": "2027-01-05", "2027-01-06": "" });
  assert.deepEqual(c.custom, { "2027-01-06": [{ exId: "a", sets: 20, reps: "5", rest: 90 }] });
  assert.deepEqual(defaultProgramDays(4), [1, 2, 4, 5]);
  const paused = pauseProgram(fit({ id: prog.id, started: "x", done: [], days: [1, 3, 5] }), true, mon);
  assert.ok(weekAgenda(paused, mon).every((x) => !x.plan));
});

test("the week view opens a planned day to move, skip or change it, and a done workout to edit it", async () => {
  const { readFileSync } = await import("node:fs");
  const week = readFileSync("client/src/pages/fit/FitWeek.tsx", "utf8"), days = readFileSync("client/src/pages/fit/FitProgramDays.tsx", "utf8");
  assert.match(week, /<PlannedDaySheet /); assert.match(week, /<LoggedWorkoutEditor /); assert.ok(week.includes("fit-week-train-today"));
  for (const id of ["fit-move-", "fit-planned-skip", "fit-planned-edit", "fit-logged-save", "fit-day-picker"]) assert.ok(days.includes(id), id);
  assert.match(readFileSync("client/src/pages/fit/FitTrain.tsx", "utf8"), /startProgram\(x, p\.id, new Date\(\), days\)/, "days picked when starting");
  assert.ok(readFileSync("client/src/pages/fit/FitProgramList.tsx", "utf8").includes("fit-program-now-days"));
});

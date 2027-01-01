// Workouts' week in a hub (Dec 7, 2026; the owner picked prototype 4, "Agenda"): Monday to Sunday, finished workouts
// on past days, the program's next days spread over the days left, nothing made up without a program.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyFit, PROGRAM_BY_ID, type FitData } from "../shared/fit";
import { spread, weekAgenda, weekRange, weekStart } from "../shared/fitWeek";

const MON = new Date(2026, 11, 7, 13, 0); // Monday, Dec 7, 2026
const WED = new Date(2026, 11, 9, 9, 0);
const at = (y: number, m: number, d: number, h = 18) => new Date(y, m, d, h).toISOString();

test("the week runs Monday to Sunday, today marked", () => {
  const days = weekAgenda(emptyFit(), WED);
  assert.deepEqual(days.map((d) => `${d.dow} ${d.date}`), ["Mon 7", "Tue 8", "Wed 9", "Thu 10", "Fri 11", "Sat 12", "Sun 13"]);
  assert.deepEqual(days.map((d) => d.today), [false, false, true, false, false, false, false]);
  assert.deepEqual(days.map((d) => d.past), [true, true, false, false, false, false, false]);
  assert.equal(weekStart(new Date(2026, 11, 13)).getDate(), 7); // Sunday belongs to the week before
  assert.equal(weekRange(MON), "Dec 7–13");
  assert.equal(weekRange(new Date(2026, 11, 2)), "Nov 30 – Dec 6");
});

test("past days show the workouts finished; meditation isn't one", () => {
  const d: FitData = { ...emptyFit(), workouts: [
    { id: "a", date: at(2026, 11, 7), name: "Legs day", secs: 2520, exercises: [] },
    { id: "b", date: at(2026, 11, 8), name: "Calm", programId: "session-meditation", secs: 600, exercises: [] },
    { id: "c", date: at(2026, 10, 30), name: "Last week", secs: 1800, exercises: [] },
  ] };
  const days = weekAgenda(d, WED);
  assert.deepEqual(days[0].done.map((w) => w.name), ["Legs day"]);
  assert.equal(days[1].done.length, 0);
  assert.ok(days.every((x) => !x.done.some((w) => w.name === "Last week")));
});

test("without a program, later days stay blank: nothing is made up", () => {
  const days = weekAgenda(emptyFit(), MON);
  assert.ok(days.every((d) => d.plan === undefined));
});

test("with a program, its next days spread over the days left, rest days between", () => {
  const prog = PROGRAM_BY_ID.get("iron-progression")!; // 4 days a week
  const d: FitData = { ...emptyFit(), program: { id: prog.id, started: "2026-12-01", done: [] } };
  const later = weekAgenda(d, MON).filter((x) => !x.past && !x.today);
  // Today is the 1st program day, so 3 more over Tue–Sun: Wed, Fri, Sun, in the program's order.
  assert.deepEqual(later.map((x) => x.plan?.kind === "program" ? x.plan.day.name : "rest"), ["rest", prog.days[1].name, "rest", prog.days[2].name, "rest", prog.days[3].name]);
  const wed = later[1].plan!;
  assert.ok(wed.kind === "program" && wed.mins > 0);
});

test("program days done this week count toward its days per week", () => {
  const prog = PROGRAM_BY_ID.get("iron-progression")!;
  const done = [`${prog.days[0].id}@2026-12-07`, `${prog.days[1].id}@2026-12-08`];
  const d: FitData = { ...emptyFit(), program: { id: prog.id, started: "2026-12-01", done } };
  const later = weekAgenda(d, WED).filter((x) => !x.past && !x.today);
  // Two done, today's is the 3rd, so one more over Thu–Sun, on Sunday: the 4th day.
  assert.deepEqual(later.map((x) => x.plan?.kind === "program" ? x.plan.day.name : "rest"), ["rest", "rest", "rest", prog.days[3].name]);
  // Done today too: today's isn't still to do, so the next goes later.
  const today = weekAgenda({ ...d, program: { ...d.program!, done: [...done, `${prog.days[2].id}@2026-12-09`] } }, WED).filter((x) => !x.past && !x.today);
  assert.deepEqual(today.map((x) => x.plan?.kind === "program" ? x.plan.day.name : "rest"), ["rest", "rest", "rest", prog.days[3].name]);
});

test("spread puts the workouts apart, the last on the last day", () => {
  assert.deepEqual(spread(6, 3), [1, 3, 5]);
  assert.deepEqual(spread(4, 1), [3]);
  assert.deepEqual(spread(2, 5), [0, 1]);
  assert.deepEqual(spread(3, 0), []);
});

test("in a hub, Workouts is the week with today's Start, Build a workout, and every part listed under it", () => {
  const app = readFileSync(new URL("../client/src/pages/fit/FitApp.tsx", import.meta.url), "utf8");
  assert.match(app, /return <div data-testid="fit-app-train">\s*<WorkoutsWeek data=\{data\} (?:update=\{update\} )?list=\{list\} onStart=\{\(a\) => setActive\(a\)\} onToday=/);
  assert.match(app, /\{building && <TemplateEditor routine=\{building\} [^\n]*building onClose/);
  const ui = readFileSync(new URL("../client/src/pages/fit/FitWeek.tsx", import.meta.url), "utf8");
  for (const id of ["fit-week-today", "fit-week-start", "fit-week-programs", "fit-week-see"]) assert.ok(ui.includes(`"${id}"`), id);
  assert.match(ui, />This week</);
  // Every part of Workouts is one tap from the week: nothing hides behind More any more.
  // Build a workout and Empty workout moved to My workouts, and Find a trainer went with Personal Trainer (Dec 31, 2026).
  for (const id of ["templates", "programs", "types", "library", "videos", "maxes", "history", "stats", "extras", "gym", "scan", "gyms", "ask", "all"])
    assert.match(ui, new RegExp(`\\["${id}", "`), id);
  assert.doesNotMatch(ui, /fit-week-more/);
});

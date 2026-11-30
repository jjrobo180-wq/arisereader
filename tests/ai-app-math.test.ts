// The app does the math, the AI only quotes it: weekdays, counts, repeating events on their real days, totals and
// averages for every tracker, every entry one look away, and nothing about them cut off.
import test from "node:test";
import assert from "node:assert/strict";
import { picture, emptyAssistant, appTotals, type World, type ATask } from "../shared/lifeAssistant";
import { emptyFamily } from "../shared/familyHub";
import { emptyFit } from "../shared/fit";

const now = new Date(2026, 10, 29, 20, 0); // Sunday Nov 29
const task = (p: Partial<ATask>): ATask => ({ id: "a", title: "T", notes: "", listId: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "", assignee: "", ...p });
const world = (): World => {
  const family = emptyFamily();
  family.events = [
    { id: "gym", title: "Gym class", date: "2026-11-02", time: "18:00", endTime: "", location: "", notes: "", repeat: "weekly", color: "", reminder: "" } as any,
    { id: "dentist", title: "Dentist", date: "2027-03-02", time: "09:15", endTime: "", location: "", notes: "", repeat: "none", color: "", reminder: "" } as any,
  ];
  family.habits = [{ id: "h", name: "Read", emoji: "", color: "", days: ["2026-11-29", "2026-11-28", "2026-11-27", "2026-11-20", "2026-11-19", "2026-11-18", "2026-11-17"] }];
  const tasks = [task({ id: "a", title: "Late one", due: "2026-11-27" }), task({ id: "b", title: "Today one", due: "2026-11-29" }), task({ id: "c", title: "Tomorrow one", due: "2026-11-30" }), task({ id: "d", title: "No date" }),
    ...Array.from({ length: 50 }, (_, i) => task({ id: `z${i}`, title: `Someday ${i}`, due: "2027-01-15" }))];
  const fit = emptyFit();
  fit.workouts = [{ id: "w1", date: "2026-11-28T10:00", name: "Legs", secs: 3600, exercises: [] } as any, { id: "w2", date: "2026-11-10T10:00", name: "Run", secs: 1800, exercises: [] } as any];
  return { tasks, lists: [], family, fit };
};

test("weekdays, counts and repeating events are worked out by the app", () => {
  const p = picture(world(), { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Days \(use these, never work a date out yourself\): yesterday Sat 2026-11-28, today Sun 2026-11-29, tomorrow Mon 2026-11-30, Tue 2026-12-01/);
  assert.match(p.text, /Counts \(use these\): overdue 1, due today 1, due tomorrow 1, due in the next 7 days 2, no due date 1/);
  // A weekly event on its real days (Mondays at 6pm), not just its first date.
  assert.match(p.text, /Mon 2026-11-30 18:00 Gym class \(repeats weekly\)/);
  assert.match(p.text, /Mon 2026-12-07 18:00 Gym class/);
  assert.match(p.more.calendar, /Tue 2027-03-02 09:15 Dentist/, "months out is one look away");
  // Every open to-do, not just the first 40.
  assert.match(p.text, /look at "tasks" for every one/);
  assert.match(p.more.tasks, /Someday 49/);
});

test("totals and averages for every tracker are the app's, not the AI's", () => {
  const t = appTotals(world(), "2026-11-29", emptyAssistant());
  assert.ok(t.includes("Workouts, last 7 days: 1, 60 minutes in all"));
  assert.ok(t.includes("Workouts, last 30 days: 2, 90 minutes in all"));
  assert.ok(t.some((x) => x === "Habit Read: done 3 of the last 7 days and 7 of the last 30 (today counts); current streak 3, best streak 4"), t.join("\n"));
  const p = picture(world(), { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Totals and averages worked out by the app \(quote these; never work one out yourself\):/);
});

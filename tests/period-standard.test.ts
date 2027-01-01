// Period Tracker up to standard (Dec 31, 2026): calendar, history, patterns and reminders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanCycle, cycleHistory, cycleReminders, summaryOf, symptomPatterns } from "../shared/fitCycle";

const c = cleanCycle({ remind: true, remindFertile: true, entries: [
  { date: "2026-11-01", flow: "medium", symptoms: ["Cramps"] }, { date: "2026-11-02", flow: "light", symptoms: ["Cramps", "Tired"] },
  { date: "2026-11-29", flow: "heavy", symptoms: ["Cramps"] }, { date: "2026-11-30", flow: "medium" }, { date: "2026-12-27", flow: "medium" },
] });

test("cycles, their lengths and the symptoms that come at the same point", () => {
  const s = summaryOf(c, "2026-12-31");
  assert.deepEqual(cycleHistory(s).map((h) => h.cycleDays), [null, 28, 28]);
  assert.deepEqual(symptomPatterns(c, s)[0], { symptom: "Cramps", count: 3, days: "days 1–2" });
});

test("reminders two days before, on the day, and for the fertile window; none while late", () => {
  const s = summaryOf(c, "2026-12-31");
  assert.deepEqual(cycleReminders(c, s, "2026-12-31").map((r) => r.date), ["2027-01-22", "2027-01-24", "2027-01-05"]);
  assert.equal(cleanCycle({ remindFertile: true, entries: [] })?.remindFertile, true);
  const late = summaryOf(c, "2027-02-10");
  assert.deepEqual(cycleReminders(c, late, "2027-02-10"), []);
});

test("wired: the three pages, the reminders and the store name as the title", () => {
  const s = readFileSync("client/src/pages/fit/FitTrackers.tsx", "utf8");
  for (const t of ['<Sheet title="Period Tracker"', 'data-testid={`fit-period-tab-${id}`}', "<CycleCalendar", "<CycleHistory", "scheduleCycleReminders("]) assert.ok(s.includes(t), t);
});

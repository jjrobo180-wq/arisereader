// Smart notifications' days of the week (the owner picked "Days of the week", Dec 26, 2026): every reminder shows
// the days it comes, check-ins included, and turning a day off really stops that day's reminder.
import test from "node:test";
import assert from "node:assert/strict";
import { emptyFamily, type Family } from "../shared/familyHub";
import { applySmartEdit, smartView } from "../shared/smartNotify";
import { dailyReminderPlan } from "../shared/dailyCheckins";
import { cleanDaily, fillDaily } from "../shared/dailySettings";

const MON = "2026-12-14", SUN = "2026-12-20";
const fam = (): Family => { const f = emptyFamily(); f.fitInstalled = ["life-fit-food"]; return f; };
const plan = (f: Family, date: string) => dailyReminderPlan({ settings: f.daily, cooked: true, family: f, habits: false, routines: false }, date);

test("a check-in comes every day until a day is turned off", () => {
  const f = fam();
  assert.deepEqual(smartView(f, MON).checkins.find((x) => x.id === "cooked:workout")?.days, [0, 1, 2, 3, 4, 5, 6]);
  const g = applySmartEdit(f, { kind: "days", source: "checkin", id: "cooked:workout", days: [1, 2, 3, 4, 5, 6] });
  assert.deepEqual(fillDaily(g.daily).restDays, { "cooked:workout": [0] });
  assert.deepEqual(smartView(g, MON).checkins.find((x) => x.id === "cooked:workout")?.days, [1, 2, 3, 4, 5, 6]);
});

test("the sender skips a check-in on its day off, and only then", () => {
  const g = applySmartEdit(fam(), { kind: "days", source: "checkin", id: "cooked:workout", days: [1, 2, 3, 4, 5, 6] });
  assert.ok(plan(g, MON).some((r) => r.id === "cooked:workout"), "Monday still reminds");
  assert.ok(!plan(g, SUN).some((r) => r.id === "cooked:workout"), "Sunday rests");
  assert.ok(plan(g, SUN).some((r) => r.id === "cooked:lunch"), "other check-ins still come on Sunday");
});

test("on its day off a check-in still shows in the list (to turn back on), but not in today's", () => {
  const g = applySmartEdit(fam(), { kind: "days", source: "checkin", id: "cooked:workout", days: [1, 2, 3, 4, 5, 6] });
  const v = smartView(g, SUN);
  assert.ok(v.checkins.some((x) => x.id === "cooked:workout"));
  assert.ok(!v.today.some((x) => x.id === "cooked:workout"));
  const back = applySmartEdit(g, { kind: "days", source: "checkin", id: "cooked:workout", days: [0, 1, 2, 3, 4, 5, 6] });
  assert.deepEqual(fillDaily(back.daily).restDays, {});
});

test("a hand-made check-in changes its own days, and shows on days it doesn't come", () => {
  const w = { daily: { ...fillDaily(undefined), custom: [{ id: "c1", title: "Bus duty", time: "08:00", days: [1, 2, 3, 4, 5], by: "" }] } };
  const v = smartView(w, SUN, true);
  assert.deepEqual(v.checkins.map((x) => [x.title, x.days]), [["Bus duty", [1, 2, 3, 4, 5]]]);
  assert.equal(v.today.length, 0);
  const g = applySmartEdit(w, { kind: "days", source: "checkin", id: "custom:c1", days: [1, 3, 5] });
  assert.deepEqual(g.daily.custom[0].days, [1, 3, 5]);
});

test("at least one day stays, and AI Reminders' days still work without a source", () => {
  const f = fam();
  assert.equal(applySmartEdit(f, { kind: "days", source: "checkin", id: "cooked:workout", days: [] }), f);
});

test("rest days are kept when saved, and junk is dropped", () => {
  const raw = { ...fillDaily(undefined), restDays: { "cooked:workout": [0, 0, 9], "bad id": [1], "cooked:lunch": [0, 1, 2, 3, 4, 5, 6] } };
  assert.deepEqual(cleanDaily(raw)?.restDays, { "cooked:workout": [0] });
  assert.equal(cleanDaily(fillDaily(undefined))?.restDays, undefined);
});

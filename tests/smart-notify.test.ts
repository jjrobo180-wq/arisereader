// Smart notifications on the Notifications page (Dec 13, 2026): AI Reminders' plan and the daily check-ins, seen
// on a timeline and changed in the very settings those apps and the notification senders use.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyFamily, type Family } from "../shared/familyHub";
import { builtinPlan } from "../shared/lifePlan";
import { applySmartEdit, smartView } from "../shared/smartNotify";
import { dueTodoReminders } from "../shared/todoReminders";

const DATE = "2026-12-14"; // a Monday
const fam = (): Family => {
  const f = emptyFamily();
  f.sections = { ...f.sections, lifeplan: true };
  f.fitInstalled = ["life-fit-food"];
  f.lifePlan = { ...builtinPlan({ vision: "Healthier and calmer", focuses: ["sleep", "move"], wake: "06:30", bed: "22:30", workDays: [1, 2, 3, 4, 5], busy: [{ label: "Work", from: "09:00", to: "17:00", days: [1, 2, 3, 4, 5] }] }, "2026-12-13T12:00:00Z"), on: true };
  return f;
};

test("both kinds in one view: the AI plan and the check-ins, and today's in time order", () => {
  const f = fam();
  const v = smartView(f, DATE);
  assert.ok(v.hasPlan && v.planOn);
  assert.ok(v.plan.length > 0 && v.plan.every((x) => x.source === "plan" && x.why), "each AI reminder with its reason");
  assert.ok(v.checkins.some((x) => x.id === "cooked:lunch" && x.title === "Log lunch"), "food check-ins from Health & Fitness");
  assert.ok(v.checkins.some((x) => x.id === "cooked:workout"));
  assert.deepEqual(v.today.map((x) => x.time), [...v.today.map((x) => x.time)].sort());
  assert.equal(v.today.length, v.plan.filter((x) => x.days.includes(1)).length + v.checkins.length);
});

test("changes go into AI Reminders' plan and the check-in settings themselves, so the senders follow", () => {
  let f = fam();
  const r = smartView(f, DATE).plan[0];
  f = applySmartEdit(f, { kind: "time", source: "plan", id: r.id, time: "05:45" });
  assert.equal(f.lifePlan!.reminders.find((x) => x.id === r.id)!.time, "05:45");
  f = applySmartEdit(f, { kind: "days", id: r.id, days: [0, 6, 6] });
  assert.deepEqual(f.lifePlan!.reminders.find((x) => x.id === r.id)!.days, [0, 6]);
  f = applySmartEdit(f, { kind: "item-on", source: "plan", id: r.id, on: false });
  assert.equal(f.lifePlan!.reminders.find((x) => x.id === r.id)!.off, true);
  assert.equal(smartView(f, DATE).plan.find((x) => x.id === r.id)!.own, false);
  f = applySmartEdit(f, { kind: "item-on", source: "plan", id: r.id, on: true });
  assert.equal("off" in f.lifePlan!.reminders.find((x) => x.id === r.id)!, false);

  f = applySmartEdit(f, { kind: "time", source: "checkin", id: "cooked:lunch", time: "11:45" });
  assert.equal(f.daily!.times["cooked:lunch"], "11:45");
  assert.equal(smartView(f, DATE).checkins.find((x) => x.id === "cooked:lunch")!.time, "11:45");
  f = applySmartEdit(f, { kind: "item-on", source: "checkin", id: "cooked:lunch", on: false });
  assert.deepEqual(f.daily!.mute, ["cooked:lunch"]);
  // The phone notification for lunch no longer comes (shared/todoReminders.ts reads the same settings).
  const at = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  const lunch = dueTodoReminders({ tasks: [], family: f } as any, DATE, at("11:46"), {} as any);
  assert.ok(!lunch.some((x: any) => /lunch/i.test(x.title)), "a muted check-in doesn't notify");
  f = applySmartEdit(f, { kind: "checkins-on", on: false });
  assert.equal(f.daily!.remind, false);
  assert.equal(smartView(f, DATE).today.filter((x) => x.source === "checkin").length, 0);
  f = applySmartEdit(f, { kind: "plan-on", on: false });
  assert.equal(f.lifePlan!.on, false);
  assert.equal(smartView(f, DATE).today.length, 0);
  assert.equal(applySmartEdit(f, { kind: "time", source: "plan", id: r.id, time: "25:99" }), f, "a bad time changes nothing");
});

test("no plan: a way to build one; WorkHub: its own check-ins only", () => {
  const f = emptyFamily();
  const v = smartView(f, DATE);
  assert.equal(v.hasPlan, false);
  assert.equal(v.plan.length, 0);
  const w = { daily: { on: true, off: [], times: { "custom:c1": "08:00" }, remind: true, mute: [], extra: [], custom: [{ id: "c1", title: "Bus duty", time: "08:00", days: [0, 1, 2, 3, 4, 5, 6], by: "" }], log: {} } };
  const wv = smartView(w, DATE, true);
  assert.deepEqual(wv.checkins.map((x) => [x.title, x.time]), [["Bus duty", "08:00"]]);
  assert.equal(applySmartEdit(w, { kind: "item-on", source: "checkin", id: "custom:c1", on: false }).daily.mute[0], "custom:c1");
});

test("on every hub's Notifications page", () => {
  assert.match(readFileSync("client/src/components/family-hub/NotificationSettings.tsx", "utf8"), /<SmartNotifications family=\{family\} setFamily=\{setFamily\} today=\{today\} \/>/);
  assert.match(readFileSync("client/src/components/teacher-hub/HubNotifySettings.tsx", "utf8"), /<WorkSmartNotifications workspace=\{workspace\}/);
  const ui = readFileSync("client/src/components/family-hub/SmartNotifications.tsx", "utf8");
  for (const id of ["smart-today", "smart-count", "smart-days"]) assert.ok(ui.includes(`data-testid="${id}"`), id);
  for (const id of ["smart-plan", "smart-checkins"]) assert.ok(ui.includes(`testid="${id}"`), id);
});

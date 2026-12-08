// The Plugins menu in groups in every hub (the owner, Dec 7, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupMenu, menuGroupOf } from "../shared/menuGroups";

test("each plugin lands in a group by what it's for", () => {
  const cases: [string, string, string][] = [
    ["workouts", "Workouts", "Health & fitness"], ["pills", "Medicine", "Health & fitness"], ["cookedpt", "Cooked PT", "Health & fitness"],
    ["moneyhub", "Money", "Money"], ["messenger", "Arise Messenger", "Messages & mail"], ["mail", "Arise Mail", "Messages & mail"],
    ["tasks", "Tasks", "Plan & organize"], ["calendar", "Calendar", "Plan & organize"], ["chores", "Chores", "Home & family"],
    ["x:sheet-potty", "Potty Training", "Home & family"], ["x:sheet-meal", "AI Meal Planner", "Home & family"], ["podster", "Arise Podcasts", "Learn & read"],
    ["stepquizzes", "Step quizzes", "Fun"], ["family", "Family & settings", "More"], ["store", "Plugin Store", "More"], ["para", "Para Team", "Work & school"], ["x:sleep-tips", "Better sleep tips", "Health & fitness"], ["tips", "Tip calculator", "Money"],
  ];
  for (const [id, label, want] of cases) assert.equal(menuGroupOf(id, label), want, label);
  const g = groupMenu([{ id: "tasks", l: "Tasks" }, { id: "workouts", l: "Workouts" }, { id: "notes", l: "Notes" }], (x) => x.id, (x) => x.l);
  assert.deepEqual(g.map((x) => [x.group, x.items.map((i) => i.id)]), [["Health & fitness", ["workouts"]], ["Plan & organize", ["tasks", "notes"]]]);
});

test("every hub's menu, phone and computer, shows the groups", () => {
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /grouped\(plugins/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /groupMenu\(sortByUse\(/, f);
});

test("Pinned: a star puts a plugin on top of the menu, 20 at most, in every hub", async () => {
  const { togglePin, MAX_PINS } = await import("../shared/menuGroups");
  assert.equal(MAX_PINS, 20);
  let pins: string[] = [];
  for (let i = 0; i < 20; i++) pins = togglePin(pins, `p${i}`)!;
  assert.equal(togglePin(pins, "one-more"), null, "the 21st doesn't fit");
  assert.deepEqual(togglePin(pins, "p3")!.length, 19, "a second tap unpins");
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /phone-look-pinned/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /usePinnedPlugins\(/, f);
});

// The owner's iPhone (Dec 8, 2026, a screen recording): tapping a group lit it up but never opened it. Groups and
// plugin rows now act as the finger lifts (pointerup on a touch screen), with click kept for a mouse and keyboard.
test("menu groups and plugin rows open on a finger lift, in every hub", async () => {
  const { readFileSync } = await import("node:fs");
  const head = readFileSync("client/src/components/family-hub/MenuGroupHead.tsx", "utf8");
  assert.match(head, /export function tapProps\(fn: \(\) => void\)/);
  assert.match(head, /onPointerUp: \(e: RPointerEvent\) => \{ if \(e\.pointerType !== "touch"\) return; lastTouchTap = Date\.now\(\); fn\(\); \}/);
  assert.match(head, /onClick: \(\) => \{ if \(Date\.now\(\) - lastTouchTap < 800\) return; fn\(\); \}/);
  const phone = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.match(phone, /\{\.\.\.tapProps\(\(\) => toggleGroup\(group\)\)\}/);
  assert.match(phone, /\{\.\.\.tapProps\(\(\) => pick\(item\)\)\}/);
  for (const f of ["client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx"]) assert.match(readFileSync(f, "utf8"), /className="quiet-group" aria-expanded=\{on\} \{\.\.\.tapProps\(/, f);
});

// LifeHub tasks: delete, edit and archive (including recurring tasks), reachable straight from the
// list, and the "Add a new task" modal fits on a short screen.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("a task can be archived and restored, and archive hides it from every other view", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  // The data shape and backup sanitizer both carry the new flag.
  assert.match(life, /archived\?: boolean;/);
  assert.match(life, /archived: item\.archived === true,/);
  // Archiving and restoring don't delete the task, just flip the flag.
  assert.match(life, /const archiveTask = \(task: Task\) => \{[\s\S]{0,200}archived: true/);
  assert.match(life, /const unarchiveTask = \(task: Task\) => \{[\s\S]{0,200}archived: false/);
  // Every other view (all/today/upcoming/completed) excludes archived tasks; only "archived" shows them.
  assert.match(life, /view === "archived"[\s\S]{0,40}if \(!task\.archived\) return false/);
  assert.match(life, /if \(task\.archived\) return false;/);
  assert.match(life, /active = data\.tasks\.filter\(task => !task\.done && !task\.archived\)/);
});

test("the task list has a direct delete, edit and archive action on every row, not just inside the editor", () => {
  // LifeHub's Tasks screen is WorkHub's (components/teacher-hub/HubTasks.tsx), whose rows carry every action.
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /<LifeTasksScreen /);
  const row = read("client/src/components/teacher-hub/HubTasks.tsx");
  assert.match(row, /aria-label=\{`Edit \$\{task\.title\}`\}/, "edit");
  assert.match(row, /Archive \$\{task\.title\}/, "archive");
  assert.match(row, /Restore \$\{task\.title\} from archive/, "unarchive");
  assert.match(row, /aria-label=\{`Delete \$\{task\.title\}`\}/, "delete");
});

test("an \"Archived\" tab sits alongside All/Today/Upcoming/Completed", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /\{ id: "archived", title: "Archived", icon: Archive, count: archivedCount \}/);
});

test("recurring tasks still spawn their next occurrence on completion, independent of archiving", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /if \(finished && task\.repeat !== "none" && task\.due\) \{/);
  assert.match(life, /const next = nextDate\(task\.due, task\.repeat\);/);
});

test("LifeHub and FamilyHub's task sheet is the iPhone sheet WorkHub's to-dos use, not a web form (Dec 25, 2026)", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  const sheet = life.slice(life.indexOf("{editing && (() => {"), life.indexOf("<ShareNews token={token} />"));
  assert.match(sheet, /<NativeSheet title=\{saved \? "Details" : "New Task"\}/, "Cancel, the title and Add at the top, like Reminders");
  assert.match(sheet, /zClass="z-\[700\]"/, "above the sticky-note tab (z-640) and the menu tab");
  for (const part of ["life-task-title", "life-task-date-switch", "life-task-time-switch", "life-task-repeat", "life-task-list", "life-task-priority"]) assert.ok(sheet.includes(`"${part}"`), part);
  assert.match(sheet, /data-autofocus/, "the title is where typing starts");
  assert.doesNotMatch(sheet, /inputClass|autoFocus|<select className=/, "no web-form boxes");
  assert.match(read("client/src/components/teacher-hub/HubTaskEdit.tsx"), /zClass="z-\[700\]"/, "WorkHub's too");
});

test("a sheet's title box is focused once it has slid up, so the keyboard doesn't make it jump", () => {
  const src = read("client/src/components/NativeSheet.tsx");
  assert.match(src, /addEventListener\("animationend", onEnd\)/);
  assert.match(src, /window\.setTimeout\(typeHere, 380\)/);
  assert.match(src, /first\.focus\(\{ preventScroll: true \}\)/);
  assert.match(src, /h-\[calc\(100dvh-max\(0\.75rem,var\(--sat/, "fills the phone under the clock");
});

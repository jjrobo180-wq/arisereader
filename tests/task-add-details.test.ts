// Details while adding a to-do (the owner, Dec 12, 2026: "in all the tasks in all themes allow an edit button or
// more button without having to press enter and then edit so i can quickly add to the task like date, time,
// location, tagging a person etc"). client/src/components/teacher-hub/TaskAddDetails.tsx and AddRow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { draftFields, nextWeekday, REPEATS } from "../client/src/components/teacher-hub/TaskAddDetails";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("a draft becomes the to-do's fields; a repeat or a time with no day starts today", () => {
  assert.deepEqual(draftFields({ student: "Mia", location: "Target", notes: "", steps: [] }, "2026-12-12"), { student: "Mia", location: "Target" });
  assert.deepEqual(draftFields({ recurring: "Weekly" }, "2026-12-12"), { recurring: "Weekly", dueDate: "2026-12-12" });
  assert.deepEqual(draftFields({ dueTime: "15:00" }, "2026-12-12"), { dueTime: "15:00", dueDate: "2026-12-12" });
  assert.deepEqual(draftFields({ dueDate: "2026-12-20", dueTime: "09:00", priority: "high" }, "2026-12-12"), { dueDate: "2026-12-20", dueTime: "09:00", priority: "high" });
});

test("quick days: this weekend and next week are always ahead", () => {
  assert.equal(nextWeekday("2026-12-12", 6), "2026-12-19"); // a Saturday: next Saturday
  assert.equal(nextWeekday("2026-12-12", 1), "2026-12-14"); // Monday after
  assert.equal(nextWeekday("2026-12-14", 1), "2026-12-21");
  assert.ok(REPEATS.some((r) => r.v === "Days:1,2,3,4,5"));
});

test("every design's add row has the ⋯ details button, and the Notes design's own box has the details too", () => {
  const parts = read("client/src/components/teacher-hub/TaskDesignParts.tsx");
  assert.match(parts, /data-testid="add-more"/);
  assert.match(parts, /<AddDetails p=\{p\} k=\{k\} draft=\{draft\}/);
  assert.match(parts, /addFromText\(p, text, \{ \.\.\.extra, \.\.\.draftFields\(draft, p\.today\) \}\)/);
  const c = read("client/src/components/teacher-hub/TaskDesignsC.tsx");
  assert.match(c, /<AddDetails p=\{p\} k=\{k\} draft=\{draft\} setDraft=\{setDraft\} \/>/);
  // Every design adds through AddRow or the Notes box: no other add box.
  for (const f of ["TaskDesignsA", "TaskDesignsB", "TaskDesignsC"]) {
    const src = read(`client/src/components/teacher-hub/${f}.tsx`);
    const boxes = (src.match(/data-testid="tasks-quick-add"/g) || []).length;
    assert.equal(boxes, f === "TaskDesignsC" ? 1 : 0, f);
  }
  const d = read("client/src/components/teacher-hub/TaskAddDetails.tsx");
  for (const chip of ["date", "time", "repeat", "priority", "list", "person", "place", "note", "steps", "color"]) assert.match(d, new RegExp(`chip\\("${chip}"`), chip);
});

test("every hub: people to tag come from WorkHub's students and the family, and a place shows in the details", () => {
  const hub = read("client/src/components/teacher-hub/HubTasks.tsx");
  assert.match(hub, /people: \[\.\.\.\(plain \? \[\] : workspace\.students\.map\(\(x\) => x\.name\)\), \.\.\.\(arise\?\.people \|\| \[\]\)\]/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<LifeTasksScreen|HubTasks|Tasks /);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /HubTasks|Tasks /);
  assert.match(read("client/src/components/teacher-hub/TaskDesignParts.tsx"), /aria-label="Place"/);
  assert.match(read("shared/teacherHub.ts"), /location\?: string;/);
});

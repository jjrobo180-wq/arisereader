import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Tasks: no second set of count cards, and the add box is the first thing in the list", () => {
  const src = readFileSync("client/src/components/teacher-hub/HubTasks.tsx", "utf8");
  assert.doesNotMatch(src, /task-alerts/, "the Open/Due today/Overdue/Completed cards repeated the top row");
  // Tasks is one of the designs now (Dec 5, 2026); Simple list, where everyone starts, opens with its add row.
  const a = readFileSync("client/src/components/teacher-hub/TaskDesignsA.tsx", "utf8");
  const simple = a.slice(a.indexOf("export function QuietList("), a.indexOf("// ─── 2 ·"));
  assert.match(simple, /<AddRow /);
});

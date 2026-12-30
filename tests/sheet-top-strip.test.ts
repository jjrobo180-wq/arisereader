import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("client/src/keyboard-inset.css", "utf8");

test("a full-screen sheet written inside a spaced list takes none of the list's margin", () => {
  assert.match(css, /:is\(\[class\*="space-y-"\], \[class\*="space-x-"\]\) > :is\(\.fixed, \.absolute\.inset-0, \.kb-sheet\):not\(\.m-auto\) \{ margin: 0 !important; \}/);
});

test("a full-screen sheet written inside a divided list takes none of its borders", () => {
  assert.match(css, /\[class\*="divide-"\] > :is\(\.fixed\.inset-0, \.absolute\.inset-0, \.kb-sheet\) \{ border-width: 0 !important; \}/);
});

test("the Family calendar's pop-ups sit in a spaced list, the case this guards", () => {
  const cal = readFileSync("client/src/components/family-hub/FamilyCalendar.tsx", "utf8");
  assert.match(cal, /return <div className="space-y-5"( ref=\{rootRef\} data-mq-cal=\{marquee \? "" : undefined\})?>/);
  const ui = readFileSync("client/src/components/family-hub/ui.tsx", "utf8");
  // Its Modal is the native sheet now (Dec 25, 2026), which is a kb-sheet.
  assert.match(ui, /<NativeSheet /);
  assert.match(readFileSync("client/src/components/NativeSheet.tsx", "utf8"), /fixed inset-0 kb-sheet/);
});

test("at night the lines between a pop-up's rows are dark, not white", () => {
  const todo = readFileSync("client/src/pages/todoNight.css", "utf8");
  const hub = readFileSync("client/src/components/teacher-hub/hubNight.css", "utf8");
  for (const cls of ["divide-slate-100", "divide-slate-200", "divide-slate-200\\\\/80"]) {
    const c = cls.replace("\\\\", "\\");
    // As heavy as Tailwind's own divider rule, or the white line wins.
    assert.ok(todo.includes(`.todo-night .${c} > :not([hidden]) ~ :not([hidden])`), `LifeHub/FamilyHub night: ${cls}`);
    assert.ok(hub.includes(`.hub-night .${c} > :not([hidden]) ~ :not([hidden])`), `WorkHub night: ${cls}`);
  }
  // Every divider color the hubs use is covered (white and black dividers sit on dark tiles on purpose).
  const ui = readFileSync("client/src/components/family-hub/ui.tsx", "utf8");
  assert.match(ui, /divide-slate-200\/80/);
});

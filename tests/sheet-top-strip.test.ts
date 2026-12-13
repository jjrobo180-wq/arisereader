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
  assert.match(cal, /return <div className="space-y-5">/);
  const ui = readFileSync("client/src/components/family-hub/ui.tsx", "utf8");
  assert.match(ui, /fixed inset-0 kb-sheet/);
});

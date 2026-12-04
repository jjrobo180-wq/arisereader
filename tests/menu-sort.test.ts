// The menu's plugins by use (the owner, Dec 4, 2026): A–Z as usual, most recent first, or most used first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLayout, noteUse, sortByUse, type MenuUse } from "../shared/hubLayout";

const items = ["Calendar", "Goals", "Para Team", "Tasks"].map((label) => ({ label }));
const name = (i: { label: string }) => i.label;

test("as usual: nothing moves", () => {
  const use: MenuUse = { tasks: { n: 9, at: 5 } };
  assert.deepEqual(sortByUse(items, name, use, undefined).map(name), ["Calendar", "Goals", "Para Team", "Tasks"]);
  assert.deepEqual(sortByUse(items, name, use, "set").map(name), ["Calendar", "Goals", "Para Team", "Tasks"]);
});

test("most recent: the last opened first, then the never-opened in their usual order", () => {
  let use: MenuUse = {};
  use = noteUse(use, "Tasks", 100);
  use = noteUse(use, "Goals", 200);
  use = noteUse(use, "Tasks", 300);
  assert.deepEqual(sortByUse(items, name, use, "recent").map(name), ["Tasks", "Goals", "Calendar", "Para Team"]);
});

test("most used: the most opened first; a tie goes to the more recent", () => {
  let use: MenuUse = {};
  for (const [n, at] of [["Para Team", 1], ["Para Team", 2], ["Para Team", 3], ["Goals", 4], ["Goals", 5], ["Calendar", 6], ["Tasks", 7], ["Tasks", 8]] as const) use = noteUse(use, n, at);
  assert.deepEqual(sortByUse(items, name, use, "used").map(name), ["Para Team", "Tasks", "Goals", "Calendar"]);
});

test("opening counts by name, any case, and keeps the 150 most recent", () => {
  let use: MenuUse = noteUse({}, " Para Team ", 1);
  use = noteUse(use, "para team", 2);
  assert.deepEqual(use, { "para team": { n: 2, at: 2 } });
  for (let i = 0; i < 200; i++) use = noteUse(use, `p${i}`, 10 + i);
  assert.equal(Object.keys(use).length, 150);
  assert.ok(use.p199 && !use["para team"]);
  assert.equal(noteUse(use, "  ", 1), use);
});

test("the choice is kept with the layout; anything else is the usual order", () => {
  assert.equal(cleanLayout({ menuSort: "recent" }).menuSort, "recent");
  assert.equal(cleanLayout({ menuSort: "used" }).menuSort, "used");
  assert.equal(cleanLayout({ menuSort: "set" }).menuSort, undefined);
  assert.equal(cleanLayout({ menuSort: "random" }).menuSort, undefined);
});

test("every hub: picked in Customize, applied to the computer's menu and the phone menu, counted on open", () => {
  for (const page of ["client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx"]) {
    const src = readFileSync(page, "utf8");
    assert.match(src, /<MenuSortPicker layout=\{layout\} setLayout=\{setLayout\}/, page);
    assert.match(src, /const menuUse = useMenuUse\(useHub, byUse\);/, page);
    assert.match(src, /sortByUse\(/, page);
    assert.match(src, /onPick=\{\(item\) => noteMenuOpen\(useHub, item\.label\)\}/, page);
  }
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /onClickCapture=\{\(\) => noteMenuOpen\(useHub, r\.label\)\}/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /if \(shown !== "home"\) noteMenuOpen\(useHub, groupLabel\(shown/);
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /const pick = \(item: PhoneMenuItem\) => \{ onPick\?\.\(item\);/);
});

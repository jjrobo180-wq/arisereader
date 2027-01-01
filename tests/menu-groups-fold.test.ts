// Every category in the side menu folds once a plugin is opened, in every hub (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");
test("opening a plugin folds every category", () => {
  assert.match(read("client/src/components/family-hub/MenuGroupHead.tsx"), /export function closeAllMenuGroups\(\)/);
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(menu, /const pick = \(item: PhoneMenuItem\) => \{ closeAllMenuGroups\(\);/);
  assert.match(menu, /const on = openGroups\.has\(group\);/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /useEffect\(\(\) => \{ closeAllMenuGroups\(\); \}, \[shown, section\]\)/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /useEffect\(\(\) => \{ closeAllMenuGroups\(\); \}, \[tab, kitOpen\]\)/);
});

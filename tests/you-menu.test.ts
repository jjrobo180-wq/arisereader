// Dec 2, 2026: on a phone with the tab bar, the top bar's ⋯ is gone (the hub's name gets the room) and You holds
// the same menu, with its headings and whether everything is saved.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("no ⋯ beside the name on a phone with the tab bar; You has every item, the headings and the saved line", () => {
  const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx"), bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(life, /<div className=\{tabBar && !osOn \? "hidden lg:contents" : "contents"\}>\s*<HubMoreMenu testId="life-more"/);
  assert.match(work, /<div className=\{tabBar && !osOn \? "hidden md:contents" : "contents"\}>\s*<HubMoreMenu testId="hub-more"/);
  for (const s of [life, work]) assert.match(s, /you=\{moreGroups\.flatMap\(\(g\) => g\.items\)\} groups=\{moreGroups\}/);
  assert.match(bar, /\{status \?\? "Account and settings"\}/);
  assert.match(bar, /\{g\.title && <h3 className="set-label">\{g\.title\}<\/h3>\}/, "the headings, over the grouped cards (Dec 31, 2026)");
});

test("the hub's whole name fits on a phone (Dec 3, 2026, prototype 1): smaller name, a little less space around the switch", () => {
  for (const f of ["client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx"]) {
    const s = read(f);
    assert.match(s, /text-\[12\.5px\] font-extrabold tracking-tight text-slate-700 sm:text-\[15px\]" data-testid="hub-name"/, f);
    assert.match(s, /<div className="flex shrink-0 items-center gap-1\.5 sm:gap-2">/, f);
  }
  assert.match(read("client/src/components/HubSwitch.tsx"), /rounded-lg px-2 text-xs font-bold transition sm:px-3/);
});

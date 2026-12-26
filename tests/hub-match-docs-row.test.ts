// Dec 13, 2026, the owner: WorkHub's Home (its Edit button, cards and greeting) should look like LifeHub's, and the
// Docs/Sheets/Slides file row shouldn't cut a pill in half or mix a big dropdown in with small pills.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("WorkHub's page gets LifeHub's .88 on phones; the hub line, page head and side rail stay full size", () => {
  const css = read("client/src/quiet-menu.css");
  assert.match(css, /html:not\(\[data-td-page\]\) \[data-phone-look\] main > \.mx-auto \{ zoom: \.88; \}/, "LifeHub's");
  assert.match(css, /\[data-phone-hub="work"\] main\[data-tour="hub-content"\] > :not\(\.plm-side\):not\(\.plm-railstrip\):not\(\.quiet-page-head\):not\(\[data-testid="get-todo-app"\]\):not\(\.mx-auto\) \{ zoom: \.88; \}/);
  // The WorkHub page really has no .mx-auto wrapper of its own, and its hub line and page head carry those classes.
  assert.match(read("client/src/pages/TeacherHub.tsx"), /data-phone-hub=\{phoneLook \? "work" : undefined\}/);
});

test("the Docs file row: pills fade at the edge, sort and view are pills too", () => {
  const s = read("client/src/components/office/OfficeApp.tsx");
  const row = s.slice(s.indexOf('data-testid="office-folders-row"') - 400, s.indexOf('data-testid="office-sort"') + 400);
  assert.match(row, /\[mask-image:linear-gradient\(to_right,#000_calc\(100%-28px\),transparent\)\]/);
  assert.match(row, /py-1/);
  assert.doesNotMatch(row, /<select/, "no phone dropdown in the row");
  assert.match(row, /"Newest" : "A–Z"/);
  assert.equal((row.match(/rounded-full/g) || []).length >= 4, true, "every control in the row is a pill");
});

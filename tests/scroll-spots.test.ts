// Each screen keeps where you scrolled until the app is closed (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("both hubs remember each screen's spot, in memory only, and no longer jump to the top on every switch", () => {
  const lib = readFileSync("client/src/lib/scrollSpots.ts", "utf8");
  assert.match(lib, /const spots = new Map<string, number>\(\);/);
  assert.doesNotMatch(lib, /localStorage|sessionStorage/, "closing the app starts fresh");
  assert.match(lib, /if \(current && current !== key\) spots\.set\(current, y\);/);
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(life, /useScrollSpot\(`\$\{familySpace \? "family" : "life"\}\|\$\{shown\}\|/);
  const set = life.slice(life.indexOf("const setSection = (next: FamilySection) => {"), life.indexOf("const setSection = (next: FamilySection) => {") + 500);
  assert.doesNotMatch(set, /window\.scrollTo\(\{ top: 0 \}\)/);
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(work, /useScrollSpot\(`work\|\$\{tab\}\|/);
  assert.match(work, /const goTab = \(t: HubTab\) => \{ setTab\(t\); closeApps\(\); \};/);
});

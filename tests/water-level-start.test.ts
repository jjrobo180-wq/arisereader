// The owner, Jan 2, 2027: "Water supposed to start at zero, why does zero water show the water at half". The water
// used to start just under the big number (about 60% of the screen) with nothing drunk; now it's the day's progress:
// a shallow pool above the menu bar at 0, rising evenly to full at the goal (client/src/pages/fit/TideWater.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");

test("the water starts low and rises evenly with the day's progress", () => {
  assert.match(tide, /const emptyLevel = Math\.min\(0\.3, Math\.max\(0\.12, \(belowCtrls \+ 96\) \/ H\)\);/);
  assert.match(tide, /const level = swim \? 1 : goalHit \? 0\.985 : emptyLevel \+ Math\.min\(1, ml \/ goal\) \* \(0\.985 - emptyLevel\);/);
  assert.doesNotMatch(tide, /Math\.max\(0\.4, 1 - lowSurface \/ H\)/, "no more starting just under the number");
  // What it works out to on an iPhone 16 Pro (874 points tall, the menu bar 100 points): 0 oz, half, the goal.
  const H = 874, belowCtrls = 100 + 12;
  const empty = Math.min(0.3, Math.max(0.12, (belowCtrls + 96) / H));
  const at = (f: number) => empty + Math.min(1, f) * (0.985 - empty);
  assert.ok(at(0) < 0.25, `empty is a shallow pool (${at(0).toFixed(2)} of the screen)`);
  assert.ok(Math.abs(at(0.5) - 0.6) < 0.05, `half the goal is about half the screen (${at(0.5).toFixed(2)})`);
  assert.ok(at(1) > 0.98);
});

test("in a shallow pool the pet swims low, behind the buttons", () => {
  assert.match(tide, /const avoidBottom = swim \? \(room\.bar \|\| 0\) \+ 8 : roomAboveCtrls > 150 \? belowCtrls \+ ctrlH \+ 10 : belowCtrls \+ 6;/);
});

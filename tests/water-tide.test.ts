import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { DEFAULT_WATER_PREFS, cleanWaterLog, cleanWaterPrefs, drinkOf } from "../shared/waterTide";

// Jan 2, 2027: "get rid of the customize tide ... get rid of stupid settings that aren't useful ... get rid of the
// liquid theme". Only haptics is kept; older saves still read.
test("Water keeps one setting; older saves with themes and shapes still open the water screen", () => {
  assert.deepEqual(cleanWaterPrefs(null), DEFAULT_WATER_PREFS);
  assert.deepEqual(cleanWaterPrefs({ themeId: "lagoon", shapeId: "llama", haptics: false, sound: true, waves: false, useRatio: true, reminderHours: 2, drinks: ["coffee"] }), { haptics: false });
  assert.deepEqual(cleanWaterPrefs({ shapeId: "cat" }), { haptics: true });
  assert.equal(drinkOf("nope").id, "water");
});

test("today's pours read back, older ones included", () => {
  const log = cleanWaterLog([{ id: "a", at: 1000, rawMl: 250, ml: 300, drinkId: "electrolytes", label: "Electro" }, { rawMl: 0 }, { id: "b", at: 2, ml: 500, label: "Hydro Flask" }]);
  assert.equal(log.length, 2);
  assert.equal(log[0].ml, 300, "what was added to the day is what Undo takes away");
  assert.equal(log[1].drinkId, "water");
});

test("Customize Tide, companion shapes, liquid themes, sound and ratios are gone from the Water screen", () => {
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  for (const gone of ["Customize Tide", "Companion Shape", "Liquid Theme", "Quick Drinks", "playPlop", "Hydration ratios", "WATER_THEMES", "WATER_SHAPES", "SHAPE_DEFS", "isOcean", "<canvas"]) {
    assert.ok(!tide.includes(gone), `${gone} is gone`);
  }
  assert.ok(!existsSync("client/src/pages/fit/waterShapes.ts"));
  assert.match(tide, /from "@\/lib\/haptics"/);
  assert.match(tide, /kb-sheet/);
  // Settings: the goal, Health & Fitness's real water reminders, and haptics. Nothing else.
  assert.match(tide, /applyReminders\(\{ \.\.\.readReminders\(\), water: v \}\)/);
  assert.match(tide, /label="Remind me to drink"/);
  assert.match(tide, /label="Haptics"/);
  const apps = readFileSync("client/src/pages/fit/FitApps.tsx", "utf8");
  assert.match(apps, /<TideWater\b/);
});

test("Arise Podcasts Swipe feed always opens full screen with no small-screen toggle", () => {
  const player = readFileSync("client/src/components/family-hub/earshot/EarshotPlayer.tsx", "utf8");
  assert.match(player, /const full = !\(tab === "openmic" \|\| tab === "social" \|\| tab === "explore" \|\| tab === "library"\);/);
  assert.doesNotMatch(player, /Exit full screen/);
});

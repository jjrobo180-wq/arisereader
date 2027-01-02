import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_WATER_PREFS,
  DRINK_TYPES,
  WATER_SHAPES,
  WATER_THEMES,
  cleanWaterLog,
  cleanWaterPrefs,
  drinkOf,
  effectiveMl,
  waterThemeOf,
} from "../shared/waterTide";

test("TideWater provides rich Waterllama-style themes, companion shapes, and hydration drink ratios", () => {
  assert.ok(WATER_THEMES.length >= 10);
  assert.equal(new Set(WATER_THEMES.map((t) => t.id)).size, WATER_THEMES.length);
  assert.equal(waterThemeOf("nonexistent").id, "ocean");
  assert.ok(WATER_SHAPES.length >= 9);
  assert.ok(WATER_SHAPES.some((s) => s.id === "ocean"));
  assert.ok(WATER_SHAPES.some((s) => s.id === "llama"));
  assert.ok(DRINK_TYPES.length >= 10);
  assert.equal(drinkOf("electrolytes").ratio, 1.2);
  assert.equal(effectiveMl(500, "electrolytes"), 600);
  assert.equal(effectiveMl(500, "coffee"), 400);
  assert.equal(effectiveMl(500, "water"), 500);
});

test("cleanWaterPrefs and cleanWaterLog sanitize untrusted values cleanly", () => {
  const p = cleanWaterPrefs({ themeId: "lagoon", shapeId: "llama", haptics: false, sound: true, waves: false, useRatio: true, reminderHours: 2, drinks: ["coffee", "bogus", "electrolytes"] });
  assert.equal(p.themeId, "lagoon");
  assert.equal(p.shapeId, "llama");
  assert.equal(p.haptics, false);
  assert.equal(p.waves, false);
  assert.equal(p.reminderHours, 2);
  assert.deepEqual(p.drinks, ["water", "coffee", "electrolytes"]);
  assert.deepEqual(cleanWaterPrefs(null), DEFAULT_WATER_PREFS);
  assert.equal(cleanWaterPrefs({ reminderHours: 99 }).reminderHours, 0);

  const log = cleanWaterLog([{ id: "a", at: 1000, rawMl: 250, ml: 300, drinkId: "electrolytes", label: "Electro" }, { rawMl: 0 }]);
  assert.equal(log.length, 1);
  assert.equal(log[0].drinkId, "electrolytes");
  assert.equal(log[0].ml, 300);
});

test("TideWater is wired into WaterApp with native haptics and FitApps keeps bottle widget support", () => {
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  assert.match(tide, /from "@\/lib\/haptics"/);
  assert.match(tide, /requestAnimationFrame\(draw\)/);
  assert.match(tide, /kb-sheet/);
  const apps = readFileSync("client/src/pages/fit/FitApps.tsx", "utf8");
  assert.match(apps, /<TideWater\b/);
});

test("Arise Podcasts Swipe feed always opens full screen with no small-screen toggle", () => {
  const player = readFileSync("client/src/components/family-hub/earshot/EarshotPlayer.tsx", "utf8");
  assert.match(player, /const full = !\(tab === "openmic" \|\| tab === "social" \|\| tab === "explore" \|\| tab === "library"\);/);
  assert.doesNotMatch(player, /Exit full screen/);
});

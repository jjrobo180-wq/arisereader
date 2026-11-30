import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS } from "../shared/pluginStore";
import { pluginShots, shotLines } from "../shared/pluginShots";

test("every plugin in the gallery has App Store-style screenshots", () => {
  assert.ok(PLUGINS.length > 300);
  for (const p of PLUGINS) {
    const shots = pluginShots(p);
    assert.ok(shots.length >= 3 && shots.length <= 5, `${p.id} has ${shots.length}`);
    assert.equal(shots[0].layout, "cover");
    for (const s of shots) {
      assert.ok(s.caption.length > 2 && s.caption.length <= 48, `${p.id}: "${s.caption}"`);
      assert.ok(s.lines.every((l) => l.length <= 54), p.id);
    }
    // Each screen says something different.
    assert.equal(new Set(shots.map((s) => s.caption)).size, shots.length, p.id);
  }
});

test("screenshots come from what the plugin really does", () => {
  const p = { id: "x", name: "Meal Streaks", tagline: "Log meals and keep a streak", category: "Health", features: ["Log a meal in one tap", "Keep your streak alive", "Your week, recapped"], description: "Tap what you ate. See your streak, and a weekly recap of what works." };
  const shots = pluginShots(p);
  assert.deepEqual(shots.map((s) => s.caption), ["Log meals and keep a streak", "Log a meal in one tap", "Keep your streak alive", "Your week, recapped"]);
  assert.ok(shotLines(p).includes("Tap what you ate"));
  assert.equal(new Set(shots.slice(1).map((s) => s.layout)).size, 3);
});

test("the gallery page shows the screenshots in every hub", () => {
  const src = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(src, /<PluginShots plugin=\{open\}/);
});

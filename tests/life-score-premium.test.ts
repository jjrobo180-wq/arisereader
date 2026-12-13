// Life Score is a Premium plugin (the owner, Dec 8, 2026). Run with: npx tsx --test tests/life-score-premium.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { pluginsFor } from "../shared/pluginStore";

test("Life Score is Premium, on the Premium plugins shelf, wherever it's listed", () => {
  const all = [...pluginsFor("life", {}), ...pluginsFor("work", {})].filter((p) => p.name === "Life Score");
  assert.ok(all.length >= 1);
  for (const p of all) { assert.equal(p.tier, "premium", p.id); assert.equal(p.shelf, "Super apps", p.id); }
});

// Accountability too (the owner, Dec 13, 2026: "all of them are free- i just categorize them as premium").
test("Accountability is Premium, on the Premium plugins shelf, wherever it's listed", () => {
  const all = [...pluginsFor("life", {}), ...pluginsFor("work", {})].filter((p) => p.name === "Accountability");
  assert.ok(all.length >= 1);
  for (const p of all) { assert.equal(p.tier, "premium", p.id); assert.equal(p.shelf, "Super apps", p.id); }
});

// Chores and Arise Design too (the owner, Dec 13, 2026: "make it premium in plugin store").
test("Chores and Arise Design are Premium wherever they're listed", () => {
  for (const name of ["Chores", "Arise Designs"]) {
    const all = [...pluginsFor("life", {}), ...pluginsFor("work", {})].filter((p) => p.name === name);
    assert.ok(all.length >= 1, name);
    for (const p of all) assert.equal(p.tier, "premium", p.id);
  }
});

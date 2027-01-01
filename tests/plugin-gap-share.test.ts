// No Share row above every plugin (Dec 31, 2026: "most plugins have this insane dumb gap"), and the recipe of the day stays readable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Share sits in the top row or the ⋯ menu, not on its own line", () => {
  const s = readFileSync("client/src/components/family-hub/SharedApp.tsx", "utf8");
  assert.doesNotMatch(s, /bar = <div className="mb-3 flex items-center justify-end gap-2">/);
  assert.match(s, /share = <button type="button" onClick=\{\(\) => setSheet\(true\)\} aria-label="Share this plugin"/);
  // LifeHub doesn't share a plugin with one person any more: sharing with family is FamilyHub (Jan 1, 2027).
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.doesNotMatch(life, /sharedApp\.share|id: "share-this"/);
});

test("the recipe of the day is white on a dark shade", () => {
  const css = readFileSync("client/src/components/family-hub/recipes.css", "utf8");
  assert.match(css, /\.qp \.rlib-hero \.rlib-hero-text b, \.qp \.rlib-hero \.rlib-hero-text span \{ color: #fff !important; \}/);
});

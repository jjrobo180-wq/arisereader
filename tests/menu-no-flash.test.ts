// The owner, Dec 29, 2026 (a screen recording of Spotlight's menu): "See the flashing white and black? … fix this
// everywhere". The color behind a page that slides aside (Spotlight, Lilac) no longer fades in or out, and the clock's
// strip keeps the menu's color while the page moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

test("Spotlight and Lilac: the color behind the page is there at once and stays until the page is back", () => {
  const spot = read("client/src/spotlight.css"), quiet = read("client/src/quiet-menu.css");
  assert.doesNotMatch(spot, /\.plm-spot \{[^}]*animation:/);
  assert.doesNotMatch(spot, /\.plm-spot\.plm-closing \{/);
  assert.doesNotMatch(quiet, /\.plm-lilac \{[^}]*animation:/);
  assert.doesNotMatch(quiet, /\.plm-lilac\.plm-closing \{/);
});

test("the clock's strip holds the menu's color while the page moves aside and back", () => {
  const src = read("client/src/lib/clockStrip.ts");
  assert.match(src, /export function heldMenu/);
  assert.match(src, /plm-spot-lift[\s\S]*plm-lilac-lift/);
  // A full-screen photo feed (clearFeed, Jan 2, 2027) or a held menu: either one holds the strip.
  assert.match(src, /const held = clearFeed\(\) \|\| heldMenu\(\);[\s\S]*if \(held\) \{\s*m = held;/);
});

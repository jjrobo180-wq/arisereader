// The owner (Jan 2, 2027): "I tend to miss the back button on the podcast plugin so make it bigger and a bit
// more of a gap between the arrow and the for you following button".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../client/src/components/family-hub/earshot/EarshotPlayer.tsx", import.meta.url), "utf8");

test("the podcast feed's back button is a 44pt target with a bigger arrow", () => {
  const btn = src.split("\n").find((l) => l.includes('aria-label="Back to home"'));
  assert.ok(btn, "back button exists");
  assert.match(btn!, /h-11 w-11/);
  assert.match(btn!, /ChevronLeft size=\{26\}/);
});

test("there is a wider gap between the back arrow and For You / Following", () => {
  const i = src.indexOf('aria-label="Back to home"');
  const before = src.slice(src.lastIndexOf("<div", i), i);
  assert.match(before, /gap-3\.5/);
});

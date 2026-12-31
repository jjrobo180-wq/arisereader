// The strip behind the clock holds the Lilac or Spotlight menu's color only while that menu (or the page sliding over
// it) is what's under the clock, not under a screen opened over it, like Ari (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the menu's color is held only when nothing else covers it", () => {
  const s = readFileSync("client/src/lib/clockStrip.ts", "utf8");
  const held = s.slice(s.indexOf("export function heldMenu"), s.indexOf("let installed"));
  assert.match(held, /const top = doc\.elementsFromPoint\?\.\(win\.innerWidth \/ 2, y\)\?\.\[0\];/);
  assert.match(held, /if \(top && !menu\.contains\(top\) && !top\.closest\('\[data-phone-look\] main\[data-tour\], \[data-phone-store\], \[data-phone-bar\]'\)\) return null;/);
  assert.ok(held.indexOf("return null;\n  const c = parseColor") > 0, "checked before the color is held");
});

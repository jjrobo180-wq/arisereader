// The sticky note has a Done button; the Family Photos share page is white like the website (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("sticky note Done saves, closes the keyboard and folds it", () => {
  assert.match(readFileSync("client/src/components/PageStickies.tsx", "utf8"), /onClick=\{\(\) => \{ area\.current\?\.blur\(\); save\(\{ min: true \}\); setMenu\(false\); \}\} data-testid="page-sticky-done"><Check size=\{16\} aria-hidden="true" \/>Done</);
});
test("the share page is white with the website's purple", () => {
  const css = readFileSync("client/src/components/family-photos/fp.css", "utf8");
  assert.match(css, /--fp-bg: #ffffff;[\s\S]*--fp-accent: #5b3df5;[\s\S]*color-scheme: light;/);
  assert.match(readFileSync("client/src/pages/FamilyPhotosShare.tsx", "utf8"), /document\.body\.style\.background = "#ffffff"/);
});

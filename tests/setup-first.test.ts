// Setup comes before Home, and its look pictures are phone-shaped (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { webpAlpha } from "./webpAlpha";

test("Home is covered until we know whether setup is needed", () => {
  const s = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(s, /\{!setupChecked && !setupOpen && <SetupCover onGiveUp=\{\(\) => setSetupChecked\(true\)\} \/>\}/);
});

test("every Choose your look picture has a see-through background", () => {
  // Read in Node (tests/webpAlpha.ts) rather than with Python's Pillow, which the CI runner doesn't have.
  const looks = readdirSync("client/public/setup2").filter((x) => x.startsWith("look-"));
  assert.ok(looks.length >= 10, `${looks.length} look pictures`);
  for (const f of looks) {
    const { width, alpha } = webpAlpha(`client/public/setup2/${f}`);
    assert.ok(alpha, `${f} has no see-through layer`);
    assert.equal(alpha[3 * width + 3], 0, `${f}: the corner is see-through, not a black box`);
  }
});

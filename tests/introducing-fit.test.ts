// arisetodo.com/introducing (Dec 13, 2026): "$4,800+" ran past its tile and lost its "+", and the gradient on "here"
// stopped short of the last letter (tight letter-spacing pulls the glyph past the word's box).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

for (const f of ["client/public/introducing/index.html", "client/public/introducing/e/index.html"]) {
  test(`${f}: big numbers fit their tile and gradient words aren't clipped`, () => {
    const html = readFileSync(f, "utf8");
    assert.match(html, /\.tile\{[^}]*container-type:inline-size/);
    assert.match(html, /\.tile \.num\{[^}]*font-size:clamp\(40px,min\(7vw,19cqi\),84px\);white-space:nowrap/);
    assert.match(html, /span\.g\{padding:0 \.1em;margin:0 -\.1em/);
  });
}

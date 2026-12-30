// The owner, Dec 30, 2026 (a screenshot of an email open, gray above it): "tf is there grey". The page behind Mail, and the
// strip under the iPhone's clock, took the see-through color of Mail's message bar (92% white), gray over black.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isOpaqueColor } from "../shared/cssColor";

test("only a solid color is used for the page behind a full-page app", () => {
  for (const c of ["rgb(255, 255, 255)", "rgba(255, 255, 255, 1)", "#ffffff", "#fff", "rgb(11 11 13)", "color(srgb 1 1 1)", "rgb(255, 0, 0)", "rgb(10 20 0)"]) assert.equal(isOpaqueColor(c), true, c);
  for (const c of ["", "transparent", "rgba(0, 0, 0, 0)", "rgba(255, 255, 255, 0.92)", "rgb(255 255 255 / 0.92)", "color(srgb 1 1 1 / 0.92)", "rgb(255 255 255 / 92%)", "#ffffffeb", "#fffe"]) assert.equal(isOpaqueColor(c), false, c);
  assert.match(readFileSync("client/src/lib/hubFill.ts", "utf8"), /const solid = isOpaqueColor;/);
  // Mail's bar is still see-through (its blur), so the fix is in the color picker, not the bar.
  assert.match(readFileSync("client/src/components/mail/mail.css", "utf8"), /\.am-thread-bar \{[^}]*color-mix\(in srgb, var\(--m-bg\) 92%, transparent\)/);
});

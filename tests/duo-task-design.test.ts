import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Audit, Dec 12 2026: on the iPhone Duo held open (890 points wide, so under the phone breakpoint) the Tasks list
// stretched to the whole screen's width from inside the right half: it covered the menu and ran off the right edge.
test("the phone's edge-to-edge task designs leave the iPhone Duo's open screen alone", () => {
  const css = readFileSync("client/src/components/teacher-hub/taskDesigns.css", "utf8");
  const rule = css.split("\n").find((l) => l.includes("[data-task-design] { margin-left: calc(50% - 50vw)"));
  assert.ok(rule, "the edge-to-edge rule is still there for phones");
  assert.match(rule!, /:where\(:root:not\(\[data-duo="book"\]\)\) \[data-task-design\]/);
  assert.match(css, /html\[data-td-page\]:not\(\[data-duo="book"\]\) body aside\.w-full\.border-b/);
  // Side hubs' own rule still wins over it (the :where keeps the phone rule's weight the same).
  assert.match(css, /\[data-phone-look="side"\] \[data-task-design\] \{ margin-left: -12px/);
});

// The same audit: "Open, turned" (626 x 890) in a window shorter than the phone was cut off at the bottom, because the
// scaled phone was laid out at full height from the top of the stage instead of centred in it.
test("the Duo viewer centres the phone, so a scaled-down phone fits the window", () => {
  const html = readFileSync("client/public/duo-preview.html", "utf8");
  assert.match(html, /\.scaler\{position:absolute;top:50%;left:50%/);
  assert.match(html, /scaler\.style\.transform = "translate\(-50%, -50%\) scale\("/);
});

// The iPhone app's keyboard (Dec 5, 2026): sheets slide up with the keyboard as it comes up, on the native
// keyboard's "will show", instead of sitting behind it until the page is made shorter and then jumping.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("sheets ride up with the iPhone keyboard instead of jumping after it", () => {
  const ts = readFileSync("client/src/lib/keyboardInset.ts", "utf8");
  assert.match(ts, /nativeListen\("Keyboard", "keyboardWillShow"/);
  assert.match(ts, /nativeListen\("Keyboard", "keyboardWillHide"/);
  // The rise is the keyboard's height less however much shorter the page already got, kept in step on resize.
  assert.match(ts, /setLift\(kh - \(startH - window\.innerHeight\), false\)/);
  assert.match(ts, /window\.addEventListener\("resize", \(\) => \{ if \(lifted\) setLift\(kh - \(startH - window\.innerHeight\), true\); \}\)/);
  assert.match(ts, /if \(lifted\) return;/);
  const css = readFileSync("client/src/keyboard-inset.css", "utf8");
  // The sheet itself keeps its size (no page showing under it, Dec 5, 2026): only what's inside it rises.
  assert.ok(!/html\.kb-lift \.kb-sheet \{/.test(css));
  assert.match(css, /html\.kb-lift-on \.kb-sheet > \* \{ padding-bottom: var\(--kb-lift, 0px\) !important; \}/);
  assert.match(css, /html\.kb-lift-snap \.kb-sheet > \* \{ transition: none !important; \}/);
});

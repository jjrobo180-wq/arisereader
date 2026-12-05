// The iPhone app's keyboard (Dec 5, 2026): sheets slide up with the keyboard as it comes up, on the native
// keyboard's "will show", instead of sitting behind it until the page is made shorter and then jumping.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("sheets ride up with the iPhone keyboard instead of jumping after it", () => {
  const ts = readFileSync("client/src/lib/keyboardInset.ts", "utf8");
  assert.match(ts, /nativeListen\("Keyboard", "keyboardWillShow"/);
  assert.match(ts, /nativeListen\("Keyboard", "keyboardWillHide"/);
  assert.match(ts, /window\.innerHeight - kh/);
  assert.match(ts, /if \(lifted\) return;/);
  const css = readFileSync("client/src/keyboard-inset.css", "utf8");
  assert.match(css, /html\.kb-lift \.kb-sheet \{[^}]*height: var\(--kb-height, 100%\);[^}]*transition: height/);
  // The open keyboard's fitting still wins over the resting height.
  assert.match(css, /html\.kb-open \.kb-sheet \{[^}]*height: var\(--kb-height, 100%\) !important;/);
});

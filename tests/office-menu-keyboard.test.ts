// Arise Docs, Sheets and Slides menus with the iPhone keyboard up (the owner, Dec 13, 2026: the Insert menu flipped
// above its button and covered the title and the clock).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync("client/src/components/office/officeUi.tsx", "utf8");

test("menus fit the visible area: the keyboard's, never under the status bar, scrolling inside when tall", () => {
  assert.match(ui, /window\.visualViewport/);
  assert.match(ui, /safe-area-inset-top/);
  assert.match(ui, /maxHeight: pos \? pos\.maxH/);
  assert.doesNotMatch(ui, /max-h-\[80vh\] overflow-auto rounded-xl/);
  // Stays under its button unless there's clearly more room above.
  assert.match(ui, /h <= below \|\| below >= above \|\| below >= 220/);
});

test("menus move again when the keyboard opens or closes, and opening one keeps the cursor and keyboard", () => {
  assert.match(ui, /vv\?\.addEventListener\("resize", again\)/);
  assert.match(ui, /data-testid=\{`menu-\$\{m\.label\.toLowerCase\(\)\}`\}\s*\n\s*\/\/[^\n]*\n\s*onMouseDown=\{\(e\) => e\.preventDefault\(\)\}/);
});

// Designs on a phone (the owner, Dec 13, 2026): the page number on the first page thumbnail was cut off, and scrolling
// sometimes stopped working.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ed = readFileSync("client/src/components/office/DesignEditor.tsx", "utf8");

test("the page strip leaves room for the page numbers", () => {
  assert.match(ed, /overflow-x-auto py-1\.5 pl-1\.5 pr-1 \[scrollbar-width:thin\]" data-testid="design-pages"/);
});

test("the canvas always scrolls; only selected elements and handles hold the finger, and a lost finger ends the drag", () => {
  assert.doesNotMatch(ed, /touchAction: drag\.current \? "none"/);
  assert.match(ed, /style=\{\{ touchAction: "pan-x pan-y" \}\} onPointerMove=\{onMove\} onPointerUp=\{onUp\} onPointerCancel=\{onUp\} onLostPointerCapture=\{onUp\}/);
  assert.match(ed, /\[data-design-handle\]\{touch-action:none\}/);
  assert.match(ed, /\[data-el="\$\{CSS\.escape\(x\)\}"\]/);
  assert.equal((ed.match(/data-design-handle=""/g) || []).length, 2);
});

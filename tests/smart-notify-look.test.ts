// Smart notifications on a phone (the owner, Dec 13, 2026: "the boxes are small and not aligned with the words").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("client/src/components/family-hub/SmartNotifications.tsx", "utf8");

test("times are neat chips we draw ourselves, opening the iPhone's picker, not the iPhone's own boxes", () => {
  assert.match(src, /function TimeChip\(/);
  assert.match(src, /<span className="tabular-nums leading-none">\{clock12\(value\)\}<\/span>/);
  assert.match(src, /<input type="time" value=\{value\} aria-label=\{label\}[^\n]*\n\s+className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0" \/>/);
  assert.match(src, /<TimeChip value=\{x\.time\} label=\{`Time for \$\{x\.title\}`\}/);
  assert.doesNotMatch(src, /const timeInput/);
});

test("timeline bubbles sit a whole bubble apart, each with a stem to its time", () => {
  assert.match(src, /bottom = 36 \+ r \* 42/);
  assert.match(src, /h-\[10\.5rem\] overflow-hidden/);
  assert.doesNotMatch(src, /opacity-60/);
});

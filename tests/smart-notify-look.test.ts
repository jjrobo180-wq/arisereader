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

test("Days of the week look (Dec 26, 2026): Monday-first day dots on every reminder, plain icons, no gradient or emoji", () => {
  assert.match(src, /const WEEK = \[1, 2, 3, 4, 5, 6, 0\];/);
  assert.match(src, /data-testid="smart-days"/);
  assert.match(src, /onEdit\(\{ kind: "days", source: x\.source, id: x\.id/);
  assert.match(src, /disabled=\{last\}/);
  assert.doesNotMatch(src, /gradient/);
  assert.doesNotMatch(src, /\{x\.emoji\}/);
  assert.doesNotMatch(src, /Sparkles/);
});

// The "..." menu in the quiet page head stays solid at night (Dec 8, 2026: in Lilac night the page showed through it).
// Run with: npx tsx --test tests/quiet-menu-night.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../client/src/quiet-menu.css", import.meta.url), "utf8");

test("the top row's see-through buttons rule leaves the open menu alone", () => {
  assert.match(css, /\.quiet-crumbs\.quiet-crumbs\.quiet-crumbs :is\(button, a, \[class\*="rounded-full"\], \[class\*="bg-"\], \[class\*="border"\]\):not\(\[role="menu"\], \[role="menu"\] \*, \.hub-store-btn\) \{ background: transparent !important;/);
  assert.match(css, /\.quiet-crumbs\.quiet-crumbs\.quiet-crumbs :is\(button, a\):not\(\[role="menu"\] \*, \.hub-store-btn\):hover/);
});

test("the menu has a solid panel in the style's night colors, readable text and a visible hover", () => {
  assert.match(css, /\[data-quiet-night\]\[data-quiet-look\]\[data-quiet-page\] \.quiet-crumbs \[role="menu"\] \{ background: var\(--qn-raised\) !important; border-color: var\(--qn-line\) !important; color: var\(--qn-text\) !important;/);
  assert.match(css, /\.quiet-crumbs \[role="menu"\] :is\(\.text-slate-700\) \{ color: var\(--qn-text\) !important; \}/);
  assert.match(css, /\.quiet-crumbs \[role="menu"\] button:hover \{ background: color-mix\(in srgb, var\(--qn-text\) 9%, transparent\) !important; \}/);
});

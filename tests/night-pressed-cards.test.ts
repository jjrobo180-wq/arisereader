import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

// The owner, Dec 13, 2026: "dark mode when pressing on a plugin - can't see through the white".
test("at night no hovered or pressed card, tile or row turns white anywhere", () => {
  const q = read("client/src/quiet-menu.css");
  assert.match(q, /html\[data-hub-night="1"\] :is\(\[class\*="hover:bg-white"\][^{]*:hover,html\[data-hub-night="1"\] :is\(\[class\*="active:bg-white"\][^{]*:active\{background-color:var\(--qn-hover,#2c2c2c\)!important\}/);
});


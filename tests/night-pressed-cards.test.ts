import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

// The owner, Dec 13, 2026: "dark mode when pressing on a plugin - can't see through the white".
test("a pressed store card at night is a lighter charcoal, not white", () => {
  const q = read("client/src/quiet-menu.css");
  assert.match(q, /\[data-quiet-store\]\[data-quiet-night\] \[class\*="shadow-\[0_10px_24px"\]:hover \{ background: var\(--s-raised\); \}/);
});

test("at night no hovered or pressed card, tile or row turns white anywhere", () => {
  const q = read("client/src/quiet-menu.css");
  assert.match(q, /html\[data-hub-night="1"\] :is\(\[class\*="hover:bg-white"\][^{]*:hover,html\[data-hub-night="1"\] :is\(\[class\*="active:bg-white"\][^{]*:active\{background-color:var\(--qn-hover,#2c2c2c\)!important\}/);
});

test("the store's slide dots stay white at night", () => {
  const m = read("client/src/components/plugin-store/MarketPromo.tsx");
  assert.match(m, /style=\{\{ background: n === i \? "#fff" : "rgba\(255,255,255,\.45\)" \}\}/);
  assert.match(read("client/src/index.css"), /\[data-dark-island\] \.bg-white:not\(\.h-2\)/);
});

test("night store: a hovered card's Add button and Premium tag stay lighter than the card", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\[data-quiet-store\]\[data-quiet-night\] \[class\*="shadow-\[0_10px_24px"\]:is\(:hover,:active\) \* \{ --s-raised: #3a3a3a; --s-accent-soft: #3a3a3a; \}/);
});

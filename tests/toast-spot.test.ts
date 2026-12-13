// Toasts never cover an open pop-up's buttons (client/src/lib/toastSpot.ts, Dec 13, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toastSpot } from "../client/src/lib/toastSpot";

test("with no pop-up open, toasts stay where they are", () => {
  assert.equal(toastSpot([], 844), null);
});

test("a phone's bottom sheet: the toast sits just above it, clear of its buttons", () => {
  // Jermaine's "No purchases to check" sheet starts about 560px down an 844px iPhone screen.
  const bottom = toastSpot([560], 844, 47);
  assert.equal(bottom, 844 - 560 + 10);
  // The toast (about 48px tall) ends above the sheet's top edge, so nothing in the sheet is under it.
  assert.ok(844 - (bottom as number) <= 560);
});

test("a centred pop-up on a computer: the toast goes above it", () => {
  assert.equal(toastSpot([220], 900), 900 - 220 + 10);
});

test("two pop-ups: above the higher one", () => {
  assert.equal(toastSpot([500, 300], 844), 844 - 300 + 10);
});

test("a nearly full-height sheet with no room above: the toast goes to the top and lets taps through", () => {
  assert.equal(toastSpot([50], 844, 47), "top");
  const css = readFileSync("client/src/index.css", "utf8");
  assert.match(css, /html\[data-sheet-open\] \.fixed\[role="status"\]:not\(:has\(button, a, input, select, textarea\)\)[^{]*\{\s*pointer-events: none;/);
  assert.match(css, /html\[data-sheet-open="above"\][^{]*\{\s*top: auto;\s*bottom: var\(--toast-bottom/);
  assert.match(css, /html\[data-sheet-open="top"\][^{]*\{\s*top: max\(\.75rem, env\(safe-area-inset-top\)\);\s*bottom: auto;/);
});

test("it runs for the whole app, and the bank messages read naturally", () => {
  const main = readFileSync("client/src/main.tsx", "utf8");
  assert.match(main, /\ninstallToastSpot\(\);/);
  const card = readFileSync("client/src/components/bank/BankReview.tsx", "utf8");
  assert.match(card, /say\(`Added \$\{dollars\(t\.amount\)\} \(\$\{t\.merchant \|\| t\.name\}\) to \$\{where \|\| "Other"\}`\)/);
  assert.match(card, /say\(`Took \$\{dollars\(t\.amount\)\} \(\$\{t\.merchant \|\| t\.name\}\) out of your spending`\)/);
});

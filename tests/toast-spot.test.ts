// Toasts never cover an open pop-up's buttons (client/src/lib/toastSpot.ts, Dec 13, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isBackdrop, toastSpot } from "../client/src/lib/toastSpot";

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

test("a nearly full-height sheet with no room above: the toast goes to the top", () => {
  assert.equal(toastSpot([50], 844, 47), "top");
});

test("older pop-ups with no dialog marking are found by their dimmed, see-through background", () => {
  assert.equal(isBackdrop("rgba(22, 21, 42, 0.65)"), true);
  assert.equal(isBackdrop("rgb(22 21 42 / 0.5)"), true);
  assert.equal(isBackdrop("rgba(0, 0, 0, 0)", "none"), false); // an invisible click catcher behind a menu
  assert.equal(isBackdrop("rgb(255, 255, 255)"), false); // a solid full-screen page, not a pop-up
  assert.equal(isBackdrop("rgba(0, 0, 0, 0)", "blur(4px)"), true);
});

test("every kind of toast is moved, in front of the pop-up, and a toast with buttons stays tappable", () => {
  const src = readFileSync("client/src/lib/toastSpot.ts", "utf8");
  assert.match(src, /const TOASTS = '\[role="status"\], \[aria-live="polite"\], \[aria-live="assertive"\], \[class\*="-toast"\], \[data-toast\]';/);
  assert.match(src, /const DIALOGS = '\[role="dialog"\], \[role="alertdialog"\], \[aria-modal="true"\], dialog\[open\]';/);
  assert.match(src, /querySelectorAll<HTMLElement>\("\.fixed\.inset-0"\)/);
  assert.match(src, /if \(s\.position !== "fixed"\) return;/);
  assert.match(src, /t\.style\.setProperty\("z-index", "2147483000"\);/);
  assert.match(src, /if \(!t\.querySelector\(CONTROLS\) && !t\.matches\(CONTROLS\)\) t\.style\.setProperty\("pointer-events", "none"\);/);
  // WorkHub's stack of toasts (with Undo) sat under its pop-ups; it's marked so it moves too.
  assert.match(readFileSync("client/src/components/teacher-hub/HubToast.tsx", "utf8"), /<div data-toast className="pointer-events-none fixed inset-x-0 bottom-0/);
});

test("it runs for the whole app, and the bank messages read naturally", () => {
  const main = readFileSync("client/src/main.tsx", "utf8");
  assert.match(main, /\nvoid import\("\.\/lib\/toastSpot"\)\.then\(\(m\) => m\.installToastSpot\(\)\)/);
  const card = readFileSync("client/src/components/bank/BankReview.tsx", "utf8");
  assert.match(card, /say\(`Added \$\{dollars\(t\.amount\)\} \(\$\{t\.merchant \|\| t\.name\}\) to \$\{where \|\| "Other"\}`\)/);
  assert.match(card, /say\(`Took \$\{dollars\(t\.amount\)\} \(\$\{t\.merchant \|\| t\.name\}\) out of your spending`\)/);
});

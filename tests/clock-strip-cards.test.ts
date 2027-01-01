// A card at the top of a page scrolls under the clock's strip; it doesn't paint the strip (the owner, Jan 1, 2027:
// "scrolling up does this stupid white box", Arise OS's white Plugin Store card at the top of Home). And the hub
// pill's menu opens on the screen (it opened off the left edge in Spotlight and Marquee).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCard } from "../client/src/lib/clockStrip";

const win = (radius: string) => ({ getComputedStyle: () => ({ borderTopLeftRadius: radius }) }) as unknown as Window;

test("a rounded card with room on both sides is a card", () => {
  assert.equal(isCard({} as Element, { left: 18, width: 354 }, 390, win("24px")), true);
});
test("a band across the whole screen, or one that reaches an edge, is not", () => {
  assert.equal(isCard({} as Element, { left: 0, width: 390 }, 390, win("0px")), false);
  assert.equal(isCard({} as Element, { left: 0, width: 300 }, 390, win("24px")), false, "a band at the left edge");
  assert.equal(isCard({} as Element, { left: 18, width: 354 }, 390, win("0px")), false, "square corners: a band inside the page");
});
test("the strip skips cards at the top of the page", () => {
  assert.match(readFileSync("client/src/lib/clockStrip.ts", "utf8"), /if \(isCard\(el, r, vw, win\)\) return false;\n  return pageTop\(el, win\) <= stripH \+ 2;/);
});
test("the hub pill's menu opens from its left edge", () => {
  assert.match(readFileSync("client/src/spotlight.css", "utf8"), /\.spot-hubmenu \{ min-width: 230px; right: auto; left: 0; max-width: calc\(100vw - 32px\); \}/);
});

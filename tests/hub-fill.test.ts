import test from "node:test";
import assert from "node:assert/strict";
import { phoneMargins } from "../shared/hubFillMath";

const base = { z: 1, screenW: 393, edgeL: 0, inLeft: 16, inRight: 377, curL: 0, curR: 0 };

test("first placement: out past the page's 16px padding to the screen's edges", () => {
  assert.deepEqual(phoneMargins({ ...base, self: { left: 16, right: 377, width: 361 } }), { ml: 16, mr: 16 });
});

test("already in place: stays put", () => {
  assert.deepEqual(phoneMargins({ ...base, curL: 16, curR: 16, self: { left: 0, right: 393, width: 393 } }), { ml: 16, mr: 16 });
});

test("a stale margin that pushed the app past the left edge is pulled back (Dec 19, 2026: the cut-off chat list)", () => {
  // Measured while the page slid in from the right: 200px. Now the app starts 184px off screen.
  const m = phoneMargins({ ...base, curL: 200, curR: 16, self: { left: -184, right: 393, width: 577 } });
  assert.equal(m.ml, 16);
});

test("a parent measured mid-slide can't push it off screen if the app itself sits right", () => {
  const m = phoneMargins({ ...base, inLeft: 216, curL: 16, curR: 16, self: { left: 0, right: 393, width: 393 } });
  assert.equal(m.ml, 16);
});

test("never negative, never wider than the screen, and the side strip is the left edge", () => {
  assert.equal(phoneMargins({ ...base, inLeft: -50, self: { left: -50, right: 393, width: 443 } }).ml, 0);
  assert.ok(phoneMargins({ ...base, inLeft: 5000, curL: 5000, self: { left: 5000, right: 6000, width: 1000 } }).ml <= 393);
  assert.equal(phoneMargins({ ...base, edgeL: 64, inLeft: 80, self: { left: 80, right: 377, width: 297 } }).ml, 16);
});

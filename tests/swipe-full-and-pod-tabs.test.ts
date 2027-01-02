// Jan 1, 2027 (the owner): Today in history's Swipe opens full screen only, and Podcasts' Swipe feed sits right after Home.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SUPER_APP_BY_ID, superPagesFor } from "../shared/superApps";

test("Podcasts: Swipe feed is the second tab, after Home, and can't be lost", () => {
  const app = SUPER_APP_BY_ID.get("podster")!;
  assert.deepEqual(superPagesFor(app).slice(0, 3), ["home", "feed", "modes"]);
  assert.deepEqual(superPagesFor(app, ["library", "modes"]).slice(0, 3), ["home", "feed", "modes"], "an older saved pick still gets it second");
});

test("Today in history: Swipe is full screen only, and the day picker shows over it", () => {
  const s = readFileSync("client/src/components/family-hub/TodayInHistory.tsx", "utf8");
  assert.doesNotMatch(s, /Full screen swipe|Expand full screen|<SwipeFeed[^>]*\binline\b/);
  assert.match(s, /onClick=\{onExit\}/);
  assert.match(s, /\.hist-menu\{position:fixed;inset:0;z-index:470;/);
});

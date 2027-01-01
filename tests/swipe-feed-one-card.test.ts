// One card per screen in every swipe feed (Movie & Show Trailers, the self-help feed, Chores…). The owner, Jan 1, 2027:
// "this plugin shows multiple things on one page, it's out of wack with its scrolling". Cards were sized by the screen
// (100dvh) while a swipe moves by the feed's own height; in the iPhone app those differ, so the next card showed below.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const feed = readFileSync("client/src/components/swipe/SwipeFeed.tsx", "utf8");

test("each full-screen card is exactly as tall as the feed it scrolls in", () => {
  assert.doesNotMatch(feed, /h-\[100dvh\]/);
  assert.match(feed, /<section key=\{i\} className="relative h-full w-full snap-start snap-always overflow-hidden">/);
  assert.match(feed, /el\.scrollTo\(\{ top: Math\.max\(0, i\) \* el\.clientHeight/, "a swipe moves by the feed's height");
});

test("the full-screen feed sits on the page itself, so no plugin box around it can resize it", () => {
  assert.match(feed, /createPortal\(full, document\.body\)/);
});

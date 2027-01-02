// One card per screen in every swipe feed (Movie & Show Trailers, the self-help feed, Chores…). The owner, Jan 1, 2027:
// "this plugin shows multiple things on one page, it's out of wack with its scrolling". Cards were sized by the screen
// (100dvh) while a swipe moves by the feed's own height; in the iPhone app those differ, so the next card showed below.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const feed = readFileSync("client/src/components/swipe/SwipeFeed.tsx", "utf8");

test("each full-screen card is exactly as tall as the feed it scrolls in", () => {
  assert.doesNotMatch(feed, /h-\[100dvh\]/);
  // Jan 1, 2027 ("trailer snap", ee42147cc): the card's classes moved into slideClass, pinned to the feed's height
  // (h-full min-h-full max-h-full, shrink-0 in a flex column), and goTo keeps the card number inside the feed.
  assert.match(feed, /const slideClass = "relative h-full min-h-full max-h-full w-full shrink-0 snap-start snap-always overflow-hidden";/);
  assert.equal(feed.match(/<section key=\{i\} className=\{slideClass\}/g)?.length, 2, "both the inline and the full-screen feed");
  assert.match(feed, /el\.scrollTo\(\{ top: clamped \* el\.clientHeight/, "a swipe moves by the feed's height");
});

test("the full-screen feed sits on the page itself, so no plugin box around it can resize it", () => {
  assert.match(feed, /createPortal\(full, document\.body\)/);
});

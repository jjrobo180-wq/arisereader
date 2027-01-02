// The owner, Jan 2, 2027: "Their is a color issue at the top border the pic should be full screen and not have this
// issue" and "It takes forever to get the podcast about this story".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contentBox } from "../shared/newsPhotoTrim";

/** A w×h picture: a white band `top` rows tall, a black band `bottom` rows tall, and noisy "photo" between. */
function picture(w: number, h: number, top: number, bottom: number, sideBand = 0) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let v: [number, number, number];
    if (y < top) v = [252, 252, 250];
    else if (y >= h - bottom) v = [4, 4, 6];
    else if (x < sideBand || x >= w - sideBand) v = [255, 255, 255];
    else v = [(x * 37 + y * 11) % 255, (x * 13 + y * 29) % 255, (x * 7 + y * 3) % 255];
    d.set([...v, 255], i);
  }
  return d;
}

test("a photo padded with plain bands is found inside them", () => {
  const box = contentBox(picture(200, 200, 40, 30), 200, 200);
  assert.deepEqual(box, { x: 0, y: 40, w: 200, h: 130 });
});

test("side bands are found too", () => {
  const box = contentBox(picture(200, 120, 0, 0, 30), 200, 120);
  assert.deepEqual(box, { x: 30, y: 0, w: 140, h: 120 });
});

test("a plain photo, a thin frame, or a picture that's mostly one color is left alone", () => {
  assert.equal(contentBox(picture(200, 200, 0, 0), 200, 200), null);
  assert.equal(contentBox(picture(200, 200, 2, 0), 200, 200), null, "a 1% strip isn't worth cutting");
  const blank = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  assert.equal(contentBox(blank, 100, 100), null, "an all-white picture isn't cut to nothing");
});

test("News shows the trimmed photo and reads pictures it may not read through our server", () => {
  const feed = readFileSync(new URL("../client/src/components/family-hub/NewsSwipeFeed.tsx", import.meta.url), "utf8");
  assert.match(feed, /useTrimmedPhoto\(src\)/);
  const lib = readFileSync(new URL("../client/src/lib/newsPhotoTrim.ts", import.meta.url), "utf8");
  assert.match(lib, /\/api\/arise-todo\/news\/image/);
  const server = readFileSync(new URL("../server/newsStoryPhotos.ts", import.meta.url), "utf8");
  assert.match(server, /app\.post\("\/api\/arise-todo\/news\/image"/);
  assert.match(server, /publicHost\(u\.hostname\)/, "only public hosts are read");
  assert.match(server, /image\\\/\(jpeg\|png\|webp\|gif\|avif\)/, "only pictures are passed on");
});

test("Podcasts about this story: one quick server answer, asked ahead and kept", () => {
  const server = readFileSync(new URL("../server/earshot.ts", import.meta.url), "utf8");
  assert.match(server, /app\.get\(`\$\{P\}\/story-pods`/);
  assert.match(server, /nowNews!\.list\(NOW_HOURS_MAX/, "the news episodes already kept are looked in first");
  const sheets = readFileSync(new URL("../client/src/components/family-hub/NewsStorySheets.tsx", import.meta.url), "utf8");
  assert.match(sheets, /\/api\/earshot\/story-pods/);
  assert.doesNotMatch(sheets, /\/api\/earshot\/search\?q=/, "no longer three slow searches");
  const feed = readFileSync(new URL("../client/src/components/family-hub/NewsSwipeFeed.tsx", import.meta.url), "utf8");
  assert.match(feed, /prefetchStoryPods\(/);
});

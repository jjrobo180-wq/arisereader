// The owner, Jan 2, 2027 (three screenshots of News): "Some news shows no pictures others show horrible quality". The
// photo lookup's results showed why: 22 of the last 40 stories had only Bing News's small thumbnail (their publishers,
// MSN, The New York Times, Reuters, AP, refuse servers), asked for at 1000 × 560, so it came back blown up and soft.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bingAtOwnSize, parseBingNews } from "../shared/newsStoryPhotos";

const feed = readFileSync("client/src/components/family-hub/NewsSwipeFeed.tsx", "utf8");
const css = readFileSync("client/src/components/family-hub/newsSwipe.css", "utf8");

test("Bing's pictures are used at their own size, including ones found before", () => {
  assert.equal(bingAtOwnSize("https://www.bing.com/th?id=OVFT.abc&pid=News&w=1000&h=560&c=7"), "https://www.bing.com/th?id=OVFT.abc&pid=News");
  assert.equal(bingAtOwnSize("https://media.cnn.com/a.jpg?w=1000"), "https://media.cnn.com/a.jpg?w=1000", "a publisher's own photo is left alone");
  const hits = parseBingNews(`<rss><channel><item><title>A</title><link>https://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fwww.reuters.com%2fa</link><News:Image>https://www.bing.com/th?id=OVFT.x&amp;pid=News</News:Image></item></channel></rss>`);
  assert.doesNotMatch(hits[0].image, /[?&](w|h|c)=/);
});

test("each story asks up to three of its outlets and uses the best picture: the publisher's own photo first", () => {
  assert.match(feed, /const PHOTO_OUTLETS = 3;/);
  assert.match(feed, /clusters\.slice\(Math\.max\(0, index - 1\), index \+ 1 \+ PHOTOS_AHEAD\)\.flatMap\(\(c\) => photoEntries\(c\)\.map/);
  assert.match(feed, /export const photoRank = \(p: NewsPhoto \| null \| undefined\) => \(!p \? 0 : p\.kind === "article" \? \(isThumbnail\(p\.src\) \? 2 : 3\) : 1\);/);
  assert.match(feed, /if \(best && photoRank\(best\) === 3\) return best;/);
});

test("a small photo is framed sharp over a blurred copy of itself, never stretched over the screen", () => {
  assert.match(feed, /const SHARP_WIDTH = 720;/);
  assert.match(feed, /className=\{`nsf-pic-blur \$\{on\}`\}/);
  assert.match(feed, /className=\{`nsf-pic-framed \$\{on\}`\}/);
  assert.match(css, /\.nsf-pic img\.nsf-pic-blur \{ inset: -8%; width: 116%; height: 116%; max-width: none; max-height: none;/);
  assert.match(css, /\.nsf-pic img\.nsf-pic-framed \{[^}]*object-fit: contain;/);
});

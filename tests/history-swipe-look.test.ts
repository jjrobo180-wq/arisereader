// Today in History's Swipe, rebuilt Jan 2, 2027 (the owner: "I can't see the words on this the quality of this plugin
// is weak and needs to be better").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pictureMode } from "../shared/historyLook";
import { parseOnThisDay } from "../shared/lifePlugins";

const src = readFileSync("client/src/components/family-hub/TodayInHistory.tsx", "utf8");

test("a logo or seal is shown whole over a blurred copy; a photo fills the screen", () => {
  const W = "https://upload.wikimedia.org/wikipedia/commons/thumb/";
  assert.equal(pictureMode(`${W}e/e5/NASA_logo.svg/320px-NASA_logo.svg.png`), "contain");
  assert.equal(pictureMode(`${W}a/a1/Seal_of_Texas.png/320px-Seal_of_Texas.png`), "contain");
  assert.equal(pictureMode(`${W}1/1a/Flag_of_Cuba.svg/320px-Flag_of_Cuba.svg.png`), "contain");
  assert.equal(pictureMode(`${W}a/a1/Moon.jpg/320px-Moon.jpg`), "cover");
  assert.equal(pictureMode(`${W}b/b2/Ultima_Thule_CA06_color_20190516.jpg/320px-Ultima_Thule_CA06_color_20190516.jpg`), "cover");
});

test("a story whose first article has no picture takes the next article's", () => {
  const [e] = parseOnThisDay([{ year: 2011, text: "A bombing in Alexandria.", pages: [
    { titles: { normalized: "2011 Alexandria bombing" }, content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/2011_Alexandria_bombing" } } },
    { titles: { normalized: "Alexandria" }, thumbnail: { source: "https://upload.wikimedia.org/x/320px-Alexandria.jpg" } },
  ] }]);
  assert.equal(e.title, "2011 Alexandria bombing", "the story's own article is still the link");
  assert.equal(e.url, "https://en.wikipedia.org/wiki/2011_Alexandria_bombing");
  assert.equal(e.image, "https://upload.wikimedia.org/x/320px-Alexandria.jpg");
});

test("the Swipe screen: full bleed, readable pills, one count, above the hub's menu bar", () => {
  assert.doesNotMatch(src, /<SwipeFeed\b/, "its own full-screen feed, with its own styles");
  assert.match(src, /createPortal\(screen, document\.body\)/);
  assert.match(src, /\.hsw\{position:fixed;inset:0;z-index:43;/, "under the hub's menu bar (45), like News");
  assert.match(src, /\.hsw-cover \.hsw-img\{inset:0;width:100%;height:100%;object-fit:cover/);
  assert.match(src, /\.hsw-contain \.hsw-blur\{/);
  assert.match(src, /\.hsw-kind\[aria-pressed=true\]\{background:#fff;color:#111/, "the kinds are pills, the chosen one white");
  assert.match(src, /bottom:calc\(max\(var\(--hsw-bar\),env\(safe-area-inset-bottom,0px\)\) \+ 18px\)/, "words above the bar");
  assert.equal((src.match(/\{list\.length\}/g) ?? []).length, 1, "the count shows once");
  assert.doesNotMatch(src, /rounded-2xl object-contain/, "no floating picture box");
});

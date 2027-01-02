// Today in History's Swipe, rebuilt Jan 2, 2027 (the owner: "I can't see the words on this the quality of this plugin
// is weak and needs to be better").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pictureMode } from "../shared/historyLook";
import { parseOnThisDay } from "../shared/lifePlugins";

const src = readFileSync("client/src/components/family-hub/TodayInHistory.tsx", "utf8");

test("a photo fills the screen; only a clear logo, seal, flag or map is shown whole (when unsure, a photo)", () => {
  const W = "https://upload.wikimedia.org/wikipedia/commons/thumb/";
  const photo = ["Almaty_Republic_Square_2022.jpg", "Moon.jpg", "Ultima_Thule_CA06_color_20190516.jpg", "Reina_nightclub_Istanbul.png", "Alexandria_church.JPG",
    "Hiroshima_aftermath.gif", "Mapplethorpe_portrait.jpg", "Flagstaff_Arizona_downtown.jpg", "Sealand_fort.jpg", "Iconic_Bridge.jpg"];
  for (const f of photo) assert.equal(pictureMode(`${W}a/a1/${f}/320px-${f}`), "cover", f);
  const logo = ["NASA_logo.svg.png", "Flag_of_Kazakhstan.svg.png", "Seal_of_Texas.png", "Coat_of_arms_of_Poland.png", "Kazakhstan_location_map.png",
    "Atari_Official_2012_Logo.png", "Emblem_of_the_USSR.png"];
  for (const f of logo) assert.equal(pictureMode(`${W}a/a1/${f}/320px-${f}`), "contain", f);
  assert.equal(pictureMode(""), "cover");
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
  assert.match(src, /--hsw-low:calc\(max\(var\(--hsw-bar\),env\(safe-area-inset-bottom,0px\)\) \+ 14px\)/, "words at least 14px above the bar");
  assert.match(src, /\.hsw-body\{[^}]*bottom:var\(--hsw-low\)/);
  assert.match(src, /\.hsw-when b\{font-size:44px/, "normal iOS sizes, not zoomed in");
  assert.match(src, /\.hsw-text\{[^}]*font-size:17px/);
  assert.match(src, /\.hsw-c\{width:44px;height:44px/);
  assert.match(src, /\.hsw-kind\{[^}]*height:32px;[^}]*font-size:14px/);
  assert.match(src, /room=\{\{ top: topRoom \+ 12, bottom: bodyTop - 16 \}\}/, "a logo fits above the words, never under them");
  assert.doesNotMatch(src, /naturalWidth < 420/, "a small photo is still a photo");
  assert.equal((src.match(/ \/ \{list\.length\}/g) ?? []).length, 1, "the count shows once");
  assert.doesNotMatch(src, /of \{list\.length\}/);
  assert.doesNotMatch(src, /rounded-2xl object-contain/, "no floating picture box");
});

test("Read on Wikipedia is a small button (the owner, Jan 2, 2027: \"Make the read on Wikipedia button smaller\")", () => {
  const src = readFileSync(new URL("../client/src/components/family-hub/TodayInHistory.tsx", import.meta.url), "utf8");
  assert.match(src, /\.hsw-go\{[^}]*height:34px[^}]*font-size:13px/);
});

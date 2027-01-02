// A real picture for everything in the Wikipedia Feed (the owner, Jan 2, 2027: "All of the shit on wiki plugin should
// have pics", "Add pictures to it not ai pics").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanPics, commonsUrl, findPics, firstArticlePhoto, firstCommonsPhoto, leadPics, mediaListUrl, picsUrl, SUBJECT_PICS } from "../shared/wikiPics";
import { TOPICS } from "../shared/wikiFeed";

const U = "https://upload.wikimedia.org/wikipedia/commons/thumb";

test("every subject has a real article to take its photo from", () => {
  for (const t of TOPICS) assert.ok(SUBJECT_PICS[t.id], `${t.label} has a picture article`);
  assert.equal(SUBJECT_PICS.space, "Pillars of Creation");
});

test("page pictures by the title asked for, redirects and all", () => {
  const got = leadPics({ query: { normalized: [{ from: "pizza", to: "Pizza" }], redirects: [{ from: "Red-eyed tree frog", to: "Agalychnis callidryas" }], pages: [
    { title: "Pizza", thumbnail: { source: `${U}/pizza.jpg` } },
    { title: "Agalychnis callidryas", thumbnail: { source: `${U}/frog.jpg` } },
    { title: "Nothing", missing: true },
  ] } });
  assert.equal(got.pizza, `${U}/pizza.jpg`);
  assert.equal(got["Red-eyed tree frog"], `${U}/frog.jpg`);
  assert.equal(got.Nothing, null);
  assert.match(picsUrl(["A"]), /pilicense=any/);
});

test("the first photo in the article, skipping maps, logos and charts; Commons photos by name", () => {
  assert.equal(firstArticlePhoto({ items: [
    { type: "image", title: "File:World_map.png", srcset: [{ src: "//upload.wikimedia.org/world_map.png", scale: "1x" }] },
    { type: "video", title: "File:Clip.webm" },
    { type: "image", title: "File:Fireworks_Sydney.jpg", srcset: [{ src: "//upload.wikimedia.org/f1.jpg", scale: "1x" }, { src: "//upload.wikimedia.org/f15.jpg", scale: "1.5x" }] },
  ] }), "https://upload.wikimedia.org/f15.jpg");
  assert.equal(firstCommonsPhoto({ query: { pages: [
    { index: 2, title: "File:B.jpg", imageinfo: [{ mime: "image/jpeg", thumburl: `${U}/b.jpg` }] },
    { index: 1, title: "File:Logo.png", imageinfo: [{ mime: "image/png", thumburl: `${U}/Logo.png` }] },
  ] } }), `${U}/b.jpg`);
  assert.match(mediaListUrl("New Year's Day"), /media-list\/New%20Year's%20Day|media-list\/New_Year/);
  assert.match(commonsUrl("Basketball (ball)"), /filetype%3Abitmap/);
  assert.doesNotMatch(decodeURIComponent(commonsUrl("Basketball (ball)")), /\(ball\)/);
});

test("New Year's Day (no page picture) gets the first photo in it; Atari keeps its logo; nothing at all is null", async () => {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    if (url.startsWith("https://en.wikipedia.org/w/api.php")) return { query: { pages: [
      { title: "Pizza", thumbnail: { source: `${U}/pizza.jpg` } },
      { title: "New Year's Day" },
      { title: "Atari, Inc.", thumbnail: { source: `${U}/Atari_logo.svg/640px-Atari_logo.svg.png` } },
      { title: "Obscure thing" },
    ] } };
    if (url === mediaListUrl("New Year's Day")) return { items: [{ type: "image", title: "File:Fireworks.jpg", srcset: [{ src: "//upload.wikimedia.org/fireworks.jpg", scale: "1x" }] }] };
    if (url.includes("media-list")) return { items: [] };
    if (url.startsWith("https://commons.wikimedia.org/")) return { query: { pages: [] } };
    throw new Error(url);
  };
  const got = await findPics(["Pizza", "New Year's Day", "Atari, Inc.", "Obscure thing"], get);
  assert.deepEqual(got, {
    Pizza: `${U}/pizza.jpg`,
    "New Year's Day": "https://upload.wikimedia.org/fireworks.jpg",
    "Atari, Inc.": `${U}/Atari_logo.svg/640px-Atari_logo.svg.png`,
    "Obscure thing": null,
  });
  assert.ok(!asked.includes(mediaListUrl("Pizza")), "a page photo needs no more looking");
  await assert.rejects(findPics(["A"], async () => null), /couldn't be reached/);
});

test("pictures from the server are checked: only Wikimedia's", () => {
  assert.deepEqual(cleanPics({ A: `${U}/a.jpg`, B: "https://evil.example/x.jpg", C: null }), { A: `${U}/a.jpg`, B: null, C: null });
  assert.equal(cleanPics([1]), null);
});

test("every picture in the plugin looks itself up, the letter tile fills its box, and the server keeps pictures", () => {
  const ui = readFileSync("client/src/components/family-hub/WikiFeed.tsx", "utf8");
  assert.match(ui, /SUBJECT_PICS\[/, "Subjects tiles show photos");
  assert.doesNotMatch(ui, /className="wkq-pic" style=/, "no hand-made letter tiles left");
  assert.match(ui, /\/api\/wiki\/pics\?titles=/);
  assert.match(ui, /\.wkq-pic\{display:grid;place-items:center;width:100%;height:100%/);
  assert.match(ui, /\.wkq-home \.rcp-card-pic > \*/);
  assert.match(ui, /start=\{<Thumb s=\{\{ title: h \}\}/, "search suggestions have pictures");
  assert.match(ui, /wkq-art-pic"><WikiPic src=\{c\.image\}/, "the article's own header picture");
  const server = readFileSync("server/wikiFeed.ts", "utf8");
  assert.match(server, /app\.get\("\/api\/wiki\/pics", auth,/);
  assert.match(server, /"wiki_pics"/);
});

// "What led to this": the earlier articles behind an article, in order, with real pictures (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { backgroundSections, cleanTimeline, findTimeline, firstYear, pagesInfoUrl, sectionLinks, sectionLinksUrl, sectionsUrl, yearText } from "../shared/wikiTimeline";

test("years: ranges, BC and plain numbers that aren't years", () => {
  assert.equal(firstYear("Global conflict from 1939 to 1945"), 1939);
  assert.equal(firstYear("1914–1918 global war"), 1914);
  assert.equal(firstYear("Roman dictator killed in 44 BC"), -44);
  assert.equal(firstYear("about 500 million neurons"), null);
  assert.equal(firstYear("Emperor crowned in 800 AD"), 800);
  assert.equal(yearText(-44), "44 BC");
});

test("the Background section is read first; the opening when there's none", () => {
  assert.deepEqual(backgroundSections({ parse: { sections: [{ line: "Background", index: "1", toclevel: 1 }, { line: "Course of the war", index: "5", toclevel: 1 }, { line: "Aftermath", index: "9", toclevel: 1 }] } }), [1]);
  assert.deepEqual(backgroundSections({ parse: { sections: [{ line: "Biology", index: "1" }] } }), [0]);
  assert.deepEqual(sectionLinks({ parse: { links: [{ ns: 0, title: "World War I", exists: true }, { ns: 14, title: "Category:Wars" }, { ns: 0, title: "Germany" }, { ns: 0, title: "List of wars" }, { ns: 0, title: "World War I" }] } }), ["World War I"]);
});

// World War II, made up like Wikipedia's answers.
const WW2 = "World War II";
const links = ["Treaty of Versailles", "World War I", "Great Depression", "Adolf Hitler", "Japanese invasion of Manchuria", "Spanish Civil War", "Munich Agreement", "Invasion of Poland", "Cold War", "Germany", "Octopus"];
const pages: Record<string, any> = {
  [WW2]: { description: "Global conflict from 1939 to 1945", extract: "World War II was a global conflict.", thumbnail: { source: "https://upload.wikimedia.org/ww2.jpg" } },
  "Treaty of Versailles": { description: "1919 peace treaty ending World War I", extract: "The Treaty of Versailles was signed in 1919.", thumbnail: { source: "https://upload.wikimedia.org/versailles.jpg" } },
  "World War I": { description: "Global war from 1914 to 1918", extract: "World War I was a global conflict.", thumbnail: { source: "https://upload.wikimedia.org/ww1.jpg" } },
  "Great Depression": { description: "Worldwide economic depression from 1929 to 1939", extract: "The Great Depression." },
  "Adolf Hitler": { description: "Dictator of Germany from 1933 to 1945", extract: "Adolf Hitler was a dictator.", thumbnail: { source: "https://upload.wikimedia.org/hitler.jpg" } },
  "Japanese invasion of Manchuria": { description: "1931 invasion of Manchuria by Japan", extract: "The invasion." },
  "Spanish Civil War": { description: "Civil war in Spain from 1936 to 1939", extract: "The war." },
  "Munich Agreement": { description: "1938 agreement over the Sudetenland", extract: "The agreement." },
  "Invasion of Poland": { description: "1939 German and Soviet invasion", extract: "The invasion." },
  "Cold War": { description: "Geopolitical tension from 1947 to 1991", extract: "After the war." },
  "Octopus": { description: "Soft-bodied eight-limbed mollusc", extract: "An octopus." },
};
async function getJson(url: string) {
  if (url === sectionsUrl(WW2)) return { parse: { title: WW2, sections: [{ line: "Background", index: "1", toclevel: 1 }, { line: "Course of the war", index: "2", toclevel: 1 }] } };
  if (url === sectionLinksUrl(WW2, 1)) return { parse: { links: links.map((t) => ({ ns: 0, title: t, exists: true })) } };
  const m = /titles=([^&]+)$/.exec(url);
  if (m) return { query: { pages: decodeURIComponent(m[1]).split("|").filter((t) => pages[t]).map((t) => ({ title: t, ...pages[t] })) } };
  throw new Error("unexpected " + url);
}

test("World War II leads back to World War I, Versailles, the Depression, Manchuria, Spain, Munich and Poland, in order", async () => {
  const t = await findTimeline(WW2, getJson);
  assert.equal(t.year, 1939);
  const titles = t.items.map((i) => i.title);
  assert.deepEqual(titles, ["World War I", "Treaty of Versailles", "Great Depression", "Japanese invasion of Manchuria", "Adolf Hitler", "Spanish Civil War", "Munich Agreement", "Invasion of Poland"]);
  assert.ok(!titles.includes("Cold War"), "nothing from after");
  assert.ok(!titles.includes("Octopus"), "nothing without a year");
  assert.equal(t.items[0].image, "https://upload.wikimedia.org/ww1.jpg", "real pictures");
  assert.equal(t.items[0].why, "Global war from 1914 to 1918");
  assert.match(pagesInfoUrl(["A"]), /pilicense=any/, "pictures of any license, so most articles have one");
  assert.deepEqual(cleanTimeline(JSON.parse(JSON.stringify(t))), t);
  assert.equal(cleanTimeline({ title: "x" }), null);
});

test("the plugin shows real photos (any license, no referrer) and What led to this, and the server keeps timelines", () => {
  const feed = readFileSync("shared/wikiFeed.ts", "utf8");
  assert.match(feed, /pilicense=any/);
  const ui = readFileSync("client/src/components/family-hub/WikiFeed.tsx", "utf8");
  assert.match(ui, /What led to this/);
  assert.match(ui, /referrerPolicy="no-referrer"/);
  assert.match(ui, /QpTabs/);
  const server = readFileSync("server/wikiFeed.ts", "utf8");
  assert.match(server, /app\.get\("\/api\/wiki\/timeline", auth,/);
});

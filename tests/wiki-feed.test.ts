import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanProfile, dwellSignal, isMature, laneOdds, laneUrl, learn, markSeen, mergeProfiles, newProfile, pickLane, pickSeed, rng, toCards, toggleSave, trendTitles, weave, type WikiCard } from "../shared/wikiFeed";

const page = (title: string, o: any = {}) => ({ title, ns: 0, index: 1, extract: "x".repeat(200), description: "d", fullurl: `https://en.wikipedia.org/wiki/${title}`, ...o });

test("Wikipedia's answer becomes cards: no stubs, lists, disambiguation, repeats or mature topics", () => {
  const json = { query: { pages: [
    page("Black hole", { thumbnail: { source: "https://upload.wikimedia.org/a.jpg", width: 900, height: 600 }, index: 2 }),
    page("Mercury", { pageprops: { disambiguation: "" } }),
    page("List of comets"),
    page("Tiny stub", { extract: "Short." }),
    page("Saturn"),
    page("Pornography in Japan"),
  ] } };
  const cards = toCards(json, "seed", "Neutron star", { seen: ["Saturn"], nope: [] });
  assert.deepEqual(cards.map((c) => c.title), ["Black hole"]);
  assert.equal(cards[0].image, "https://upload.wikimedia.org/a.jpg");
  assert.equal(cards[0].from, "Neutron star");
  assert.equal(toCards(json, "seed", undefined, { seen: [], nope: [], matureOff: true }).length, 3);
  assert.ok(isMature({ title: "Erotic art", description: "", extract: "" }));
  assert.ok(!isMature({ title: "Sextant", description: "navigation instrument", extract: "" }));
});

test("it learns: what holds you becomes a seed, its lane and topic gain, skips and 'not for me' push away", () => {
  let p = newProfile(["space", "music"], 1000);
  assert.equal(p.topics.space, 3);
  const before = laneOdds(p);
  assert.equal(before.seed, 0, "no seeds yet");
  p = learn(p, { title: "Black hole", lane: "topic", from: "space" }, "like", 2000);
  assert.ok(p.topics.space > 3);
  assert.equal(p.seeds[0].title, "Black hole");
  for (let i = 0; i < 30; i++) p = learn(p, { title: `Star ${i}`, lane: "seed", from: "Black hole" }, "dwell", 3000 + i);
  for (let i = 0; i < 10; i++) p = learn(p, { title: `Song ${i}`, lane: "topic", from: "music" }, "skip", 5000 + i);
  assert.ok(p.topics.music < 3);
  // Ten skips in a row: the feed breaks out of the rut with more discovery (Nov 29, 2026)...
  assert.ok(laneOdds(p).explore > 0.2, `a run of skips means more discovery (${laneOdds(p).explore})`);
  // ...and once something lands again, the seed lane leads.
  const after = laneOdds({ ...p, skips: 0 });
  assert.ok(after.seed > 0.4, `seed lane leads once it works (${after.seed})`);
  assert.ok(after.explore >= 0.1 - 1e-9, "discovery never stops");
  p = learn(p, { title: "Celebrity gossip", lane: "explore" }, "nope", 9000);
  assert.ok(p.nope.includes("Celebrity gossip"));
  assert.equal(toCards({ query: { pages: [page("Celebrity gossip")] } }, "explore", undefined, p).length, 0);
  assert.equal(dwellSignal(1), "skip");
  assert.equal(dwellSignal(12), "dwell");
});

test("lanes and seeds are drawn in proportion, and the requests ask Wikipedia for the right things", () => {
  let p = newProfile(["history"]);
  p = learn(p, { title: "Roman Empire", lane: "topic", from: "history" }, "share");
  const r = rng(42);
  const counts: Record<string, number> = { seed: 0, topic: 0, trend: 0, explore: 0 };
  for (let i = 0; i < 2000; i++) counts[pickLane(p, r)]++;
  assert.ok(counts.explore > 150 && counts.topic > 300 && counts.seed > 100, JSON.stringify(counts));
  assert.equal(pickSeed(p, rng(1)), "Roman Empire");
  assert.match(laneUrl("seed", "Roman Empire", rng(1)), /gsrsearch=morelike%3ARoman%20Empire/);
  assert.match(laneUrl("topic", "history", rng(1)), /articletopic%3Ahistory/);
  for (let i = 1; i < 40; i++) assert.match(laneUrl("explore", null, rng(i)), /generator=random|articletopic%3A/);
  assert.match(laneUrl("seed", "x", rng(1)), /origin=\*/);
});

test("cards are woven so lanes don't clump, saves toggle, profiles merge across devices", () => {
  const c = (title: string, lane: any, image = false): WikiCard => ({ title, lane, description: "", extract: "", url: "", ...(image ? { image: "https://x/y.jpg" } : {}) });
  const { out } = weave([c("a", "seed"), c("b", "seed"), c("c", "seed"), c("d", "explore", true), c("e", "trend")], 5);
  for (let i = 2; i < out.length; i++) assert.ok(!(out[i].lane === out[i - 1].lane && out[i].lane === out[i - 2].lane), out.map((x) => x.lane).join());
  let p = toggleSave(newProfile(), { title: "Octopus", description: "Mollusc" });
  assert.equal(p.saved.length, 1);
  assert.equal(toggleSave(p, { title: "Octopus", description: "" }).saved.length, 0);
  const phone = markSeen({ ...p, updatedAt: 10 }, ["A", "B"]);
  const laptop = markSeen({ ...newProfile(), updatedAt: 20 }, ["C"]);
  const m = mergeProfiles(phone, laptop);
  assert.deepEqual([...m.seen].sort(), ["A", "B", "C"]);
  assert.equal(m.saved.length, 1, "a save the other device never saw is kept");
  assert.deepEqual(cleanProfile({ topics: { space: 99, bogus: 3 }, seen: ["x", "x", 5] }).topics, { space: 20 });
  assert.deepEqual(trendTitles({ tfa: { title: "Octopus" }, mostread: { articles: [{ title: "Main_Page" }, { title: "Taylor_Swift" }] } }), ["Octopus", "Taylor Swift"]);
});

test("searches and subtopics teach the feed, and a search feed is its results in order with related ones between", async () => {
  const { learnSearch, learnSubtopic, interleave, laneOdds, laneUrl, searchPageUrl, relatedUrl, SUBTOPICS, TOPICS, toCards, newProfile, rng, MIN_BYTES } = await import("../shared/wikiFeed");
  let p = newProfile(["history"], 1000, ["World War II"]);
  assert.equal(p.seeds[0].title, "World War II");
  p = learnSearch(p, "ww2", "World War II", 2000);
  p = learnSearch(p, "WW2", "World War II", 3000);
  assert.equal(p.searches.length, 1, "the same search, any case, is one term that grows");
  assert.equal(p.searches[0].w, 8);
  assert.ok(p.seeds.find((s) => s.title === "World War II")!.w > 4);
  assert.ok(laneOdds(p).search > 0, "searches get their own lane in For you");
  assert.match(laneUrl("search", "ww2", rng(3)), /gsrsearch=ww2/);
  p = learnSubtopic(p, "Ancient Rome", 4000);
  assert.ok(p.seeds.some((s) => s.title === "Ancient Rome"));
  for (const t of TOPICS) assert.ok((SUBTOPICS as any)[t.id]?.length >= 6, `${t.id} has subtopics`);
  assert.ok(SUBTOPICS.history.includes("World War II"));
  assert.match(searchPageUrl("ww2", 2), /gsroffset=40/);
  assert.match(relatedUrl("World War II", 0), /morelike%3AWorld%20War%20II/);
  const c = (title: string, lane: any) => ({ title, lane, description: "", extract: "", url: "" });
  assert.deepEqual(interleave([c("a", "search"), c("b", "search"), c("c", "search")], [c("x", "seed"), c("a", "seed")]).map((x) => x.title), ["a", "b", "x", "c"]);
  // Stubs are left out of For you, never out of a search.
  const stub = { query: { pages: [{ title: "Village hall", ns: 0, extract: "x".repeat(200), length: 1500 }] } };
  assert.equal(toCards(stub, "explore", undefined, { seen: [], nope: [] }).length, 0);
  assert.equal(toCards(stub, "search", "village", { seen: [], nope: [] }).length, 1);
  assert.equal(MIN_BYTES.search, 0);
});

test("an article reads as pages of prose: lists of sources, charts and maps are left out", async () => {
  const { paginate, skipSection, boringImage, budgetFor, toCards } = await import("../shared/wikiFeed");
  for (const h of ["See also", "References", "External links", "Further reading", "Notes", "Career statistics", "Discography", "Gallery"]) assert.ok(skipSection(h), h);
  for (const h of ["Early life", "Legacy", "The war in Europe", "Death"]) assert.ok(!skipSection(h), h);
  for (const src of ["https://upload.wikimedia.org/a/b/World_War_II_casualties_chart.png", "Map_of_Europe_1942.jpg", "https://u/x/Flag_of_Japan.svg.png", "Population graph of Ohio", "Logo_of_Nike.png"]) assert.ok(boringImage(src), src);
  for (const src of ["https://upload.wikimedia.org/a/b/Raising_the_Flag_on_Iwo_Jima.jpg", "https://upload.wikimedia.org/x/LeBron_James_2019.jpg", "Mapplethorpe portrait.jpg"]) assert.ok(!boringImage(src), src);
  // A card's own picture is dropped when it's a chart or a map.
  const json = { query: { pages: [{ title: "Ohio", ns: 0, extract: "x".repeat(200), thumbnail: { source: "https://upload.wikimedia.org/x/Map_of_Ohio.svg.png" } }] } };
  assert.equal(toCards(json, "search", "ohio", { seen: [], nope: [] })[0].image, undefined);

  const p = (n: number) => ({ kind: "p" as const, html: "x".repeat(n), text: n });
  const blocks = [p(300), p(300), { kind: "h" as const, html: "Early life", text: 10 }, p(400), { kind: "img" as const, html: "", text: 0, src: "https://upload.wikimedia.org/a.jpg" }, p(500), p(500), { kind: "h" as const, html: "Legacy", text: 6 }];
  const pages = paginate(blocks, 400, 900);
  assert.equal(pages[0].length, 1, "the first page holds what fits under the picture");
  for (const pg of pages) assert.notEqual(pg[pg.length - 1].kind, "h", "a heading never ends a page");
  assert.ok(pages.every((pg) => pg.filter((b) => b.kind === "img").length <= 1));
  assert.ok(!pages[0].some((b) => b.kind === "img"), "the first page already has the card's picture");
  assert.ok(budgetFor(300, 600) > budgetFor(300, 300));
});

test("like a short-video feed: watch time against length, a new visit opens on your taste, recent loves count most", async () => {
  const { dwellSignal, pickLane, pickSeed, newProfile, learn } = await import("../shared/wikiFeed");
  assert.equal(dwellSignal(6, 200), "dwell"); // a short card, read through
  assert.equal(dwellSignal(6, 2000), "glance"); // a long one, a glance
  let p = newProfile(["space"], 1000);
  for (let i = 0; i < 6; i++) p = learn(p, { title: `A${i}`, lane: "topic", from: "space" }, "dwell", 2000 + i);
  // Back 3 hours later: the first cards are like what they loved.
  assert.equal(pickLane(p, () => 0.99, p.updatedAt + 3 * 3600_000), "seed");
  // Something loved a minute ago is picked over something loved last week of the same weight.
  const q = { ...p, seeds: [{ title: "Old", w: 5, at: 0 }, { title: "New", w: 5, at: 7 * 86_400_000 - 60_000 }] };
  let newWins = 0;
  for (let i = 0; i < 200; i++) if (pickSeed(q, () => i / 200, 7 * 86_400_000) === "New") newWins++;
  assert.ok(newWins > 140, String(newWins));
});

test("the opening line is tidy, pictures are sharp, and the front page is today's paper (Nov 29, 2026)", async () => {
  const { cleanText, sharpImage, frontPage } = await import("../shared/wikiFeed");
  assert.equal(cleanText("Katherine Chopin (, also ; née O'Flaherty; February 8, 1850 – August 22, 1904) was"), "Katherine Chopin (née O'Flaherty; February 8, 1850 – August 22, 1904) was");
  assert.equal(cleanText("Paris (French pronunciation: ) is the capital"), "Paris is the capital");
  assert.equal(cleanText("Rome (Italian and Latin: Roma, Italian pronunciation: ) is"), "Rome (Italian and Latin: Roma) is");
  assert.equal(cleanText("The cat (Felis catus), also called"), "The cat (Felis catus), also called");
  const thumb = { source: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/320px-X.jpg", width: 320, height: 180 };
  assert.equal(sharpImage(thumb, { source: "https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg", width: 4000, height: 2250 })?.src, "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/1200px-X.jpg");
  assert.equal(sharpImage(thumb, { source: "https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg", width: 500, height: 300 })?.src, "https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg", "a small original isn't blown up");
  const f = frontPage({ tfa: { titles: { normalized: "Hurricane Ida" }, extract: "A storm (, also ; x) that hit Louisiana.", thumbnail: thumb },
    mostread: { articles: [{ titles: { normalized: "Main Page" }, extract: "x" }, { titles: { normalized: "Thanksgiving" }, extract: "A holiday.", views: 5 }, { titles: { normalized: "Pornography" }, extract: "Porn." }] },
    onthisday: [{ year: 1947, text: "Something happened.", pages: [{ titles: { normalized: "United Nations" } }] }] });
  assert.equal(f.featured?.title, "Hurricane Ida");
  assert.equal(f.featured?.extract, "A storm (x) that hit Louisiana.");
  assert.deepEqual(f.mostRead.map((m) => m.title), ["Thanksgiving"], "no Main Page, nothing mature");
  assert.deepEqual(f.onThisDay.map((e) => [e.year, e.title]), [[1947, "United Nations"]]);
  const ui = readFileSync(new URL("../client/src/components/family-hub/WikiFeed.tsx", import.meta.url), "utf8");
  for (const id of ["wiki-featured", "wiki-most-read", "wiki-on-this-day", "wiki-browse"]) assert.ok(ui.includes(`data-testid="${id}"`), id);
  assert.match(ui, /const bigPic = !!c\.image && \(c\.imageW \?\? 0\) >= 520 && !tall;/, "small pictures sit in a frame instead of being blown up");
});

test("subject tiles open their feed on tap, and the front page uses the app's font and colors (Nov 29, 2026)", () => {
  const ui = readFileSync(new URL("../client/src/components/family-hub/WikiFeed.tsx", import.meta.url), "utf8");
  // The list used to open below every tile, off the bottom of a phone screen: a tap seemed to do nothing.
  assert.ok(ui.includes("onClick={() => openTopic(t.id)}"));
  assert.ok(!ui.includes("setBrowse("));
  // No newspaper serif or fixed cream and black: plain app colors, which night mode and the looks restyle.
  for (const gone of ["Georgia", "#fbf8f2", "bg-[#1c1917]", "text-[#1c1917]", "#e7e0d2"]) assert.ok(!ui.includes(gone), gone);
  assert.ok(ui.includes("bg-[#6e5ae0]"));
});

test("the front page fits the phone, and Saved and Liked show pictures with readable words (Dec 1, 2026)", async () => {
  const { shelfInfo } = await import("../shared/wikiFeed");
  const got = shelfInfo({ query: {
    normalized: [{ from: "collaboration with Nazi Germany", to: "Collaboration with Nazi Germany" }],
    redirects: [{ from: "Collaboration with Nazi Germany", to: "Collaboration with Nazi Germany and Fascist Italy" }],
    pages: [
      { title: "Collaboration with Nazi Germany and Fascist Italy", description: "Cooperation with the Axis", thumbnail: { source: "https://upload.wikimedia.org/x.jpg" } },
      { title: "Logo test", thumbnail: { source: "https://upload.wikimedia.org/Company_logo.svg.png" } },
      { title: "Missing", missing: true },
    ] } });
  assert.equal(got["collaboration with Nazi Germany"]?.image, "https://upload.wikimedia.org/x.jpg", "found under the title it was saved as");
  assert.equal(got["Collaboration with Nazi Germany"]?.description, "Cooperation with the Axis");
  assert.equal(got["Logo test"]?.image, undefined, "no logos");
  assert.equal(got.Missing, undefined);
  const src = readFileSync("client/src/components/family-hub/WikiFeed.tsx", "utf8");
  assert.match(src, /grid grid-cols-\[minmax\(0,1fr\)\] gap-7 lg:grid-cols-\[minmax\(0,1\.6fr\)_minmax\(0,1fr\)\]/, "a long line in Most read can't push the page past the screen");
  assert.match(src, /useShelfInfo\(/);
  assert.match(src, /data-on-photo><p className="line-clamp-3 text-\[15px\] font-extrabold leading-tight text-white"/, "white words on the tile whatever the hub's look");
});

test("the contrast guard leaves words on a picture or a dark tile alone (it turned the Saved tiles' white words black)", () => {
  const g = readFileSync("client/src/lib/contrastGuard.ts", "utf8");
  assert.match(g, /closest\("svg,script,style,\[data-cg-skip\],\[data-on-photo\]"\)/);
  const src = readFileSync("client/src/components/family-hub/WikiFeed.tsx", "utf8");
  assert.match(src, /<span aria-hidden data-on-photo className="absolute left-3 top-2/, "the big letter too");
});

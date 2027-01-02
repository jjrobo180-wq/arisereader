// "What led to this": the earlier articles behind an article, in order, with real pictures (the owner, Jan 1, 2027),
// and only the ones that really led to it, with their own start years (Jan 2: "sometimes is irrelevant").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { backgroundSections, cleanTimeline, findTimeline, firstYear, mergeLinks, pagesInfoUrl, plainText, sectionsUrl, sectionTextUrl, textLinks, wikidataUrl, wikidataWhen, yearText } from "../shared/wikiTimeline";

test("years: ranges, BC and plain numbers that aren't years", () => {
  assert.equal(firstYear("Global conflict from 1939 to 1945"), 1939);
  assert.equal(firstYear("1914–1918 global war"), 1914);
  assert.equal(firstYear("Roman dictator killed in 44 BC"), -44);
  assert.equal(firstYear("about 500 million neurons"), null);
  assert.equal(firstYear("Emperor crowned in 800 AD"), 800);
  assert.equal(yearText(-44), "44 BC");
});

test("the opening plus the Background / History / Development sections are read", () => {
  assert.deepEqual(backgroundSections({ parse: { sections: [{ line: "Background", index: "1", toclevel: 1 }, { line: "Course of the war", index: "5", toclevel: 1 }, { line: "Aftermath", index: "9", toclevel: 1 }] } }), [1]);
  assert.deepEqual(backgroundSections({ parse: { sections: [{ line: "Development", index: "2", toclevel: 1 }, { line: "Biology", index: "3" }] } }), [2]);
  assert.deepEqual(backgroundSections({ parse: { sections: [{ line: "Biology", index: "1" }] } }), []);
});

test("citations, templates and pictures are taken out, so ISBN and publishers never come in", () => {
  const w = "It was released in 1978.<ref>{{cite book |title=Games |publisher=[[Prima Games]] |isbn=978-0-7615-3643-7}} [[ISBN (identifier)|ISBN]]</ref> [[File:Odyssey2.jpg|thumb|The [[Magnavox]] console]] Made by [[Philips]].";
  const t = plainText(w);
  assert.doesNotMatch(t, /ISBN|Prima|File:/);
  assert.deepEqual(textLinks(w, "lead").map((l) => l.title), ["Philips"]);
  const l = textLinks("Following the success of [[Pong]], it was made. It sold in [[Canada]].", "background");
  assert.deepEqual(l.map((x) => [x.title, x.causal]), [["Pong", true], ["Canada", false]]);
  assert.deepEqual(textLinks("{{Infobox console\n| predecessor = [[Magnavox Odyssey]]\n| cpu = [[Intel 8048]]\n}}", "lead").map((x) => [x.title, x.infobox]), [["Magnavox Odyssey", true]]);
  assert.deepEqual(mergeLinks([[{ title: "ISBN", lead: true, background: false, causal: true, infobox: false, order: 0 }], [{ title: "Digital object identifier", lead: true, background: false, causal: true, infobox: false, order: 0 }]]), [], "identifiers never");
});

test("years come from Wikidata: the company's founding, not its founder's birth; a person's birth only as a last resort", () => {
  const w = wikidataWhen({ entities: {
    Q1: { claims: { P571: [{ mainsnak: { datavalue: { value: { time: "+1860-00-00T00:00:00Z" } } } }], P112: [] } },
    Q2: { claims: { P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } } }], P569: [{ mainsnak: { datavalue: { value: { time: "+1922-03-08T00:00:00Z" } } } }] } },
    Q3: { claims: { P580: [{ mainsnak: { datavalue: { value: { time: "-0049-01-10T00:00:00Z" } } } }] } },
    Q4: { claims: { P577: [{ mainsnak: { datavalue: { value: { time: "+1979-00-00T00:00:00Z" } } } }, { mainsnak: { datavalue: { value: { time: "+1978-12-01T00:00:00Z" } } } }] } },
  } });
  assert.deepEqual(w.Q1, { year: 1860, human: false });
  assert.deepEqual(w.Q2, { year: 1922, human: true });
  assert.equal(w.Q3.year, -49);
  assert.equal(w.Q4.year, 1978, "the earliest release");
});

// Made up like Wikipedia's and Wikidata's answers.
type Fake = { sections: any[]; text: Record<number, string>; pages: Record<string, any>; wikidata: Record<string, any> };
const yearClaim = (p: string, y: number) => ({ [p]: [{ mainsnak: { datavalue: { value: { time: `${y < 0 ? "-" : "+"}${String(Math.abs(y)).padStart(4, "0")}-00-00T00:00:00Z` } } } }] });
const human = { P31: [{ mainsnak: { datavalue: { value: { id: "Q5" } } } }] };
function fake(subject: string, f: Fake) {
  return async (url: string) => {
    if (url === sectionsUrl(subject)) return { parse: { title: subject, sections: f.sections } };
    for (const n of Object.keys(f.text)) if (url === sectionTextUrl(subject, Number(n))) return { parse: { wikitext: f.text[Number(n)] } };
    if (url.startsWith("https://www.wikidata.org/")) {
      const ids = /ids=([^&]+)$/.exec(url)![1].split("|");
      return { entities: Object.fromEntries(ids.filter((id) => f.wikidata[id]).map((id) => [id, { claims: f.wikidata[id] }])) };
    }
    const m = /titles=([^&]+)$/.exec(url);
    if (m) return { query: { pages: decodeURIComponent(m[1]).split("|").filter((t) => f.pages[t]).map((t) => ({ title: t, ...f.pages[t] })) } };
    throw new Error("unexpected " + url);
  };
}

const ODY = "Magnavox Odyssey 2";
const odyssey: Fake = {
  sections: [{ line: "History", index: "1", toclevel: 1 }, { line: "Games", index: "2", toclevel: 1 }],
  text: {
    0: `{{Infobox information appliance\n| predecessor = [[Magnavox Odyssey]]\n| manufacturer = [[Magnavox]]\n}}
The '''Magnavox Odyssey²''' is a home [[video game console]] released in 1978.<ref>{{cite book |isbn=978-0-7615-3643-7 |publisher=[[Prima Games]]}}</ref> It is the successor to the [[Magnavox Odyssey]]. The console is based on the [[Intel MCS-48|Intel 8048]] microcontroller. It was sold in [[Europe]] and [[Brazil]].`,
    1: `After the [[video game crash of 1977]], Magnavox, following the success of [[Atari, Inc.|Atari]]'s [[Pong]], began work on a new console. [[Ralph H. Baer]] had designed the original. The [[Intel]] chip was chosen by engineers; [[Andrew Grove]] ran Intel at the time.<ref>{{cite web |url=x |publisher=[[ISBN (identifier)|ISBN]]}}</ref>
In 1979 [[Milton Bradley Company|Milton Bradley]] sold a voice module for it. A clone named [[Videopac]] was sold later.`,
  },
  pages: {
    [ODY]: { description: "Home video game console", extract: "The Magnavox Odyssey 2 is a console.", pageprops: { wikibase_item: "Q100" } },
    "Magnavox Odyssey": { description: "First commercial home video game console", extract: "The Magnavox Odyssey is the first console.", pageprops: { wikibase_item: "Q101" }, thumbnail: { source: "https://upload.wikimedia.org/odyssey.jpg" } },
    "Intel MCS-48": { description: "Microcontroller family", extract: "The MCS-48 is a microcontroller.", pageprops: { wikibase_item: "Q102" } },
    "Video game crash of 1977": { description: "Market collapse", extract: "The crash of 1977.", pageprops: { wikibase_item: "Q103" } },
    "Atari, Inc.": { description: "American video game company", extract: "Atari was founded in 1972.", pageprops: { wikibase_item: "Q104" }, thumbnail: { source: "https://upload.wikimedia.org/Atari_logo.svg.png" } },
    Pong: { description: "1972 table tennis arcade game", extract: "Pong is a game.", pageprops: { wikibase_item: "Q105" } },
    "Ralph H. Baer": { description: "German-American inventor (1922–2014)", extract: "Ralph Baer was an inventor.", pageprops: { wikibase_item: "Q106" } },
    Intel: { description: "American semiconductor company", extract: "Intel was founded in 1968.", pageprops: { wikibase_item: "Q107" } },
    "Andrew Grove": { description: "American businessman (1936–2016)", extract: "Andy Grove was a businessman.", pageprops: { wikibase_item: "Q108" } },
    "Milton Bradley Company": { description: "American game manufacturer", extract: "Milton Bradley (1836–1911) founded the company.", pageprops: { wikibase_item: "Q109" } },
    Videopac: { description: "European version of the Odyssey 2", extract: "Videopac.", pageprops: { wikibase_item: "Q110" } },
    Magnavox: { description: "American electronics company", extract: "Magnavox was founded in 1917.", pageprops: { wikibase_item: "Q111" } },
    "Video game console": { description: "Computer device for playing games", extract: "A console.", pageprops: { wikibase_item: "Q112" } },
    Brazil: { description: "Country in South America", extract: "Brazil.", pageprops: { wikibase_item: "Q113" } },
    "ISBN (identifier)": { description: "Book identifier", extract: "ISBN." },
  },
  wikidata: {
    Q100: yearClaim("P577", 1978), Q101: yearClaim("P577", 1972), Q102: yearClaim("P571", 1976), Q103: yearClaim("P585", 1977),
    Q104: yearClaim("P571", 1972), Q105: yearClaim("P577", 1972), Q106: { ...human, ...yearClaim("P569", 1922) }, Q107: yearClaim("P571", 1968),
    Q108: { ...human, ...yearClaim("P569", 1936) }, Q109: yearClaim("P571", 1860), Q110: yearClaim("P577", 1978), Q111: yearClaim("P571", 1917), Q113: yearClaim("P571", 1822),
  },
};

test("Magnavox Odyssey 2: the Odyssey, Pong, Atari, the crash and its chip; no ISBN, Andrew Grove or Milton Bradley", async () => {
  const t = await findTimeline(ODY, fake(ODY, odyssey));
  assert.equal(t.year, 1978, "from Wikidata");
  const titles = t.items.map((i) => i.title);
  for (const noise of ["ISBN (identifier)", "Andrew Grove", "Milton Bradley Company", "Brazil", "Europe", "Prima Games", "Videopac", "Intel"]) assert.ok(!titles.includes(noise), `no ${noise}`);
  for (const real of ["Magnavox Odyssey", "Pong", "Atari, Inc.", "Intel MCS-48", "Video game crash of 1977"]) assert.ok(titles.includes(real), `has ${real}`);
  assert.ok(titles.length <= 8);
  assert.deepEqual(t.items.map((i) => i.year), [...t.items.map((i) => i.year)].sort((a, b) => a - b), "oldest first");
  assert.equal(t.items.find((i) => i.title === "Atari, Inc.")?.year, 1972, "a company's own start year");
  assert.ok(t.items.every((i) => i.year <= 1978), "nothing after");
});

const WW2 = "World War II";
const ww2: Fake = {
  sections: [{ line: "Background", index: "1", toclevel: 1 }, { line: "Course of the war", index: "2", toclevel: 1 }],
  text: {
    0: "'''World War II''' was a global conflict from 1939 to 1945. It followed [[World War I]] by two decades.",
    1: `The [[Treaty of Versailles]], which ended World War I, left Germany resentful, which led to the rise of [[Adolf Hitler]]. The [[Great Depression]] caused unrest across [[Europe]]. In response to the [[Japanese invasion of Manchuria]], the League protested. The [[Spanish Civil War]] was a prelude, followed by the [[Munich Agreement]]. The war began following the [[Invasion of Poland]]. Many later compared it to the [[Cold War]]. An [[Octopus]] was the mascot of one paper.`,
  },
  pages: {
    [WW2]: { description: "Global conflict from 1939 to 1945", extract: "World War II was a global conflict.", pageprops: { wikibase_item: "Q362" } },
    "Treaty of Versailles": { description: "1919 peace treaty ending World War I", extract: "Signed in 1919.", thumbnail: { source: "https://upload.wikimedia.org/versailles.jpg" } },
    "World War I": { description: "Global war from 1914 to 1918", extract: "World War I was a global conflict.", thumbnail: { source: "https://upload.wikimedia.org/ww1.jpg" } },
    "Great Depression": { description: "Worldwide economic depression from 1929 to 1939", extract: "The Great Depression." },
    "Adolf Hitler": { description: "Dictator of Germany from 1933 to 1945", extract: "Adolf Hitler was a dictator.", pageprops: { wikibase_item: "Q352" } },
    "Japanese invasion of Manchuria": { description: "1931 invasion of Manchuria by Japan", extract: "The invasion." },
    "Spanish Civil War": { description: "Civil war in Spain from 1936 to 1939", extract: "The war." },
    "Munich Agreement": { description: "1938 agreement over the Sudetenland", extract: "The agreement." },
    "Invasion of Poland": { description: "1939 German and Soviet invasion", extract: "The invasion." },
    "Cold War": { description: "Geopolitical tension from 1947 to 1991", extract: "After the war." },
    Octopus: { description: "Soft-bodied eight-limbed mollusc", extract: "An octopus." },
  },
  wikidata: { Q362: yearClaim("P580", 1939), Q352: { ...human, ...yearClaim("P569", 1889) } },
};

test("World War II leads back to World War I, Versailles, the Depression, Manchuria, Spain, Munich and Poland, in order", async () => {
  const t = await findTimeline(WW2, fake(WW2, ww2));
  assert.equal(t.year, 1939);
  const titles = t.items.map((i) => i.title);
  assert.deepEqual(titles.filter((x) => x !== "Adolf Hitler"), ["World War I", "Treaty of Versailles", "Great Depression", "Japanese invasion of Manchuria", "Spanish Civil War", "Munich Agreement", "Invasion of Poland"]);
  assert.ok(!titles.includes("Cold War"), "nothing from after");
  assert.ok(!titles.includes("Octopus"), "nothing without a year or a tie");
  assert.equal(t.items[0].image, "https://upload.wikimedia.org/ww1.jpg", "real pictures");
  assert.equal(t.items[0].why, "Global war from 1914 to 1918");
  assert.match(pagesInfoUrl(["A"]), /pilicense=any/, "pictures of any license, so most articles have one");
  assert.match(pagesInfoUrl(["A"]), /wikibase_item/);
  assert.match(wikidataUrl(["Q1", "Q2"]), /ids=Q1\|Q2/);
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
  assert.match(server, /wiki_timeline2:/, "timelines kept by the old picker aren't shown again");
});

test("What led to this opens in its own reader: back to the list, next and previous, deeper, and above the swipe controls", () => {
  const ui = readFileSync("client/src/components/family-hub/WikiFeed.tsx", "utf8");
  assert.match(ui, /function LedTo\(/);
  assert.match(ui, /Back to What led to this/);
  assert.match(ui, /createPortal\(/, "drawn on the page itself, over the swipe screen's X and top buttons");
  assert.match(ui, /testId="wiki-led-next"/);
  assert.match(ui, /testId="wiki-led-prev"/);
  assert.match(ui, /testId="wiki-led-deeper"/);
  assert.doesNotMatch(ui, /setLed\(false\); onLink\(t\)/, "opening one no longer throws the list away");
});

// Real photos on every slide and card of the History plugins (the owner, Jan 1, 2027: "I want the user to see real pics
// that describe the actual day or event. No AI generated photos."), from Wikimedia Commons, chosen by shared/warPhotos.ts
// and kept by server/wartimePhotos.ts. Wikimedia isn't reachable from the tests: its answers are made up here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { candidateOf, findWarPhoto, namesIn, photoCredit, photoTerms, rejected, scorePhoto, textKey } from "../shared/warPhotos";
import { askOf, registerWartimePhotoRoutes, warPhotoService } from "../server/wartimePhotos";
import { eventId } from "../shared/warEngine";
import { WAR_EVENTS } from "../shared/wartime";

const WW2 = { start: "1939-09-01", end: "1945-09-02" };
type Opt = { mime?: string; width?: number; license?: string; artist?: string; date?: string; desc?: string; cats?: string; index?: number };
/** One file as Commons' imageinfo answers it. */
function file(name: string, o: Opt = {}) {
  const u = encodeURIComponent(name.replace(/ /g, "_"));
  return {
    title: `File:${name}`, index: o.index ?? 1,
    imageinfo: [{
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${u}/1280px-${u}`, url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${u}`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${u}`, mime: o.mime ?? "image/jpeg", width: o.width ?? 2400,
      extmetadata: {
        LicenseShortName: { value: o.license ?? "Public domain" }, Artist: { value: o.artist ?? "<a href='x'>Imperial War Museum</a>" },
        DateTimeOriginal: { value: o.date ?? "" }, ImageDescription: { value: o.desc ?? "" }, Categories: { value: o.cats ?? "" },
      },
    }],
  };
}
const CHURCHILL = file("Winston Churchill broadcasting 1939.jpg", { date: "1939-10-01", desc: "Winston Churchill speaks on the BBC, October 1939. Ministry of Information official photograph.", cats: "Winston Churchill in 1939|Imperial War Museum photographs" });
const CHURCHILL_AI = file("Churchill portrait, AI generated.jpg", { date: "2024", desc: "Winston Churchill at a microphone", cats: "AI-generated images|Winston Churchill", index: 0 });
const CHURCHILL_STATUE = file("Winston Churchill statue Parliament Square 2019.jpg", { date: "2019-05-01", desc: "Statue of Winston Churchill in London", license: "CC BY-SA 4.0", artist: "A visitor" });
const WARSAW = file("Warsaw Royal Castle burning 1939.jpg", { date: "1939-09-17", desc: "The Royal Castle in Warsaw on fire after German shelling" });
const MAP = file("Map of the invasion of Poland 1939.jpg", { date: "1939", desc: "Map of the invasion" });

/** A made-up Wikimedia: articles' lead photos, files by name, and search results by what's searched. */
function fakeWiki(o: { articles?: Record<string, string>; files?: any[]; search?: (q: string) => any[]; fail?: boolean }) {
  const asked: string[] = [];
  const getJson = async (url: string) => {
    asked.push(url);
    if (o.fail) throw new Error("offline");
    const q = new URL(url).searchParams;
    if (q.get("prop") === "pageimages") { const t = q.get("titles")!; return { query: { pages: [{ title: t, ...(o.articles?.[t] ? { pageimage: o.articles[t] } : {}) }] } }; }
    if (q.get("generator") === "search") return { query: { pages: o.search?.(q.get("gsrsearch")!.replace(/ filetype:bitmap$/, "")) ?? [] } };
    const titles = (q.get("titles") ?? "").split("|");
    return { query: { pages: (o.files ?? []).filter((f) => titles.includes(f.title)) } };
  };
  return { getJson, asked };
}

test("what a story is searched by: who and where it names, then its year", () => {
  assert.deepEqual(namesIn("Winston Churchill reviews the war's first month in a radio address"), ["Winston Churchill"]);
  assert.deepEqual(namesIn("The Battle of the Bulge begins"), ["Battle of the Bulge"]);
  assert.deepEqual(namesIn("Germany's victory at Tannenberg"), ["Germany", "Tannenberg"]);
  assert.deepEqual(namesIn("Britain and France declare war"), ["Britain", "France"]);
  const t = photoTerms({ title: "Germany invades Poland", text: "At dawn, German forces cross into Poland. The battleship Schleswig-Holstein opens fire on the Polish fort at Westerplatte.", date: "1939-09-01" });
  assert.equal(t.names[0], "Schleswig-Holstein", "the specific names before the countries");
  assert.equal(t.queries[0], "Schleswig-Holstein Westerplatte 1939");
  assert.ok(t.queries.length <= 3);
  assert.deepEqual(photoTerms({ title: "Winston Churchill reviews the war's first month in a radio address", date: "1939-10-01" }).queries[0], "Winston Churchill 1939");
});

test("never an AI picture, a map, a drawing file or a thumbnail", () => {
  assert.equal(rejected(candidateOf(CHURCHILL_AI)!), "AI-made");
  assert.equal(rejected(candidateOf(file("Churchill.jpg", { desc: "Made with Midjourney" }))!), "AI-made");
  assert.equal(rejected(candidateOf(file("Churchill.jpg", { desc: "Stable Diffusion image" }))!), "AI-made");
  assert.equal(rejected(candidateOf(MAP)!), "not a photo");
  assert.equal(rejected(candidateOf(file("Churchill.png", { mime: "image/png" }))!), "not a photo file");
  assert.equal(rejected(candidateOf(file("Churchill.jpg", { width: 200 }))!), "too small");
  assert.equal(candidateOf(file("Churchill.jpg", { license: "All rights reserved" })), null, "free licenses only");
  assert.equal(rejected(candidateOf(CHURCHILL)!), null);
});

test("the right photo scores highest: the person named, taken in the war, from an archive", () => {
  const t = photoTerms({ title: "Winston Churchill reviews the war's first month in a radio address", date: "1939-10-01" });
  const [right, statue, castle] = [CHURCHILL, CHURCHILL_STATUE, WARSAW].map((f) => scorePhoto(candidateOf(f)!, t, WW2));
  assert.ok(right > statue, `${right} > ${statue}: a statue today isn't the day itself`);
  assert.ok(right > castle, `${right} > ${castle}: Warsaw isn't Churchill`);
  assert.ok(castle < 5, "someone else's photo doesn't pass");
  assert.equal(scorePhoto(candidateOf(CHURCHILL_AI)!, t, WW2), -Infinity);
});

test("a slide about Churchill gets Churchill, not the day's Warsaw photo, and never the AI one ranked first", async () => {
  const wiki = fakeWiki({ search: (q) => (/Churchill/.test(q) ? [CHURCHILL_AI, CHURCHILL_STATUE, CHURCHILL] : [WARSAW]) });
  const p = await findWarPhoto({ title: "Winston Churchill reviews the war's first month in a radio address", date: "1939-10-01" }, WW2, wiki.getJson);
  assert.equal(p?.file, "Winston Churchill broadcasting 1939.jpg");
  assert.match(p!.src, /^https:\/\/upload\.wikimedia\.org\//);
  assert.equal(p!.by, "Imperial War Museum", "the credit without its markup");
  assert.equal(photoCredit(p!), "Photo: Imperial War Museum, Public domain, Wikimedia Commons");
  assert.ok(wiki.asked.every((u) => /^https:\/\/(commons|en)\.wiki(media|pedia)\.org\/w\/api\.php\?/.test(u)));
  assert.ok(wiki.asked.some((u) => u.includes("gsrnamespace=6") && u.includes("filetype%3Abitmap")), "files only, bitmaps only");
});

test("a story with an article uses the article's lead photo; a picked file comes first", async () => {
  const lead = file("Bundesarchiv Bild 146-1979-056-18A, Polen, Schlagbaum.jpg", { date: "1939-09-01", desc: "German soldiers remove the border barrier, Poland" });
  const wiki = fakeWiki({ articles: { "Invasion of Poland": "Bundesarchiv Bild 146-1979-056-18A, Polen, Schlagbaum.jpg" }, files: [lead, WARSAW] });
  const p = await findWarPhoto({ title: "Germany invades Poland", date: "1939-09-01", pick: { article: "Invasion of Poland" } }, WW2, wiki.getJson);
  assert.equal(p?.file, "Bundesarchiv Bild 146-1979-056-18A, Polen, Schlagbaum.jpg");
  assert.ok(!wiki.asked.some((u) => u.includes("generator=search")), "no search needed");
  const picked = await findWarPhoto({ title: "Germany invades Poland", date: "1939-09-01", pick: { file: "Warsaw Royal Castle burning 1939.jpg", article: "Invasion of Poland" } }, WW2, wiki.getJson);
  assert.equal(picked?.file, "Warsaw Royal Castle burning 1939.jpg");
  // An article whose lead is a map falls through to the search, and to nothing when nothing real fits.
  const mapped = fakeWiki({ articles: { "Invasion of Poland": "Map of the invasion of Poland 1939.jpg" }, files: [MAP], search: () => [MAP] });
  assert.equal(await findWarPhoto({ title: "Germany invades Poland", date: "1939-09-01", pick: { article: "Invasion of Poland" } }, WW2, mapped.getJson), null, "a plain card, not a wrong photo");
});

test("nothing real: no photo; Wikimedia unreachable: an error, so it's asked again later", async () => {
  assert.equal(await findWarPhoto({ title: "Winston Churchill speaks", date: "1939-10-01" }, WW2, fakeWiki({ search: () => [WARSAW, CHURCHILL_AI] }).getJson), null);
  await assert.rejects(findWarPhoto({ title: "Winston Churchill speaks", date: "1939-10-01" }, WW2, fakeWiki({ fail: true }).getJson));
});

test("the server: each story's photo looked up once and kept, the same every time", async () => {
  const store = new Map<string, string>();
  const settings = { getSetting: async (k: string) => store.get(k) ?? null, upsertSetting: async (k: string, v: string) => { store.set(k, v); } };
  const lead = file("Polen Schlagbaum 1939.jpg", { date: "1939-09-01" });
  const wiki = fakeWiki({ articles: { "Invasion of Poland": "Polen Schlagbaum 1939.jpg" }, files: [lead] });
  const first = WAR_EVENTS[0];
  const a = askOf("ww2", { id: eventId(first) })!;
  assert.equal(a.key, `ev:${eventId(first)}`);
  assert.deepEqual(a.ask.pick, { article: "Invasion of Poland" }, "World War II's stories use their articles");
  assert.equal(askOf("ww2", { id: "1939-09-01:nothing-like-it" }), null);
  assert.equal(askOf("ww2", { text: "Hi", date: "1939-09-01" }), null, "too short to be about anything");
  assert.equal(askOf("ww2", { text: "Winston Churchill speaks on the radio", date: "1939-10-01" })!.key, `tx:1939-10-01:${textKey("Winston Churchill speaks on the radio")}`);
  const svc = warPhotoService(settings, wiki.getJson);
  const p1 = await svc.photo("ww2", a.key, a.ask);
  const n = wiki.asked.length;
  const p2 = await svc.photo("ww2", a.key, a.ask);
  assert.deepEqual(p2, p1); assert.equal(wiki.asked.length, n, "kept in memory");
  assert.ok(store.has(`war_photo:v1:ww2:${a.key}`));
  const again = warPhotoService(settings, async () => { throw new Error("not asked"); });
  assert.deepEqual(await again.photo("ww2", a.key, a.ask), p1, "kept for everyone, after a restart too");
  // None found is kept too (asked again after a month), and an error isn't kept.
  let now = 1_000;
  const none = warPhotoService(settings, fakeWiki({ search: () => [] }).getJson, () => now);
  assert.equal(await none.photo("ww2", "tx:1939-10-01:x", { title: "Nobody in particular speaks", date: "1939-10-01" }), null);
  assert.equal(JSON.parse(store.get("war_photo:v1:ww2:tx:1939-10-01:x")!).photo, null);
  const broken = warPhotoService(settings, fakeWiki({ fail: true }).getJson);
  await assert.rejects(broken.photo("ww2", "tx:1939-10-02:y", { title: "Winston Churchill speaks", date: "1939-10-02" }));
  assert.ok(!store.has("war_photo:v1:ww2:tx:1939-10-02:y"));
});

test("the route answers each slide's photo, for every war", async () => {
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, _a: any, fn: any) => { routes[p] = fn; } };
  const store = new Map<string, string>();
  const wiki = fakeWiki({ search: (q) => (/Churchill/.test(q) ? [CHURCHILL] : []), articles: {}, files: [] });
  registerWartimePhotoRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => store.get(k) ?? null, upsertSetting: async (k, v) => { store.set(k, v); } }, { getJson: wiki.getJson });
  const call = async (body: any) => { let out: any, code = 200; const res: any = { set() { return res; }, status(c: number) { code = c; return res; }, json(b: any) { out = b; return res; } }; await routes["/api/wartime/photos"]({ body, user: { id: 1 } }, res); return { code, out }; };
  const r = await call({ war: "ww2", items: [{ key: "a", text: "Winston Churchill reviews the war's first month in a radio address", date: "1939-10-01" }, { key: "b", id: "nope" }, { key: "c", text: "Nothing to see here at all", date: "1939-10-01" }] });
  assert.equal(r.out.photos.a.file, "Winston Churchill broadcasting 1939.jpg");
  assert.ok(!("b" in r.out.photos), "not a story: left out");
  assert.equal(r.out.photos.c, null, "nothing real: a plain card");
  const { warEngine } = await import("../shared/wars");
  const ev = warEngine("civilwar").EVENTS.find((e) => e.t === "Lee surrenders at Appomattox") ?? warEngine("civilwar").EVENTS[0];
  const r2 = await call({ war: "civilwar", items: [{ key: "x", id: eventId(ev) }] });
  assert.ok("x" in r2.out.photos, "a Civil War story is looked up in the Civil War's library");
  assert.ok([...store.keys()].some((k) => k.startsWith("war_photo:v1:civilwar:ev:")));
  assert.match(readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8"), /registerWartimePhotoRoutes\(app, authMiddleware/);
});

test("the app: every slide asks for its own photo, shows the credit, and the plain cover while it loads", () => {
  const ui = readFileSync(new URL("../client/src/components/Wartime.tsx", import.meta.url), "utf8");
  assert.match(ui, /fetch\(`\$\{API_BASE\}\/api\/wartime\/photos`/);
  assert.match(ui, /kind: "life" as const, label, items, photo: wantText\(items\[0\], story\.date\)/, "a line of the day's life gets that line's photo");
  assert.match(ui, /kind: "event" as const, ev, photo: wantEvent\(ev\)/, "a story gets its own");
  assert.match(ui, /\{ kind: "next", photo: wantEvent\(coming\) \}/, "tomorrow's slide shows tomorrow");
  assert.match(ui, /const photo = firstPhoto\(photos, s\.photo, wantEvent\(lead\), wantPhase\(story\)\);/, "the slide's own photo first; the day's story and the stretch of the war only when it has none");
  // Jan 1, 2027, the owner: "pics aren't showing or is taking forever". A day with no story of its own (The Phoney
  // War) gets the stretch's photo, and the Today page asks for the story's slide photos before the story is opened.
  assert.match(ui, /<Cover photo=\{firstPhoto\(c\.photos, wantEvent\(lead\), wantPhase\(story\)\)\}/);
  assert.match(ui, /usePhotos\(war, token, \[wantEvent\(lead\), wantPhase\(story\), \.\.\.lifeWants,/);
  assert.match(ui, /style=\{\{ opacity: shown === src \? 1 : 0 \}\}/, "the cover shows until the photo has loaded");
  assert.doesNotMatch(ui, /prop=pageimages|wikipedia\.org/, "the app doesn't pick photos itself");
});

test("a stretch of the war is looked up by its Wikipedia article", async () => {
  const { askOf } = await import("../server/wartimePhotos");
  const a = askOf("ww2", { key: "x", phase: "The Phoney War", date: "1940-01-01" });
  assert.ok(a && a.key.startsWith("ph:"));
  assert.equal(a!.ask.pick?.article, "Phoney War");
});

// Jan 1, 2027: opening World War I crashed ("undefined is not an object (evaluating 'R.war[0]')"): the page read the
// day's life from the loader itself instead of from its .life, and lists can be missing.
test("the page reads the day's life from the loader's .life, and guards every list", () => {
  const ui = readFileSync(new URL("../client/src/components/Wartime.tsx", import.meta.url), "utf8");
  assert.match(ui, /const dayLife = life\.life;/);
  assert.doesNotMatch(ui, /life\.war\[0\]/, "no unguarded read of the war list");
  assert.match(ui, /\(dayLife\.war \?\? \[\]\)\[0\]/);
});

// Real photos on every News story (shared/newsStoryPhotos.ts, server/newsStoryPhotos.ts, client/src/lib/newsPhotos.ts):
// the story's own article photo (the Google News link turned into the publisher's page, its og:image), else a free
// Commons photograph of who or what it names, else none. Google, publishers and Wikimedia aren't reachable from the
// tests: their answers are made up here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  articleImageOf, bareHeadline, bingNewsUrl, askAgainIn, cleanNewsPhoto, cleanNewsPhotoItem, commonsNewsPhoto, decodeOldGoogleId, findNewsPhoto, googleArticleId,
  googleBatchBody, googleSignature, keptIsFresh, newestKept, newsPhotosToAsk, newsPhotoTerms, newsRejected, notStoryImage,
  parseGoogleBatch, publisherUrl, GOOGLE_BATCH_URL, NEWS_PHOTO_RETRY_NONE_MS, type FetchAsk,
} from "../shared/newsStoryPhotos";
import { candidateOf } from "../shared/warPhotos";
import { newsPhotoService, photoKey, privateAddress, registerNewsStoryPhotoRoutes } from "../server/newsStoryPhotos";

/* ---------------- made-up Google ids, pages and answers ---------------- */

const b64url = (bytes: number[]) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const idFor = (payload: string) => { const p = [...Buffer.from(payload)]; return b64url([0x08, 0x13, 0x22, ...(p.length < 128 ? [p.length] : [(p.length & 0x7f) | 0x80, p.length >> 7]), ...p, 0xd2, 0x01, 0x00]); };
const OLD_ID = idFor("https://www.example-news.com/2026/12/31/storm-hits-coast.html");
const NEW_ID = idFor("AU_yqLMxq8Ik0Rm_2bVb8NM6LmFhcR3cQ9yUk8Pm4xTd5oZ0Lp7HkU-OSw9eCjhdGq1m");
const gLink = (id: string) => `https://news.google.com/rss/articles/${id}?oc=5`;
const GOOGLE_PAGE = `<html><body><c-wiz><div jscontroller="aLI87" data-n-a-id="${NEW_ID}" data-n-a-ts="1767225600" data-n-a-sg="AZ5r3eR_sIgNaTuRe-123"></div></c-wiz></body></html>`;
const PUBLISHER = "https://www.riverton-daily.com/news/2026/12/31/mayor-jane-ortiz-opens-bridge";
const BATCH_ANSWER = `)]}'\n\n[["wrb.fr","Fbv4je","[\\"garturlres\\",\\"${PUBLISHER}\\",1]",null,null,null,"generic"],["di",12],["af.httprm",12,"-123456789",3]]`;
const ARTICLE_HEAD = `<!doctype html><html><head><title>Mayor opens bridge</title>
  <meta property="og:site_name" content="Riverton Daily">
  <meta content="https://cdn.riverton-daily.com/images/2026/12/bridge-opening.jpg?w=1200&amp;h=630" property="og:image">
  <meta name="twitter:image" content="https://cdn.riverton-daily.com/images/2026/12/bridge-opening-tw.jpg">
</head><body><img src="https://cdn.riverton-daily.com/logo.png"></body></html>`;

type Page = { status?: number; url?: string; text: string } | Error;
function fakeWeb(pages: Record<string, Page | ((ask?: FetchAsk) => Page)>) {
  const asked: { url: string; ask?: FetchAsk }[] = [];
  const fetchText = async (url: string, ask?: FetchAsk) => {
    asked.push({ url, ask });
    const hit = pages[url];
    const p = typeof hit === "function" ? hit(ask) : hit;
    if (!p) return { status: 404, url, text: "" };
    if (p instanceof Error) throw p;
    return { status: p.status ?? 200, url: p.url ?? url, text: p.text };
  };
  return { fetchText, asked };
}

/* ---------------- made-up Commons ---------------- */

type Opt = { mime?: string; width?: number; license?: string; artist?: string; date?: string; desc?: string; cats?: string; index?: number };
function file(name: string, o: Opt = {}) {
  const u = encodeURIComponent(name.replace(/ /g, "_"));
  return {
    title: `File:${name}`, index: o.index ?? 1,
    imageinfo: [{
      thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${u}/1280px-${u}`, url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${u}`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${u}`, mime: o.mime ?? "image/jpeg", width: o.width ?? 2400,
      extmetadata: {
        LicenseShortName: { value: o.license ?? "CC BY-SA 4.0" }, Artist: { value: o.artist ?? "<a href='x'>Jane Photographer</a>" },
        DateTimeOriginal: { value: o.date ?? "" }, ImageDescription: { value: o.desc ?? "" }, Categories: { value: o.cats ?? "" },
      },
    }],
  };
}
const ORTIZ = file("Jane Ortiz, Mayor of Riverton, 2025.jpg", { date: "2025-06-01", desc: "Jane Ortiz speaking at Riverton City Hall", cats: "Jane Ortiz|Riverton" });
const ORTIZ_AI = file("Jane Ortiz portrait.png", { mime: "image/png", desc: "Portrait of Jane Ortiz", cats: "AI-generated images|Jane Ortiz", index: 0 });
const RIVERTON_MAP = file("Riverton locator map.png", { mime: "image/png", desc: "Map of Riverton", cats: "Maps of Riverton" });
const RIVERTON_LOGO = file("Riverton city logo.png", { mime: "image/png", desc: "Riverton" });
const SOMEONE_ELSE = file("Bob Smith 2024.jpg", { date: "2024", desc: "Bob Smith at a fair" });
function fakeCommons(o: { search?: (q: string) => any[]; fail?: boolean }) {
  const asked: string[] = [];
  const getJson = async (url: string) => {
    asked.push(url);
    if (o.fail) throw new Error("offline");
    const q = new URL(url).searchParams;
    if (q.get("generator") === "search") return { query: { pages: o.search?.(q.get("gsrsearch")!.replace(/ filetype:bitmap$/, "")) ?? [] } };
    return { query: { pages: [] } };
  };
  return { getJson, asked };
}

/* ---------------- 1a. Google links ---------------- */

test("a Google News link's id; old ids are the publisher's address, base64-encoded", () => {
  assert.equal(googleArticleId(gLink(OLD_ID)), OLD_ID);
  assert.equal(googleArticleId(`https://news.google.com/articles/${OLD_ID}`), OLD_ID);
  assert.equal(googleArticleId(`https://news.google.com/read/${OLD_ID}?hl=en`), OLD_ID);
  assert.equal(googleArticleId(`https://example.com/rss/articles/${OLD_ID}`), "", "only Google's");
  assert.equal(decodeOldGoogleId(OLD_ID), "https://www.example-news.com/2026/12/31/storm-hits-coast.html");
  // A long address (a two-byte length) decodes too; http becomes https.
  const long = `http://www.example-news.com/${"a".repeat(150)}`;
  assert.equal(decodeOldGoogleId(idFor(long)), long.replace(/^http:/, "https:"));
  assert.equal(decodeOldGoogleId(NEW_ID), "", "a newer id needs Google");
  assert.equal(decodeOldGoogleId("!!!"), "");
  assert.equal(decodeOldGoogleId(idFor("https://news.google.com/x")), "", "never Google's own address");
});

test("a newer id: the signature from Google's page, then batchexecute gives the address", async () => {
  assert.deepEqual(googleSignature(GOOGLE_PAGE), { sg: "AZ5r3eR_sIgNaTuRe-123", ts: "1767225600" });
  assert.equal(googleSignature("<html>nothing</html>"), null);
  const body = googleBatchBody(NEW_ID, "1767225600", "AZ5r3eR_sIgNaTuRe-123");
  assert.ok(body.startsWith("f.req="));
  const req = JSON.parse(decodeURIComponent(body.slice(6)));
  assert.equal(req[0][0][0], "Fbv4je");
  assert.equal(req[0][0][3], "generic");
  const inner = JSON.parse(req[0][0][1]);
  assert.equal(inner[0], "garturlreq");
  assert.deepEqual(inner.slice(2), [NEW_ID, 1767225600, "AZ5r3eR_sIgNaTuRe-123"]);
  assert.equal(inner[1][0][7], "US:en");
  assert.equal(parseGoogleBatch(BATCH_ANSWER), PUBLISHER);
  assert.equal(parseGoogleBatch(`)]}'\n\n123\n[["wrb.fr","Fbv4je","[\\"garturlres\\",\\"${PUBLISHER}\\",1]",null,null,null,"generic"]]\n25\n[["di",1]]`), PUBLISHER, "chunked answers too");
  assert.equal(parseGoogleBatch(")]}'\n\n[[\"er\",null,null,null,null,400]]"), "");
  assert.equal(parseGoogleBatch("garbage"), "");

  const web = fakeWeb({
    [`https://news.google.com/articles/${NEW_ID}`]: { text: GOOGLE_PAGE },
    [GOOGLE_BATCH_URL]: (ask) => (ask?.method === "POST" && ask.body?.includes("Fbv4je") && /x-www-form-urlencoded/.test(ask.headers?.["Content-Type"] ?? "") ? { text: BATCH_ANSWER } : { status: 400, text: "" }),
  });
  assert.equal(await publisherUrl(gLink(NEW_ID), web.fetchText), PUBLISHER);
  assert.ok(/Mozilla\/5\.0/.test(web.asked[0].ask?.headers?.["User-Agent"] ?? ""), "a browser's User-Agent");
  // Old ids need no asking at all.
  const none = fakeWeb({});
  assert.equal(await publisherUrl(gLink(OLD_ID), none.fetchText), "https://www.example-news.com/2026/12/31/storm-hits-coast.html");
  assert.equal(none.asked.length, 0);
});

test("each Google step that fails falls through: the /rss page, then nothing", async () => {
  const viaRss = fakeWeb({
    [`https://news.google.com/articles/${NEW_ID}`]: { status: 404, text: "" },
    [`https://news.google.com/rss/articles/${NEW_ID}`]: { text: GOOGLE_PAGE },
    [GOOGLE_BATCH_URL]: { text: BATCH_ANSWER },
  });
  assert.equal(await publisherUrl(gLink(NEW_ID), viaRss.fetchText), PUBLISHER);
  const redirected = fakeWeb({ [`https://news.google.com/articles/${NEW_ID}`]: { url: PUBLISHER, text: ARTICLE_HEAD } });
  assert.equal(await publisherUrl(gLink(NEW_ID), redirected.fetchText), PUBLISHER, "a page that lands on the publisher");
  const broken = fakeWeb({ [`https://news.google.com/articles/${NEW_ID}`]: { text: GOOGLE_PAGE }, [GOOGLE_BATCH_URL]: { text: "<html>sorry</html>" } });
  assert.equal(await publisherUrl(gLink(NEW_ID), broken.fetchText), "");
  const offline = fakeWeb({ [`https://news.google.com/articles/${NEW_ID}`]: new Error("offline"), [`https://news.google.com/rss/articles/${NEW_ID}`]: new Error("offline") });
  await assert.rejects(publisherUrl(gLink(NEW_ID), offline.fetchText), "Google unreachable is an error, not 'none'");
  assert.equal(await publisherUrl("https://www.riverton-daily.com/a", fakeWeb({}).fetchText), "https://www.riverton-daily.com/a", "a publisher's link is already one");
});

/* ---------------- 1b. the article's photo ---------------- */

test("the article's og:image, never a logo, a placeholder, a pixel or Google's icon", () => {
  assert.equal(articleImageOf(ARTICLE_HEAD, PUBLISHER), "https://cdn.riverton-daily.com/images/2026/12/bridge-opening.jpg?w=1200&h=630");
  // twitter:image when og:image is a logo; relative addresses are made whole; only the <head> is read.
  const logoOg = `<head><meta property="og:image" content="https://cdn.x.com/assets/site-logo.png"><meta name="twitter:image" content="/img/story/bridge.jpg"></head>`;
  assert.equal(articleImageOf(logoOg, PUBLISHER), "https://www.riverton-daily.com/img/story/bridge.jpg");
  assert.equal(articleImageOf(`<head><title>x</title></head><body><meta property="og:image" content="https://cdn.x.com/a.jpg"></body>`, PUBLISHER), "", "not from the body");
  assert.equal(articleImageOf(`<head><meta property="og:image" content="http://cdn.x.com/a.jpg"></head>`, PUBLISHER), "", "https only");
  assert.equal(articleImageOf(`<head><meta property="og:image" content="https://cdn.x.com/a.jpg"><meta property="og:image:width" content="64"></head>`, PUBLISHER), "", "a tiny one is an icon");
  assert.equal(articleImageOf(`<head><link rel="image_src" href="https://cdn.x.com/photos/a.jpg"></head>`, PUBLISHER), "https://cdn.x.com/photos/a.jpg");
  for (const bad of [
    "https://cdn.x.com/static/logo.png", "https://cdn.x.com/images/placeholder.jpg", "https://cdn.x.com/img/default-share.jpg",
    "https://cdn.x.com/pixel.gif", "https://cdn.x.com/t/1x1.jpg", "https://cdn.x.com/img/a.svg", "https://lh3.googleusercontent.com/J6_coFbogxhRI9iM864NL_liGXvsQp2AupsKei7z0cNNfDvGUmWUy20nuUhkREQyrpY4bEeIBuc",
    "https://news.google.com/favicon.ico", "https://www.gstatic.com/gnews/logo/google_news_192.png", "https://cdn.x.com/a.jpg?w=40", "http://cdn.x.com/a.jpg",
  ]) assert.ok(notStoryImage(bad), `${bad} isn't a story's photo`);
  assert.equal(notStoryImage("https://cdn.x.com/2026/12/31/bridge-opening-1200x630.jpg"), null);
});

/* ---------------- 2. Commons ---------------- */

test("what a headline is searched by: who and what it names, not its outlet or filler", () => {
  const t = newsPhotoTerms("Mayor Jane Ortiz opens Riverton bridge after years of delays", "Riverton Daily");
  assert.deepEqual(t.names, ["Jane Ortiz", "Riverton"], "a title isn't part of the name; the town isn't the paper");
  assert.equal(t.queries[0], "Jane Ortiz Riverton");
  assert.ok(t.keywords.includes("bridge") && !t.keywords.includes("opens"));
  // Title Case headlines: common words aren't names.
  const tc = newsPhotoTerms("Live Updates: Jane Ortiz Signs Bill To Fund Riverton Bridge", "Fox News");
  assert.deepEqual(tc.names, ["Jane Ortiz", "Riverton Bridge"]);
  // The outlet isn't what it's about, and a headline with no names is searched by its words.
  assert.ok(!newsPhotoTerms("Reuters: Jane Ortiz speaks", "Reuters").names.includes("Reuters"));
  const plain = newsPhotoTerms("Storm brings heavy snow to mountain passes", "AP");
  assert.deepEqual(plain.names, []);
  assert.equal(plain.queries[0], "storm heavy snow");
});

test("Commons: photographs only, free only, never AI-made, a map, a logo or someone else", async () => {
  assert.equal(newsRejected(candidateOf(ORTIZ_AI)!), "AI-made");
  assert.equal(newsRejected(candidateOf(RIVERTON_MAP)!), "not a photo");
  assert.equal(newsRejected(candidateOf(RIVERTON_LOGO)!), "not a photo");
  assert.equal(newsRejected(candidateOf(file("Jane Ortiz.svg", { mime: "image/svg+xml" }))!), "not a photo file");
  assert.equal(newsRejected(candidateOf(file("Jane Ortiz.gif", { mime: "image/gif" }))!), "not a photo file");
  assert.equal(newsRejected(candidateOf(file("Jane Ortiz.webp", { mime: "image/webp" }))!), null, "WebP photos are fine");
  assert.equal(newsRejected(candidateOf(file("Flag of Riverton.jpg"))!), "not a photo");
  assert.equal(candidateOf(file("Jane Ortiz.jpg", { license: "All rights reserved" })), null, "free licenses only");
  assert.equal(newsRejected(candidateOf(ORTIZ)!), null);

  const wiki = fakeCommons({ search: (q) => (/Ortiz/.test(q) ? [ORTIZ_AI, RIVERTON_MAP, SOMEONE_ELSE, ORTIZ] : [RIVERTON_LOGO]) });
  const p = await commonsNewsPhoto("Mayor Jane Ortiz opens Riverton bridge", "Riverton Daily", wiki.getJson);
  assert.equal(p?.kind, "commons");
  assert.match(p!.src, /^https:\/\/upload\.wikimedia\.org\/.*Jane_Ortiz/);
  assert.equal(p!.credit, "Wikimedia Commons · Jane Photographer · CC BY-SA 4.0");
  assert.match(p!.page!, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.ok(wiki.asked.every((u) => u.startsWith("https://commons.wikimedia.org/w/api.php?") && u.includes("gsrnamespace=6") && u.includes("filetype%3Abitmap")));
  // Only someone else's photo, AI ones and maps: none.
  assert.equal(await commonsNewsPhoto("Mayor Jane Ortiz opens Riverton bridge", "", fakeCommons({ search: () => [SOMEONE_ELSE, ORTIZ_AI, RIVERTON_MAP] }).getJson), null);
  await assert.rejects(commonsNewsPhoto("Mayor Jane Ortiz opens Riverton bridge", "", fakeCommons({ fail: true }).getJson));
});

/* ---------------- the whole lookup ---------------- */

const ITEM = { link: gLink(NEW_ID), title: "Mayor Jane Ortiz opens Riverton bridge", source: "Riverton Daily" };
const googleOk = { [`https://news.google.com/articles/${NEW_ID}`]: { text: GOOGLE_PAGE }, [GOOGLE_BATCH_URL]: { text: BATCH_ANSWER } };

test("the article's photo comes first; Commons only when it has none; an outage is an error", async () => {
  const web = fakeWeb({ ...googleOk, [PUBLISHER]: { text: ARTICLE_HEAD } });
  const wiki = fakeCommons({ search: () => [ORTIZ] });
  const p = await findNewsPhoto(ITEM, { fetchText: web.fetchText, getJson: wiki.getJson });
  assert.deepEqual(p, { src: "https://cdn.riverton-daily.com/images/2026/12/bridge-opening.jpg?w=1200&h=630", kind: "article", credit: "Riverton Daily", page: PUBLISHER });
  assert.equal(wiki.asked.length, 0, "no Commons search needed");
  const pub = web.asked.find((a) => a.url === PUBLISHER)!;
  assert.equal(pub.ask?.headOnly, true);
  assert.equal(pub.ask?.maxBytes, 300_000);
  // A page with only a logo: Commons.
  const logoOnly = fakeWeb({ ...googleOk, [PUBLISHER]: { text: `<head><meta property="og:image" content="https://cdn.riverton-daily.com/logo.png"></head>` } });
  assert.equal((await findNewsPhoto(ITEM, { fetchText: logoOnly.fetchText, getJson: wiki.getJson }))?.kind, "commons");
  // A paywall (403) and nothing on Commons: none.
  const walled = fakeWeb({ ...googleOk, [PUBLISHER]: { status: 403, text: "" } });
  assert.equal(await findNewsPhoto(ITEM, { fetchText: walled.fetchText, getJson: fakeCommons({ search: () => [] }).getJson }), null);
  // Nothing reachable at all: an error (not kept as "none").
  const offline = fakeWeb({ [`https://news.google.com/articles/${NEW_ID}`]: new Error("x"), [`https://news.google.com/rss/articles/${NEW_ID}`]: new Error("x"), [bingNewsUrl(bareHeadline(ITEM.title, ITEM.source))]: new Error("x") });
  await assert.rejects(findNewsPhoto(ITEM, { fetchText: offline.fetchText, getJson: fakeCommons({ fail: true }).getJson }));
});

test("the server keeps each story's photo for everyone; a 'none' is looked up again after a few hours", async () => {
  const store = new Map<string, string>();
  const settings = { getSetting: async (k: string) => store.get(k) ?? null, upsertSetting: async (k: string, v: string) => { store.set(k, v); } };
  const web = fakeWeb({ ...googleOk, [PUBLISHER]: { text: ARTICLE_HEAD } });
  const svc = newsPhotoService(settings, { fetchText: web.fetchText, getJson: fakeCommons({}).getJson });
  const p1 = await svc.photo(ITEM);
  const n = web.asked.length;
  assert.deepEqual(await svc.photo(ITEM), p1);
  assert.equal(web.asked.length, n, "kept in memory");
  assert.match(photoKey(ITEM.link), /^news_photo:v2:[A-Za-z0-9_-]{22}$/);
  assert.notEqual(photoKey(ITEM.link), photoKey(gLink(OLD_ID)));
  assert.ok(store.has(photoKey(ITEM.link)));
  const again = newsPhotoService(settings, { fetchText: async () => { throw new Error("not asked"); }, getJson: async () => { throw new Error("not asked"); } });
  assert.deepEqual(await again.photo(ITEM), p1, "kept for everyone, after a restart too");

  // None yet: kept for a few hours, then looked up again (and found, this time).
  let now = 1_000_000;
  const other = { link: gLink(OLD_ID), title: "Storm hits coast", source: "AP" };
  let hasPhoto = false;
  const web2 = fakeWeb({ "https://www.example-news.com/2026/12/31/storm-hits-coast.html": () => ({ text: hasPhoto ? `<head><meta property="og:image" content="https://img.example-news.com/storm.jpg"></head>` : "<head></head>" }) });
  const svc2 = newsPhotoService(settings, { fetchText: web2.fetchText, getJson: fakeCommons({ search: () => [] }).getJson, now: () => now });
  assert.equal(await svc2.photo(other), null);
  assert.equal(JSON.parse(store.get(photoKey(other.link))!).photo, null);
  hasPhoto = true;
  now += 60_000;
  assert.equal(await svc2.photo(other), null, "not asked again right away");
  now += NEWS_PHOTO_RETRY_NONE_MS;
  assert.equal((await svc2.photo(other))?.src, "https://img.example-news.com/storm.jpg", "asked again after a few hours");

  // An outage isn't kept.
  const broken = newsPhotoService(settings, { fetchText: async () => { throw new Error("offline"); }, getJson: async () => { throw new Error("offline"); } });
  const third = { link: "https://news.google.com/rss/articles/CBMiZZZZ_never_seen_before", title: "Jane Ortiz speaks", source: "" };
  await assert.rejects(broken.photo(third));
  assert.ok(!store.has(photoKey(third.link)));
});

test("at most 4 lookups at once", async () => {
  let live = 0, most = 0;
  const slow = async (url: string) => { live++; most = Math.max(most, live); await new Promise((r) => setTimeout(r, 15)); live--; return { status: 200, url, text: "<head></head>" }; };
  const svc = newsPhotoService({ getSetting: async () => null, upsertSetting: async () => {} }, { fetchText: slow, getJson: async () => ({ query: { pages: [] } }) });
  await Promise.all(Array.from({ length: 12 }, (_, i) => svc.photo({ link: `https://www.pub${i}.com/story`, title: "Storm hits coast", source: "" })));
  assert.ok(most <= 4, `${most} at once`);
});

test("the route: { photos: { [link]: photo | null } }, bad items ignored, the slow ones left out", async () => {
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, _a: any, fn: any) => { routes[p] = fn; } };
  const store = new Map<string, string>();
  const slowLink = "https://www.slow-paper.com/story";
  const web = fakeWeb({ ...googleOk, [PUBLISHER]: { text: ARTICLE_HEAD } });
  const fetchText = async (url: string, ask?: FetchAsk) => {
    if (url === slowLink) { await new Promise((r) => setTimeout(r, 400)); return { status: 200, url, text: "<head></head>" }; }
    return web.fetchText(url, ask);
  };
  registerNewsStoryPhotoRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => store.get(k) ?? null, upsertSetting: async (k, v) => { store.set(k, v); } }, { fetchText, getJson: fakeCommons({ search: () => [] }).getJson, within: 150 });
  const route = routes["/api/arise-todo/news/photos"];
  assert.ok(route);
  const call = async (body: any) => { let out: any, code = 200; const res: any = { set() { return res; }, status(c: number) { code = c; return res; }, json(b: any) { out = b; return res; } }; await route({ body, user: { id: 1 } }, res); return { code, out }; };
  const none = { link: "https://www.quiet-paper.com/story", title: "Storm hits coast", source: "Quiet Paper" };
  const r = await call({ items: [ITEM, ITEM, none, { link: slowLink, title: "Storm", source: "" }, { link: "javascript:alert(1)", title: "x" }, { link: "https://x.com/a" }, "nope", null] });
  assert.equal(r.code, 200);
  assert.deepEqual(Object.keys(r.out.photos).sort(), [ITEM.link, none.link].sort(), "bad items ignored, the slow one left out");
  assert.equal(r.out.photos[ITEM.link].kind, "article");
  assert.equal(r.out.photos[none.link], null);
  assert.deepEqual(await call({}), { code: 200, out: { photos: {} } });
  // At most 20 a request.
  const many = Array.from({ length: 30 }, (_, i) => ({ link: `https://www.quiet-paper.com/story-${i}`, title: "Storm hits coast", source: "" }));
  const r2 = await call({ items: many });
  assert.ok(Object.keys(r2.out.photos).length <= 20);
  await new Promise((r) => setTimeout(r, 450));
  assert.equal((await call({ items: [{ link: slowLink, title: "Storm", source: "" }] })).out.photos[slowLink], null, "asked again, it's ready");
  assert.match(readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8"), /registerNewsStoryPhotoRoutes\(app, authMiddleware/);
});

test("the server never reads a private address for a user", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) assert.ok(privateAddress(ip), ip);
  for (const ip of ["8.8.8.8", "151.101.1.69", "2606:4700::1111"]) assert.ok(!privateAddress(ip), ip);
});

/* ---------------- the app ---------------- */

test("what the app sends and keeps", () => {
  assert.deepEqual(cleanNewsPhotoItem({ link: " https://news.google.com/rss/articles/abc ", title: " A  story ", source: "AP", extra: 1 }), { link: "https://news.google.com/rss/articles/abc", title: "A story", source: "AP" });
  assert.equal(cleanNewsPhotoItem({ link: "http://x.com/a", title: "A" }), null);
  assert.equal(cleanNewsPhotoItem({ link: "https://x.com/a", title: "" }), null);
  assert.equal(cleanNewsPhoto({ src: "javascript:alert(1)", kind: "article" }), null);
  assert.equal(cleanNewsPhoto({ src: "https://x.com/a.jpg", kind: "other" }), null);
  assert.deepEqual(cleanNewsPhoto({ src: "https://x.com/a.jpg", kind: "commons", credit: "Wikimedia Commons · A", page: "https://commons.wikimedia.org/wiki/File:A.jpg" }), { src: "https://x.com/a.jpg", kind: "commons", credit: "Wikimedia Commons · A", page: "https://commons.wikimedia.org/wiki/File:A.jpg" });

  const now = 10 * NEWS_PHOTO_RETRY_NONE_MS;
  const kept: Record<string, any> = { a: { p: { src: "https://x/a.jpg", kind: "article" }, at: 0 }, b: { p: null, at: now - 1000 }, c: { p: null, at: now - NEWS_PHOTO_RETRY_NONE_MS - 1 } };
  assert.ok(keptIsFresh(kept.a, now), "a photo is kept for good");
  assert.ok(keptIsFresh(kept.b, now));
  assert.ok(!keptIsFresh(kept.c, now), "an old none is asked again");
  const it = (link: string) => ({ link, title: link, source: "" });
  assert.deepEqual(newsPhotosToAsk([it("a"), it("b"), it("c"), it("d"), it("d"), it("e")], (l) => kept[l], (l) => l === "e", now).map((x) => x.link), ["c", "d"]);
  const lots = Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`l${i}`, { p: null, at: i }]));
  const trimmed = newestKept(lots, 500);
  assert.equal(Object.keys(trimmed).length, 500);
  assert.ok("l599" in trimmed && !("l0" in trimmed), "the newest are kept");
  assert.ok(askAgainIn(1) >= 2000 && askAgainIn(1) <= 6000, "a few seconds");
  assert.ok(askAgainIn(2) > askAgainIn(1));
  assert.equal(askAgainIn(50), 120_000);
});

test("the hook asks the route in batches of 20 and keeps answers on the phone", () => {
  const hook = readFileSync(new URL("../client/src/lib/newsPhotos.ts", import.meta.url), "utf8");
  assert.match(hook, /export function useNewsPhotos\(token: string \| null \| undefined, items: \{ link: string; title: string; source: string \}\[\]\): Record<string, NewsPhoto \| null \| undefined>/);
  assert.match(hook, /export type \{ NewsPhoto \} from "@shared\/newsStoryPhotos";/);
  assert.match(hook, /fetch\(`\$\{API_BASE\}\/api\/arise-todo\/news\/photos`/);
  assert.match(hook, /i \+= NEWS_PHOTO_BATCH/);
  assert.match(hook, /localStorage\.setItem\(STORE/);
  assert.match(hook, /const MAX_KEPT = 500;/);
  assert.doesNotMatch(hook, /wikimedia|news\.google\.com/, "the app doesn't look photos up itself");
});

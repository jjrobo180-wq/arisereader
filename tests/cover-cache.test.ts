// Covers fetched once and kept (Dec 27, 2026; the owner: "book covers take forever to load on arise reader mobile and
// desktop"). Run: npx tsx --test tests/cover-cache.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { coverKey, createCoverCache, fetchPicture } from "../server/coverCache";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const fakeFetch = (calls: string[], type = "image/jpeg", ok = true) => (async (url: any) => {
  calls.push(String(url));
  return new Response(ok ? jpeg : "nope", { status: ok ? 200 : 404, headers: { "content-type": type } });
}) as typeof fetch;

test("a cover is fetched from its home site once, then served from memory, then from storage after a restart", async () => {
  const saved = new Map<string, { data: Buffer; type: string }>();
  const store = { getFile: async (p: string) => saved.get(p) ?? null, putFile: async (p: string, data: Buffer, type: string) => { saved.set(p, { data, type }); } };
  const calls: string[] = [];
  const key = coverKey("book", 12, "https://covers.openlibrary.org/b/id/1-M.jpg");
  const a = createCoverCache({ store, fetcher: fakeFetch(calls) });
  const [one, two] = await Promise.all([a.get(key, "https://covers.openlibrary.org/b/id/1-M.jpg"), a.get(key, "https://covers.openlibrary.org/b/id/1-M.jpg")]);
  assert.deepEqual(one?.data, jpeg); assert.deepEqual(two?.data, jpeg);
  assert.equal(calls.length, 1, "two readers at once: one fetch");
  await a.get(key, "x");
  assert.equal(calls.length, 1, "then from memory");
  assert.ok(saved.has(key), "and kept in storage");
  const b = createCoverCache({ store, fetcher: fakeFetch(calls) });
  assert.deepEqual((await b.get(key, "x"))?.data, jpeg);
  assert.equal(calls.length, 1, "after a restart: from storage, no fetch");
  assert.equal(await b.has(key), true);
});

test("only real pictures are kept; a changed cover gets a new name; memory has a cap", async () => {
  assert.equal(await fetchPicture("https://x/y", 1000, fakeFetch([], "text/html")), null);
  assert.equal(await fetchPicture("https://x/y", 1000, fakeFetch([], "image/png", false)), null);
  assert.notEqual(coverKey("book", 1, "https://a/1.jpg"), coverKey("book", 1, "https://a/2.jpg"));
  assert.match(coverKey("news", "the-sun-our-star-500", "u"), /^news\/the-sun-our-star-500-[a-z0-9]+$/);
  const c = createCoverCache({ store: null, fetcher: fakeFetch([]), memoryBytes: 10 });
  await c.get("k1", "u1"); await c.get("k2", "u2");
  assert.ok(c.memorySize() <= 10);
});

test("covers are sent with a month-long browser cache and an ETag; the app asks Arise for 5-Minute Read pictures", async () => {
  const c = createCoverCache({ store: null, fetcher: fakeFetch([]) });
  const cover = (await c.get("book/1-a", "u"))!;
  const headers: Record<string, string> = {}; let status = 200; let sent: any = null;
  const res: any = { setHeader: (k: string, v: string) => { headers[k] = v; }, status: (s: number) => { status = s; return res; }, end: () => res, send: (b: any) => { sent = b; return res; } };
  c.send({ headers: {} }, res, cover, "book/1-a");
  assert.match(headers["Cache-Control"], /max-age=2592000/);
  assert.deepEqual(sent, jpeg);
  c.send({ headers: { "if-none-match": headers.ETag } }, res, cover, "book/1-a");
  assert.equal(status, 304);
  assert.match(readFileSync("server/newsPhotos.ts", "utf8"), /covers\.send\(req, res, cover, key\)/);
  for (const f of ["client/src/components/QuickReadsShelf.tsx", "client/src/pages/news/useNews.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /readCover\(/, f);
    assert.ok(!/newsCoverSrc\(a\)|newsPhotoUrl\(article/.test(src), f);
  }
  assert.match(readFileSync("client/src/lib/readCovers.ts", "utf8"), /\$\{API_BASE\}\/api\/news\/cover\//);
});

test("a story's picture kept under its own fixed name is sent after a restart with no lookup and no fetch", async () => {
  const saved = new Map<string, { data: Buffer; type: string }>();
  const store = { getFile: async (p: string) => saved.get(p) ?? null, putFile: async (p: string, data: Buffer, type: string) => { saved.set(p, { data, type }); } };
  const calls: string[] = [];
  const a = createCoverCache({ store, fetcher: fakeFetch(calls) });
  assert.equal(await a.saved("news-ready/x-500-v4"), null, "nothing saved yet, and nothing fetched");
  const c = await a.get(coverKey("news", "x-500", "https://upload.wikimedia.org/a.jpg"), "https://upload.wikimedia.org/a.jpg");
  await a.keep("news-ready/x-500-v4", c!);
  const b = createCoverCache({ store, fetcher: fakeFetch(calls) });
  assert.deepEqual((await b.saved("news-ready/x-500-v4"))?.data, jpeg);
  assert.equal(calls.length, 1, "fetched once, ever");
});

// The Introducing page at arisetodo.com/introducing (Dec 13, 2026): a static page in client/public/introducing/ with its
// photo beside it, served as itself (never the app's catch-all page) at /introducing/ and /introducing.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

test("the page and its photo are in the site's public files, and the page loads the photo", () => {
  assert.ok(existsSync("client/public/introducing/index.html"));
  assert.ok(existsSync("client/public/introducing/jermaine-robinson.jpg"));
  assert.match(readFileSync("client/public/introducing/index.html", "utf8"), /\/introducing\/jermaine-robinson\.jpg/);
});

test("/introducing goes to /introducing/, and /introducing/ answers with the page, never a redirect loop", async () => {
  const { serveStatic } = await import("../server/static");
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const dir = mkdtempSync(path.join(tmpdir(), "intro-"));
  mkdirSync(path.join(dir, "introducing")); mkdirSync(path.join(dir, "assets"));
  writeFileSync(path.join(dir, "introducing", "index.html"), "<h1>Introducing</h1>");
  writeFileSync(path.join(dir, "index.html"), "app");
  // Express treats both addresses as one route, like the real server does.
  const handlers: any[] = [];
  const app: any = { get: (p: string, h: any) => handlers.push({ p, h }), use: () => {} };
  serveStatic(app, dir);
  const route = handlers.find((x) => x.p === "/introducing")!.h;
  const ask = (url: string) => new Promise<{ redirect?: string; file?: string }>((resolve) => route({ originalUrl: url, url }, { redirect: (_c: number, to: string) => resolve({ redirect: to }), sendFile: (f: string) => resolve({ file: f }) }));
  assert.deepEqual(await ask("/introducing"), { redirect: "/introducing/" });
  assert.deepEqual(await ask("/introducing?from=mail"), { redirect: "/introducing/?from=mail" });
  assert.deepEqual(await ask("/introducing/"), { file: path.join(dir, "introducing", "index.html") });
  assert.deepEqual(await ask("/introducing/?from=mail"), { file: path.join(dir, "introducing", "index.html") });
  const src = readFileSync("server/static.ts", "utf8");
  assert.ok(src.indexOf('app.get("/introducing"') < src.indexOf('app.use("/{*path}"'));
});

test("five prototype announcements and a page to pick one, kept out of search", () => {
  for (const k of ["a", "b", "c", "d", "e", "choose"]) {
    const page = readFileSync(`client/public/introducing/${k}/index.html`, "utf8");
    assert.match(page, /<meta name="robots" content="noindex">/, k);
    if (k !== "choose") {
      assert.match(page, /\/introducing\/jermaine-robinson\.jpg/, k);
      assert.match(page, /555/, k);
      assert.match(page, /Arise 2\.0|Arise <span class="(grad|g)">2\.0/, k);
      for (const p of ["Android", "CarPlay", "Home View", "Scholarships"]) assert.match(page, new RegExp(p), `${k}: ${p}`);
    }
  }
});

test("the homepage links to arisetodo.com/introducing as About in the top menu, which is the Mission page (E)", () => {
  const home = readFileSync("client/public/educator.html", "utf8");
  // Dec 13, 2026: the "New · Introducing Arise" pill moved out of the hero, into the top menu as "About".
  assert.doesNotMatch(home, /mn-intro|home-introducing/);
  assert.match(home, /<a href="\/plugin-store\/">Plugin Store<\/a><a href="\/about\/" data-testid="nav-about">About<\/a>/);
  assert.match(readFileSync("client/public/about/index.html", "utf8"), /href="\/introducing\/">Read the announcement</, "the announcement is a tap away");
  const page = readFileSync("client/public/introducing/index.html", "utf8");
  assert.match(page, /<title>Introducing Arise: the super app built by a teacher<\/title>/);
  assert.match(page, /Arise is <span class="g">here<\/span>/);
  assert.doesNotMatch(page, /noindex|class="proto"/);
  assert.match(page, /From Florida\. Personal trainer in Colorado\./);
  assert.doesNotMatch(page, /personal trainer in Florida/i);
});


test("arisetodo.com/about is Jermaine's story, linked from the homepage menu and listed for search engines", () => {
  const page = readFileSync("client/public/about/index.html", "utf8");
  for (const s of [/restaurant in Tennessee/, /personal trainer and an Orangetheory coach/, /hundreds of people/, /bachelor's degree in history/, /freelanced/, /special education at DSST Conservatory Green Middle School/, /Ariana/])
    assert.match(page, s);
  for (const img of ["mr-j-portrait.webp", "mr-j-classroom-1.webp", "mr-j-classroom-2.webp", "mr-j-classroom-3.webp"]) {
    assert.match(page, new RegExp(`/about/${img.replace(".", "\\.")}`));
    assert.ok(existsSync(`client/public/about/${img}`), img);
  }
  assert.doesNotMatch(page, /noindex/);
  const sitemap = readFileSync("server/index.ts", "utf8");
  assert.match(sitemap, /\{ path: "\/about\/", lastmod: "2026-12-15"/);
  assert.match(sitemap, /\{ path: "\/introducing\/", lastmod: "2026-12-13"/);
});

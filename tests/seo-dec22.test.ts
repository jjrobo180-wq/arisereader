// SEO clean-up for arisetodo.com and arisereader.com (Dec 22, 2026): every live page is in a sitemap and linked,
// no page links to a removed one, the removed pages leave arisereader.com too, thin utility pages stay out of
// search, and Reader pages carry the Arise Reader name. Run with: npx tsx --test tests/seo-dec22.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const read = (p: string) => readFileSync(p, "utf8");
const server = read("server/index.ts");
const todoPaths = [...server.split("const TODO_SITEMAP")[1].split("];")[0].matchAll(/\{ path: "([^"]+)"/g)].map((m) => m[1]);

// Dec 31, 2026, the owner: Cooked Fitness and Cooked PT come out of the homepage footer; Download stays.
test("Download and the Cooked homepages are in the arisetodo.com sitemap; Download is in the homepage footer, the Cooked pages aren't", () => {
  const home = read("client/public/educator.html");
  for (const p of ["/download/", "/cooked/", "/cooked-pt/"]) assert.ok(todoPaths.includes(p), `${p} in sitemap`);
  assert.ok(home.includes('class="footer-link" href="/download/"'), "/download/ in footer");
  for (const p of ["/cooked/", "/cooked-pt/"]) assert.ok(!home.includes(`class="footer-link" href="${p}"`), `${p} not in footer`);
});

test("no live page links to a removed page (/for/, /teacher-to-do-app/, /iphone-duo/)", () => {
  const files = execSync("git ls-files 'client/public/*.html'", { encoding: "utf8" }).trim().split("\n")
    .filter((f) => !/^client\/public\/(for\/|teacher-to-do-app\/|iphone-duo\/)/.test(f));
  const bad = files.filter((f) => /href="(?:https:\/\/arisetodo\.com)?\/(?:for\/|teacher-to-do-app\/|iphone-duo\/)"/.test(read(f)));
  assert.deepEqual(bad, []);
});

test("the removed pages also leave arisereader.com, for the Todo Super App homepage", () => {
  assert.match(server, /if \(!REMOVED_TODO_PAGES\.test\(req\.path\)\) return next\(\);\n[\s\S]{0,300}?if \(!isTodoHostName\(host\)\) \{[\s\S]{0,200}?res\.redirect\(301, "https:\/\/arisetodo\.com\/"\)/);
});

test("thin utility pages stay out of search", () => {
  for (const f of ["bank-done.html", "yt-bridge.html", "prize-wheel.html", "advisory-kit/login-handout.html", "advisory-kit/poster.html", "advisory-kit/slide.html", "eyegaze/wren/index.html"]) {
    assert.match(read(`client/public/${f}`), /<meta name="robots" content="noindex">/, f);
  }
});

test("Reader pages carry the Arise Reader name in their titles", () => {
  for (const d of ["accelerated-reader-alternative", "reading-quizzes", "for-teachers", "reading-rewards"]) {
    const t = read(`client/public/${d}/index.html`).match(/<title>([^<]*)<\/title>/)![1];
    assert.match(t, /\| Arise Reader$/, d);
  }
});

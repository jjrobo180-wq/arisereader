import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PUB = "client/public";
const html = readFileSync(join(PUB, "reader-landing.html"), "utf8");

test("arisereader.com homepage: the golden road, with every picture and font it uses on the site", () => {
  assert.match(html, /<h2 class="h2 wd">Follow the yellow brick road\.<\/h2>/);
  assert.match(html, /<svg class="rsvg" id="r5"/, "the winding road");
  assert.equal((html.match(/<span class="tdot" data-i="\d">/g) || []).length, 6, "five steps and the finish on the road");
  const files = new Set([...html.matchAll(/(?:src="|url\()(\/[^"')]+\.(?:webp|svg|png|woff2))/g)].map((m) => m[1]));
  assert.ok(files.size > 10);
  for (const f of files) assert.ok(existsSync(join(PUB, f)), `${f} is on the site`);
});

test("arisereader.com homepage keeps what the live page did", () => {
  for (const r of ["/#/register", "/#/register-independent", "/#/parent-signup", "/#/teacher-signup"]) assert.ok(html.includes(`data-href="${r}"`), `sign-up route ${r}`);
  assert.match(html, /What road does Dorothy follow to reach the Emerald City\?/, "the sample quiz");
  for (const api of ["/api/public/reader-totals", "/api/whats-new", "/app-links.json", "/api/banners/login"]) assert.ok(html.includes(`'${api}'`), `${api} is read`);
  assert.match(html, /<div class="annbar" id="ariseAnnouncement" hidden><\/div>/, "the banner is the admin's, hidden when none is set");
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.arisereader\.com\/">/);
  assert.doesNotMatch(html, /class="proto"|https:\/\/www\.arisereader\.com\/#\//, "no prototype switcher or preview links");
  const siteLinks = [...html.matchAll(/<a [^>]*href="\/[^"]*"[^>]*>/g)].map((m) => m[0]);
  assert.ok(siteLinks.length > 20 && siteLinks.every((a) => /target="_(top|blank)"/.test(a)), "links open in the whole window when the page is in the app's frame");
});

test("arisereader.com homepage: icons, not emojis, and headline words that aren't clipped", () => {
  const emoji = html.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{F8FF}]/gu) || [];
  assert.deepEqual([...new Set(emoji)].filter((c) => c !== "✓"), [], "no emojis on the page");
  assert.match(html, /<svg class="ic" viewBox="0 0 24 24"/, "line icons instead");
  assert.match(html, /\.wd \.w\{[^}]*padding:\.06em \.12em \.22em;margin:-\.06em -\.12em -\.22em\}\.wd\.done \.w\{overflow:visible\}/, "the word reveal leaves room for letter edges and tails, then stops clipping");
});

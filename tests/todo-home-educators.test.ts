// arisetodo.com's home page: the first super app, for every job (the dark page, Dec 7, 2026); the iPhone Duo page
// moved to /iphone-duo/. Run with: npx tsx --test tests/todo-home-educators.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the home page is the dark super-app page (Dec 7, 2026), and still has every section and sign-up", () => {
  const home = read("client/public/educator.html");
  const duo = read("client/public/iphone-duo/index.html");
  assert.match(home, /<title>Arise To Do: The Free Super App with 575\+ Plugins<\/title>/);
  assert.match(home, /<h1 class="mn-h1">/);
  assert.match(home, /THE FIRST SUPER APP · 575\+ PLUGINS/);
  for (const w of ["Meal tracking", "Workouts", "Arise Bank", "Docs", "Sheets", "Slides", "Mail", "Messenger"]) assert.ok(home.includes(w), w);
  assert.match(home, /href="\/app#\/signin\?create">Start free/);
  assert.ok(!/teacher-signup|parent-signup/.test(home), "the sign-up buttons make an Arise To Do account, not an Arise Reader one");
  assert.match(readFileSync("client/src/pages/SignIn.tsx", "utf8"), /\[\?&\]create\\b\/\.test\(window\.location\.hash\) && \/\^\(www\\\.\)\?arisetodo\\\.com\$\/i/);
  assert.match(home, /<a href="\/iphone-duo\/">iPhone Duo<\/a>/, "the menu links to the iPhone Duo page");
  assert.match(home, /Arise Reader is free for every student/);
  assert.match(home, /Example prices\. Tap the apps you pay for today\./, "the savings figures say they are examples");
  // The iPhone Duo page and the /for/ pages keep the previous look, kept in script/industry-home.html.
  const style = (h: string) => h.slice(h.indexOf("<style>"), h.indexOf("</style>"));
  assert.equal(style(read("script/industry-home.html")), style(duo), "the Duo page keeps the previous look");
  for (const id of ['id="jobs"', 'id="plugins"', 'id="savings"', 'id="duo"', 'id="duo-live"', 'id="features"', 'id="app-showcase"', 'id="life"', 'id="pricing"', 'id="faq"', 'id="whats-new"']) assert.ok(home.includes(id), id);
  // App links and the Home Screen app still go into the app.
  assert.match(home, /location\.replace\("\/app" \+ location\.hash\)/);
  assert.match(home, /location\.replace\(signedIn \? "\/app#\/" : "\/app#\/signin"\)/);
});

test("the iPhone Duo page lives at /iphone-duo/, in the sitemap, with its own address", () => {
  const duo = read("client/public/iphone-duo/index.html");
  assert.match(duo, /<link rel="canonical" href="https:\/\/arisetodo\.com\/iphone-duo\/" \/>/);
  assert.match(duo, /<a href="\/">For teachers &amp; schools<\/a>/);
  assert.match(read("server/index.ts"), /\{ path: "\/iphone-duo\/", lastmod: "2026-11-22", priority: "0\.9" \}/);
});

test("the home page explains selling plugins to visitors, with the store's real numbers", async () => {
  const home = read("client/public/educator.html");
  const { CREATOR_SHARE, PRICE_TIERS, CREDIT_PACKS, PAYOUT_MIN_CENTS, CREATOR_KINDS } = await import("../shared/creatorStore");
  assert.match(home, /<section class="mk" id="creators"/);
  assert.match(home, /Make a plugin\. Sell it\. <span class="gradient-text">Get paid\.<\/span>/);
  // The numbers on the page are the store's own.
  assert.ok(home.includes(`You'll keep ${CREATOR_SHARE * 100}% of every sale and every tip`));
  // Selling isn't open yet (shared/creatorStore.ts CREATOR_STORE_OPEN): the page says so.
  assert.match(home, /<span class="mk-soon">Coming soon<\/span>/);
  assert.ok(!home.includes('href="/app#/signin?create">Start making plugins'), "no button to start selling before it opens");
  assert.ok(home.includes(`Arise keeps ${100 - CREATOR_SHARE * 100}% of each sale and tip`));
  assert.ok(home.includes(`Math.floor(c*${CREATOR_SHARE})`), "the earnings picker uses the store's share");
  for (const c of PRICE_TIERS) assert.ok(home.includes(`data-c="${c}"`), `price ${c}`);
  for (const p of CREDIT_PACKS) assert.ok(home.includes(`<strong>${p.credits.toLocaleString("en-US")}</strong><span>$${(p.cents / 100).toFixed(2)}</span>`), `pack ${p.id}`);
  assert.ok(home.includes(`once you reach $${PAYOUT_MIN_CENTS / 100}`));
  assert.equal(CREATOR_KINDS.length, 4);
  for (const k of ["Checklist", "List", "Daily tracker", "Card deck"]) assert.ok(home.includes(`<span>${k}</span>`), k);
  // An example, labeled as one; no made-up ratings or reviews.
  assert.match(home, /<span class="mk-tag">EXAMPLE<\/span>/);
  assert.ok(!/mk-[^"]*star|★/.test(home.slice(home.indexOf('id="creators"'), home.indexOf('id="studio"'))));
  assert.ok(home.indexOf('id="creators"') > home.indexOf('id="app-showcase"') && home.indexOf('id="creators"') < home.indexOf('id="studio"'), "right after the Plugin Store section");
});

test("the home page shows real screens of Arise Screen and Marketplace, and every picture is there", async () => {
  const { existsSync, readFileSync: rf } = await import("node:fs");
  const html = rf("client/public/educator.html", "utf8");
  const sec = html.slice(html.indexOf('id="screenshots"'), html.indexOf('<section class="studio"'));
  assert.match(sec, /Arise Screen/);
  assert.match(sec, /Marketplace/);
  const shots = [...sec.matchAll(/src="\/home-shots\/([a-z-]+\.webp)"/g)].map((m) => m[1]);
  assert.equal(shots.length, 6);
  for (const f of shots) assert.ok(existsSync(`client/public/home-shots/${f}`), f);
  assert.ok([...sec.matchAll(/<img [^>]*alt="[^"]{20,}"/g)].length === 6, "every screenshot is described");
});

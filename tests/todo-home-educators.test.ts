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
  assert.ok(!/href="\/(?:iphone-duo|teacher-to-do-app|for)\//.test(home), "the removed pages aren't linked (Dec 8, 2026)");
  assert.match(home, /Arise Reader is free for every student/);
  // Dec 8, 2026: the owner took these off the homepage.
  for (const gone of ['id="duo"', 'id="duo-live"', 'id="studio"', 'id="screenshots"', "Your whole teaching day", "Make your hub", "Arise Screen", "Pay with Arise Credits", "Made safe"]) assert.ok(!home.includes(gone), gone);
  assert.match(home, /Example prices\. Tap the apps you pay for today\./, "the savings figures say they are examples");
  // The iPhone Duo page and the /for/ pages keep the previous look, kept in script/industry-home.html.
  const style = (h: string) => h.slice(h.indexOf("<style>"), h.indexOf("</style>"));
  assert.equal(style(read("script/industry-home.html")), style(duo), "the Duo page keeps the previous look");
  for (const id of ['id="jobs"', 'id="plugins"', 'id="savings"', 'id="features"', 'id="app-showcase"', 'id="life"', 'id="pricing"', 'id="faq"', 'id="whats-new"']) assert.ok(home.includes(id), id);
  // App links and the Home Screen app still go into the app.
  assert.match(home, /location\.replace\("\/app" \+ location\.hash\)/);
  assert.match(home, /location\.replace\(signedIn \? "\/app#\/" : "\/app#\/signin"\)/);
});

// Dec 8, 2026: the owner removed the iPhone Duo, Teachers and "Who it's for" pages; their addresses go to the homepage.
test("the removed pages are out of the sitemap and redirect to the homepage on arisetodo.com", async () => {
  const server = read("server/index.ts");
  for (const p of ["/iphone-duo/", "/teacher-to-do-app/", "/for/"]) assert.ok(!server.includes(`{ path: "${p}", lastmod:`), p);
  assert.match(server, /if \(!REMOVED_TODO_PAGES\.test\(req\.path\)\) return next\(\);\n  res\.redirect\(301, "\/"\);/);
  const re = new RegExp(server.match(/export const REMOVED_TODO_PAGES = \/(.*)\/i;/)![1], "i");
  for (const p of ["/for", "/for/", "/for/teachers/", "/for/site.css", "/iphone-duo", "/iphone-duo/", "/teacher-to-do-app/", "/teacher-to-do-app/index.html"]) assert.ok(re.test(p), p);
  for (const p of ["/", "/plugin-store/", "/iphone-duo-to-do-app/", "/iphone-duo-split-screen-guide/", "/for-teachers/", "/forms/", "/family-to-do-app/"]) assert.ok(!re.test(p), p);
});

// Dec 8, 2026: "Get paid" and the Plugin Store are one section, not too long, with Coming soon kept.
test("the home page explains selling plugins in one section, with the store's real numbers", async () => {
  const home = read("client/public/educator.html");
  const { CREATOR_SHARE, PRICE_TIERS } = await import("../shared/creatorStore");
  assert.match(home, /<section class="mk" id="creators"/);
  assert.match(home, /Make a plugin\. Sell it\. <span class="gradient-text">Get paid\.<\/span>/);
  assert.ok(home.includes(`You'll keep ${CREATOR_SHARE * 100}% of every sale and every tip`));
  // Selling isn't open yet (shared/creatorStore.ts CREATOR_STORE_OPEN): the page says so.
  assert.match(home, /<span class="mk-soon">Coming soon<\/span>/);
  assert.ok(!home.includes('href="/app#/signin?create">Start making plugins'), "no button to start selling before it opens");
  assert.ok(home.includes(`Math.floor(c*${CREATOR_SHARE})`), "the earnings picker uses the store's share");
  for (const c of PRICE_TIERS) assert.ok(home.includes(`data-c="${c}"`), `price ${c}`);
  // An example, labeled as one; no made-up ratings or reviews.
  assert.match(home, /<span class="mk-tag">EXAMPLE<\/span>/);
  const sec = home.slice(home.indexOf('id="creators"'), home.indexOf('id="features"'));
  assert.ok(!/mk-[^"]*star|★/.test(sec.replace(/<style>[\s\S]*?<\/style>/g, "")), "no stars or ratings in the markup");
  assert.ok(home.indexOf('id="creators"') > home.indexOf('id="app-showcase"') && home.indexOf('id="creators"') < home.indexOf('id="features"'), "right after the Plugin Store section");
  for (const gone of ["mk-steps", "mk-buyers", "mk-fine"]) assert.ok(!sec.includes(`class="${gone}"`), gone);
});

test("the selling section shows the Plugin Store's real screens, and every picture is there", async () => {
  const { existsSync, readFileSync: rf } = await import("node:fs");
  const html = rf("client/public/educator.html", "utf8");
  const sec = html.slice(html.indexOf('id="creators"'), html.indexOf('id="features"'));
  assert.match(sec, /In the Plugin Store/);
  const shots = [...sec.matchAll(/src="\/home-shots\/([a-z-]+\.webp)"/g)].map((m) => m[1]);
  assert.deepEqual(shots, ["made-gallery.webp", "made-plugin.webp", "made-creator.webp", "made-studio.webp"]);
  for (const f of shots) assert.ok(existsSync(`client/public/home-shots/${f}`), f);
  assert.ok([...sec.matchAll(/<img [^>]*alt="[^"]{20,}"/g)].length === 4, "every screenshot is described");
});

// Dec 8, 2026: Arise Docs comes right after Meal tracking in the app chapters, so the first two differ (food, then work).
test("the app chapters go Meal tracking, then Arise Docs", () => {
  const html = read("client/public/educator.html");
  const kin = html.slice(html.indexOf('<section class="mn-kin"'), html.indexOf('<section class="mn-sec" id="jobs"'));
  const order = [...kin.matchAll(/class="mn-big" style="color:#[0-9a-f]+">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(order, ["MEAL TRACKING.", "ARISE DOCS.", "WORKOUTS.", "ARISE BANK.", "SHEETS.", "SLIDES.", "MAIL.", "MESSENGER."]);
  assert.match(kin, /<b style="font-size:15px">Arise Docs<\/b>/);
});

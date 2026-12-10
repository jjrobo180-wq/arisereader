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
  // Dec 8, 2026 (later): Pick your job, the plugin preview, the store screens, A thousand things to track, One place,
  // Your day starts right here and the three steps came off too.
  for (const gone of ['id="jobs"', 'id="features"', 'id="life"', 'id="demo"', 'id="how"', 'id="showcaseLibrary"', 'class="mk-store"', "A thousand things to track", "Every kind of day", "Your day starts", "A smoother day"]) assert.ok(!home.includes(gone), gone);
  assert.match(home, /Example prices\. Tap the apps you pay for today\./, "the savings figures say they are examples");
  // The iPhone Duo page and the /for/ pages keep the previous look, kept in script/industry-home.html.
  const style = (h: string) => h.slice(h.indexOf("<style>"), h.indexOf("</style>"));
  assert.equal(style(read("script/industry-home.html")), style(duo), "the Duo page keeps the previous look");
  for (const id of ['id="plugins"', 'id="savings"', 'id="app-showcase"', 'id="creators"', 'id="founder"', 'id="pricing"', 'id="faq"', 'id="whats-new"']) assert.ok(home.includes(id), id);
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

// Dec 8, 2026: "Get paid" and the Plugin Store are one section, not too long. Dec 10, 2026: the marketplace opened,
// for templates (Google Sheets, Excel, docs, pictures and more) as well as plugins.
test("the home page explains selling plugins in one section, with the store's real numbers", async () => {
  const home = read("client/public/educator.html");
  const { PRICE_TIERS, sellerGets, FOUNDERS_SPECIAL } = await import("../shared/creatorStore");
  assert.match(home, /<section class="mk" id="creators"/);
  assert.match(home, /Sell your templates\. <span class="gradient-text">Get paid\.<\/span>/);
  assert.ok(home.includes("Google Sheets, Excel, docs, slides, pictures and more"));
  // The founders special (Dec 10, 2026): no Arise fee for a limited time, only the card company's.
  assert.equal(FOUNDERS_SPECIAL, true);
  assert.ok(home.includes("Founders special: for a limited time Arise takes no fee, so you keep every sale and every tip, less the card company's fee (2.9% + 30¢)."));
  assert.ok(home.includes(`<strong id="mkEarn">$${(sellerGets(199) / 100).toFixed(2)}</strong>`), "the example's earnings match the store's");
  // Selling is open (shared/creatorStore.ts CREATOR_STORE_OPEN): the page says so, with a button to start.
  const { CREATOR_STORE_OPEN } = await import("../shared/creatorStore");
  assert.equal(CREATOR_STORE_OPEN, true);
  assert.match(home, /<span class="mk-soon">Now open<\/span>/);
  assert.ok(home.includes('<a class="mk-btn solid" href="/app#/signin?create">Start selling</a>'));
  assert.ok(!/coming soon/i.test(home.slice(home.indexOf('id="creators"'), home.indexOf('id="founder"')).replace(/<style>[\s\S]*?<\/style>/g, "")), "no Coming soon left in the section");
  assert.ok(home.includes("earn.textContent=c?usd(c-(Math.round(c*0.029)+30)):'Tips';"), "the earnings picker uses the store's card fee");
  for (const c of PRICE_TIERS) assert.ok(home.includes(`data-c="${c}"`), `price ${c}`);
  // An example, labeled as one; no made-up ratings or reviews.
  assert.match(home, /<span class="mk-tag">EXAMPLE<\/span>/);
  const sec = home.slice(home.indexOf('id="creators"'), home.indexOf('id="founder"'));
  assert.ok(!/mk-[^"]*star|★/.test(sec.replace(/<style>[\s\S]*?<\/style>/g, "")), "no stars or ratings in the markup");
  assert.ok(home.indexOf('id="creators"') > home.indexOf('id="app-showcase"') && home.indexOf('id="creators"') < home.indexOf('id="founder"'), "right after the 575+ plugins heading");
  for (const gone of ["mk-steps", "mk-buyers", "mk-fine"]) assert.ok(!sec.includes(`class="${gone}"`), gone);
});

// Dec 8, 2026: the owner kept the "575+ plugins" heading and had it made again in the new look (the big capitals of
// STOP PAYING FOR EIGHT APPS.), with a way into the Plugin Store; the plugin preview under it came off.
test("the 575+ plugins heading is made again in the new look", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('id="app-showcase"'), html.indexOf('id="creators"'));
  assert.match(html, /<section class="mn-sec mn-plugs" id="app-showcase"/);
  assert.match(sec, /<div class="mn-kick">BUILD YOUR OWN SPACE<\/div>/);
  assert.match(sec, /<h2 class="mn-h2" id="app-showcase-title"[^>]*>575\+ PLUGINS\.<br><span style="color:#f59e0b">YOUR STYLE\.<\/span><\/h2>/);
  assert.match(sec, /<a class="mn-btn" href="\/plugin-store\/">Browse the Plugin Store →<\/a>/);
  assert.ok(!sec.includes("showcase-filter") && !sec.includes("<img"), "just the heading, no preview");
});

// Dec 8, 2026: Arise Docs comes right after Meal tracking in the app chapters, so the first two differ (food, then work).
test("the app chapters go Meal tracking, then Arise Docs", () => {
  const html = read("client/public/educator.html");
  const kin = html.slice(html.indexOf('<section class="mn-kin"'), html.indexOf('<section class="mn-sec" id="jobs"'));
  const order = [...kin.matchAll(/class="mn-big" style="color:#[0-9a-f]+">([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(order, ["MEAL TRACKING.", "ARISE DOCS.", "WORKOUTS.", "ARISE BANK.", "SHEETS.", "SLIDES.", "MAIL.", "MESSENGER."]);
  assert.match(kin, /<b style="font-size:15px">Arise Docs<\/b>/);
});

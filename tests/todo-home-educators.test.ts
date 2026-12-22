// arisetodo.com's home page: the first super app, for every job (the dark page, Dec 7, 2026); the iPhone Duo page
// moved to /iphone-duo/. Run with: npx tsx --test tests/todo-home-educators.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the home page is the dark super-app page (Dec 7, 2026), and still has every section and sign-up", () => {
  const home = read("client/public/educator.html");
  const duo = read("client/public/iphone-duo/index.html");
  assert.match(home, /<title>Todo Super App: The Free Super App with 600\+ Plugins<\/title>/);
  assert.match(home, /<h1 class="mn-h1">/);
  assert.match(home, /THE FIRST SUPER APP · 600\+ PLUGINS/);
  for (const w of ["Meal tracking", "Workouts", "Arise Bank", "Docs", "Sheets", "Slides", "Mail", "Messenger"]) assert.ok(home.includes(w), w);
  assert.match(home, /href="\/app#\/signin\?create">Start free/);
  assert.ok(!/teacher-signup|parent-signup/.test(home), "the sign-up buttons make a Todo Super App account, not an Arise Reader one");
  assert.match(readFileSync("client/src/pages/SignIn.tsx", "utf8"), /\[\?&\]create\\b\/\.test\(window\.location\.hash\) && \/\^\(www\\\.\)\?\(arisetodo\|todosuperapp\)\\\.com\$\/i/);
  assert.ok(!/href="\/(?:iphone-duo|teacher-to-do-app|for)\//.test(home), "the removed pages aren't linked (Dec 8, 2026)");
  assert.match(home, /Arise Reader is free for every student/);
  // Dec 8, 2026: the owner took these off the homepage.
  for (const gone of ['id="duo"', 'id="duo-live"', 'id="studio"', 'id="screenshots"', "Your whole teaching day", "Make your hub", "Arise Movies", "Pay with Arise Credits", "Made safe"]) assert.ok(!home.includes(gone), gone);
  // Dec 8, 2026 (later): Pick your job, the plugin preview, the store screens, A thousand things to track, One place,
  // Your day starts right here and the three steps came off too.
  for (const gone of ['id="jobs"', 'id="features"', 'id="life"', 'id="demo"', 'id="how"', 'id="showcaseLibrary"', 'class="mk-store"', "A thousand things to track", "Every kind of day", "Your day starts", "A smoother day"]) assert.ok(!home.includes(gone), gone);
  assert.match(home, /Example prices: what similar apps typically cost a month\. Tap the apps you pay for today\./, "the savings figures say they are examples");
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
  assert.match(server, /if \(!REMOVED_TODO_PAGES\.test\(req\.path\)\) return next\(\);[\s\S]{0,500}?res\.redirect\(301, "\/"\);/);
  const re = new RegExp(server.match(/export const REMOVED_TODO_PAGES = \/(.*)\/i;/)![1], "i");
  for (const p of ["/for", "/for/", "/for/teachers/", "/for/site.css", "/iphone-duo", "/iphone-duo/", "/teacher-to-do-app/", "/teacher-to-do-app/index.html"]) assert.ok(re.test(p), p);
  for (const p of ["/", "/plugin-store/", "/iphone-duo-to-do-app/", "/iphone-duo-split-screen-guide/", "/for-teachers/", "/forms/", "/family-to-do-app/"]) assert.ok(!re.test(p), p);
});

// Dec 8, 2026: "Get paid" and the Plugin Store are one section, not too long. Dec 10, 2026: the marketplace opened,
// for templates (Google Sheets, Excel, docs, pictures and more) as well as plugins, and the owner picked prototype 2,
// a wall of the file types people can sell, with the founders special and Start selling.
test("the home page's Marketplace section: a wall of file types the store really takes, the founders special, Start selling", async () => {
  const home = read("client/public/educator.html");
  const { CREATOR_FILE_TYPES, CREATOR_STORE_OPEN, FOUNDERS_SPECIAL, sellerGets } = await import("../shared/creatorStore");
  assert.match(home, /<section class="mk" id="creators"/);
  assert.match(home, /If you made it, <span class="gradient-text">you can sell it\.<\/span>/);
  assert.equal(CREATOR_STORE_OPEN, true);
  assert.ok(home.includes("MARKETPLACE · NOW OPEN"));
  const sec = home.slice(home.indexOf('id="creators"'), home.indexOf('id="founder"'));
  const exts = [...sec.matchAll(/<li class="mk-tile" data-ext="([a-z0-9]+)">/g)].map((m) => m[1]);
  assert.equal(exts.length, 12);
  for (const e of exts) assert.ok(e === "google" || CREATOR_FILE_TYPES[e], `the store takes ${e}`);
  // The founders special (Dec 10, 2026): no Arise fee for a limited time, only the card company's.
  assert.equal(FOUNDERS_SPECIAL, true);
  assert.equal(sellerGets(199), 199 - (Math.round(199 * 0.029) + 30), "the card fee the page states");
  assert.ok(sec.includes("<b>Founders special:</b> no Arise fees for a limited time"));
  assert.ok(sec.includes("less the card company's fee (2.9% + 30¢)"));
  assert.ok(sec.includes('<a class="mk-btn" href="/app#/signin?create">Start selling</a>'));
  assert.ok(!/coming soon/i.test(sec.replace(/<style>[\s\S]*?<\/style>/g, "")), "no Coming soon left in the section");
  // On a phone: three tiles a row, the button full width.
  assert.match(sec, /@media\(max-width:900px\)\{\.mk-wall\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}\}/);
  // No made-up ratings, reviews or sellers.
  assert.ok(!/mk-[^"]*star|★|@[a-z]/.test(sec.replace(/<style>[\s\S]*?<\/style>/g, "")), "no stars, ratings or handles in the markup");
  assert.ok(home.indexOf('id="creators"') > home.indexOf('id="app-showcase"') && home.indexOf('id="creators"') < home.indexOf('id="founder"'), "right after the 600+ plugins heading");
  for (const gone of ["mk-steps", "mk-buyers", "mk-fine", "mk-tiers"]) assert.ok(!sec.includes(`class="${gone}"`), gone);
});

// Dec 8, 2026: the owner kept the "600+ plugins" heading and had it made again in the new look (the big capitals of
// STOP PAYING FOR EIGHT APPS.), with a way into the Plugin Store; the plugin preview under it came off.
test("the 600+ plugins heading is made again in the new look", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('id="app-showcase"'), html.indexOf('id="creators"'));
  assert.match(html, /<section class="mn-sec mn-plugs" id="app-showcase"/);
  assert.match(sec, /<div class="mn-kick">BUILD YOUR OWN SPACE<\/div>/);
  assert.match(sec, /<h2 class="mn-h2" id="app-showcase-title"[^>]*>600\+ PLUGINS\.<br><span style="color:#f59e0b">YOUR STYLE\.<\/span><\/h2>/);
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

// Dec 10, 2026, the owner: free has unlimited hubs (Work, Life, Family); All Access is the 600+ plugins (premium fitness
// and health apps among them) and AI with its real minutes, and no longer lists Notes, Cooked and Podster one by one.
test("pricing: unlimited hubs on Free; All Access is every plugin and AI, with the real AI minutes", async () => {
  const home = read("client/public/educator.html");
  const { NOTES_PLANS } = await import("../shared/ariseNotes");
  const sec = home.slice(home.indexOf('id="pricing-title"'), home.indexOf('data-testid="pricing-schools"'));
  assert.ok(sec.includes("<li>Unlimited hubs: Work, Life, Family and more</li>"));
  assert.ok(sec.includes('<li><strong>600+ plugins</strong><small class="perk-detail">Every plugin unlocked, including premium plugins for fitness and health</small></li>'));
  assert.ok(sec.includes("1,500 minutes of AI note taking a month"));
  assert.equal(NOTES_PLANS.plus.minutes, 1500, "the page states the real minutes");
  for (const gone of ["Podster", "Both hubs", "the paid tier of", "<strong>Arise Notes</strong>", "<strong>Cooked Fitness by Arise</strong>"]) assert.ok(!sec.includes(gone), gone);
  assert.equal((home.match(/The free plan includes unlimited hubs \(Work, Life, Family and more\)/g) || []).length, 2, "the FAQ and its structured data agree");
  assert.ok(!home.includes("Podster"));
});

// Dec 11, 2026, the owner: "Add more than 8 apps, include many more that we offer and how much they save."
test("the savings calculator has 26 apps Arise has plugins for, folded on phones", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('<section class="mn-sec" id="savings"'), html.indexOf('</section>', html.indexOf('id="savings"')));
  const chips = [...sec.matchAll(/<button type="button" class="mn-sv[^"]*" data-p="(\d+)"[^>]*><i><\/i><span>([^<]+)<\/span><b>\$(\d+)<\/b><\/button>/g)];
  assert.equal(chips.length, 26);
  for (const c of chips) assert.equal(c[1], c[3], `${c[2]}: the price shown is the price counted`);
  for (const name of ["Meal tracker", "Workout app", "Budget app", "Office suite", "Team chat", "AI assistant", "Design app", "E-signature", "Meditation app", "Sleep tracker"]) assert.ok(chips.some((c) => c[2] === name), name);
  assert.match(sec, /FOR 26 APPS\./);
  assert.equal([...sec.matchAll(/class="mn-sv[^"]* mn-x"/g)].length, 16, "phones show 10, then Show 16 more apps");
  assert.match(sec, /id="mnMore"[^>]*>Show 16 more apps</);
  assert.match(html, /@media \(max-width:700px\)\{#mnSave\.mn-fold \.mn-x\{display:none\}/);
});

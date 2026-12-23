// arisetodo.com's home page: the first super app, for every job (the white page, Dec 22, 2026; the dark one before it
// was from Dec 7, 2026). Run with: npx tsx --test tests/todo-home-educators.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// Dec 22, 2026: the owner replaced the dark page with the white one ("MERGE TO REPLACE THE HOME PAGE FOR ARISETODO"). It
// keeps every section, every sign-up and every word that mattered on the old page.
test("the home page is the white super-app page (Dec 22, 2026), and still has every section and sign-up", () => {
  const home = read("client/public/educator.html");
  const duo = read("client/public/iphone-duo/index.html");
  assert.match(home, /<title>Todo Super App: The Free Super App with 600\+ Plugins<\/title>/);
  assert.match(home, /<h1[^>]*><span class="sr">Todo Super App, the first super app/);
  assert.match(home, /The first super app · 600\+ plugins/);
  for (const w of ["Meal tracking", "Workouts", "Arise Bank", "Docs", "Sheets", "Slides", "Mail", "Messenger"]) assert.ok(home.includes(w), w);
  assert.match(home, /href="\/app#\/signin\?create">Start free/);
  assert.ok(!/teacher-signup|parent-signup/.test(home), "the sign-up buttons make a Todo Super App account, not an Arise Reader one");
  assert.match(readFileSync("client/src/pages/SignIn.tsx", "utf8"), /\[\?&\]create\\b\/\.test\(window\.location\.hash\) && \/\^\(www\\\.\)\?\(arisetodo\|todosuperapp\)\\\.com\$\/i/);
  assert.ok(!/href="\/(?:iphone-duo|teacher-to-do-app|for)\//.test(home), "the removed pages aren't linked (Dec 8, 2026)");
  assert.match(home, /Arise Reader is free for every student/);
  // Taken off the homepage earlier (Dec 8, 2026), and they stay off.
  for (const gone of ['id="duo"', 'id="duo-live"', 'id="studio"', 'id="screenshots"', 'id="jobs"', 'id="features"', 'id="life"', 'id="demo"', 'id="how"', "Your whole teaching day", "Make your hub", "Arise Movies", "Pay with Arise Credits", "Made safe", "A thousand things to track", "Every kind of day", "Your day starts", "A smoother day"]) assert.ok(!home.includes(gone), gone);
  assert.match(home, /Real US prices when billed month to month, as of December 2026\./, "the savings figures say where they come from");
  // The iPhone Duo page and the /for/ pages keep the previous look, kept in script/industry-home.html.
  const style = (h: string) => h.slice(h.indexOf("<style>"), h.indexOf("</style>"));
  assert.equal(style(read("script/industry-home.html")), style(duo), "the Duo page keeps the previous look");
  const at = (id: string) => home.indexOf(`id="${id}"`);
  const order = ["reading-gift", "hero", "story", "app-showcase", "jobnames", "savings", "get-done", "plugins", "creators", "founder", "pricing", "faq", "whats-new"];
  for (const id of order) assert.ok(at(id) > 0, id);
  for (let i = 1; i < order.length; i++) assert.ok(at(order[i - 1]) < at(order[i]), `${order[i - 1]} before ${order[i]}`);
  // App links and the Home Screen app still go into the app.
  assert.match(home, /location\.replace\("\/app" \+ location\.hash\)/);
  assert.match(home, /location\.replace\(signedIn \? "\/app#\/" : "\/app#\/signin"\)/);
  assert.match(home, /window\.location\.replace\('\/app'\+window\.location\.hash\)/, "old root hash links open the app");
  assert.match(home, /a\.textContent='Open my hub'/, "signed in, Sign in says Open my hub");
  assert.match(home, /fetch\('\/api\/whats-new'/, "the journal shows the latest posts");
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

// Dec 10, 2026: the marketplace opened for templates as well as plugins: a wall of the file types people can sell,
// the founders special and Start selling. Dec 22, 2026: the same in the white page, beside two real phone screens.
test("the home page's Marketplace section: a wall of file types the store really takes, the founders special, Start selling", async () => {
  const home = read("client/public/educator.html");
  const { CREATOR_FILE_TYPES, CREATOR_STORE_OPEN, FOUNDERS_SPECIAL, sellerGets } = await import("../shared/creatorStore");
  assert.match(home, /<section class="band" id="creators">/);
  assert.match(home, /If you made it, you can sell it\./);
  assert.equal(CREATOR_STORE_OPEN, true);
  assert.ok(home.includes("Marketplace · Now open"));
  const sec = home.slice(home.indexOf('id="creators"'), home.indexOf('id="founder"'));
  const exts = [...sec.matchAll(/<div data-ext="([a-z0-9]+)">/g)].map((m) => m[1]);
  assert.equal(exts.length, 12);
  for (const e of exts) assert.ok(e === "google" || CREATOR_FILE_TYPES[e], `the store takes ${e}`);
  assert.equal(FOUNDERS_SPECIAL, true);
  assert.equal(sellerGets(199), 199 - (Math.round(199 * 0.029) + 30), "the card fee the page states");
  assert.ok(sec.includes("Founders special: no Arise fees for a limited time"));
  assert.ok(sec.includes("less the card company's fee (2.9% + 30¢)"));
  assert.ok(sec.includes('<a class="btn" href="/app#/signin?create">Start selling</a>'));
  assert.ok(!/coming soon/i.test(sec.replace(/<style>[\s\S]*?<\/style>/g, "")), "no Coming soon left in the section");
  assert.ok(!/★|@[a-z]/.test(sec.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<img[^>]*>/g, "")), "no stars, ratings or handles in the words");
  assert.ok(home.indexOf('id="creators"') > home.indexOf('id="plugins"') && home.indexOf('id="creators"') < home.indexOf('id="founder"'), "right after Plugins");
});

// Dec 23, 2026, the owner: the numbers (600+, 26, 84%, $10) are deleted and the 600+ plugins. Your style. row is back in their place.
// Dec 22, 2026, the owner: "i only want 1 line of phones". The 600+ plugins section is one row of real iPhones.
test("600+ plugins. Your style.: one row of real iPhone renders, with a way into the Plugin Store, where the numbers were", () => {
  const html = read("client/public/educator.html");
  assert.ok(!html.includes('id="stats"') && !html.includes('class="stats"'), "the numbers are gone");
  const sec = html.slice(html.indexOf('id="app-showcase"'), html.indexOf('id="jobnames"'));
  // Dec 23, 2026, the owner: "put this under the laptop/watch/phone section".
  assert.ok(html.indexOf('id="story"') < html.indexOf('id="app-showcase"') && html.indexOf('id="app-showcase"') < html.indexOf('id="jobnames"'), "right under the device tour");
  assert.match(sec, /<p class="kick" data-r>Build your own space<\/p>/);
  assert.match(sec, /600\+ plugins\. Your style\./);
  assert.match(sec, /href="\/plugin-store\/">Browse the Plugin Store →<\/a>/);
  assert.equal((sec.match(/class="gtrack"/g) || []).length, 1, "one row");
  const figs = [...sec.matchAll(/<figure( aria-hidden="true")?><img src="\/home-v2\/r\/i-([a-z-]+)\.webp"/g)];
  assert.ok(figs.length >= 40, "the row repeats so it scrolls without a gap");
  assert.equal(figs.filter((f) => !f[1]).length * 2, figs.length, "the copy is hidden from screen readers");
});

// Dec 8, 2026: Arise Docs comes right after Meal tracking, so the first two differ (food, then work).
test("the plugin chapters go Meal tracking, then Arise Docs", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('id="plugins"'), html.indexOf('id="creators"'));
  const order = [...sec.matchAll(/<img src="\/home-v2\/r\/i-ph-[a-z]+\.webp"[^>]*alt="([^"]+) on iPhone"/g)].map((m) => m[1]);
  assert.deepEqual(order, ["Meal tracking", "Arise Docs", "Workouts", "Arise Bank", "Sheets", "Slides", "Mail", "Messenger"]);
});

// Dec 10, 2026, the owner: free has unlimited hubs (Work, Life, Family); All Access is the 600+ plugins (premium fitness
// and health apps among them) and AI with its real minutes, and no longer lists Notes, Cooked and Podster one by one.
test("pricing: unlimited hubs on Free; All Access is every plugin and AI, with the real AI minutes", async () => {
  const home = read("client/public/educator.html");
  const { NOTES_PLANS } = await import("../shared/ariseNotes");
  const sec = home.slice(home.indexOf('id="pricing-title"'), home.indexOf('data-testid="pricing-companies"'));
  assert.ok(sec.includes("<span>Unlimited hubs: Work, Life, Family and more</span>"));
  assert.ok(sec.includes("<span>600+ plugins: every plugin unlocked, including premium plugins for fitness and health</span>"));
  assert.ok(sec.includes("1,500 minutes of AI note taking a month"));
  assert.equal(NOTES_PLANS.plus.minutes, 1500, "the page states the real minutes");
  for (const gone of ["Podster", "Both hubs", "the paid tier of", "<strong>Arise Notes</strong>", "<strong>Cooked Fitness by Arise</strong>"]) assert.ok(!sec.includes(gone), gone);
  assert.equal((home.match(/The free plan includes unlimited hubs \(Work, Life, Family and more\)/g) || []).length, 2, "the FAQ and its structured data agree");
  assert.ok(!home.includes("Podster"));
});

// Dec 11, 2026, the owner: "Add more than 8 apps, include many more that we offer and how much they save."
test("the savings calculator has 26 real apps at their real monthly prices, folded on phones", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('id="savings"'), html.indexOf("</section>", html.indexOf('id="savings"')));
  const chips = [...sec.matchAll(/<button type="button" id="app\d+"( class="x")? data-p="([\d.]+)" aria-pressed="(true|false)"><svg[^]*?<\/svg>([^<]+) <b>\$([\d.]+)<\/b><\/button>/g)];
  assert.equal(chips.length, 26);
  for (const c of chips) assert.equal(c[2], c[5], `${c[4]}: the price shown is the price counted`);
  // Dec 23, 2026, the owner: "use real app/program names and real prices" (US, billed monthly, checked Dec 2026).
  const want: Record<string, string> = { "MyFitnessPal Premium": "19.99", Strava: "11.99", Headspace: "12.99", "Calm Premium": "14.99", "Microsoft 365 Personal": "9.99", "ChatGPT Plus": "20", "Canva Pro": "18", "Slack Pro": "8.75", "Dropbox Plus": "11.99", YNAB: "14.99", "Superhuman Mail": "30", "DocuSign Personal": "15" };
  for (const [name, p] of Object.entries(want)) assert.ok(chips.some((c) => c[4] === name && c[2] === p), name);
  const on = chips.filter((c) => c[3] === "true").reduce((s, c) => s + +c[2], 0);
  assert.match(sec, new RegExp(`<span id="cost">\\$${Math.round(on)}</span>`));
  assert.match(sec, new RegExp(`<span id="keep">\\$${Math.round((on - 10) * 12).toLocaleString("en-US")}</span>`));
  assert.match(sec, /Stop paying for 26 apps\./);
  assert.equal(chips.filter((c) => c[1]).length, 16, "phones show 10, then Show 16 more apps");
  assert.match(sec, /id="more">Show 16 more apps</);
  assert.match(html, /@media\(max-width:700px\)\{\.apps\.fold button\.x\{display:none\}/);
});

// Dec 23, 2026, the owner picked prototype 4: a dark section with a switch for each app, by kind, and a bar with the totals.
test("Stop paying is dark, with switches in three groups and a sticky totals bar", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('id="savings"'), html.indexOf("</section>", html.indexOf('id="savings"')));
  assert.match(html, /<section class="band save4" id="savings">/);
  assert.deepEqual([...sec.matchAll(/<div class="cat"><h3>([^<]+)<\/h3>/g)].map((m) => m[1]), ["Health &amp; food", "Work", "Money &amp; home"]);
  assert.match(html, /\.save4 \.tot\{position:sticky;bottom:16px/);
  assert.match(sec, /<span id="cost">\$\d+<\/span>[^]*<span id="keep">\$[\d,]+<\/span>[^]*<a class="btn" href="\/app#\/signin\?create">Start free →<\/a>/);
  assert.ok(!html.includes("mThem") && !html.includes("mUs"), "the old meter is gone");
});

// Dec 23, 2026, the owner picked pricing prototype 7: a chip for each plan, and the picked plan as one small panel.
test("pricing: plan chips, one small panel at a time, with what's included a tap away", () => {
  const html = read("client/public/educator.html");
  const sec = html.slice(html.indexOf('id="pricing"'), html.indexOf("</section>", html.indexOf('id="pricing"')));
  const tabs = [...sec.matchAll(/<button type="button" role="tab" id="tab-(\w+)" aria-controls="plan-\1" aria-selected="(true|false)"/g)];
  assert.deepEqual(tabs.map((t) => t[1]), ["free", "all", "school", "district", "team", "ent"]);
  assert.deepEqual(tabs.filter((t) => t[2] === "true").map((t) => t[1]), ["all"], "All Access shows first");
  for (const t of tabs) assert.match(sec, new RegExp(`<article class="plan[^"]*" id="plan-${t[1]}" role="tabpanel" aria-labelledby="tab-${t[1]}">`));
  assert.match(sec, /<article class="plan ft on" id="plan-all"/);
  assert.equal((sec.match(/<button type="button" class="inc" aria-expanded="false"/g) || []).length, 6);
  assert.match(html, /#pricing \.plan\{display:none;width:min\(720px,100%\)/);
  assert.match(html, /#pricing \.plan:not\(\.open\) ul,#pricing \.plan:not\(\.open\) \.lock/);
});

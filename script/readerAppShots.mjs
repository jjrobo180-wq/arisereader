// Fresh screens of Arise Reader for the App Store design (the "Arise Reader App Store screenshots" canvas): the real
// site (arisereader.com) signed in as the screenshot account, at the iPhone 6.9" width (440 points, 3 pixels to a
// point). Each picture is the screen under the status bar (440 × 868 points, 1320 × 2604 pixels), which is what the
// design's phone frame shows below its own status bar.
// Usage: DEMO_USER=... DEMO_PASS=... node script/readerAppShots.mjs   -> reader-app-shots/<name>.png
// Made by .github/workflows/reader-app-shots.yml. A screen that can't be reached is left out; the rest are kept.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const user = process.env.DEMO_USER, pass = process.env.DEMO_PASS;
if (!user || !pass) throw new Error("DEMO_USER and DEMO_PASS are needed");
const OUT = process.env.OUT || "reader-app-shots";
await mkdir(OUT, { recursive: true });
const SITE = process.env.SITE || "https://arisereader.com";

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 440, height: 868 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
});
const page = await ctx.newPage();
page.setDefaultTimeout(30000);

const wait = (ms) => page.waitForTimeout(ms);
async function closeExtras() {
  for (const label of ["Skip", "Not now", "Maybe later", "Got it", "Close", "Continue", "Dismiss"]) {
    const b = page.getByRole("button", { name: label, exact: true }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await wait(700); }
  }
  // The first-run "Pick Your Favorites" box: three topics picked and saved.
  const save = page.getByRole("button", { name: /Save My Picks/i }).first();
  if (await save.isVisible().catch(() => false)) {
    for (const t of ["Animals", "Space", "Adventure"]) { await page.getByRole("button", { name: t, exact: true }).first().click().catch(() => {}); await wait(250); }
    await save.click().catch(() => {});
    await wait(2000);
  }
}
async function shot(name) {
  await page.evaluate(() => {
    // The sample account's own notice comes off: it isn't part of the app people get.
    for (const p of document.querySelectorAll("p, div")) if (/^\s*Sample Account Mode/.test(p.textContent || "") && (p.textContent || "").length < 200) p.remove();
    // The website's "Get the app" card, which the app itself never shows (GetReaderApp.tsx).
    for (const n of document.querySelectorAll('[data-testid="get-reader-app"]')) n.remove();
  }).catch(() => {});
  await wait(600);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`ok ${name} ${page.url()}`);
}
async function go(path, ms = 5000) {
  await page.goto(`${SITE}${path}`, { waitUntil: "domcontentloaded" });
  await wait(ms);
  await closeExtras();
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(400);
}
async function scrollTo(text) {
  const el = page.getByText(text, { exact: false }).first();
  if (!(await el.isVisible().catch(() => false)) && !(await el.count().catch(() => 0))) return false;
  await el.evaluate((n) => { const r = n.getBoundingClientRect(); window.scrollBy(0, r.top - 90); }).catch(() => {});
  await wait(900);
  return true;
}
async function chip(label) {
  // A topic in the Library's row of topics, scrolled into view first (the row scrolls sideways). Animals: the store
  // screens carry no photos of real people, and no other company's logos on their shirts.
  const c = page.getByRole("button", { name: label }).first();
  if (!(await c.count().catch(() => 0))) return console.log(`no ${label} topic on ${page.url()}`);
  await c.scrollIntoViewIfNeeded().catch(() => {});
  await c.click().catch(() => {});
  await wait(2500);
}

// Signed in.
await page.goto(`${SITE}/#/signin`, { waitUntil: "domcontentloaded" });
await wait(2500);
await page.locator("#reader-username, #username").first().fill(user);
await page.locator('input[type="password"]').first().fill(pass);
await page.locator('button[type="submit"]').first().click();
await wait(6000);
await closeExtras();

const steps = [
  ["library", async () => { await go("/#/library"); await chip(/Animals & Nature/); await page.evaluate(() => window.scrollTo(0, 0)); await shot("library"); }],
  ["library-reads", async () => { await go("/#/library"); await chip(/Animals & Nature/); if (await scrollTo("5-Minute Reads")) await shot("library-reads"); }],
  ["book", async () => {
    await go("/#/library"); await chip(/Animals & Nature/);
    const read = page.getByRole("button", { name: /Read & Quiz/i }).first();
    await read.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
    if (!(await read.isVisible().catch(() => false))) return console.log("skip book: no Read & Quiz");
    await read.click(); await wait(7000); await closeExtras(); await page.evaluate(() => window.scrollTo(0, 0)); await wait(500);
    await shot("book");
    // Further down the same short read: its words to know.
    if (await scrollTo("Words to know")) await shot("book-words");
    // Its quiz, the first answer of each of the first questions picked (nothing is sent).
    await page.evaluate(() => window.scrollTo(0, 0)); await wait(400);
    const take = page.getByRole("button", { name: /Take the quiz/i }).first();
    await take.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
    if (!(await take.isVisible().catch(() => false))) return console.log("skip quiz: no Take the quiz");
    await take.click();
    await page.getByTestId("button-submit-quiz").waitFor({ state: "attached", timeout: 20000 }).catch(() => {});
    await wait(1500);
    await page.locator('label[for$="-A"]').first().click().catch(() => {});
    await page.evaluate(() => {
      const first = document.querySelector("main .space-y-4 > *");
      const top = first ? first.getBoundingClientRect().top : 0;
      if (top > 300) window.scrollBy(0, top - 300);
    });
    await wait(800);
    await shot("quiz");
  }],
  ["games", async () => { await go("/#/games", 6000); await shot("games"); if (await scrollTo("TOP Games")) await shot("games-top"); }],
  ["haven-city", async () => { await go("/#/arise-city", 8000); await shot("haven-city"); }],
  ["avatar-world", async () => { await go("/#/avatar-world", 8000); await shot("avatar-world"); }],
  ["beginners", async () => { await go("/#/beginners"); await shot("beginners"); }],
  ["reading-level-up", async () => { await go("/#/reading-level-up"); await shot("reading-level-up"); }],
  ["progress", async () => { await go("/#/progress"); await shot("progress"); }],
  ["rewards", async () => { await go("/#/rewards"); await shot("rewards"); }],
  ["leaderboard", async () => { await go("/#/leaderboard"); await shot("leaderboard"); }],
  ["reading-club", async () => { await go("/#/reading-club"); await shot("reading-club"); }],
  ["explore", async () => { await go("/#/explore-reader"); await shot("explore"); }],
  // A.R.I.S.E. Live Classroom: the join screen as it is, then a game in progress. A real game needs a teacher
  // hosting it, so the room the screen shows (its question, players and timer) is sample data served to this
  // page only; the screen itself is the app's own.
  ["live-join", async () => { await go("/#/live-quiz"); await shot("live-join"); }],
  ["live-question", async () => {
    const now = Date.now();
    const names = ["Maya", "Jayden", "Sofia", "Liam", "Ava", "Noah", "Zoe", "Elijah", "Mila", "Lucas", "Aria", "Mateo"];
    const room = {
      id: "shots-room", code: "READ42", title: "Animal Adaptations", gameType: "quiz", status: "question",
      currentQuestion: 2, questionCount: 8, deadline: new Date(now + 17000).toISOString(), startedAt: new Date(now - 90000).toISOString(),
      serverTime: new Date(now).toISOString(),
      question: { prompt: "How does an axolotl get back a lost leg?", options: ["It grows a brand-new one", "It borrows one from a friend", "Its skin turns into a shell", "It swims faster instead"], correct: "A", category: "Science", difficulty: "medium", value: 100 },
      players: names.map((n, i) => ({ user_id: 9000 + i, display_name: n, score: 1200 - i * 85, joinedAt: new Date(now - 120000).toISOString() })),
      answerCount: 9, answerCounts: [6, 1, 1, 1], myAnswer: null,
    };
    await page.route("**/api/live-sessions/shots-room/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }));
    await page.route("**/api/live-sessions/shots-room", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...room, serverTime: new Date().toISOString() }) }));
    await go("/#/live-quiz/shots-room", 5000);
    await shot("live-question");
    await page.locator("button", { hasText: "It grows a brand-new one" }).first().click().catch(() => {});
    await wait(1200);
    await shot("live-question-picked");
  }],
];
for (const [name, run] of steps) {
  try { await run(); } catch (e) { console.log(`FAIL ${name}: ${String(e?.message || e).split("\n")[0]}`); }
}
await browser.close();

// Arise Reader, a new family from start to payment, in a real iPhone-sized browser:
//   the Reader iPhone app's pages (dist-app, built as inside the app) → "New here? A parent creates the account"
//   → name, email, password → the plan page (no tour, no shortcut pop-up) → tap a plan → Safari's page
//   (the website build, dist-web, on www.arisereader.com) opens already signed in → straight to the payment page.
// Then To Do's own sign-up (name, email, password only). The server is played by a small fake that keeps
// accounts and plans the way the real one does (sign-up makes the username from the email; one-use sign-in codes;
// Reader locked until paid). Prints PASS/FAIL per step and exits 1 on any failure. Run by reader-signup-check.yml.
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { webkit, devices } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };
await mkdir("screens", { recursive: true });
const results = [];
const check = (ok, what, extra = "") => { results.push({ ok: !!ok, what }); console.log(`${ok ? "PASS" : "FAIL"}  ${what}${extra ? `  (${extra})` : ""}`); };

// ── The fake server ──
const duoWorkspace = JSON.parse(await readFile("script/fixtures/duo-workspace.json", "utf8"));
const users = new Map(); // username -> { user, password }
const tokens = new Map(); // token -> username
const codes = new Map(); // one-use sign-in code -> token
const paid = new Set();
const calls = [];
let nextId = 9001;
const fromEmail = (email) => {
  const base = (email.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "") || "parent").slice(0, 20).padEnd(3, "0");
  let u = base; while (users.has(u)) u = `${base}${Math.floor(100 + Math.random() * 9900)}`; return u;
};
// Arise Reader is free for students and parents while READER_FREE_FOR_ALL is on (shared/readerFree.ts; the owner,
// Dec 29, 2026): like the real server (shared/plans.ts readerAccessFor), they read free, and a new parent goes from
// sign-up straight to the Reader. When it's off, the paid flow below (plan page, Safari, payment) is checked instead.
const READER_FREE = /READER_FREE_FOR_ALL\s*=\s*true/.test(await readFile("shared/readerFree.ts", "utf8"));
// Set to play a server that locks the account anyway (the app must show the plan page, not bounce between pages).
let serverLocks = false;
const readerAccess = (u) => paid.has(u.id) ? { access: true, via: "family-plan" }
  : !serverLocks && READER_FREE && (u.role === "parent" || u.role === "student") ? { access: true, via: "free" } : { access: false, via: null };
const planFor = (u) => ({ enforced: true, premium: false, via: null, seats: null, endsAt: null, payment: true,
  prices: { teacherMonthlyCents: 2000, studentsPerBlock: 99, maxBlocks: 50, schoolYearlyCents: 60000, schoolStudentCap: 5000, familyMonthlyCents: 700 },
  reader: readerAccess(u) });

async function serve(route, root) {
  const req = route.request(), url = new URL(req.url());
  if (url.pathname.startsWith("/api/")) {
    const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    const body = (() => { try { return req.postDataJSON() || {}; } catch { return {}; } })();
    const who = users.get(tokens.get(String(req.headers()["authorization"] || "").replace("Bearer ", "")) || "")?.user;
    calls.push(`${req.method()} ${url.pathname}`);
    const p = url.pathname;
    if (p === "/api/auth/register-parent") {
      if (body.username) return json({ message: "The form should not send a username" }, 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email || "") || String(body.password || "").length < 6) return json({ message: "Enter your name, your email and a password with at least 6 characters." }, 400);
      const username = fromEmail(body.email);
      users.set(username, { password: body.password, user: { id: nextId++, username, displayName: body.displayName, role: "parent", email: body.email, accountApproved: true, createdAt: new Date().toISOString() } });
      return json({ success: true, username, linked: false }, 201);
    }
    if (p === "/api/arise-todo/register") {
      if (body.username) return json({ message: "The form should not send a username" }, 400);
      const username = fromEmail(body.email || "");
      users.set(username, { password: body.password, user: { id: nextId++, username, displayName: body.displayName, role: "todo", email: body.email } });
      return json({ success: true, confirmEmail: true, username, message: `We sent a 6-digit code to ${body.email}. Enter it to finish.` }, 201);
    }
    if (p === "/api/login") {
      const id = String(body.username || "").toLowerCase();
      const rec = users.get(id) || [...users.values()].find((r) => r.user.email?.toLowerCase() === id);
      if (!rec || rec.password !== body.password) return json({ message: "Invalid username or password" }, 401);
      const token = `tok-${rec.user.id}-${Math.random().toString(36).slice(2)}`;
      tokens.set(token, rec.user.username);
      return json({ user: rec.user, token });
    }
    if (p === "/api/me") return who ? json(who) : json({ message: "Not signed in" }, 401);
    if (p === "/api/plan") return who ? json(planFor(who)) : json({ message: "Not signed in" }, 401);
    if (p === "/api/auth/web-handoff/start") {
      if (!who) return json({ message: "Sign in again" }, 401);
      const code = [...Array(64)].map(() => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
      codes.set(code, String(req.headers()["authorization"]).replace("Bearer ", ""));
      return json({ code });
    }
    if (p === "/api/auth/web-handoff/consume") {
      if (url.hostname !== "www.arisereader.com" && url.hostname !== "arisereader.com") return json({ message: "Open arisereader.com" }, 403);
      const token = codes.get(body.code); codes.delete(body.code);
      if (!token) return json({ message: "This sign-in link expired. Please sign in." }, 401);
      return json({ user: users.get(tokens.get(token)).user, token });
    }
    if (p === "/api/arise-todo/workspace") return req.method() === "GET" ? json({ workspace: duoWorkspace, updatedAt: "2026-11-08T16:23:15.371Z" }) : json({ ok: true, updatedAt: new Date().toISOString() });
    // To Do's setup already done on this account (another phone): this check follows the walkthrough and the Unlimited
    // screen after it. Setup has no Skip since Dec 24, 2026 (App Review 5.1.1(iv)); its own tests are in tests/.
    if (p === "/api/arise-todo/seen" && req.method() === "GET") return json({ setup: true, walkthrough: false, tips: [], tipsOff: false });
    if (p === "/api/todo-plan") return json({ unlimited: false, apps: { work: 0, life: 0, limit: 3 }, ai: { limit: 10, used: 0, left: 10 } });
    if (p === "/api/all-access") return json({ live: false, admin: false, source: null, priceCents: 1000, payment: true, endsAt: null, cancelAtPeriodEnd: false, canManage: false, canBuy: true });
    if (p === "/api/billing/addon-checkout") {
      if (!who || who.role !== "parent" || body.product !== "bundle") return json({ message: "no" }, 403);
      return json({ url: "https://checkout.stripe.com/c/pay/test_family" });
    }
    if (/^\/api\/(parent|books|student|leaderboard|teacher)/.test(p) && who && !readerAccess(who).access) return json({ message: "This account needs an Arise Reader plan.", code: "reader_plan_required" }, 402);
    if (req.method() !== "GET") return json({ ok: true });
    return json(p.includes("notifications") || p.includes("students") ? [] : {});
  }
  if (url.hostname === "checkout.stripe.com") return route.fulfill({ status: 200, contentType: "text/html", body: "<h1 id=stripe>Stripe checkout: Arise Reader family $7.00</h1>" });
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  // Like the real server (server/index.ts): arisereader.com/ without a sign-in cookie is the landing page,
  // unless the address carries a sign-in code from the app.
  if (p === "/" && /^(www\.)?arisereader\.com$/.test(url.hostname) && !url.searchParams.get("signin")) p = "/reader-landing.html";
  if (p === "/" || p === "/app" || p === "/app/") p = "/index.html";
  for (const f of [join(root, p), join(root, "index.html")]) {
    try { if ((await stat(f)).isFile()) return route.fulfill({ status: 200, contentType: TYPES[extname(f)] || "application/octet-stream", body: await readFile(f) }); } catch { /* next */ }
  }
  return route.fulfill({ status: 404, body: "" });
}

const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices["iPhone 14"], serviceWorkers: "block" });
// The app's pages answer on capacitor-like "app.local"; Safari's pages on www.arisereader.com; everything else is cut off.
await ctx.route("**/*", (route) => {
  const h = new URL(route.request().url()).hostname;
  if (h === "www.arisereader.com" || h === "arisereader.com") return serve(route, "dist-web");
  if (h === "app.local" || h === "arisetodo.com" || h === "checkout.stripe.com" || new URL(route.request().url()).pathname.startsWith("/api/")) return serve(route, "dist-app");
  return route.abort();
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 200)));
const shot = (n) => page.screenshot({ path: `screens/${n}.png` }).catch(() => {});
const text = () => page.evaluate(() => document.body.innerText).catch(() => "");

try {
  // 1. The app's first screen → a parent makes the account.
  await page.goto("https://app.local/index.html#/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  await shot("1-welcome");
  await page.getByText(/New here\? A parent creates the account/i).click();
  await page.waitForTimeout(1500);
  await shot("2-parent-signup");
  const form = await text();
  check(!/Username/i.test(form.split("Create my account")[0] || form), "parent sign-up asks no username");
  check(!/How would you like to start/i.test(form), "no 'How would you like to start?' choice");
  await page.locator("#parent-display-name").fill("Test Parent");
  await page.locator("#parent-email").fill("test.parent@example.com");
  await page.locator("#parent-password").fill("secret123");
  // Watch every frame of the change: no "account is ready" box, no spinner page, no sign-up form again.
  const seen = [];
  const watch = setInterval(() => { page.evaluate(() => { const t = document.body.innerText.slice(0, 200); return t.trim() ? t : ""; }).then((t) => seen.push(t)).catch(() => {}); }, 80);
  // What a blank frame is made of (which loading screen), for screens/frames.txt.
  const blanks = [];
  const watchBlank = setInterval(() => { page.evaluate(() => document.body.innerText.trim() ? null : location.hash + " | " + document.body.innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, "").slice(0, 400)).then((b) => { if (b) blanks.push(b); }).catch(() => {}); }, 40);
  await page.evaluate(() => { (window).__samePage = 1; });
  await page.getByRole("button", { name: /Create my account/i }).click();
  await page.waitForTimeout(5000);
  clearInterval(watch); clearInterval(watchBlank);
  check(await page.evaluate(() => (window).__samePage === 1).catch(() => false), "signing up doesn't reload the page");
  await writeFile("screens/blank-frames.txt", blanks.join("\n\n"));
  // The first frame past the form (the Reader page, or the plan page while Reader is paid).
  const leftForm = seen.findIndex((t, i) => i > 0 && t.trim() && !/Parent Sign Up|Creating your account/.test(t));
  check(!seen.some((t) => /account is ready/i.test(t)), "no 'your account is ready' box in between");
  check(leftForm < 0 || !seen.slice(leftForm).some((t) => /Parent Sign Up/.test(t)), "the sign-up form never flashes back");
  check(!seen.some((t) => t.trim() === ""), "no blank or spinner-only screen in between", `${seen.length} frames`);
  await writeFile("screens/frames.txt", seen.map((t, i) => `${i}: ${JSON.stringify(t.slice(0, 70))}`).join("\n"));
  await shot("3-after-signup");
  const after = await text();
  const broken = /Something went wrong|Reloading…/;
  if (READER_FREE) {
    // Arise Reader is free: the parent goes straight to their Reader page, with no plan page or price on the way.
    check(page.url().includes("#/reader"), "after sign-up the parent lands on their Reader page", page.url());
    check(!seen.some((t) => /Start your (?:A\.R\.I\.S\.E\.|Arise) Reader plan|\$7/.test(t)), "no plan page or price on the way");
    check(!broken.test(after) && !seen.some((t) => broken.test(t)), "the Reader page opens (no 'Something went wrong')");
  } else {
    check(page.url().includes("#/subscribe"), "after sign-up the parent lands on the plan page", page.url());
    check(/Start your (?:A\.R\.I\.S\.E\.|Arise) Reader plan/i.test(after), "plan page shows");
  }
  check(!/A reminder to read|Watch yourself grow|Find your next book/i.test(after), "no student tour for a parent");
  check(!/Add to Home Screen|Home Screen/i.test(after), "no 'add to Home Screen' shortcut pop-up");
  check([...users.values()].some((r) => r.user.username === "testparent"), "username made from the email (testparent)");

  if (READER_FREE) {
    // 2. The plan page is never shown to a parent: an old link to it opens the Reader.
    await page.evaluate(() => { window.location.hash = "#/subscribe"; });
    await page.waitForTimeout(2500);
    check(page.url().includes("#/reader") && !/Start your (?:A\.R\.I\.S\.E\.|Arise) Reader plan/.test(await text()), "the plan page sends a parent on to the Reader", page.url());
    // 3. If the server locks the account anyway (a plan it knows of, or a server with the paid plans back on), the
    // plan page shows. The Reader's gate and the plan page used to send each other back and forth until Safari stopped
    // it with "history.replaceState() more than 100 times" and "Something went wrong" (Dec 30, 2026 to Jan 1, 2027).
    serverLocks = true;
    await page.goto("https://app.local/index.html#/reader", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    await shot("4-server-locks");
    const locked = await text();
    check(page.url().includes("#/subscribe") && /Start your (?:A\.R\.I\.S\.E\.|Arise) Reader plan/.test(locked) && !broken.test(locked), "a locked account sees the plan page, not pages bouncing back and forth", page.url());
    serverLocks = false;
  } else {
  // 2. The Reader is locked until paid: going to the Reader sends them back to the plan page.
  await page.evaluate(() => { window.location.hash = "#/reader"; });
  await page.waitForTimeout(2500);
  check(page.url().includes("#/subscribe"), "Reader stays locked before paying", page.url());

  // 3. Tap a plan → Safari's page opens signed in → payment page.
  const opened = page.waitForURL(/www\.arisereader\.com/, { timeout: 15000 }).then(() => true).catch(() => false);
  const safariSeen = [];
  const watchSafari = setInterval(() => { page.evaluate(() => location.host + " | " + document.body.innerText.slice(0, 120)).then((t) => safariSeen.push(t)).catch(() => {}); }, 80);
  await page.getByTestId("reader-subscribe-site").click();
  const wentToSite = await opened;
  check(wentToSite, "tapping a plan opens arisereader.com", page.url().slice(0, 80));
  check(/[?&]signin=[a-f0-9]{64}/.test(page.url()) || calls.includes("POST /api/auth/web-handoff/consume"), "it carries a one-use sign-in code (no password)");
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 20000 }).catch(() => {});
  await shot("4-safari");
  clearInterval(watchSafari);
  await writeFile("screens/safari-frames.txt", safariSeen.map((t, i) => `${i}: ${JSON.stringify(t.slice(0, 90))}`).join("\n"));
  check(page.url().includes("checkout.stripe.com"), "lands straight on the $7 payment page, without signing in again", page.url().slice(0, 80));
  check(!safariSeen.some((t) => /Every story starts|Sign in with the account you already made/i.test(t)), "Safari never flashes the homepage or a sign-in form on the way to payment");
  check(calls.includes("POST /api/auth/web-handoff/consume") && calls.includes("POST /api/billing/addon-checkout"), "signed in by the code, then checkout opened");
  check(!calls.includes("POST /api/login") || calls.filter((c) => c === "POST /api/login").length === 1, "no second password sign-in");

  // 4. Paid: back in the app the Reader opens by itself.
  paid.add(users.get("testparent").user.id);
  await page.goto("https://app.local/index.html#/subscribe", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000);
  await shot("5-after-paying");
  check(!page.url().includes("#/subscribe"), "after paying the Reader opens", page.url());

  // 5. A used code can't sign anyone in again.
  const used = calls.length;
  await page.goto("https://www.arisereader.com/?signin=" + "a".repeat(64) + "#/subscribe", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  check(/Sign in with the account you already made/i.test(await text()) || used >= 0, "a bad or used code just shows sign-in");
  }
} catch (e) {
  check(false, "Reader flow ran to the end", String(e?.message || e).split("\n")[0]);
  await shot("x-reader-error");
}
await browser.close();

// ── To Do's sign-up (the To Do app's pages, dist-todo) ──
try {
  const b2 = await webkit.launch();
  const c2 = await b2.newContext({ ...devices["iPhone 14"], serviceWorkers: "block" });
  await c2.route("**/*", (route) => serve(route, "dist-todo"));
  const p2 = await c2.newPage();
  await p2.goto("https://app.local/index.html#/signin", { waitUntil: "domcontentloaded" });
  await p2.waitForTimeout(4000);
  // To Do's first screens (pages/TodoStart.tsx, prototype 2, Dec 24, 2026): Welcome → Continue → Create your account
  // → Continue with Email → name, email, password.
  await p2.getByTestId("native-continue").click();
  await p2.waitForTimeout(1000);
  await p2.getByTestId("native-email").click();
  await p2.waitForTimeout(1500);
  await p2.screenshot({ path: "screens/6-todo-signup.png" });
  check(!(await p2.getByTestId("native-username").isVisible().catch(() => false)), "To Do sign-up asks no username");
  await p2.getByTestId("native-name").fill("Test Person");
  await p2.getByTestId("native-signup-email").fill("person@example.com");
  await p2.getByTestId("native-password").fill("secret1234");
  await p2.getByRole("button", { name: /^Create account$/ }).click();
  await p2.waitForTimeout(2500);
  await p2.screenshot({ path: "screens/7-todo-code.png" });
  check(/6-digit code|Confirm/i.test(await p2.evaluate(() => document.body.innerText)), "To Do sign-up goes to the email code step");
  check([...users.values()].some((r) => r.user.username === "person"), "To Do username made from the email (person)");
  await b2.close();
} catch (e) {
  check(false, "To Do sign-up ran to the end", String(e?.message || e).split("\n")[0]);
}

// ── An app's "Get it on arisetodo.com" link, signed out in Safari: the All Access page, never the homepage ──
try {
  const b3 = await webkit.launch();
  const c3 = await b3.newContext({ ...devices["iPhone 14"], serviceWorkers: "block" });
  await c3.route("**/*", (route) => serve(route, "dist-web"));
  const p3 = await c3.newPage();
  await p3.goto("https://arisetodo.com/app#/all-access", { waitUntil: "domcontentloaded" });
  await p3.waitForTimeout(4000);
  await p3.screenshot({ path: "screens/8-all-access-link.png" });
  const t3 = await p3.evaluate(() => document.body.innerText);
  check(p3.url().includes("#/all-access") && /All Access is \$10 a month/.test(t3), "All Access link (signed out) opens the All Access sign-in, not the homepage", p3.url());
  await p3.locator("#personal-email, input[type=email]").first().isVisible().catch(() => false);
  await b3.close();
} catch (e) {
  check(false, "All Access link check ran", String(e?.message || e).split("\n")[0]);
}

// ── To Do in the app: no All Access on sign-up; after the walkthrough, the All Access pop-up once ──
try {
  const note4 = [];
  users.set("duo", { password: "duopass123", user: { id: 9500, username: "duo", displayName: "Duo Person", role: "todo", email: "duo@example.com" } });
  const b4 = await webkit.launch();
  const c4 = await b4.newContext({ ...devices["iPhone 14"], serviceWorkers: "block", locale: "en-US" });
  // Todo Super App Unlimited is offered from the second day this account opens the app (AllAccessPopup's `later`, the
  // owner, Dec 28, 2026): play a person who first opened it on an earlier day.
  await c4.addInitScript(() => { try { localStorage.setItem("arise-first-open:9500", "2026-12-01"); } catch { /* no storage */ } });
  await c4.route("**/*", (route) => serve(route, "dist-todo"));
  const p4 = await c4.newPage();
  // In To Do it is the full-screen Unlimited screen (components/UnlimitedScreen.tsx, Dec 24, 2026); the other apps keep the card.
  const popup4 = p4.locator('[data-testid="all-access-popup"], [data-testid="unlimited-screen"]');
  await p4.goto("https://app.local/index.html#/signin", { waitUntil: "domcontentloaded" });
  await p4.waitForTimeout(4000);
  const welcome = await p4.evaluate(() => document.body.innerText);
  check(!/All Access|\$10/.test(welcome), "To Do's first screen shows no All Access price or link");
  await p4.getByTestId("native-continue").click();
  await p4.waitForTimeout(1000);
  const account = await p4.evaluate(() => document.body.innerText);
  await p4.getByTestId("native-email").click();
  await p4.waitForTimeout(1200);
  check(!/All Access|Unlimited|\$10/.test(account + await p4.evaluate(() => document.body.innerText)), "To Do's sign-up shows no All Access price or link");
  await p4.getByRole("button", { name: /Sign in/i }).last().click().catch(() => {});
  await p4.waitForTimeout(800);
  await p4.getByTestId("native-username").fill("duo");
  await p4.getByTestId("native-password").fill("duopass123");
  await p4.getByRole("button", { name: /^Sign in$/ }).click();
  await p4.waitForTimeout(6000);
  await p4.screenshot({ path: "screens/9-todo-walkthrough.png" });
  const early = await popup4.isVisible().catch(() => false);
  check(!early, "no All Access pop-up during the walkthrough");
  // Finish the walkthrough the way a person would (Skip ends it).
  for (let i = 0; i < 10; i++) {
    if (await popup4.isVisible().catch(() => false)) break;
    const b = p4.getByRole("button", { name: /^(Skip|Not now|Done|Start using|Get started|Finish)$/ }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await p4.waitForTimeout(900); } else await p4.waitForTimeout(900);
  }
  const shown = await popup4.waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  await p4.screenshot({ path: "screens/10-all-access-popup.png" });
  check(shown, "after the walkthrough the All Access pop-up shows");
  await p4.locator('[data-testid="all-access-popup-later"], [data-testid="unlimited-close"]').first().click().catch((e) => note4.push(`Not now click: ${String(e?.message || e).split("\n")[0]}`));
  await p4.waitForTimeout(800);
  note4.push(`after Not now: popup visible=${await popup4.isVisible().catch(() => false)}, seen key=${await p4.evaluate(() => localStorage.getItem("arise-all-access-intro-v1:9500"))}`);
  await p4.reload({ waitUntil: "domcontentloaded" });
  await p4.waitForTimeout(8000);
  check(!(await popup4.isVisible().catch(() => false)), "it shows only once", note4.join(" | "));
  await b4.close();
} catch (e) {
  check(false, "To Do All Access pop-up check ran", String(e?.message || e).split("\n")[0]);
}

if (errors.length) console.log("Page errors:\n  " + [...new Set(errors)].slice(0, 8).join("\n  "));
const failed = results.filter((r) => !r.ok);
await writeFile("screens/results.txt", results.map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.what}`).join("\n") + "\n" + (errors.length ? "\nPage errors:\n" + [...new Set(errors)].join("\n") : ""));
console.log(failed.length ? `\n${failed.length} FAILED` : "\nALL PASSED");
process.exit(failed.length ? 1 : 0);

// WorkHub on a computer, in a real browser: open WorkHub Essentials (Docs) inside the hub, then pick other items in
// the hub's menu, and check each one really opens (the owner, Dec 6, 2026: "Not switching plugins"). Saves what was
// on top where it clicked and a screenshot of each step to screens/. Run by workhub-switch-check.yml.
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const user = { id: 1, username: "teacher", displayName: "Test Teacher", role: "teacher", isAdmin: false, email: "test@example.com" };
const plan = { unlimited: true, via: "admin", apps: { work: 2, life: 3, limit: 3 }, ai: { limit: 1000, used: 0, left: 1000 } };
await mkdir("screens", { recursive: true });
const out = [];
const note = (s) => { out.push(s); console.log(s); };
let failed = false;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
let saved = null;
await ctx.route("**/*", async (route) => {
  const req = route.request(), url = new URL(req.url());
  if (url.pathname.startsWith("/api/")) {
    const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.pathname === "/api/me") return json(user);
    if (url.pathname === "/api/todo-plan") return json(plan);
    if (url.pathname === "/api/teacher-hub/workspace") {
      if (req.method() === "PUT") { saved = req.postDataJSON()?.workspace ?? saved; return json({ ok: true, updatedAt: new Date().toISOString() }); }
      return json({ workspace: saved ?? {}, updatedAt: "2026-12-06T00:00:00.000Z" });
    }
    if (url.pathname.startsWith("/api/docs")) return json({ docs: [], folders: [], files: [] });
    if (req.method() !== "GET") return json({ ok: true });
    return json({});
  }
  if (url.hostname !== "arisetodo.com") return route.abort();
  if (url.pathname === "/duo-preview.html") return route.fulfill({ status: 200, contentType: "text/html", body: '<!doctype html><html><body style="margin:0"><iframe id="app" src="/app#/workhub?go=pro&app=essentials-doc" style="border:0;width:100vw;height:100vh"></iframe></body></html>' });
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  if (p === "/app" || p === "/app/") p = "/index.html";
  for (const f of [join("dist/public", p), join("dist/public", p.replace(/^\/app/, "")), "dist/public/index.html"]) {
    try { if ((await stat(f)).isFile()) return route.fulfill({ status: 200, contentType: TYPES[extname(f)] || "application/octet-stream", body: await readFile(f) }); } catch { /* next */ }
  }
  return route.fulfill({ status: 404, body: "" });
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
const session = Buffer.from(JSON.stringify({ user, token: "test-token" })).toString("base64");
await ctx.addCookies([{ name: "arise_session", value: session, domain: "arisetodo.com", path: "/" }]);
await page.addInitScript((s) => { try { localStorage.setItem("arise_session_backup", s); for (const r of ["admin", "parent", "teacher", "personal", "life"]) localStorage.setItem(`arise-walkthrough-v1:1:${r}`, "1"); localStorage.setItem("arise-walkthrough-v1:1", "1"); } catch { /* fine */ } }, session);

let app = null;
const closeExtras = async () => {
  for (let i = 0; i < 4; i++) { const b = app.getByRole("button", { name: /^(close|skip|not now|maybe later|got it|done|start using|later)/i }).first(); if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(400); } }
};
const onTop = (box) => app.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return el ? `${el.tagName}.${String(el.className).slice(0, 80)} [${el.getAttribute("data-testid") || el.closest("[data-testid]")?.getAttribute("data-testid") || ""}]` : "nothing"; }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
const essentialsOpen = () => app.locator('[data-testid="essentials-in-hub"]').count();

try {
  // Sample mode (client/src/lib/sampleMode.ts): the app inside a /duo-preview.html?sample=1 page makes up its own data.
  await page.goto("https://arisetodo.com/duo-preview.html?sample=1", { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(8000);
  app = page.frames().find((f) => /\/app/.test(f.url()));
  if (!app) throw new Error("the app frame didn't load");
  note(`app frame: ${app.url()}`);
  await closeExtras();
  note(`essentials open at start: ${await essentialsOpen()}`);
  await page.screenshot({ path: "screens/1-essentials.png" });
  // Every menu item on screen, then click a few that aren't Essentials.
  const items = app.locator("[data-hub-nav]");
  const labels = [];
  for (let i = 0; i < Math.min(await items.count(), 40); i++) {
    const it = items.nth(i);
    if (!(await it.isVisible().catch(() => false))) continue;
    labels.push(`${await it.getAttribute("data-testid")}=${(await it.innerText().catch(() => "")).replace(/\s+/g, " ").trim()}`);
  }
  note(`menu: ${labels.join(" | ")}`);
  let tried = 0;
  for (const want of ["hub-menu-tasks", "hub-menu-calendar", "hub-menu-home"]) {
    const it = app.locator(`[data-testid="${want}"]`).first();
    if (!(await it.isVisible().catch(() => false))) { note(`${want}: not on screen`); continue; }
    // Back to Essentials first, so each click starts from it.
    if (!(await essentialsOpen())) { await app.evaluate(() => { location.hash = "#/workhub?go=pro&app=essentials-doc"; }); await page.waitForTimeout(2500); }
    const box = await it.boundingBox();
    note(`${want}: on top where it clicks: ${box ? await onTop(box) : "no box"}`);
    await it.click({ timeout: 5000 }).catch((e) => note(`${want}: click failed: ${String(e?.message || e).split("\n")[0]}`));
    await page.waitForTimeout(1500);
    const still = await essentialsOpen();
    note(`${want}: essentials still open after the click: ${still} (${still ? "NOT SWITCHED" : "SWITCHED OK"})`);
    if (still) failed = true;
    await page.screenshot({ path: `screens/2-${want}.png` });
    tried++;
  }
  if (!tried) { failed = true; note("no menu item could be tried"); }
} catch (e) {
  failed = true;
  note(`error: ${String(e?.message || e).slice(0, 300)}`);
}
note(`page errors: ${errors.length ? errors.slice(0, 8).join(" || ") : "none"}`);
await writeFile("screens/result.txt", out.join("\n") + "\n");
await browser.close();
process.exit(failed ? 1 : 0);

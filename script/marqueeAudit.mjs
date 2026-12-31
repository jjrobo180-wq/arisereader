// The Marquee look, screen by screen, night and day (the owner, Dec 30, 2026: "do a full audit of the theme"): the sample
// LifeHub with Marquee saved in its layout, then Home, the bell's pop-up, Tasks, the Calendar, the plugin drawer as Shelves
// and as Grid, You, Quick add and the Plugin Store. Output: setup-looks/audit-<mode>-<screen>.jpg and results.txt.
// Run by .github/workflows/setup-look-shots.yml with script "marqueeAudit".
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff" };
await new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join("dist/public", path), join("dist/public", path, "index.html"), join("dist/public", "index.html")]) {
    try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch { /* next */ }
  }
  res.writeHead(404); res.end();
}).listen(4191, ok));
const A = "http://localhost:4191";
const out = "setup-looks";
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const results = [];
const note = (l) => { results.push(l); console.log(l); };

for (const night of [true, false]) {
  const mode = night ? "night" : "day";
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  const errors = []; page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 200)));
  const frame = () => page.frames().find((x) => x !== page.mainFrame());
  const f = page.frameLocator("#f");
  const open = () => page.evaluate(() => { document.body.innerHTML = `<iframe id="f" src="/#/lifehub?pane=home" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; });
  const ready = () => f.locator("[data-phone-look]").first().waitFor({ state: "attached", timeout: 40000 });
  const shot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/audit-${mode}-${name}.jpg`, type: "jpeg", quality: 80 }); note(`ok   ${mode} ${name}`); };
  const tap = (sel) => f.locator(sel).first().click({ timeout: 8000 });
  const step = async (name, run) => { try { await run(); } catch (e) { note(`FAIL ${mode} ${name}: ${String(e?.message || e).split("\n")[0]}`); await page.screenshot({ path: `${out}/audit-${mode}-${name}-fail.jpg`, type: "jpeg", quality: 60 }).catch(() => {}); } };
  try {
    await page.goto(`${A}/duo-preview.html?sample=1`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await open(); await ready().catch(() => {});
    await frame().evaluate(async (night) => {
      const r = await fetch("/api/arise-todo/workspace"); const b = await r.json();
      const workspace = b.workspace || {}; workspace.family = workspace.family || {};
      const at = new Date().toISOString();
      workspace.family.layout = { ...(workspace.family.layout || {}), menuLook: "marquee", theme: "classic", night, lookAt: at };
      sessionStorage.setItem("arise-sample:workspace:todo", JSON.stringify({ workspace, updatedAt: at }));
    }, night);
    await page.evaluate(() => { document.body.innerHTML = ""; }); await page.waitForTimeout(300);
    await open(); await ready().catch(() => {}); await page.waitForTimeout(12000);
    const brief = f.getByRole("button", { name: "Close the brief" });
    if (await brief.count()) { await brief.first().click(); await page.waitForTimeout(800); }
    await frame().evaluate(() => { for (const el of document.querySelectorAll("div,section,a,aside")) { const r = el.getBoundingClientRect(); if (/Free for iPhone/.test(el.textContent || "") && r.height > 0 && r.height < 140 && r.width > 250) { el.remove(); break; } } }).catch(() => {});
    const look = await frame().evaluate(() => document.querySelector("[data-phone-look]")?.getAttribute("data-phone-look") || "none").catch(() => "?");
    note(`look ${mode}: ${look}`);
    await step("home", () => shot("home"));
    await step("home-scrolled", async () => { await frame().evaluate(() => window.scrollTo(0, 900)); await shot("home-scrolled"); await frame().evaluate(() => window.scrollTo(0, 0)); });
    await step("bell", async () => { await tap('[data-testid="marquee-home"] [data-testid="notification-bell"], [data-testid="notification-bell"]'); await shot("bell"); await page.keyboard.press("Escape"); await page.waitForTimeout(400); });
    await step("tasks", async () => { await tap('[data-testid="life-tab-tasks"]'); await page.waitForTimeout(1500); await shot("tasks"); await frame().evaluate(() => window.scrollTo(0, 700)); await shot("tasks-scrolled"); await frame().evaluate(() => window.scrollTo(0, 0)); });
    await step("calendar", async () => { await frame().evaluate(() => { location.hash = "#/lifehub?go=calendar"; }); await page.waitForTimeout(2500); await shot("calendar");
      const week = f.locator('[data-testid="calendar-view-week"]'); if (await week.count()) { await week.first().click(); await shot("calendar-week"); await f.locator('[data-testid="calendar-view-month"]').first().click(); await shot("calendar-month"); await f.locator('[data-testid="calendar-view-agenda"]').first().click(); } });
    if (process.env.MQ_DRAWER) await step("drawer", async () => { await tap('[data-testid="life-tab-home"]'); await page.waitForTimeout(800); await tap('[data-testid="life-tab-apps"]'); await page.waitForTimeout(1200);
      const shelves = f.locator('[data-testid="marquee-drawer-shelves"]'); if (await shelves.count() === 0 && await f.locator('[data-testid="marquee-drawer-switch"]').count()) await tap('[data-testid="marquee-drawer-shelves"]');
      await shot("drawer-shelves"); await tap('button[data-testid="marquee-drawer-grid"]'); await shot("drawer-grid"); await f.locator('[data-testid^="marquee-chip-g:"]').first().click().catch(() => {}); await shot("drawer-grid-group");
      await tap('button[data-testid="marquee-drawer-shelves"]'); await tap('[data-testid="phone-look-close"]'); });
    await step("search", async () => { await tap('[data-testid="life-tab-home"]'); await page.waitForTimeout(1200); await tap('[data-testid="marquee-search"]'); await page.waitForTimeout(900); await shot("search"); await f.locator('[data-testid="hub-search"] input').first().fill("call"); await shot("search-typed"); await page.keyboard.press("Escape"); await page.waitForTimeout(400); });
    await step("bar", async () => { const n = await f.locator('[data-testid="life-tab-apps"]').count(); note(`bar ${mode}: plugins tab ${n ? "SHOWN" : "gone"}`); });
    await step("you", async () => { await tap('[data-testid="life-tab-you"]'); await shot("you"); await tap('[data-testid="life-tab-you"]').catch(() => page.keyboard.press("Escape")); });
    await step("quickadd", async () => { await tap('[data-testid="life-tab-add"]'); await shot("quickadd"); await tap('[data-testid="life-tab-add"]').catch(() => page.keyboard.press("Escape")); });
    await step("store", async () => { await tap('[data-testid="life-tab-home"]'); await page.waitForTimeout(800); await tap('[data-testid="marquee-store"]'); await page.waitForTimeout(2500); await shot("store"); });
    if (errors.length) note(`errors ${mode}: ${errors.slice(0, 4).join(" | ")}`);
  } catch (e) { note(`FAIL ${mode}: ${String(e?.message || e).split("\n")[0]}`); }
  await ctx.close().catch(() => {});
}
await writeFile(`${out}/results.txt`, results.join("\n") + "\n");
await browser.close();
process.exit(0);

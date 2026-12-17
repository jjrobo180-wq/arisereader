// Temporary (home-shot branch only): screenshots of LifeHub Home in the lilac look, menu shown and hidden.
import { createServer } from "node:http";
import { readFile, stat, mkdir } from "node:fs/promises";
import { join, normalize, extname } from "node:path";
import { chromium } from "playwright";
import { sampleApi, SAMPLE_USER } from "../pluginShots/sampleApi.mjs";
const ROOT = "dist/public", OUT = "script/tmpshot/out";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const PORT = 4900;
await new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join(ROOT, path), join(ROOT, "index.html")]) { try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch {} }
  res.writeHead(404); res.end();
}).listen(PORT, ok));
const data = JSON.parse(await readFile("script/pluginShots/sampleData.json", "utf8"));
const fam = data.todo.family ?? data.todo; fam.layout = { ...(fam.layout || {}), menuLook: "lilac", deskSide: "left" };
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const [name, w, h, hidden] of [["hidden-1440", 1440, 900, true], ["shown-1440", 1440, 900, false], ["hidden-1280", 1280, 760, true]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, timezoneId: "America/Denver" });
  await ctx.addCookies([{ name: "arise_session", value: Buffer.from(JSON.stringify({ token: "x", user: SAMPLE_USER })).toString("base64"), url: `http://localhost:${PORT}` }]);
  const state = { workspaces: { todo: structuredClone(data.todo), work: structuredClone(data.work) } };
  await ctx.route(/\/api\//, (r) => sampleApi(r, null, data, state));
  await ctx.addInitScript(({ local, hidden }) => { for (const [k, v] of Object.entries(local || {})) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); localStorage.setItem("arise-choice:hub-menu", hidden ? "hidden" : "shown"); }, { local: data.local, hidden });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/#/lifehub`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  for (const b of ["Close", "Not now", "Skip", "Got it"]) { const x = page.getByRole("button", { name: b, exact: true }).first(); if (await x.count() && await x.isVisible().catch(() => false)) await x.click().catch(() => {}); }
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  const info = await page.evaluate(() => ({ hidden: document.documentElement.hasAttribute("data-hub-menu-hidden"), look: document.querySelector("[data-quiet-look]")?.getAttribute("data-quiet-look"), scrollY: window.scrollY,
    banner: document.querySelector('[data-testid="get-todo-app"]')?.getBoundingClientRect().toJSON(), head: document.querySelector('[data-testid="quiet-page-head"]')?.getBoundingClientRect().toJSON(),
    title: document.querySelector('.quiet-title, [data-testid="quiet-page-head"] h1')?.getBoundingClientRect().toJSON(), main: document.querySelector("main.quiet-main")?.getBoundingClientRect().toJSON() }));
  console.log(name, JSON.stringify(info));
  await ctx.close();
}
await browser.close(); process.exit(0);

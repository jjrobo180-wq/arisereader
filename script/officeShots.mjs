// Screenshots of Sheets, Docs and Slides with a file open, on an iPhone and a laptop (office-shots workflow).
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
await new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join("dist/public", path), join("dist/public", path, "index.html")]) {
    try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch { /* next */ }
  }
  res.writeHead(404); res.end();
}).listen(4180, ok));
await mkdir("screens", { recursive: true });
const browser = await chromium.launch();
const results = [];
const note = (line) => { results.push(line); console.log(line); };
/** Stops one screenshot after `ms`, so a page that hangs is reported by name instead of stalling the run. */
const limit = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`${what}: no answer after ${ms / 1000}s`)), ms))]);
const sizes = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.SHOT_SCALE) || 2, isMobile: true, hasTouch: true }, laptop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 } };
for (const [size, opts] of Object.entries(sizes)) for (const kind of ["doc", "sheet", "slides", "design"]) for (const open of ["1", "0"]) {
  if (open === "0" && size === "laptop") continue;
  const name = `${size}-${kind}${open === "1" ? "-open" : "-home"}`;
  const ctx = await browser.newContext(opts); const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  page.on("pageerror", (e) => errors.push(String(e?.message || e)));
  try {
    await limit(page.goto(`http://localhost:4180/office-preview/?kind=${kind}&open=${open}`, { waitUntil: "domcontentloaded" }), 30000, "open"); await page.waitForTimeout(3500);
    const box = open === "1" ? await page.getByTestId("office-fullscreen").boundingBox() : null;
    const ed = open === "1" ? await page.locator('[data-testid$="-editor"]').first().boundingBox() : null;
    await limit(page.screenshot({ path: `screens/${name}.png`, timeout: 20000 }), 30000, "screenshot");
    note(`ok   ${name}${box ? `  frame ${Math.round(box.width)}x${Math.round(box.height)} editor ${ed ? `${Math.round(ed.width)}x${Math.round(ed.height)}` : "MISSING"}` : ""}${errors.length ? `  errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
  } catch (e) { note(`FAIL ${name}: ${e?.message || e}`); }
  await limit(ctx.close(), 10000, "close").catch(() => {});
}
// Arise Design's home in Arise Notes, light and dark, top and scrolled to the templates.
for (const [name, size, look, scroll] of [["phone-design-home-light", "phone", "light", 0], ["phone-design-home-dark", "phone", "dark", 0], ["phone-design-home-dark-templates", "phone", "dark", 900], ["laptop-design-home-light", "laptop", "light", 0]]) {
  const ctx = await browser.newContext(sizes[size]); const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e)));
  try {
    await limit(page.goto(`http://localhost:4180/office-preview/?kind=design&open=0&look=${look}`, { waitUntil: "domcontentloaded" }), 30000, "open"); await page.waitForTimeout(3500);
    if (scroll) { await page.evaluate((y) => window.scrollTo(0, y), scroll); await page.waitForTimeout(800); }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    await limit(page.screenshot({ path: `screens/${name}.png`, timeout: 20000 }), 30000, "screenshot");
    note(`ok   ${name}${wide ? "  SIDEWAYS SCROLL" : ""}${errors.length ? `  errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
  } catch (e) { note(`FAIL ${name}: ${e?.message || e}`); }
  await limit(ctx.close(), 10000, "close").catch(() => {});
}
// Arise Design: the panels and a selected text box, on a phone and a laptop.
for (const [name, opts, steps] of [
  ["phone-design-templates", sizes.phone, ["tab:templates"]], ["phone-design-elements", sizes.phone, ["tab:elements"]], ["phone-design-text-selected", sizes.phone, ["text"]],
  ["phone-design-magic", sizes.phone, ["tab:magic", "magic"]], ["laptop-design-text-selected", sizes.laptop, ["text"]], ["laptop-design-download", sizes.laptop, ["download"]],
]) {
  const ctx = await browser.newContext(opts); const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e)));
  try {
    await limit(page.goto("http://localhost:4180/office-preview/?kind=design&open=1", { waitUntil: "domcontentloaded" }), 30000, "open"); await page.waitForTimeout(3500);
    for (const st of steps) {
      if (st.startsWith("tab:")) { const id = st.slice(4); const tab = page.getByTestId(`design-tab-${id}`); if (await tab.isVisible().catch(() => false)) await tab.click(); else await page.getByTestId(`design-rail-${id}`).click(); }
      if (st === "text") { const box = await page.locator('[data-testid="design-page"] [data-el]').filter({ has: page.locator("[data-design-text]") }).first().boundingBox(); if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
      if (st === "magic") { await page.getByTestId("design-magic-prompt").fill("Bake sale this Friday at 3 in the school gym"); await page.getByTestId("design-magic-go").click(); }
      if (st === "download") await page.getByTestId("design-download").click();
      await page.waitForTimeout(1200);
    }
    const ctxBar = await page.getByTestId("design-context").isVisible().catch(() => false);
    await limit(page.screenshot({ path: `screens/${name}.png`, timeout: 20000 }), 30000, "screenshot");
    note(`ok   ${name}${ctxBar ? "  (selection toolbar showing)" : ""}${errors.length ? `  errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
  } catch (e) { note(`FAIL ${name}: ${e?.message || e}`); }
  await limit(ctx.close(), 10000, "close").catch(() => {});
}
// Todo Super App's "Link someone": top, and scrolled to the very bottom (the Send bar must cover the list's end).
for (const [name, after] of [["phone-sharing", "sharing"], ["phone-sharing-person", "person"]]) {
  const ctx = await browser.newContext(sizes.phone); const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e)));
  try {
    await limit(page.goto("http://localhost:4180/office-preview/?screen=sharing", { waitUntil: "domcontentloaded" }), 30000, "open"); await page.waitForTimeout(2500);
    const people = await page.getByTestId("sharing-person").allInnerTexts().catch(() => []);
    if (after === "person") { await page.getByTestId("sharing-person").filter({ hasText: "Vanessa" }).click(); await page.waitForTimeout(600); }
    await limit(page.screenshot({ path: `screens/${name}.png`, timeout: 20000 }), 30000, "screenshot");
    note(`ok   ${name}  people: ${people.map((t) => t.replace(/\n/g, " / ")).join(" | ")}${errors.length ? `  errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
  } catch (e) { note(`FAIL ${name}: ${e?.message || e}`); }
  await limit(ctx.close(), 10000, "close").catch(() => {});
}
for (const [name, after] of [["phone-link-top", null], ["phone-link-bottom", "bottom"], ["phone-link-all-apps", "all"]]) {
  const ctx = await browser.newContext(sizes.phone); const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e)));
  try {
    await limit(page.goto("http://localhost:4180/office-preview/?screen=link", { waitUntil: "domcontentloaded" }), 30000, "open"); await page.waitForTimeout(2500);
    if (after === "all") { await page.getByTestId("grant-show-all").click(); await page.waitForTimeout(400); }
    if (after) { await page.locator('[role="dialog"]').evaluate((d) => { d.scrollTop = d.scrollHeight; }); await page.waitForTimeout(500); }
    const bar = await page.getByTestId("link-invite-send").boundingBox();
    const dlg = await page.locator('[role="dialog"]').boundingBox();
    const gap = bar && dlg ? Math.round(dlg.y + dlg.height - (bar.y + bar.height)) : -1;
    const first = await page.locator('[data-testid^="grant-"]').first().innerText().catch(() => "");
    await limit(page.screenshot({ path: `screens/${name}.png`, timeout: 20000 }), 30000, "screenshot");
    note(`ok   ${name}  space under the Send button ${gap}px  first app: ${first.split("\n")[0]}${errors.length ? `  errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
  } catch (e) { note(`FAIL ${name}: ${e?.message || e}`); }
  await limit(ctx.close(), 10000, "close").catch(() => {});
}
await limit(browser.close(), 10000, "browser close").catch(() => {});
await writeFile("screens/results.txt", results.join("\n") + "\n");
console.log(results.join("\n"));
process.exit(0);

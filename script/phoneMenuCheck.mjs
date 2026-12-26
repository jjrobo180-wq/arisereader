// A phone, in a real browser: open the Plugins menu, tap a group, tap a plugin in it, and check the plugin opens
// (the owner, Dec 8, 2026: "I can't select a plugin"). Runs the app in sample mode (client/src/lib/sampleMode.ts),
// the app's own made-up data, inside a /duo-preview.html?sample=1 page. Saves notes and screenshots to screens/.
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium, webkit, devices } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
await mkdir("screens", { recursive: true });
const out = [];
const note = (s) => { out.push(s); console.log(s); };
let failed = false;

// WebKit is the engine inside the iPhone app; Chromium for comparison.
for (const [engine, kind] of [["webkit", webkit], ["chromium", chromium]]) {
const browser = await kind.launch();
for (const hubName of ["lifehub", "workhub"]) {
  const hub = hubName, tag = `${engine}-${hubName}`;
  const ctx = await browser.newContext({ ...devices["iPhone 14"], serviceWorkers: "block" });
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "arisetodo.com") return route.abort();
    if (url.pathname === "/duo-preview.html") return route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><iframe id="app" src="/app#/${hub}" style="border:0;width:100vw;height:100vh"></iframe></body></html>` });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    if (p === "/app" || p === "/app/") p = "/index.html";
    for (const f of [join("dist/public", p), join("dist/public", p.replace(/^\/app/, "")), "dist/public/index.html"]) {
      try { if ((await stat(f)).isFile()) return route.fulfill({ status: 200, contentType: TYPES[extname(f)] || "application/octet-stream", body: await readFile(f) }); } catch { /* next */ }
    }
    return route.fulfill({ status: 404, body: "" });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 200)));
  const shot = (n) => page.screenshot({ path: `screens/${tag}-${n}.png` });
  try {
    await page.goto("https://arisetodo.com/duo-preview.html?sample=1", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(8000);
    const app = page.frames().find((f) => /\/app/.test(f.url()));
    if (!app) throw new Error("the app frame didn't load");
    for (let i = 0; i < 4; i++) { const b = app.getByRole("button", { name: /^(close|skip|not now|maybe later|got it|done|start using|later)/i }).first(); if (await b.isVisible().catch(() => false)) { await b.tap().catch(() => {}); await page.waitForTimeout(400); } }
    const plugins = app.locator('[data-testid$="-tab-apps"]').first();
    if (!(await plugins.isVisible().catch(() => false))) throw new Error("no Plugins button in the bottom bar");
    await plugins.tap();
    await page.waitForTimeout(1200);
    await shot("1-menu");
    const groups = app.locator('[data-testid^="phone-look-group-"], [data-testid^="quiet-group-"]');
    const visible = [];
    for (let i = 0; i < await groups.count(); i++) if (await groups.nth(i).isVisible().catch(() => false)) visible.push(i);
    note(`${tag}: groups on screen: ${visible.length} (${(await Promise.all(visible.map((i) => groups.nth(i).getAttribute("data-testid")))).join(", ")})`);
    if (!visible.length) throw new Error("no groups in the Plugins menu");
    const g = groups.nth(visible[0]);
    const gname = await g.getAttribute("data-testid");
    const box = await g.boundingBox();
    note(`${tag}: on top where the group is tapped: ${box ? await app.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return el ? `${el.tagName}.${String(el.className).slice(0, 60)} [${el.closest("[data-testid]")?.getAttribute("data-testid") || ""}]` : "nothing"; }, { x: box.x + box.width / 2, y: box.y + box.height / 2 }) : "no box"}`);
    const before = await g.getAttribute("aria-expanded");
    await g.tap();
    await page.waitForTimeout(800);
    const after = await app.locator(`[data-testid="${gname}"]`).first().getAttribute("aria-expanded").catch(() => "gone");
    note(`${tag}: ${gname} expanded before ${before}, after the tap ${after}`);
    await shot("2-group");
    if (after !== "true") { failed = true; note(`${tag}: THE GROUP DID NOT OPEN`); }
    // A plugin row under the group (the first item row after the group's head).
    const row = app.locator(`[data-testid="${gname}"] ~ * [data-testid^="phone-look-item-"], [data-testid="${gname}"] ~ [data-testid^="phone-look-item-"], [data-testid="${gname}"] ~ * button[data-hub-nav], [data-testid="${gname}"] ~ * [data-testid^="life-"]`).first();
    const rowName = (await row.getAttribute("data-testid").catch(() => null)) || "(none)";
    const rowText = (await row.innerText().catch(() => "")).trim();
    note(`${tag}: first plugin under it: ${rowName} "${rowText}"`);
    if (rowName !== "(none)") {
      const menuBefore = await app.locator('[data-quiet-menu="phone"]').count();
      await row.tap().catch((e) => note(`${tag}: tap failed: ${String(e?.message || e).split("\n")[0]}`));
      await page.waitForTimeout(1500);
      const menuAfter = await app.locator('[data-quiet-menu="phone"]').count();
      note(`${tag}: menu open before ${menuBefore}, after tapping the plugin ${menuAfter}; page now: ${(await app.evaluate(() => (document.querySelector("main h1, main h2, [data-testid$='-title']")?.textContent || "").trim().slice(0, 60)).catch(() => ""))}`);
      await shot("3-plugin");
      if (menuAfter) { failed = true; note(`${tag}: THE PLUGIN DID NOT OPEN (menu still up)`); }
    } else { failed = true; note(`${tag}: no plugin row found under the group`); }
  } catch (e) {
    failed = true;
    note(`${tag}: error: ${String(e?.message || e).slice(0, 300)}`);
    await shot("error").catch(() => {});
  }
  note(`${tag}: page errors: ${errors.length ? errors.slice(0, 4).join(" || ") : "none"}`);
  await ctx.close();
}
await browser.close();
}
await writeFile("screens/phone-result.txt", out.join("\n") + "\n");
process.exit(failed ? 1 : 0);

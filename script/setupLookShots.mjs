// Real screenshots of every look people can pick, for the "Pick your look" step of setup (DuoSetup.tsx).
// Each one is the sample LifeHub (lib/sampleMode.ts, the same one the homepage shows) with that look saved in its
// layout, exactly as Customize › Look would save it. Menu styles are shown with their phone menu open, since that is
// what differs between them on a phone; Original, Desktop and Tile are shown on Home.
// Output: setup-looks/<id>.jpg (390x844 at 2x) and results.txt. Run by .github/workflows/setup-look-shots.yml.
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

// The looks Customize offers (shared/hubLayout.ts MENU_LOOKS and SHOWN_THEMES).
const LOOKS = [
  { id: "quiet", layout: { menuLook: "quiet", theme: "classic" }, menu: true },
  { id: "lilac", layout: { menuLook: "lilac", theme: "classic" }, menu: true },
  { id: "rail", layout: { menuLook: "rail", theme: "classic" }, menu: true },
  { id: "side", layout: { menuLook: "side", theme: "classic", sideMark: "circle" }, menu: true },
  { id: "spotlight", layout: { menuLook: "spotlight", theme: "classic" }, menu: true },
  // Spotlight's Home with the menu closed too, to check its hello card (not used by setup).
  { id: "spotlight-home", layout: { menuLook: "spotlight", theme: "classic" } },
  { id: "spotlight-night", layout: { menuLook: "spotlight", theme: "classic", night: true } },
  { id: "spotlight-night-menu", layout: { menuLook: "spotlight", theme: "classic", night: true }, menu: true },
  // White (Dec 29, 2026): its Home, with the tab bar that is always there, is what sets it apart.
  { id: "simple", layout: { menuLook: "simple", theme: "classic" } },
  // Launcher (Dec 29, 2026): its Home Screen of plugins is what sets it apart.
  { id: "launcher", layout: { menuLook: "launcher", theme: "classic" } },
  // Marquee (Dec 29, 2026): its poster Home, at night as the prototype was; its day mode too, to check (not used by setup).
  { id: "marquee", layout: { menuLook: "marquee", theme: "classic", night: true } },
  { id: "marquee-day", layout: { menuLook: "marquee", theme: "classic" } },
  { id: "marquee-menu", layout: { menuLook: "marquee", theme: "classic", night: true }, menu: true },
  { id: "classic", layout: { menuLook: "classic", theme: "classic" } },
  { id: "desktop", layout: { menuLook: "classic", theme: "desktop" } },
  { id: "tile", layout: { menuLook: "classic", theme: "tile" } },
];

const browser = await chromium.launch();
const results = [];
const note = (l) => { results.push(l); console.log(l); };

for (const look of LOOKS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  const errors = []; page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 160)));
  try {
    await page.goto(`${A}/duo-preview.html?sample=1`, { waitUntil: "domcontentloaded", timeout: 45000 });
    const open = () => page.evaluate(() => { document.body.innerHTML = `<iframe id="f" src="/#/lifehub?pane=home" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; });
    const frame = () => page.frames().find((x) => x !== page.mainFrame());
    const ready = () => page.frameLocator("#f").locator("[data-phone-look], [data-testid=life-tab-apps], [data-testid=quiet-page-head]").first().waitFor({ state: "attached", timeout: 40000 });
    await open();
    await ready().catch(() => {});
    await page.screenshot({ path: `${out}/${look.id}-before.jpg`, type: "jpeg", quality: 60 });
    // Save the look into the sample's own workspace, the way Customize does, then open a fresh copy of it.
    await frame().evaluate(async (layoutPart) => {
      const r = await fetch("/api/arise-todo/workspace"); const b = await r.json();
      const workspace = b.workspace || {}; workspace.family = workspace.family || {};
      const at = new Date().toISOString();
      workspace.family.layout = { ...(workspace.family.layout || {}), ...layoutPart, lookAt: at };
      sessionStorage.setItem("arise-sample:workspace:todo", JSON.stringify({ workspace, updatedAt: at }));
    }, look.layout);
    await page.evaluate(() => { document.body.innerHTML = ""; });
    await page.waitForTimeout(300);
    await open();
    // The hub takes a while to draw after it opens again: wait until it has, then a little more for it to settle.
    await ready().catch(() => {});
    await page.waitForTimeout(12000);
    const f = page.frameLocator("#f");
    const brief = f.getByRole("button", { name: "Close the brief" });
    if (await brief.count()) { await brief.first().click(); await page.waitForTimeout(800); }
    // The sample's name reads "Jordan", and the web-only "Get the iPhone app" card is left out (the app never shows it).
    const tidy = () => frame().evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (/\bSample\b/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\bSample\b/g, "Jordan");
      // The web-only "Todo Super App · Free for iPhone · Get" banner: its outermost small box goes.
      let banner = null;
      for (const el of document.querySelectorAll("div,section,a,aside")) { const r = el.getBoundingClientRect(); if (/Free for iPhone/.test(el.textContent || "") && r.height > 0 && r.height < 140 && r.width > 250) banner = banner && banner.contains(el) ? banner : el; }
      banner?.remove();
    }).catch(() => {});
    await tidy();
    if (look.menu) {
      const plugins = f.getByRole("button", { name: /^Plugins$/ }).or(f.getByTestId("life-tab-apps")).first();
      await plugins.click({ timeout: 15000 }); await page.waitForTimeout(1800);
      await tidy(); await page.waitForTimeout(300);
    }
    const phoneLook = await frame().evaluate(() => document.querySelector("[data-phone-look]")?.getAttribute("data-phone-look") || "").catch(() => "");
    await page.screenshot({ path: `${out}/${look.id}.jpg`, type: "jpeg", quality: 82 });
    note(`ok   ${look.id}  (phone look: ${phoneLook || "none"})${errors.length ? `  errors: ${errors.slice(0, 2).join(" | ")}` : ""}`);
  } catch (e) {
    note(`FAIL ${look.id}: ${String(e?.message || e).split("\n")[0]}`);
    try { await page.screenshot({ path: `${out}/${look.id}-fail.jpg`, type: "jpeg", quality: 70 }); } catch { /* none */ }
  }
  await ctx.close().catch(() => {});
}
await writeFile(`${out}/results.txt`, results.join("\n") + "\n");
await browser.close();
process.exit(0);

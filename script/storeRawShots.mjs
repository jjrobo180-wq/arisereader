// Plain captures of Todo Super App for the App Store screenshots (.github/workflows/store-raw-shots.yml): the built
// site's sample profile (lib/sampleMode.ts) at the 6.9" iPhone's own size (440x956 points at 3x = 1320x2868), one
// picture per screen, for the designed listing pictures to be made from. Output: shots/NN-name.png and shots/log.txt.
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/json" };
const serve = (root, port) => new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join(root, path), join(root, path, "index.html"), join(root, "index.html")]) {
    try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch { /* next */ }
  }
  res.writeHead(404); res.end("not found");
}).listen(port, ok));

await serve("dist/public", 4173);
const A = "http://localhost:4173";
const wait = (p, ms) => p.waitForTimeout(ms);
await mkdir("shots", { recursive: true });
const browser = await chromium.launch();
const log = [];

const open = async (page, hash, { dark = false } = {}) => {
  await page.goto(`${A}/duo-preview.html?sample=1`, { waitUntil: "domcontentloaded", timeout: 45000 });
  if (dark) await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate((src) => { document.body.innerHTML = `<iframe id="f" src="${src}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; }, `/#${hash}`);
  await wait(page, 8000);
  const f = page.frameLocator("#f");
  for (const name of ["Close the brief", "Not now", "Close", "Got it", "Skip"]) {
    const b = f.getByRole("button", { name, exact: true });
    if (await b.count().catch(() => 0)) { await b.first().click({ timeout: 2000 }).catch(() => {}); await wait(page, 600); }
  }
};
const click = async (p, testId) => { await p.frameLocator("#f").getByTestId(testId).first().click({ timeout: 8000 }); await wait(p, 1500); };
const text = async (p, t) => { await p.frameLocator("#f").getByText(t, { exact: false }).first().click({ timeout: 8000 }); await wait(p, 1500); };

const SHOTS = [
  ["home", (p) => open(p, "/lifehub?pane=home")],
  ["tasks", (p) => open(p, "/lifehub?pane=tasks")],
  ["calendar", (p) => open(p, "/lifehub?go=calendar")],
  ["store", (p) => open(p, "/lifehub?go=store")],
  ["store-fitness", async (p) => { await open(p, "/lifehub?go=store&plugin=life-fitness"); }],
  ["apps", async (p) => { await open(p, "/lifehub?pane=tasks"); await click(p, "life-tab-apps"); }],
  ["menu", async (p) => { await open(p, "/lifehub?pane=home"); await p.frameLocator("#f").getByRole("button", { name: /menu/i }).first().click({ timeout: 8000 }); await wait(p, 1500); }],
  ["fit", (p) => open(p, "/lifehub?go=fit")],
  ["arcade", (p) => open(p, "/pro?app=arcade")],
  ["road-mix", (p) => open(p, "/pro?app=game-road-mix")],
  ["roadside", (p) => open(p, "/pro?app=game-road-roadside")],
  ["mail", (p) => open(p, "/pro?app=mail")],
  ["docs", (p) => open(p, "/pro?app=essentials-doc")],
  ["sheets", (p) => open(p, "/pro?app=essentials-sheet")],
  ["slides", (p) => open(p, "/pro?app=essentials-slides")],
  ["local", (p) => open(p, "/pro?app=local")],
  ["workhub", (p) => open(p, "/hub")],
  ["family", (p) => open(p, "/familyhub?pane=home")],
  ["split", (p) => open(p, "/duo")],
  ["home-dark", (p) => open(p, "/lifehub?pane=home", { dark: true })],
  ["search", (p) => open(p, "/lifehub?go=search")],
  ["you", (p) => open(p, "/lifehub?go=you")],
];
let n = 0;
for (const [name, go] of SHOTS) {
  n++;
  const ctx = await browser.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  let note = "ok";
  try { await Promise.race([go(page), new Promise((_, no) => setTimeout(() => no(new Error("timed out after 90s")), 90000))]); } catch (e) { note = `FAIL ${e?.message || e}`.split("\n")[0]; }
  await page.screenshot({ path: `shots/${String(n).padStart(2, "0")}-${name}.png` });
  log.push(`${name}: ${note}`); console.log(`${name}: ${note}`);
  await ctx.close();
}
await writeFile("shots/log.txt", log.join("\n") + "\n");
await browser.close();
process.exit(0);

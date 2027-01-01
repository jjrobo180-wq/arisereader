// Real screenshots of every theme: LifeHub's Home in the sample account, on a phone and on a computer, day and night.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";
const root = new URL("../../dist/public", import.meta.url).pathname;
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = createServer(async (req, res) => { const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const f of [join(root, p), join(root, p, "index.html"), join(root, "index.html")]) { try { if ((await stat(f)).isFile()) { res.writeHead(200, { "Content-Type": T[extname(f)] || "application/octet-stream" }); res.end(await readFile(f)); return; } } catch {} } res.writeHead(404); res.end(); }).listen(4174);
const LOOKS = (process.env.LOOKS || "lilac,rail,side,spotlight,simple,launcher,marquee,classic,desktop,tile").split(",");
const DEV = (process.env.DEV || "phone,desk").split(","), MODES = (process.env.MODES || "day,night").split(",");
const b = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) });
for (const dev of DEV) for (const mode of MODES) {
  const vp = dev === "phone" ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dev === "phone" ? 3 : 1.5, timezoneId: "America/Denver", colorScheme: mode === "night" ? "dark" : "light", ...(dev === "phone" ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(() => { try { sessionStorage.setItem("arise-sample:arise-get-todo-app-hidden", "1"); } catch {} });
  const page = await ctx.newPage();
  await page.goto("http://localhost:4174/duo-preview.html?sample=1", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { document.body.innerHTML = `<iframe id="f" src="/#/lifehub" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; });
  await page.waitForTimeout(7000);
  for (const look of LOOKS) {
    await page.evaluate(() => { document.getElementById("f").src = "about:blank"; });
    await page.waitForTimeout(700);
    await page.evaluate(({ look, night }) => { const ss = sessionStorage;
      const dk = "arise-sample:arise-todo-draft-v2:-4242"; const d = JSON.parse(ss.getItem(dk) || "null");
      if (d) { const ws = d.workspace; ws.family = ws.family || {}; const L = { ...(ws.family.layout || {}) };
        const older = ["classic", "desktop", "tile"].includes(look);
        L.menuLook = older ? "classic" : look; L.theme = older ? look : "classic"; const at = new Date().toISOString(); L.lookAt = at; L.night = !!night;
        localStorage.setItem("arise-shared-look", JSON.stringify({ theme: L.theme, menuLook: L.menuLook, at, night: !!night })); localStorage.setItem("arise-night", night ? "1" : "0"); localStorage.setItem("arise-night-auto", "0");
        ws.family.layout = L; ss.setItem(dk, JSON.stringify(d)); ss.setItem("arise-sample:workspace:todo", JSON.stringify({ workspace: ws, updatedAt: new Date().toISOString() })); }
      document.getElementById("f").src = "/#/lifehub"; }, { look, night: mode === "night" });
    await page.waitForTimeout(6500);
    const f = page.frameLocator("#f");
    for (const name of ["Close the brief", "Not now", "Close", "Got it", "Skip", "Done", "Maybe later"]) { const x = f.getByRole("button", { name, exact: true }); if (await x.count().catch(() => 0)) { await x.first().click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); } }
    await page.waitForTimeout(900);
    // Each theme at the moment that sets it apart (the owner, Jan 1, 2027: "lilac should show the menu opening").
    const MOMENT = { lilac: "menu", rail: "menu", spotlight: "menu" };
    if (dev === "phone" && MOMENT[look] === "menu") {
      const bar = f.getByText("Plugins", { exact: true }).last();
      try { await bar.click({ timeout: 3000 }); await page.waitForTimeout(1400); } catch { console.log("no menu", look); }
    }
    await page.screenshot({ path: `${process.env.OUT || "/tmp"}/${look}-${dev}-${mode}.png` });
    console.log("shot", look, dev, mode);
  }
  await ctx.close();
}
await b.close(); srv.close();

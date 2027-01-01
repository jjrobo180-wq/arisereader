// Now Playing and the plugin switcher in the sample LifeHub (Dec 30, 2026), by day and in Marquee at night: a few
// plugins opened, the switcher (a swipe up on the bottom bar), a card swiped away, then a long sound playing in
// Podcasts and the Now Playing bar on Home and Tasks. Output: setup-looks/mt-<mode>-<shot>.jpg and results.txt.
// Run by .github/workflows/setup-look-shots.yml with script "multitaskAudit".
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

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const results = [];
const note = (l) => { results.push(l); console.log(l); };

for (const [mode, look, night] of [["day", "classic", false], ["marquee", "marquee", true]]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  const errors = []; page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 200)));
  const frame = () => page.frames().find((x) => x !== page.mainFrame());
  const f = page.frameLocator("#f");
  const open = () => page.evaluate(() => { document.body.innerHTML = `<iframe id="f" src="/#/lifehub?pane=home" allow="autoplay" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; });
  const ready = () => f.locator("[data-phone-look], [data-testid$='tab-bar']").first().waitFor({ state: "attached", timeout: 40000 });
  const shot = async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/mt-${mode}-${name}.jpg`, type: "jpeg", quality: 80 }); note(`ok   ${mode} ${name}`); };
  const go = async (section) => { await frame().evaluate((s) => { location.hash = `#/lifehub?go=${s}`; }, section); await page.waitForTimeout(2200); };
  const step = async (name, run) => { try { await run(); } catch (e) { note(`FAIL ${mode} ${name}: ${String(e?.message || e).split("\n")[0]}`); await page.screenshot({ path: `${out}/mt-${mode}-${name}-fail.jpg`, type: "jpeg", quality: 60 }).catch(() => {}); } };
  try {
    await page.goto(`${A}/duo-preview.html?sample=1`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await open(); await ready().catch(() => {});
    await frame().evaluate(async ([look, night]) => {
      const r = await fetch("/api/arise-todo/workspace"); const b = await r.json();
      const workspace = b.workspace || {}; workspace.family = workspace.family || {};
      const at = new Date().toISOString();
      workspace.family.layout = { ...(workspace.family.layout || {}), menuLook: look, menuSide: "tabs", theme: "classic", night, lookAt: at };
      sessionStorage.setItem("arise-sample:workspace:todo", JSON.stringify({ workspace, updatedAt: at }));
    }, [look, night]);
    await page.evaluate(() => { document.body.innerHTML = ""; }); await page.waitForTimeout(300);
    await open(); await ready().catch(() => {}); await page.waitForTimeout(12000);
    const brief = f.getByRole("button", { name: "Close the brief" });
    if (await brief.count()) { await brief.first().click(); await page.waitForTimeout(800); }
    await frame().evaluate(() => { for (const el of document.querySelectorAll("div,section,a,aside")) { const r = el.getBoundingClientRect(); if (/Free for iPhone/.test(el.textContent || "") && r.height > 0 && r.height < 140 && r.width > 250) { el.remove(); break; } } }).catch(() => {});
    note(`look ${mode}: ${await frame().evaluate(() => document.querySelector("[data-phone-look]")?.getAttribute("data-phone-look") || "none").catch(() => "?")}`);
    // A few plugins, so the switcher has cards.
    for (const s of ["weather", "money", "calendar", "notes"]) await go(s).catch(() => {});
    await go("home");
    await step("switcher", async () => {
      const bar = f.locator('[data-testid$="tab-bar"]').first();
      const box = await bar.boundingBox();
      if (!box) throw new Error("no bottom bar");
      // A swipe up on the bar (touch-like pointer moves inside the frame).
      await frame().evaluate(([x, y]) => {
        const el = document.elementFromPoint(x, y); if (!el) return;
        const ev = (type, yy) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, clientX: x, clientY: yy, pointerType: "touch" }));
        ev("pointerdown", y); ev("pointermove", y - 20); ev("pointermove", y - 70); ev("pointerup", y - 70);
      }, [box.x + box.width / 2, box.y + box.height / 2]);
      await f.locator('[data-testid="plugin-switcher"]').waitFor({ timeout: 5000 });
      await shot("switcher");
      await frame().evaluate(() => document.querySelector('.psw-row')?.scrollBy({ left: 260 })); await shot("switcher-scrolled");
      const x = f.locator('[data-testid="plugin-switcher"] .psw-card-x').first(); await x.click(); await page.waitForTimeout(500); await shot("switcher-closed-one");
      await f.locator('[data-testid="switcher-done"]').click(); await page.waitForTimeout(400);
    });
    await step("now-playing", async () => {
      let using = "";
      for (const s of ["podster", "music", "meditate", "sleep", "bible", "focus"]) {
        await go(s);
        if (await frame().evaluate(() => !!document.querySelector('[data-testid="audio-plugin-spot"]:not([hidden])'))) { using = s; break; }
      }
      note(`audio plugin ${mode}: ${using || "none open"}`);
      await shot("audio-plugin");
      const played = await frame().evaluate(async () => {
        // A long, quiet test sound (60 s), with lock-screen words, as a podcast would set them.
        const rate = 8000, secs = 60, n = rate * secs, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
        const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
        w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 20) * 300), true);
        const a = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
        window.__mtAudio = a;
        try { navigator.mediaSession.metadata = new MediaMetadata({ title: "How to lock in for 2027", artist: "The Morning Show", artwork: [] }); } catch {}
        try { await a.play(); return "playing"; } catch (e) { return "no: " + e.message; }
      });
      note(`play ${mode}: ${played}`);
      await page.waitForTimeout(1500);
      await go("home"); await shot("bar-home");
      await go("tasks"); await shot("bar-tasks");
      const still = await frame().evaluate(() => window.__mtAudio && !window.__mtAudio.paused);
      note(`still playing on Tasks ${mode}: ${still}`);
      await f.locator('[data-testid="now-playing-toggle"]').click(); await shot("bar-paused");
      await f.locator('[data-testid="now-playing-open"]').click(); await page.waitForTimeout(1500); await shot("bar-open");
      await go("home"); await f.locator('[data-testid="now-playing-close"]').click().catch(() => {}); await shot("bar-closed");
    });
    if (errors.length) note(`errors ${mode}: ${errors.slice(0, 4).join(" | ")}`);
  } catch (e) { note(`FAIL ${mode}: ${String(e?.message || e).split("\n")[0]}`); }
  await ctx.close().catch(() => {});
}
await writeFile(`${out}/results.txt`, results.join("\n") + "\n");
await browser.close();
process.exit(0);

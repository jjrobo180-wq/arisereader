// Plain iPhone captures (390x844 at 3x) for the To Duo App Store screenshots (duo-store-raw workflow).
// Arise Mail, Arise Bank and Messenger come from script/storePreview.tsx (the real plugins with a made-up person);
// LifeHub's screens from the built-in sample profile (lib/sampleMode.ts). Output: store-raw/*.png and results.txt.
// The framed pictures are made from these by hand; Meals, Workouts and Docs/Sheets/Slides come from
// fitScreens.mjs and officeShots.mjs with SHOT_SCALE=3.
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/json" };
await new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join("dist/public", path), join("dist/public", path, "index.html"), join("dist/public", "index.html")]) {
    try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch { /* next */ }
  }
  res.writeHead(404); res.end();
}).listen(4190, ok));
const A = "http://localhost:4190";
const out = "store-raw";
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const results = [];
const note = (l) => { results.push(l); console.log(l); };
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`no answer after ${ms / 1000}s`)), ms))]);
const USER = { id: 4242, username: "sample-duo", displayName: "Jordan Rivera", role: "todo", email: "jordan@example.com", accountApproved: true, approvedByTeacher: true };
const cookie = Buffer.from(JSON.stringify({ user: USER, token: "sample-token" })).toString("base64");

async function shot(name, go, { dark = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: dark ? "dark" : "light" });
  await ctx.addCookies([{ name: "arise_session", value: cookie, domain: "localhost", path: "/" }]);
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  const errors = []; page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 160)));
  try {
    await limit(go(page), 90000);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${name}.png` });
    note(`ok   ${name}${errors.length ? `  (errors: ${errors.slice(0, 2).join(" | ")})` : ""}`);
  } catch (e) {
    note(`FAIL ${name}: ${String(e?.message || e).split("\n")[0]}`);
    try { await page.screenshot({ path: `${out}/${name}-fail.png` }); } catch { /* none */ }
  }
  await ctx.close().catch(() => {});
}
const preview = (q) => async (p) => { await p.goto(`${A}/store-preview/?${q}`, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(4500); };
// The sample LifeHub, as the homepage's Duo viewer shows it.
const sample = (hash, then) => async (p) => {
  await p.goto(`${A}/duo-preview.html?sample=1`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await p.evaluate((src) => { document.body.innerHTML = `<iframe id="f" src="${src}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; }, `/#${hash}`);
  await p.waitForTimeout(7000);
  const f = p.frameLocator("#f");
  const brief = f.getByRole("button", { name: "Close the brief" });
  if (await brief.count()) { await brief.first().click(); await p.waitForTimeout(800); }
  // The sample's name reads "Jordan" here, and the web-only "Get the iPhone app" card is left out (the app never shows it).
  const tidy = () => { const fr = p.frames().find((x) => x !== p.mainFrame()); return fr && fr.evaluate(() => {
    const fix = () => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (/\bSample\b/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\bSample\b/g, "Jordan");
      for (const el of document.querySelectorAll("div,section,a")) if (el.children.length < 8 && /Free for iPhone/.test(el.textContent || "") && /Arise To Do app/.test(el.textContent || "") && el.getBoundingClientRect().height < 90 && el.getBoundingClientRect().height > 30) el.style.display = "none";
    };
    fix(); new MutationObserver(fix).observe(document.body, { subtree: true, childList: true, characterData: true });
  }).catch(() => {}); };
  await tidy();
  if (then) await then(f, p);
  await tidy(); await p.waitForTimeout(400);
};

await shot("mail", preview("screen=mail"));
await shot("mail-dark", preview("screen=mail&look=dark"), { dark: true });
await shot("bank", preview("screen=bank"));
await shot("bank-dark", preview("screen=bank&look=dark"), { dark: true });
await shot("chat", preview("screen=chat"));
await shot("chat-list", preview("screen=chat&open=0"));
await shot("home", sample("/lifehub?pane=home"));
await shot("tasks", sample("/lifehub?pane=tasks"));
await shot("calendar", sample("/lifehub?go=calendar"));
await shot("apps", sample("/lifehub?pane=tasks", async (f, p) => { await f.getByTestId("life-tab-apps").click(); await p.waitForTimeout(1200); }));
await shot("store", sample("/lifehub?pane=tasks", async (f, p) => { await f.getByTestId("life-tab-apps").click(); await p.waitForTimeout(1200); await f.getByText("Plugin Store", { exact: true }).last().click({ force: true }); await p.waitForTimeout(3000); }));
await shot("workhub", sample("/hub"));

await browser.close();
await writeFile(`${out}/results.txt`, results.join("\n") + "\n");
process.exit(0);

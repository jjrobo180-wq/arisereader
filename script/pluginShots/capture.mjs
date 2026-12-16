// Real screenshots of every plugin in the Plugin Store (Dec 11, 2026; the owner: "i want all my plugins
// screenshots pics to actually be real screenshots of the plugins"). Opens the built site (dist/public) in an
// iPhone-sized browser, signed in as a made-up person whose hubs are filled in (script/pluginShots/sampleData.json)
// and every /api/ call answered by sampleApi.mjs, so nothing reaches a server or a real account. For each plugin:
// the Plugin Store opens on it, Get adds it, Open opens it, and up to 3 screens are taken (the top, then further down).
//
// Steps: npx vite build; npx tsx script/pluginShots/plugins.ts (which plugins) and script/pluginShots/sampleData.ts
// (the sample family, from sampleData.ts, kitRows.ts and sampleApiData.ts); then, with playwright and sharp
// installed (npm i --no-save playwright sharp):
//   node script/pluginShots/capture.mjs [--only id,id] [--missing] [--from N] [--count N] [--jobs 2] [--date YYYY-MM-DD]
// Writes client/public/plugin-shots/<plugin key>/<n>.webp and script/pluginShots/out/<key>.json
// (what was taken); script/pluginShots/manifest.mjs then writes shared/pluginShotFiles.ts.
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { sampleApi, SAMPLE_USER } from "./sampleApi.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "../..");
const ROOT = join(REPO, "dist/public");
const OUT = join(REPO, "client/public/plugin-shots");
const LOG = join(HERE, "out");
const args = Object.fromEntries(process.argv.slice(2).join(" ").split("--").filter(Boolean).map((a) => { const [k, ...v] = a.trim().split(" "); return [k, v.join(" ") || "1"]; }));
const PORT = 4300 + Math.floor(Math.random() * 500);

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".webmanifest": "application/json", ".txt": "text/plain" };
await new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join(ROOT, path), join(ROOT, path, "index.html"), join(ROOT, "index.html")]) {
    try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "max-age=3600" }); res.end(await readFile(file)); return; } } catch { /* next */ }
  }
  res.writeHead(404); res.end("not found");
}).listen(PORT, ok));

const SITE = `http://localhost:${PORT}`;
const data = JSON.parse(await readFile(join(HERE, "sampleData.json"), "utf8"));
const plugins = JSON.parse(await readFile(join(HERE, "plugins.json"), "utf8")); // [{ key, id, hub, name }]
let list = plugins;
if (args.only) { const want = new Set(args.only.split(",")); list = list.filter((p) => want.has(p.id) || want.has(p.key)); }
if (args.missing) list = list.filter((p) => !existsSync(join(LOG, `${p.key}.json`)));
if (args.from) list = list.slice(Number(args.from));
if (args.count) list = list.slice(0, Number(args.count));
await mkdir(OUT, { recursive: true }); await mkdir(LOG, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--disable-gpu", "--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const W = 390, H = 844;

/** Looks the same? (tiny thumbnails compared pixel by pixel) */
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((buf) => sharp(buf).resize(39, 84, { fit: "fill" }).grayscale().raw().toBuffer()));
  let d = 0; for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i]);
  return d / x.length < 3;
}
/** A screen that's mostly one colour (a blank page or a spinner) isn't worth keeping. */
async function blank(buf) {
  const s = await sharp(buf).resize(39, 84, { fit: "fill" }).grayscale().stats();
  return s.channels[0].stdev < 6;
}

/** Closes whatever pops up over the screen (a tour, a tip, a welcome), up to a few in a row. */
async function dismiss(page) {
  for (let n = 0; n < 4; n++) {
    let hit = false;
    for (const name of [/^Close the brief$/, /^(Skip|Not now|Maybe later|No thanks|Dismiss|Got it|Close)$/i]) {
      const b = page.getByRole("button", { name }).first();
      if (await b.count() && await b.isVisible().catch(() => false)) { await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500); hit = true; break; }
    }
    if (!hit) return;
  }
}

async function one(p) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "light", timezoneId: "America/Denver", locale: "en-US" });
  // Signed in as the made-up sample person; every /api/ call is answered by sampleApi.mjs (nothing reaches a server).
  await ctx.addCookies([{ name: "arise_session", value: Buffer.from(JSON.stringify({ token: "plugin-shots", user: SAMPLE_USER })).toString("base64"), url: SITE }]);
  const state = { workspaces: { todo: structuredClone(data.todo), work: structuredClone(data.work) } };
  await ctx.route(/\/api\//, (route) => sampleApi(route, p, data, state));
  // Arise Radio asks the Radio Browser directory itself: sample stations (sampleApiData.ts SAMPLE_RADIO), nothing leaves.
  await ctx.route(/radio-browser\.info/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data.api?.__radio ?? []) }));
  // Fonts and outside pictures can't load here; don't wait for them.
  await ctx.route(/^https:\/\/(fonts\.googleapis|fonts\.gstatic|accounts\.google|www\.youtube|i\.ytimg|.*\.supabase\.co)/, (r) => r.abort());
  await ctx.addInitScript(({ p, local }) => {
    try {
      for (const [k, v] of Object.entries(local || {})) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      // The Plugin Store opens on this plugin (lib/guestPlugin.ts), once.
      if (!sessionStorage.getItem("shots-opened")) { sessionStorage.setItem("shots-opened", "1"); localStorage.setItem("arise-guest-plugin", JSON.stringify({ id: p.id, hub: p.hub, at: Date.now() })); }
    } catch { /* fine */ }
  }, { p, local: data.local });
  const page = await ctx.newPage();
  // --date YYYY-MM-DD: the page's clock is that morning (Today in history's sample day is a real day).
  if (args.date) await page.clock.setFixedTime(new Date(`${args.date}T09:30:00-07:00`));
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  const f = page.mainFrame();
  const result = { key: p.key, id: p.id, hub: p.hub, name: p.name, shots: 0, notes: [] };
  try {
    await page.goto(`${SITE}/#${p.hub === "work" ? "/hub" : "/lifehub"}`, { waitUntil: "domcontentloaded" });
    await f.getByTestId("plugin-detail").waitFor({ timeout: 25000 });
    await page.waitForTimeout(1500);
    // A first-time tour over the store: Skip (only that, so the plugin's own page stays open).
    for (let n = 0; n < 2; n++) { const skip = f.getByRole("button", { name: /^Skip$/ }).first(); if (await skip.count() && await skip.isVisible().catch(() => false)) { await skip.click().catch(() => {}); await page.waitForTimeout(600); } }
    if (args.debug) await page.screenshot({ path: join(LOG, `${p.key}.detail.png`), fullPage: false });
    const detail = f.getByTestId("plugin-detail").first();
    const add = detail.getByTestId(`plugin-add-${p.id}`).first();
    if (await add.count()) { await add.evaluate((el) => el.click()); await page.waitForTimeout(1500); }
    if (args.debug) await page.screenshot({ path: join(LOG, `${p.key}.after-add.png`) });
    const open = detail.getByTestId("plugin-open");
    const setup = detail.getByTestId("plugin-start-setup");
    if (await open.count()) { await open.first().evaluate((el) => el.click()); }
    // A connection: Start setup goes to the place where it's set up.
    else if (await setup.count()) { await setup.first().evaluate((el) => el.click()); await page.waitForTimeout(800); const go = f.getByRole("button", { name: /^(Go there|Set it up|Open|Continue)/ }).first(); if (await go.count()) await go.evaluate((el) => el.click()).catch(() => {}); }
    else {
      // Not something that opens (a connection, a theme): its page in the store is what it is.
      result.notes.push("no Open button");
      const close = f.getByTestId("plugin-store-close"); if (await close.count()) await close.first().click().catch(() => {});
    }
    await page.waitForTimeout(3500);
    await dismiss(page);
    await page.waitForTimeout(800);
    // A screen that ended on an error is noted, to fix its sample data.
    if (await page.getByText(/^(Not found|Try again)$|couldn't open|didn't load/i).first().isVisible().catch(() => false)) result.notes.push("error on screen");
    const kept = [];
    for (let i = 0; i < 3; i++) {
      if (i) {
        // Further down: the screen scrolls in the page or in its own scroller (the one under the middle of the screen).
        await page.mouse.move(W / 2, H / 2);
        await page.mouse.wheel(0, H * 0.85);
        await page.waitForTimeout(900);
      }
      const buf = await page.screenshot({ type: "png" });
      if (await blank(buf)) { result.notes.push(`shot ${i + 1} blank`); continue; }
      let dup = false; for (const k of kept) if (await same(k, buf)) dup = true;
      if (dup) { if (i) break; continue; }
      kept.push(buf);
    }
    const dir = join(OUT, p.key);
    await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
    for (const [i, buf] of kept.entries()) await sharp(buf).resize(520).webp({ quality: 74, effort: 5 }).toFile(join(dir, `${i + 1}.webp`));
    result.shots = kept.length;
  } catch (e) {
    result.notes.push(`failed: ${String(e?.message || e).split("\n")[0].slice(0, 200)}`);
    await page.screenshot({ path: join(LOG, `${p.key}.fail.png`) }).catch(() => {});
  }
  if (errors.length) result.errors = errors.slice(0, 3);
  if (state.misses?.size) result.misses = [...state.misses].slice(0, 30);
  await writeFile(join(LOG, `${p.key}.json`), JSON.stringify(result, null, 1));
  await ctx.close();
  return result;
}

const jobs = Number(args.jobs || 2);
let next = 0, done = 0;
const t0 = Date.now();
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < list.length) {
    const p = list[next++];
    const r = await one(p);
    done++;
    console.log(`${done}/${list.length} ${p.key} → ${r.shots} ${r.notes.join("; ")}${r.errors ? " ERR " + r.errors[0] : ""}`);
  }
}));
console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s`);
await browser.close();
process.exit(0);

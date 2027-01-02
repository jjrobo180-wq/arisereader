// The whole-app audit (Dec 25, 2026): the built app in a real browser (iPhone Safari's engine), signed in to Todo Super App
// with the server mocked, opens every LifeHub and FamilyHub section, every WorkHub tab and every plugin in both hubs'
// Plugin Stores (Add, then Open), in day or night mode. For each page it records:
//   - crashes (uncaught errors, the "Something went wrong" / "hit a snag" screens, reports to /api/client-error),
//   - console errors,
//   - a blank page, a page wider than the phone (sideways scrolling),
//   - text under 3:1 against what's behind it (hard to read), and in night mode, bright panels left white,
// and keeps a small picture of every page. Run by full-audit.yml in shards; see that file.
// Env: MODE=day|night, PART=life-sections|family-sections|work-tabs|life-plugins|work-plugins, SHARD, SHARDS, OUT.
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { webkit, chromium, devices, type BrowserContext, type Page } from "playwright";
import { FAMILY_SECTIONS } from "../shared/familyHub";
import { HUB_TABS } from "../shared/teacherHub";
import { pluginsFor } from "../shared/pluginStore";
import { familySafetySample } from "./familySafetySample";

const MODE = process.env.MODE === "day" ? "day" : "night";
// LOOK=launcher (or any menu look): every page in that phone look instead of the plain one, in both hubs.
const LOOK = process.env.LOOK || "";
const PART = process.env.PART || "life-sections";
const SHARD = Number(process.env.SHARD || 0), SHARDS = Math.max(1, Number(process.env.SHARDS || 1));
const OUT = process.env.OUT || "audit";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };
const user = { id: 1, username: "jermaine", displayName: "Jermaine Robinson", role: "todo", isAdmin: false, email: "test@example.com" };
const plan = { unlimited: true, via: "admin", apps: { work: 2, life: 12, limit: null }, ai: { limit: null, used: 0, left: null } };
const base = JSON.parse(await readFile("script/fixtures/duo-workspace.json", "utf8"));
const SKIP = new Set(["home", "linked", "notifications", "reader", "family"]);
const LIFE = (FAMILY_SECTIONS as readonly string[]).filter((s) => !SKIP.has(s));
const WORK = (HUB_TABS as readonly string[]).filter((t) => !["reader", "admin", "arise"].includes(t));

type Item = { name: string; kind: "section" | "tab" | "plugin"; hub: "life" | "family" | "work"; id: string; target?: string };
let items: Item[] = [];
if (PART === "life-sections") items = ["home", ...LIFE].map((s) => ({ name: `life/${s}`, kind: "section", hub: "life", id: s }));
if (PART === "family-sections") items = ["home", ...LIFE].map((s) => ({ name: `family/${s}`, kind: "section", hub: "family", id: s }));
if (PART === "work-tabs") items = ["overview", ...WORK.filter((t) => t !== "overview")].map((t) => ({ name: `work/${t}`, kind: "tab", hub: "work", id: t }));
if (PART === "life-plugins") items = pluginsFor("life", { teacher: true, arise: true } as never).filter((p) => !["section", "layer"].includes(p.target.kind)).map((p) => ({ name: `life-plugin/${p.id}`, kind: "plugin", hub: "life", id: p.id, target: p.target.kind }));
if (PART === "work-plugins") items = pluginsFor("work", { teacher: true, arise: true } as never).filter((p) => p.target.kind !== "tab").map((p) => ({ name: `work-plugin/${p.id}`, kind: "plugin", hub: "work", id: p.id, target: p.target.kind }));
items = items.filter((_, i) => i % SHARDS === SHARD);

await mkdir(`${OUT}/shots`, { recursive: true });
const results: Record<string, unknown>[] = [];
let current = "start";
const crashes: string[] = [], consoleErrors: string[] = [], clientErrors: string[] = [];

async function serve(ctx: BrowserContext) {
  let saved = structuredClone(base);
  saved.family = { ...saved.family, sections: Object.fromEntries(LIFE.map((s) => [s, true])), layout: { ...(saved.family.layout || {}), ...(LOOK ? { menuLook: LOOK, theme: "classic", night: MODE === "night" } : {}), lookAt: "2030-01-01T00:00:00.000Z" } };
  // Every WorkHub tab switched on, so each one can be opened (the App Store ones are off until added).
  let work: unknown = PART === "work-tabs" ? { tabsV2: true, visibleTabs: Object.fromEntries(WORK.map((t) => [t, true])) } : {};
  let updatedAt = "2026-11-13T16:23:15.371Z", workAt = "2026-11-13T16:23:15.371Z";
  await ctx.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (b: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.hostname === "arisetodo.com" && url.pathname.startsWith("/api/")) {
      const p = url.pathname;
      if (p === "/api/client-error") { clientErrors.push(`${current}: ${String(req.postData() || "").slice(0, 500)}`); return json({ ok: true }); }
      if (p === "/api/me") return json(user);
      if (p === "/api/todo-plan") return json(plan);
      if (p === "/api/arise-todo/workspace" || p === "/api/family-space/workspace") {
        if (req.method() === "PUT") { saved = (req.postDataJSON() as { workspace: unknown }).workspace; updatedAt = new Date(Date.parse(updatedAt) + 1000).toISOString(); return json({ success: true, updatedAt }); }
        if (url.searchParams.get("since") === updatedAt) return json({ unchanged: true, updatedAt });
        return json({ workspace: saved, updatedAt });
      }
      if (p === "/api/teacher-hub/workspace") {
        if (req.method() === "PUT" && process.env.DEBUG) console.log(`  PUT work: sheetsInstalled=${JSON.stringify(((req.postDataJSON() as any)?.workspace as any)?.sheetsInstalled)} base=${(req.postDataJSON() as any)?.baseUpdatedAt ?? (req.postDataJSON() as any)?.updatedAt}`);
        if (req.method() === "PUT") { work = (req.postDataJSON() as { workspace: unknown }).workspace; workAt = new Date(Date.parse(workAt) + 1000).toISOString(); return json({ success: true, updatedAt: workAt }); }
        if (url.searchParams.get("since") === workAt) return json({ unchanged: true, updatedAt: workAt });
        return json({ workspace: work, updatedAt: workAt, seats: null });
      }
      if (p === "/api/family-safety") return json(familySafetySample());
      if (p === "/api/arise-todo/asks") return json({ asks: [] });
      if (p === "/api/profile-links") return json({ mine: [], withMe: [], myEmail: user.email, requests: [] });
      if (req.method() !== "GET") return json({ ok: true });
      // Anything else: what a real server says for something this account doesn't have yet. The app must cope.
      return json({ message: "Not found" }, 404);
    }
    if (url.hostname !== "arisetodo.com") return route.abort().catch(() => {});
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    if (path === "/app" || path === "/app/") path = "/index.html";
    for (const f of [join("dist/public", path), join("dist/public", path.replace(/^\/app/, "")), "dist/public/index.html"]) {
      try { if ((await stat(f)).isFile()) return route.fulfill({ status: 200, contentType: TYPES[extname(f)] || "application/octet-stream", body: await readFile(f) }); } catch { /* next */ }
    }
    return route.fulfill({ status: 404, body: "" });
  });
}

/** What the page looks like to a person: hard-to-read text, bright panels in night mode, sideways overflow, blankness. */
const look = (page: Page, night: boolean) => page.evaluate((night) => {
  const parse = (c: string): number[] | null => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const mix = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const behind = (el: Element): number[] | null => {
    const layers: number[][] = [];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; }
    }
    let out = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) out = mix(layers[i], out);
    return out;
  };
  const hard: { text: string; ratio: number; fg: string; bg: string; where: string }[] = [];
  const seen = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent || "").trim();
    if (text.length < 2 || !/[A-Za-z0-9]/.test(text)) continue;
    const el = n.parentElement!;
    if (el.closest("[aria-hidden='true'], script, style, svg, .sr-only, [hidden], input, textarea")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight * 1.5) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden") continue;
    let o = 1; for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); if (o < 0.4) continue;
    const fg0 = parse(cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color && !/rgba\(0, 0, 0, 0\)/.test(cs.webkitTextFillColor) ? cs.webkitTextFillColor : cs.color);
    const bg = behind(el);
    if (!fg0 || !bg) continue;
    const fg = fg0[3] < 1 ? mix(fg0, bg) : fg0;
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    if (ratio >= 3) continue;
    const key = text.slice(0, 40) + ratio.toFixed(1);
    if (seen.has(key)) continue; seen.add(key);
    const tid = el.closest("[data-testid]")?.getAttribute("data-testid") || "";
    hard.push({ text: text.slice(0, 60), ratio: Math.round(ratio * 100) / 100, fg: `rgb(${fg.slice(0, 3).map(Math.round).join(",")})`, bg: `rgb(${bg.slice(0, 3).map(Math.round).join(",")})`, where: `${tid ? `[${tid}] ` : ""}${el.tagName.toLowerCase()}.${String(el.className).slice(0, 100)}` });
    if (hard.length >= 12) break;
  }
  // Night mode: how much of the screen is a near-white panel (sampled on a grid).
  let bright = 0, total = 0;
  const brightWhere = new Map<string, number>();
  if (night) {
    for (let y = 40; y < innerHeight; y += innerHeight / 24) for (let x = 10; x < innerWidth; x += innerWidth / 12) {
      const el = document.elementFromPoint(x, y); if (!el) continue;
      total++;
      const bg = behind(el);
      if (bg && lum(bg) > 0.75) { bright++; const k = `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)}`; brightWhere.set(k, (brightWhere.get(k) || 0) + 1); }
    }
  }
  // Sideways overflow: the widest things sticking out past the screen's edge.
  const wide: string[] = [];
  if (document.documentElement.scrollWidth > innerWidth + 4) {
    for (const el of Array.from(document.body.querySelectorAll("*")).slice(0, 4000)) {
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth + 4 && r.width > 0 && r.height > 0 && getComputedStyle(el).position !== "fixed") {
        wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} (${Math.round(r.right)}px) "${(el.textContent || "").trim().slice(0, 40)}"`);
        if (wide.length >= 3) break;
      }
    }
  }
  const words = (document.body.innerText || "").replace(/\s+/g, " ").trim();
  return {
    hard, bright: total ? Math.round((bright / total) * 100) : 0,
    brightWhere: [...brightWhere.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n}× ${k}`),
    wide, chars: words.length, title: words.slice(0, 140),
    snag: /Something went wrong|hit a snag/.test(words),
  };
}, night);

const closeIntro = async (page: Page) => {
  for (let i = 0; i < 4; i++) {
    const all = page.getByRole("button", { name: /^(skip|not now|maybe later|got it|start using|no thanks|close the brief)/i });
    let clicked = false;
    for (let k = 0, n = Math.min(await all.count().catch(() => 0), 8); k < n; k++) {
      const b = all.nth(k);
      if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(300); clicked = true; break; }
    }
    if (!clicked) break;
  }
};

// BROWSER=chromium runs it where WebKit can't be installed (the same pages, Chrome's engine).
const browser = await (process.env.BROWSER === "chromium" ? chromium : webkit).launch();
const { defaultBrowserType: _e, ...size } = devices["iPhone 14"] as Record<string, unknown>;
const ctx = await browser.newContext({ ...size, serviceWorkers: "block", timezoneId: "America/Chicago" });
await serve(ctx);
const session = Buffer.from(JSON.stringify({ user, token: "test-token" })).toString("base64");
await ctx.addCookies([{ name: "arise_session", value: session, domain: "arisetodo.com", path: "/" }]);
await ctx.addInitScript(([s, night, look]) => {
  try {
    localStorage.setItem("arise_session_backup", s as string);
    for (const k of ["arise-walkthrough-v1:1", "arise-duo-setup-v2:1", "arise-getting-started:1", "arise-all-access-popup:1"]) localStorage.setItem(k, "1");
    // The morning brief would cover every page: it has its own check (it is a page of its own below).
    localStorage.setItem("arise-brief-auto-work", "off"); localStorage.setItem("arise-brief-auto-life", "off");
    const v = night ? "1" : "0";
    localStorage.setItem("arise-night-auto", "0");
    localStorage.setItem("arise-night", v); localStorage.setItem("arise-todo-night", v); localStorage.setItem("arise-hub-night", v);
    localStorage.setItem("arise-shared-look", JSON.stringify({ theme: "classic", night, ...(look ? { menuLook: look } : {}), at: "2030-01-01T00:00:00.000Z" }));
  } catch { /* fine */ }
}, [session, MODE === "night", LOOK] as const);
await ctx.addInitScript({ content: "window.__name = function (f) { return f; };" });
let page = await ctx.newPage();
const watch = (p: Page) => {
  p.on("pageerror", (e) => crashes.push(`${current}: ${String(e?.message || e).slice(0, 400)}`));
  p.on("console", (m) => { if (m.type() !== "error") return; const t = m.text(); if (/Failed to load resource|status of 404|net::|access control|Origin .* is not allowed|blocked/i.test(t)) return; consoleErrors.push(`${current}: ${t.slice(0, 400)}`); });
};
watch(page);

const hubPath = (hub: Item["hub"]) => (hub === "work" ? "workhub" : hub === "family" ? "familyhub" : "lifehub");
const start = async (hub: Item["hub"]) => {
  await page.goto(`https://arisetodo.com/app#/${hubPath(hub)}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForTimeout(6500);
  await closeIntro(page);
};

let lastHub = "";
let count = 0;
for (const it of items) {
  current = it.name;
  const c0 = crashes.length, e0 = consoleErrors.length, k0 = clientErrors.length;
  let opened = it.kind !== "plugin", note = "";
  try {
    if (lastHub !== it.hub || count % 30 === 0) {
      if (count) { await page.close().catch(() => {}); page = await ctx.newPage(); watch(page); }
      await start(it.hub); lastHub = it.hub;
    }
    count++;
    const t = Date.now();
    if (it.kind === "section") {
      await page.evaluate(([h, id, t]) => { location.hash = `#/${h}?go=${id}&t=${t}`; }, [hubPath(it.hub), it.id, t] as const);
      await page.waitForTimeout(1800);
    } else if (it.kind === "tab") {
      await page.evaluate((tab) => { sessionStorage.setItem("workhub_last_tab_1", tab); }, it.id);
      await page.goto(`https://arisetodo.com/app#/workhub?t=${t}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(4000);
      await closeIntro(page);
    } else {
      // Back to the hub's Home first, so the plugin before this one is closed.
      await page.evaluate(([h, t]) => { location.hash = `#/${h}?go=home&t=${t}`; }, [hubPath(it.hub), t - 1] as const);
      await page.waitForTimeout(500);
      await page.evaluate(([h, id, t]) => { location.hash = `#/${h}?go=store&plugin=${id}&t=${t}`; }, [hubPath(it.hub), it.id, t] as const);
      await page.waitForTimeout(1600);
      const add = page.locator(`[data-testid="plugin-add-${it.id}"]`).last();
      if (await add.isVisible().catch(() => false)) {
        await add.click({ timeout: 3000 }).catch((e) => { if (process.env.DEBUG) console.log(`  add click failed: ${String(e).slice(0, 200)}`); });
        await page.waitForTimeout(900);
        if (process.env.DEBUG) console.log(`  after Add: open=${await page.getByTestId("plugin-open").first().isVisible().catch(() => false)} text="${(await page.locator("[role=status], [role=alert], [role=dialog]").allInnerTexts().catch(() => [])).join(" | ").replace(/\s+/g, " ").slice(0, 300)}"`);
      } else if (process.env.DEBUG) console.log(`  no Add button for ${it.id}`);
      const open = page.getByTestId("plugin-open").first();
      if (await open.isVisible().catch(() => false)) {
        await open.click({ timeout: 3000 }).catch((e) => { note = `Open didn't click: ${String(e).slice(0, 120)}`; });
        opened = !note;
        await page.waitForTimeout(2600);
        // Still on its store page after Open: the button did nothing.
        if (opened && await page.getByTestId("plugin-open").first().isVisible().catch(() => false)) { opened = false; note = "Open did nothing (still on its store page)"; }
      }
      else note = it.target === "connection" || it.target === "assistant" ? "a connection or the assistant (no Open button)" : "no Open button on its store page";
      await closeIntro(page);
    }
    const seen = await look(page, MODE === "night");
    const file = `${it.name.replace(/[^\w-]+/g, "_")}.jpg`;
    await page.screenshot({ path: `${OUT}/shots/${MODE}${LOOK ? `-${LOOK}` : ""}-${file}`, type: "jpeg", quality: 55, scale: "css" }).catch(() => {});
    const r = { ...it, mode: MODE, opened, note, shot: `${MODE}-${file}`, ...seen, crashes: crashes.slice(c0), consoleErrors: consoleErrors.slice(e0), clientErrors: clientErrors.slice(k0) };
    results.push(r);
    const bad = r.crashes.length || r.clientErrors.length || seen.snag;
    console.log(`${bad ? "✗" : "·"} ${it.name}${seen.hard.length ? ` hard:${seen.hard.length}` : ""}${seen.bright > 35 ? ` bright:${seen.bright}%` : ""}${seen.wide.length ? " WIDE" : ""}${seen.chars < 30 ? " BLANK" : ""}${r.consoleErrors.length ? ` console:${r.consoleErrors.length}` : ""}${note ? ` (${note})` : ""}`);
    if (bad) { lastHub = ""; } // start over clean after a crash
  } catch (e) {
    results.push({ ...it, mode: MODE, opened, note: `stopped: ${String(e).slice(0, 300)}`, crashes: crashes.slice(c0), consoleErrors: consoleErrors.slice(e0), clientErrors: clientErrors.slice(k0) });
    console.log(`! ${it.name}: ${String(e).slice(0, 200)}`);
    lastHub = "";
  }
}
await browser.close();
await writeFile(`${OUT}/results-${MODE}-${PART}-${SHARD}.json`, JSON.stringify(results, null, 1));
console.log(`Done: ${results.length} pages.`);

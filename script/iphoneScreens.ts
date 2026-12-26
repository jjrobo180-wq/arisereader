// The iPhone screen check (the owner, Dec 26, 2026: "go through every single theme and every plugin, as well as the sign
// in screen to make sure that the color of the page/plugin goes all the way to the top of the phone … CHECK IT FOR
// GOOD"). The whole-app audit ran the website, which has no strip behind the clock, so it never saw the two tones.
// This runs Todo Super App's own iPhone build (vite.todo.config.ts, built with VITE_IPHONE_CHECK=1 so it runs as the
// iPhone app does) in iPhone Safari's engine, on an iPhone 16 Pro's screen (402 × 874, the clock 62px tall), signed in
// with the server mocked, in one look and day or night. On every screen it opens it measures, from the picture:
//   - the top: the strip behind the clock against what's drawn right below it, column by column (two tones = fail);
//   - a box: the plugin drawn in a panel of its own color on the page, instead of on the page (the owner: "the box
//     around it should not exist, it should just blend in");
//   - cut off: a fixed-height panel taller than the room above the bottom bar, so its bottom can't be seen.
// Env: LOOK (quiet, lilac, rail, side, spotlight, classic, desktop, tile), MODE (day, night), PARTS (comma list of
// signin, setup, chrome, life-sections, family, work-tabs, life-plugins, work-plugins), SHARD, SHARDS, OUT, ONLY.
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { webkit, type BrowserContext, type Page } from "playwright";
import { FAMILY_SECTIONS } from "../shared/familyHub";
import { HUB_TABS } from "../shared/teacherHub";
import { pluginsFor } from "../shared/pluginStore";
import { familySafetySample } from "./familySafetySample";

const LOOK = process.env.LOOK || "quiet";
const MODE = process.env.MODE === "night" ? "night" : "day";
const PARTS = (process.env.PARTS || "signin,setup,chrome,life-sections,family,work-tabs,life-plugins,work-plugins").split(",").map((s) => s.trim()).filter(Boolean);
const SHARD = Number(process.env.SHARD || 0), SHARDS = Math.max(1, Number(process.env.SHARDS || 1));
const OUT = process.env.OUT || "iphone";
const ONLY = (process.env.ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);
// SELFTEST=1: the strip as it was before Dec 26 (the page's background, not what's under it), to show the check
// catches two tones when they are there.
const SELFTEST = process.env.SELFTEST === "1";
const THEMES = new Set(["desktop", "tile"]);
const look = THEMES.has(LOOK) ? { theme: LOOK } : { theme: "classic", menuLook: LOOK };
const W = 402, H = 874;
/** The iPhone's own pixels (3 to a point), so a hairline under the clock shows as it does on the phone. */
const DSF = 3;

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg", ".wasm": "application/wasm" };
const user = { id: 1, username: "jermaine", displayName: "Jermaine Robinson", role: "todo", isAdmin: false, email: "test@example.com" };
const plan = { unlimited: true, via: "admin", apps: { work: 2, life: 12, limit: null }, ai: { limit: null, used: 0, left: null } };
const base = JSON.parse(await readFile("script/fixtures/duo-workspace.json", "utf8"));
const SKIP = new Set(["home", "linked", "notifications", "reader", "family"]);
const LIFE = (FAMILY_SECTIONS as readonly string[]).filter((s) => !SKIP.has(s));
const WORK = (HUB_TABS as readonly string[]).filter((t) => !["reader", "admin", "arise"].includes(t));
const proOf = (href: string) => /^#\/pro\?app=([a-z0-9-]+)/i.exec(href)?.[1] ?? "";

type Hub = "life" | "family" | "work";
type Item = { part: string; name: string; hub: Hub; open: (p: Page) => Promise<void> };
const hubPath = (hub: Hub) => (hub === "work" ? "workhub" : hub === "family" ? "familyhub" : "lifehub");
const go = (hub: Hub, q: string) => async (p: Page) => {
  await p.evaluate(([h, q, t]) => { location.hash = `#/${h}?go=home&t=${t - 1}`; }, [hubPath(hub), q, Date.now()] as const);
  await p.waitForTimeout(200);
  await p.evaluate(([h, q, t]) => { location.hash = `#/${h}?${q}&t=${t}`; }, [hubPath(hub), q, Date.now()] as const);
  await p.waitForTimeout(1200);
};
const tap = (testId: string) => async (p: Page) => { await p.getByTestId(testId).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(900); };

/** A plugin, opened the quickest way there is: a premium plugin straight from its link, the rest from the Plugin Store. */
const plugin = (hub: Hub, id: string, href: string) => async (p: Page) => {
  const pro = proOf(href);
  if (pro) return go(hub, `go=pro&app=${pro}`)(p);
  await go(hub, `go=store&plugin=${id}`)(p);
  const add = p.locator(`[data-testid="plugin-add-${id}"]`).last();
  if (await add.isVisible().catch(() => false)) { await add.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600); }
  const open = p.getByTestId("plugin-open").first();
  if (await open.isVisible().catch(() => false)) { await open.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1500); }
};

let items: Item[] = [];
const add = (part: string, list: Item[]) => { if (PARTS.includes(part)) items.push(...list); };
const chrome = (hub: Hub): Item[] => [
  { part: "chrome", name: `${hub}/home`, hub, open: go(hub, "go=home") },
  { part: "chrome", name: `${hub}/store`, hub, open: go(hub, "go=store") },
  { part: "chrome", name: `${hub}/you`, hub, open: go(hub, "go=you") },
  { part: "chrome", name: `${hub}/search`, hub, open: go(hub, "go=search") },
  { part: "chrome", name: `${hub}/settings`, hub, open: go(hub, "go=settings") },
  { part: "chrome", name: `${hub}/menu`, hub, open: async (p) => { await go(hub, "go=home")(p); await p.locator('[data-phone-bar] button, [data-phone-bar] a').filter({ hasText: /^(Plugins|Apps|Menu)$/ }).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1100); } },
  { part: "chrome", name: `${hub}/add`, hub, open: async (p) => { await go(hub, "go=home")(p); await p.locator('[data-phone-bar] button').filter({ hasText: /add/i }).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(900); } },
];
add("chrome", [...chrome("life"), ...chrome("work"), ...chrome("family"), { part: "chrome", name: "life/tasks", hub: "life", open: go("life", "go=tasks") }, { part: "chrome", name: "life/calendar", hub: "life", open: go("life", "go=calendar") }, { part: "chrome", name: "work/tasks", hub: "work", open: go("work", "go=tasks") }]);
add("life-sections", LIFE.map((s) => ({ part: "life-sections", name: `life/${s}`, hub: "life" as Hub, open: go("life", `go=${s}`) })));
add("family", ["home", "tasks", "calendar", "chores", "accountability", "meals", "lists"].filter((s) => s === "home" || LIFE.includes(s)).map((s) => ({ part: "family", name: `family/${s}`, hub: "family" as Hub, open: go("family", `go=${s}`) })));
add("work-tabs", WORK.map((t) => ({ part: "work-tabs", name: `work/${t}`, hub: "work" as Hub, open: async (p: Page) => {
  await p.evaluate((tab) => { sessionStorage.setItem("workhub_last_tab_1", tab); }, t);
  await p.goto(`https://arisetodo.com/#/workhub?t=${Date.now()}`, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(3200);
  await closeIntro(p);
} })));
add("life-plugins", pluginsFor("life", { teacher: true, arise: true } as never).filter((p) => !["section", "layer", "connection", "assistant"].includes(p.target.kind)).map((p) => ({ part: "life-plugins", name: `life-plugin/${p.id}`, hub: "life" as Hub, open: plugin("life", p.id, p.target.kind === "officeApp" ? p.target.href : "") })));
add("work-plugins", pluginsFor("work", { teacher: true, arise: true } as never).filter((p) => !["tab", "connection", "assistant"].includes(p.target.kind)).map((p) => ({ part: "work-plugins", name: `work-plugin/${p.id}`, hub: "work" as Hub, open: plugin("work", p.id, p.target.kind === "officeApp" ? p.target.href : "") })));
if (ONLY.length) items = items.filter((it) => ONLY.some((o) => it.name.includes(o)));
items = items.filter((_, i) => i % SHARDS === SHARD);

await mkdir(`${OUT}/shots`, { recursive: true });
type Result = { look: string; mode: string; part: string; name: string; top: "ok" | "two-tone" | "late" | "see-through" | "none"; strip?: string; below?: string; share?: number; boxes: string[]; cut: string[]; under?: string[]; stack?: string[]; note?: string; shot?: string; painted?: string };
const results: Result[] = [];

async function serve(ctx: BrowserContext, signedIn: boolean) {
  let saved = structuredClone(base);
  saved.family = { ...saved.family, sections: Object.fromEntries(LIFE.map((s) => [s, true])), layout: { ...(saved.family.layout || {}), ...look, lookAt: "2030-01-01T00:00:00.000Z" } };
  let work: Record<string, unknown> = { tabsV2: true, visibleTabs: Object.fromEntries(WORK.map((t) => [t, true])), layout: { ...look, lookAt: "2030-01-01T00:00:00.000Z" } };
  let updatedAt = "2026-11-13T16:23:15.371Z", workAt = "2026-11-13T16:23:15.371Z";
  await ctx.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (b: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.hostname === "arisetodo.com" && url.pathname.startsWith("/api/")) {
      const p = url.pathname;
      if (p === "/api/client-error") return json({ ok: true });
      if (p === "/api/me") return signedIn ? json(user) : json({ message: "Not signed in" }, 401);
      if (p === "/api/todo-plan") return json(plan);
      if (p === "/api/arise-todo/workspace" || p === "/api/family-space/workspace") {
        if (req.method() === "PUT") { saved = (req.postDataJSON() as { workspace: unknown }).workspace; updatedAt = new Date(Date.parse(updatedAt) + 1000).toISOString(); return json({ success: true, updatedAt }); }
        if (url.searchParams.get("since") === updatedAt) return json({ unchanged: true, updatedAt });
        return json({ workspace: saved, updatedAt });
      }
      if (p === "/api/teacher-hub/workspace") {
        if (req.method() === "PUT") { work = (req.postDataJSON() as { workspace: Record<string, unknown> }).workspace; workAt = new Date(Date.parse(workAt) + 1000).toISOString(); return json({ success: true, updatedAt: workAt }); }
        if (url.searchParams.get("since") === workAt) return json({ unchanged: true, updatedAt: workAt });
        return json({ workspace: work, updatedAt: workAt, seats: null });
      }
      if (p === "/api/family-safety") return json(familySafetySample());
      if (p === "/api/arise-todo/asks") return json({ asks: [] });
      if (p === "/api/profile-links") return json({ mine: [], withMe: [], myEmail: user.email, requests: [] });
      if (req.method() !== "GET") return json({ ok: true });
      return json({ message: "Not found" }, 404);
    }
    if (url.hostname !== "arisetodo.com") return route.abort().catch(() => {});
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    if (path === "/" || path === "/app" || path === "/app/") path = "/index.html";
    for (const f of [join("dist/public", path), join("dist/public", path.replace(/^\/app/, "")), "dist/public/index.html"]) {
      try { if ((await stat(f)).isFile()) return route.fulfill({ status: 200, contentType: TYPES[extname(f)] || "application/octet-stream", body: await readFile(f) }); } catch { /* next */ }
    }
    return route.fulfill({ status: 404, body: "" });
  });
}

async function closeIntro(p: Page) {
  for (let i = 0; i < 4; i++) {
    const all = p.getByRole("button", { name: /^(skip|not now|maybe later|got it|start using|no thanks|close the brief)/i });
    let clicked = false;
    for (let k = 0, n = Math.min(await all.count().catch(() => 0), 8); k < n; k++) {
      const b = all.nth(k);
      if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(250); clicked = true; break; }
    }
    if (!clicked) break;
  }
}

const browser = await webkit.launch();
async function context(signedIn: boolean, setupDone: boolean) {
  const ctx = await browser.newContext({
    viewport: { width: W, height: H }, screen: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    serviceWorkers: "block", timezoneId: "America/Chicago", colorScheme: MODE === "night" ? "dark" : "light",
  });
  await serve(ctx, signedIn);
  const session = Buffer.from(JSON.stringify({ user, token: "test-token" })).toString("base64");
  if (signedIn) await ctx.addCookies([{ name: "arise_session", value: session, domain: "arisetodo.com", path: "/" }]);
  await ctx.addInitScript(([s, night, signedIn, setupDone, lookJson]) => {
    try {
      if (signedIn) localStorage.setItem("arise_session_backup", s as string);
      const done = ["arise-walkthrough-v1:1", "arise-getting-started:1", "arise-all-access-popup:1"];
      if (setupDone) done.push("arise-duo-setup-v2:1");
      for (const k of done) localStorage.setItem(k, "1");
      localStorage.setItem("arise-brief-auto-work", "off"); localStorage.setItem("arise-brief-auto-life", "off");
      const v = night ? "1" : "0";
      localStorage.setItem("arise-night-auto", "0");
      localStorage.setItem("arise-night", v); localStorage.setItem("arise-todo-night", v); localStorage.setItem("arise-hub-night", v);
      localStorage.setItem("arise-shared-look", JSON.stringify({ ...JSON.parse(lookJson as string), night, at: "2030-01-01T00:00:00.000Z" }));
    } catch { /* fine */ }
  }, [session, MODE === "night", signedIn, setupDone, JSON.stringify(look)] as const);
  await ctx.addInitScript({ content: "window.__name = function (f) { return f; };" });
  return ctx;
}

// A blank page that reads the pictures' pixels (canvas), so the app's own page is never touched to measure it.
const labCtx = await browser.newContext();
await labCtx.addInitScript({ content: "window.__name = function (f) { return f; };" });
const lab = await labCtx.newPage();
await lab.setContent("<script>window.__name = function (f) { return f; };</script><canvas id=c></canvas>");

/** The top of the screen, from its picture: the strip behind the clock against what's drawn right below it. */
async function topCheck(png: Buffer, sat: number) {
  return lab.evaluate(async ([b64, sat, S]) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.getElementById("c") as HTMLCanvasElement; c.width = img.width; c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    const px = (x: number, y: number) => { const i = (y * img.width + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const dist = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const hex = (a: number[]) => "#" + a.map((v) => v.toString(16).padStart(2, "0")).join("");
    // Rows in the phone's own pixels (S to a point): the strip's, and two just below it.
    const yIn = Math.max(0, (sat - 3) * S), y1 = (sat + 2) * S, y2 = Math.min(img.height - 1, (sat + 5) * S);
    let n = 0, bad = 0; const strip = new Map<string, number>(), below = new Map<string, number>();
    const cols: number[] = [];
    for (let x = 2; x < img.width - 2; x++) {
      const a = px(x, yIn), b1 = px(x, y1), b2 = px(x, y2);
      if (dist(b1, b2) > 12) continue; // an edge or a letter right there
      n++;
      if (dist(a, b1) > 9) { bad++; strip.set(hex(a), (strip.get(hex(a)) || 0) + 1); below.set(hex(b1), (below.get(hex(b1)) || 0) + 1); }
      else cols.push(x);
    }
    const top = (m: Map<string, number>) => [...m.entries()].sort((p, q) => q[1] - p[1])[0]?.[0] || "";
    const share = n ? bad / n : 0;
    // A hairline where the strip meets the page (a border, a sliver of another color): a row in between that's
    // neither, across much of the width (IMG_0961, Dec 26, 2026: a light line under the clock above Spotlight's Tasks).
    let line = "";
    for (let yr = sat * S - 2; yr < (sat + 2) * S && !line; yr++) {
      let off = 0; const seen = new Map<string, number>();
      for (const x of cols) { const c = px(x, yr); if (dist(c, px(x, yIn)) > 24 && dist(c, px(x, y1)) > 24) { off++; seen.set(hex(c), (seen.get(hex(c)) || 0) + 1); } }
      if (cols.length > 40 && off / cols.length > 0.3) line = `${top(seen)} at ${(yr / S).toFixed(1)}px`;
    }
    return { two: bad >= 8 && share > 0.03, share: Math.round(share * 100) / 100, strip: top(strip), below: top(below), line };
  }, [png.toString("base64"), sat, DSF] as const);
}

/** Boxes and cut-off panels, from the page itself. */
const findBoxes = (p: Page) => p.evaluate(() => {
  const parse = (c: string): number[] | null => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
  const under = (el: Element): number[] | null => { for (let n = el.parentElement; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c[3] > 0.9) return c; } return null; };
  const dist = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const main = document.querySelector("main[data-tour]") as HTMLElement | null;
  const boxes: string[] = [], cut: string[] = [];
  const bar = document.querySelector<HTMLElement>("[data-phone-bar]");
  const barTop = bar ? bar.getBoundingClientRect().top : innerHeight;
  if (main) {
    const mw = main.getBoundingClientRect().width;
    for (const el of Array.from(main.querySelectorAll<HTMLElement>("div, section, article")).slice(0, 3000)) {
      const r = el.getBoundingClientRect();
      if (r.width < mw * 0.86 || r.height < innerHeight * 0.45) continue;
      const cs = getComputedStyle(el);
      const bg = parse(cs.backgroundColor), page = under(el);
      if (!bg || bg[3] < 0.9 || !page) continue;
      const framed = parseFloat(cs.borderTopLeftRadius) > 4 || cs.boxShadow !== "none" || parseFloat(cs.borderTopWidth) > 0;
      // The whole plugin in a box: the panel holds the plugin's own title (a big heading near its top), as Sleep
      // Score, Accountability and Chores did. A tall card inside a plugin (a form, a calendar) isn't one.
      const title = Array.from(el.querySelectorAll<HTMLElement>("h1, h2, [class*='title']")).find((h) => { const hr = h.getBoundingClientRect(); return hr.top - r.top < 140 && parseFloat(getComputedStyle(h).fontSize) >= 22 && (h.textContent || "").trim().length > 1; });
      if (dist(bg, page) > 9 && framed && title && !el.closest("[data-testid^='earshot'], video, canvas, iframe")) {
        boxes.push(`${el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}] ` : ""}${el.tagName.toLowerCase()}.${String(el.className).slice(0, 90)} ${cs.backgroundColor} on rgb(${page.slice(0, 3).join(",")})`);
        if (boxes.length >= 3) break;
      }
    }
  }
  // A panel of a set height that doesn't scroll as a page (a player, a feed), taller than the room between where it
  // starts and the bottom bar: its bottom is hidden behind the bar.
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("main[data-tour] *")).slice(0, 4000)) {
    const cs = getComputedStyle(el);
    if (cs.overflow !== "hidden" && cs.overflowY !== "hidden") continue;
    const set = !!el.style.height || /(^|\s)(h-\[|h-screen|h-\[min|min-h-\[)|dvh|vh\b/.test(String(el.className));
    if (!set) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 300 || r.width < innerWidth * 0.6) continue;
    // Only when the bar really covers it there (a pop-up over the bar isn't cut off).
    const at = document.elementFromPoint(Math.max(2, Math.min(innerWidth - 2, r.left + r.width / 2)), Math.min(innerHeight - 2, barTop + 8));
    const covered = !!at && !!bar && bar.contains(at) && !el.contains(at);
    if (covered && r.bottom > barTop + 6 && r.top < barTop) { cut.push(`${el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}] ` : ""}${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} ends ${Math.round(r.bottom - barTop)}px under the bar`); if (cut.length >= 2) break; }
  }
  return { boxes, cut };
});

async function measure(p: Page, it: Pick<Item, "part" | "name">) {
  try { await measureOnce(p, it); } catch (e) {
    results.push({ look: LOOK, mode: MODE, part: it.part, name: it.name, top: "none", boxes: [], cut: [], note: `not measured: ${String(e).slice(0, 200)}` });
    console.log(`! ${it.name}: ${String(e).slice(0, 160)}`);
  }
}
/** Words or buttons the strip behind the clock covers (a title starting under the time). */
const underClock = (p: Page, sat: number) => p.evaluate((sat) => {
  // Inside zoomed parts iPhone Safari reports positions in their own units (lib/zoomRect.ts): into the screen's.
  const t = document.createElement("div"); t.style.cssText = "position:absolute;left:-9999px;width:100px;height:1px;zoom:.5"; document.body.appendChild(t);
  const local = Math.abs(t.getBoundingClientRect().width - 100) < 25; t.remove();
  const zoomOf = (e: Element | null) => { let z = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const v = parseFloat(getComputedStyle(n).zoom); if (v > 0 && v !== 1) z *= v; } return local ? z : 1; };
  const out: string[] = [];
  const seen = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n && out.length < 3; n = walker.nextNode()) {
    const text = (n.textContent || "").trim();
    const el = n.parentElement;
    if (!el || text.length < 2 || seen.has(el)) continue;
    seen.add(el);
    const range = document.createRange(); range.selectNodeContents(n);
    const raw = range.getBoundingClientRect(), z = zoomOf(el);
    const r = { top: raw.top * z, bottom: raw.bottom * z, left: raw.left * z, right: raw.right * z, width: raw.width * z, height: raw.height * z };
    if (r.width < 4 || r.height < 6 || r.bottom <= 2 || r.top >= sat - 3 || r.right < 0 || r.left > innerWidth) continue;
    let o = 1; for (let e: Element | null = el; e; e = e.parentElement) { const cs = getComputedStyle(e); o *= Number(cs.opacity); if (cs.visibility === "hidden") o = 0; } if (o < 0.3) continue;
    if (el.closest("[aria-hidden='true'], .sr-only, #todo-boot")) continue;
    out.push(`"${text.slice(0, 40)}" ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} at ${Math.round(r.top)}-${Math.round(r.bottom)}px`);
  }
  return out;
}, sat);

/** What's drawn at the measuring point, top first, for a screen that failed. */
const stackAt = (p: Page, sat: number) => p.evaluate((sat) => Array.from(document.elementsFromPoint(100, sat + 1)).slice(0, 10).map((el) => {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  let pin = ""; for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) { const q = getComputedStyle(n).position; if (q === "fixed" || q === "sticky") { pin = q; break; } }
  return `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}] bg ${cs.backgroundColor}${cs.backgroundImage !== "none" ? " img" : ""} ${pin} pe:${cs.pointerEvents} z:${cs.zoom}`;
}), sat);

/** Waits for the strip behind the clock to stop changing (a plugin still opening), up to about 1.5s. */
async function stripSettled(p: Page) {
  let was = "";
  for (let i = 0; i < 6; i++) {
    const now = await p.evaluate(() => document.documentElement.getAttribute("data-clock-strip") || "").catch(() => "");
    if (i && now === was) return;
    was = now;
    await p.waitForTimeout(250);
  }
}

async function measureOnce(p: Page, it: Pick<Item, "part" | "name">) {
  await p.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await p.waitForTimeout(350);
  await stripSettled(p);
  const sat = await p.evaluate(() => parseFloat(getComputedStyle(document.body, "::after").height) || 0).catch(() => 0);
  if (SELFTEST) await p.evaluate(() => document.documentElement.classList.remove("clock-painted")).catch(() => {});
  const painted = await p.evaluate(() => document.documentElement.getAttribute("data-clock-strip") || "").catch(() => "");
  const file = `${LOOK}-${MODE}-${it.name.replace(/[^\w-]+/g, "_")}`;
  const r: Result = { look: LOOK, mode: MODE, part: it.part, name: it.name, top: "none", boxes: [], cut: [], painted };
  if (sat > 0) {
    const png = await p.screenshot({ clip: { x: 0, y: 0, width: W, height: Math.ceil(sat + 10) }, type: "png" });
    const t = await topCheck(png, Math.round(sat));
    r.top = t.two ? "two-tone" : "ok";
    if (!t.two && t.line) { r.top = "two-tone"; r.strip = t.strip || "(same above and below)"; r.below = `a line: ${t.line}`; r.share = 1; r.stack = await stackAt(p, Math.round(sat) - 1).catch(() => []); }
    if (t.two && painted === "transparent") {
      // The strip lets the page show itself there (a game's own drawing reaching up under the clock): what's under the
      // clock is the page's own picture, not a color laid over it.
      r.top = "see-through"; r.note = `the page's own picture under the clock (strip ${t.strip}, below ${t.below})`;
    } else if (t.two) {
      // Still there a moment later? Otherwise the strip only caught up late (a plugin that was still opening).
      await p.waitForTimeout(1200);
      const now = await p.evaluate(() => document.documentElement.getAttribute("data-clock-strip") || "").catch(() => "");
      const again = await topCheck(await p.screenshot({ clip: { x: 0, y: 0, width: W, height: Math.ceil(sat + 10) }, type: "png" }), Math.round(sat));
      if (!again.two) { r.top = "late"; r.note = `two tones at first (strip ${t.strip}, below ${t.below}), gone a moment later`; }
      else if (now === "transparent") { r.top = "see-through"; r.note = `the page's own picture under the clock, once the strip caught up (strip ${again.strip}, below ${again.below})`; }
    }
    if (t.two) { r.strip = t.strip; r.below = t.below; r.share = t.share; r.stack = await stackAt(p, Math.round(sat)).catch(() => []); }
    r.under = await underClock(p, Math.round(sat)).catch(() => []);
  } else r.note = "no strip behind the clock";
  const b = await findBoxes(p).catch(() => ({ boxes: [] as string[], cut: [] as string[] }));
  r.boxes = it.part.includes("plugin") || it.part.includes("section") || it.part === "family" ? b.boxes : [];
  r.cut = b.cut;
  if (r.top === "two-tone" || r.boxes.length || r.cut.length || r.under?.length) {
    r.shot = `${file}.jpg`;
    await p.screenshot({ path: `${OUT}/shots/${r.shot}`, type: "jpeg", quality: 60 }).catch(() => {});
  }
  results.push(r);
  // Kept as it goes, so a run that's stopped keeps what it measured.
  if (results.length % 15 === 0) await writeFile(`${OUT}/results-${LOOK}-${MODE}-${SHARD}.json`, JSON.stringify(results, null, 1)).catch(() => {});
  console.log(`${r.top === "two-tone" ? "✗ TOP" : r.top === "late" || r.top === "see-through" ? `~ ${r.top.toUpperCase()} (${r.note})` : "·"} ${it.name}${r.top === "two-tone" ? ` strip ${r.strip} / below ${r.below} (${Math.round((r.share || 0) * 100)}%) painted ${painted}` : ""}${r.boxes.length ? ` BOX ${r.boxes[0]}` : ""}${r.cut.length ? ` CUT ${r.cut[0]}` : ""}${r.under?.length ? ` UNDER ${r.under[0]}` : ""}`);
  if (r.stack?.length) for (const line of r.stack) console.log(`    ${line}`);
  if (process.env.DIAG && ONLY.length) console.log(`    diag: ${await p.evaluate(process.env.DIAG).catch((e) => String(e))}`);
}

// Signed out: the iPhone sign-in screens.
if (PARTS.includes("signin") && SHARD === 0) try {
  const ctx = await context(false, true), p = await ctx.newPage();
  await p.goto("https://arisetodo.com/", { waitUntil: "domcontentloaded", timeout: 45000 });
  await p.waitForTimeout(5000);
  await measure(p, { part: "signin", name: "signin/welcome" });
  await tap("native-continue")(p); await p.waitForTimeout(600); await measure(p, { part: "signin", name: "signin/account" });
  await tap("native-email")(p); await p.waitForTimeout(600); await measure(p, { part: "signin", name: "signin/create" });
  await tap("native-back")(p);
  await p.getByRole("button", { name: /^sign in$/i }).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(900);
  await measure(p, { part: "signin", name: "signin/email" });
  await p.getByRole("button", { name: /forgot/i }).first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(900);
  await measure(p, { part: "signin", name: "signin/forgot" });
  await ctx.close();
} catch (e) { console.log(`! sign-in: ${String(e).slice(0, 200)}`); }
// Signed in for the first time: the setup screens, one after another.
if (PARTS.includes("setup") && SHARD === 0) try {
  const ctx = await context(true, false), p = await ctx.newPage();
  await p.goto("https://arisetodo.com/#/lifehub", { waitUntil: "domcontentloaded", timeout: 45000 });
  await p.waitForTimeout(6500);
  const seen = new Set<string>();
  for (let i = 0; i < 14; i++) {
    const key = await p.evaluate(() => (document.querySelector("[data-backdrop-hold], [role='dialog']")?.textContent || "").replace(/\s+/g, " ").slice(0, 60)).catch(() => "");
    if (!key || seen.has(key)) break;
    seen.add(key);
    await measure(p, { part: "setup", name: `setup/${i + 1}` });
    const next = p.getByRole("button", { name: /^(continue|next|get started|start|skip|done|not now|maybe later|use .*|looks good|let's go|finish)/i });
    let moved = false;
    for (let k = 0, n = Math.min(await next.count().catch(() => 0), 6); k < n; k++) { const b = next.nth(k); if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 2500 }).catch(() => {}); moved = true; break; } }
    if (!moved) break;
    await p.waitForTimeout(1100);
  }
  await ctx.close();
} catch (e) { console.log(`! setup: ${String(e).slice(0, 200)}`); }

// Signed in: every screen in the parts asked for.
const work = items.filter((it) => !["signin", "setup"].includes(it.part));
if (work.length) {
  const ctx = await context(true, true);
  let p = await ctx.newPage(), lastHub = "", count = 0;
  for (const it of work) {
    try {
      if (lastHub !== it.hub || count % 40 === 0) {
        if (count) { await p.close().catch(() => {}); p = await ctx.newPage(); }
        await p.goto(`https://arisetodo.com/#/${hubPath(it.hub)}`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await p.waitForTimeout(6000);
        await closeIntro(p);
        lastHub = it.hub;
      }
      count++;
      await it.open(p);
      await closeIntro(p);
      await measure(p, it);
    } catch (e) {
      results.push({ look: LOOK, mode: MODE, part: it.part, name: it.name, top: "none", boxes: [], cut: [], note: `stopped: ${String(e).slice(0, 200)}` });
      console.log(`! ${it.name}: ${String(e).slice(0, 160)}`);
      lastHub = "";
    }
  }
  await ctx.close();
}
await browser.close();
await writeFile(`${OUT}/results-${LOOK}-${MODE}-${SHARD}.json`, JSON.stringify(results, null, 1));
const late = results.filter((r) => r.top === "late");
const bad = results.filter((r) => r.top === "two-tone"), boxes = results.filter((r) => r.boxes.length), cut = results.filter((r) => r.cut.length), under = results.filter((r) => r.under?.length);
console.log(`Done: ${results.length} screens in ${LOOK} ${MODE}. Two tones at the top: ${bad.length} (late: ${late.length}). Boxes: ${boxes.length}. Cut off: ${cut.length}. Under the clock: ${under.length}.`);

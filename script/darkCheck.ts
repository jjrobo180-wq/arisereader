// Dark mode, every page: the built app in a real browser (iPhone Safari's engine), signed in to Todo Super App with the
// server mocked, in night mode and in a dark theme. It opens every LifeHub/FamilyHub section, every WorkHub tab,
// Arise Intelligence, the Plugin Store and Customize, and measures every bit of text against what's behind it.
// Text under 3:1 (hard to read) is listed with the page, the words and both colors; crashes are listed too.
// Run by dark-check.yml; results and screenshots of every page with a problem go to the dark-check branch.
import { readFile, stat, mkdir, writeFile, appendFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { webkit, devices, type BrowserContext, type Page } from "playwright";
import { FAMILY_SECTIONS } from "../shared/familyHub";
import { HUB_TABS } from "../shared/teacherHub";
import { familySafetySample } from "./familySafetySample";

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };
const user = { id: 1, username: "jermaine", displayName: "Jermaine Robinson", role: "todo", isAdmin: false, email: "test@example.com" };
const plan = { unlimited: true, via: "admin", apps: { work: 2, life: 12, limit: null }, ai: { limit: null, used: 0, left: null } };
const base = JSON.parse(await readFile("script/fixtures/duo-workspace.json", "utf8"));
const OUT = process.env.SCREENS || "screens";
const SKIP = new Set(["home", "linked", "notifications", "reader", "family"]);
const LIFE = (FAMILY_SECTIONS as readonly string[]).filter((s) => !SKIP.has(s));
const WORK = (HUB_TABS as readonly string[]).filter((t) => !["reader", "admin", "arise"].includes(t));
// DARK_LOOKS=all (or a list): every look at night instead, each with its pop-ups (the owner, Dec 31, 2026: "for all the
// themes make sure they work in dark mode, all the tasks, popups, notifications, words everything").
const ALL_LOOKS = ["quiet", "lilac", "rail", "side", "spotlight", "simple", "launcher", "marquee", "circle", "words", "store", "classic"];
const LOOKS = !process.env.DARK_LOOKS ? [] : process.env.DARK_LOOKS === "all" ? ALL_LOOKS : process.env.DARK_LOOKS.split(",").map((x) => x.trim()).filter(Boolean);
const MODES: { id: string; theme: string; night: boolean; look?: string }[] = LOOKS.length
  ? LOOKS.map((look) => ({ id: `night-${look}`, theme: "classic", night: true, look }))
  : [{ id: "night", theme: "classic", night: true }, { id: "studio", theme: "studio", night: false }];

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/results.txt`, "");
const note = (s: string) => { console.log(s); void appendFile(`${OUT}/results.txt`, s + "\n"); };
let problems = 0, crashes = 0;

async function serve(ctx: BrowserContext, label: string, theme: string, look?: string) {
  let saved = structuredClone(base);
  saved.family = { ...saved.family, sections: Object.fromEntries(LIFE.map((s) => [s, true])), layout: { ...(saved.family.layout || {}), theme, ...(look ? { menuLook: look, night: true } : {}), lookAt: "2030-01-01T00:00:00.000Z" } };
  let updatedAt = "2026-11-13T16:23:15.371Z";
  await ctx.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (b: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.hostname === "arisetodo.com" && url.pathname.startsWith("/api/")) {
      const p = url.pathname;
      if (p === "/api/client-error") { crashes++; note(`CRASH ${label}: ${String(req.postData() || "").slice(0, 600)}`); return json({ ok: true }); }
      if (p === "/api/me") return json(user);
      if (p === "/api/todo-plan") return json(plan);
      if (p === "/api/arise-todo/workspace") {
        if (req.method() === "PUT") { saved = (req.postDataJSON() as any).workspace; updatedAt = new Date(Date.parse(updatedAt) + 1000).toISOString(); return json({ success: true, updatedAt }); }
        if (url.searchParams.get("since") === updatedAt) return json({ unchanged: true, updatedAt });
        return json({ workspace: saved, updatedAt });
      }
      if (p === "/api/family-safety") return json(familySafetySample());
      if (p === "/api/arise-todo/asks") return json({ asks: [] });
      if (p === "/api/profile-links") return json({ mine: [], withMe: [], myEmail: user.email, requests: [] });
      if (req.method() !== "GET") return json({ ok: true });
      return json({});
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

/** Every visible bit of text whose color is under 3:1 against the solid color behind it. */
const audit = (page: Page) => page.evaluate(() => {
  const parse = (c: string): number[] | null => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const mix = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const behind = (el: Element): number[] | null => {
    const layers: number[][] = [];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null; // a picture or gradient: can't tell
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; }
    }
    let out = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) out = mix(layers[i], out);
    return out;
  };
  const found: { text: string; ratio: number; fg: string; bg: string; where: string }[] = [];
  const seen = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent || "").trim();
    if (text.length < 2 || !/[A-Za-z0-9]/.test(text)) continue;
    const el = n.parentElement!;
    if (el.closest("[aria-hidden='true'], script, style, svg, .sr-only, [hidden]")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight * 3) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || Number(cs.opacity) < 0.3) continue;
    let o = 1; for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); if (o < 0.3) continue;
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
    found.push({ text: text.slice(0, 60), ratio: Math.round(ratio * 100) / 100, fg: `rgb(${fg.slice(0, 3).map(Math.round).join(",")})`, bg: `rgb(${bg.slice(0, 3).map(Math.round).join(",")})`, where: `${tid ? `[${tid}] ` : ""}${el.tagName.toLowerCase()}.${String(el.className).slice(0, 120)}` });
    if (found.length >= 25) break;
  }
  return found;
});

/** At night: big boxes still painted light (a white card, sheet or pop-up left in day colors). */
const lightAreas = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const parse = (c: string) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { l: (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255, a: p.length > 3 ? p[3] : 1 }; };
  for (const el of Array.from(document.querySelectorAll("body *"))) {
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 44 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.5) continue;
    const c = parse(cs.backgroundColor);
    if (!c || c.a < 0.85 || c.l < 0.8) continue;
    if (el.closest("img, video, canvas, iframe, [data-light-ok], [data-picture]")) continue;
    const tid = el.closest("[data-testid]")?.getAttribute("data-testid") || "";
    out.push(`${Math.round(r.width)}x${Math.round(r.height)} ${el.tagName.toLowerCase()}${tid ? ` [${tid}]` : ""} "${(el.textContent || "").trim().slice(0, 40)}" ${cs.backgroundColor}`);
    if (out.length >= 8) break;
  }
  return out;
});

const closePopups = async (page: Page) => {
  for (let i = 0; i < 5; i++) {
    const b = page.getByRole("button", { name: /^(close|skip|not now|maybe later|got it|done|start using|later|no thanks)/i }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(300); } else break;
  }
};

const report = async (page: Page, mode: string, where: string) => {
  const found = await audit(page).catch((e) => { note(`${mode} ${where}: couldn't check (${String(e).slice(0, 120)})`); return []; });
  if (mode.startsWith("night")) {
    const light = await lightAreas(page).catch(() => [] as string[]);
    if (light.length) { problems += light.length; note(`\n${mode} · ${where} · ${light.length} light at night`); for (const l of light) note(`  LIGHT ${l}`); await page.screenshot({ path: `${OUT}/${mode}-${where.replace(/[^\w-]+/g, "_")}-light.png` }).catch(() => {}); }
  }
  if (!found.length) return;
  problems += found.length;
  note(`\n${mode} · ${where} · ${found.length} hard to read`);
  for (const f of found) note(`  ${f.ratio}:1  "${f.text}"  text ${f.fg} on ${f.bg}  ${f.where}`);
  await page.screenshot({ path: `${OUT}/${mode}-${where.replace(/[^\w-]+/g, "_")}.png` }).catch(() => {});
};

for (const mode of MODES) {
  const browser = await webkit.launch();
  const { defaultBrowserType: _e, ...size } = devices["iPhone 14"] as any;
  const ctx = await browser.newContext({ ...size, serviceWorkers: "block", timezoneId: "America/Denver" });
  await serve(ctx, mode.id, mode.theme, mode.look);
  const session = Buffer.from(JSON.stringify({ user, token: "test-token" })).toString("base64");
  await ctx.addCookies([{ name: "arise_session", value: session, domain: "arisetodo.com", path: "/" }]);
  await ctx.addInitScript(([s, night, theme, look]) => {
    try {
      localStorage.setItem("arise_session_backup", s as string);
      for (const k of ["arise-walkthrough-v1:1", "arise-duo-setup-v2:1", "arise-getting-started:1", "arise-all-access-popup:1"]) localStorage.setItem(k, "1");
      localStorage.setItem("arise-night", night ? "1" : "0"); localStorage.setItem("arise-todo-night", night ? "1" : "0"); localStorage.setItem("arise-hub-night", night ? "1" : "0");
      localStorage.setItem("arise-shared-look", JSON.stringify({ theme, night, ...(look ? { menuLook: look } : {}), at: "2030-01-01T00:00:00.000Z" }));
    } catch { /* fine */ }
  }, [session, mode.night, mode.theme, mode.look ?? ""] as const);
  // tsx keeps function names with a helper (__name) that the page doesn't have: give it one.
  await ctx.addInitScript({ content: "window.__name = function (f) { return f; };" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { crashes++; note(`CRASH ${mode.id}: ${String(e?.message || e).slice(0, 300)}`); });
  try {
    await page.goto("https://arisetodo.com/app#/to-do?go=home", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(7000);
    await closePopups(page);
    await report(page, mode.id, "life-home");
    // The pop-ups: the bell, Quick add, You and search.
    for (const [name, sel] of [["bell", '[data-testid="notification-bell"]'], ["quickadd", '[data-testid$="tab-add"]'], ["you", '[data-testid$="tab-you"]'], ["search", '[data-testid="marquee-search"], [data-testid="hub-search-open"], [data-testid$="tab-search"], [aria-label="Search"]']] as const) {
      const b = page.locator(sel).first();
      if (!(await b.isVisible().catch(() => false))) continue;
      await b.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(900);
      await report(page, mode.id, `life-${name}`);
      await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(300);
      if (name === "quickadd" || name === "you") await b.click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(300); await closePopups(page);
    }
    for (const s of LIFE) {
      await page.evaluate((id) => { location.hash = `#/to-do?go=${id}&t=${Date.now()}`; }, s);
      await page.waitForTimeout(1300);
      await closePopups(page);
      if (await page.getByText("Something went wrong").first().isVisible().catch(() => false)) { crashes++; note(`CRASH ${mode.id} life-${s}: the page showed "Something went wrong"`); await page.screenshot({ path: `${OUT}/${mode.id}-CRASH-life-${s}.png` }).catch(() => {}); await page.goto("https://arisetodo.com/app#/to-do?go=home"); await page.waitForTimeout(5000); continue; }
      await report(page, mode.id, `life-${s}`);
    }
    // Arise Intelligence, the Plugin Store and Customize.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("arise-ai-open", { detail: { text: "" } })));
    await page.waitForTimeout(1500);
    await report(page, mode.id, "ai-chat");
    await page.keyboard.press("Escape").catch(() => {});
    await page.getByRole("button", { name: /^close/i }).first().click().catch(() => {});
    await page.evaluate(() => { sessionStorage.setItem("arise_plugin_store", "1"); location.hash = `#/to-do?go=home&s=${Date.now()}`; });
    await page.reload(); await page.waitForTimeout(6000); await closePopups(page);
    await report(page, mode.id, "plugin-gallery");
    // WorkHub: every tab.
    for (const t of WORK) {
      await page.evaluate((tab) => { sessionStorage.setItem("workhub_last_tab_1", tab); }, t);
      await page.goto(`https://arisetodo.com/app#/workhub?t=${Date.now()}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3500);
      await closePopups(page);
      if (await page.getByText("Something went wrong").first().isVisible().catch(() => false)) { crashes++; note(`CRASH ${mode.id} work-${t}: the page showed "Something went wrong"`); continue; }
      await report(page, mode.id, `work-${t}`);
    }
  } catch (e) { note(`${mode.id}: stopped early: ${String(e).slice(0, 300)}`); }
  await browser.close();
}
note(`\nDone: ${problems} hard-to-read bits of text, ${crashes} crashes.`);

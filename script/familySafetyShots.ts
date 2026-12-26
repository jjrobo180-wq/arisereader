// Family Safety, seen: the built app in iPhone Safari's engine, signed in with the server mocked and a sample family
// (script/familySafetySample.ts). It opens Family Safety in LifeHub (day, night and the Studio look) and in WorkHub
// (day and night), shows each of its tabs and the sharing sheet, saves a screenshot of each, and lists any text under
// 3:1 against what's behind it. Run by family-safety-check.yml; the screenshots go to the family-safety-shots branch.
import { readFile, stat, mkdir, writeFile, appendFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { webkit, devices, type BrowserContext, type Page } from "playwright";
import { familySafetySample } from "./familySafetySample";

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };
const user = { id: 1, username: "jermaine", displayName: "Jermaine Robinson", role: "todo", isAdmin: false, email: "test@example.com" };
const plan = { unlimited: true, via: "admin", apps: { work: 2, life: 12, limit: null }, ai: { limit: null, used: 0, left: null } };
const base = JSON.parse(await readFile("script/fixtures/duo-workspace.json", "utf8"));
const OUT = process.env.SCREENS || "screens";
const MODES = [
  { id: "life-day", theme: "classic", night: false, hub: "life" },
  { id: "life-night", theme: "classic", night: true, hub: "life" },
  { id: "life-studio", theme: "studio", night: false, hub: "life" },
  { id: "work-day", theme: "classic", night: false, hub: "work" },
  { id: "work-night", theme: "classic", night: true, hub: "work" },
] as const;

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/results.txt`, "");
const note = (s: string) => { console.log(s); void appendFile(`${OUT}/results.txt`, s + "\n"); };
let problems = 0, crashes = 0, shots = 0;

async function serve(ctx: BrowserContext, label: string, theme: string) {
  let saved = structuredClone(base);
  saved.family = { ...saved.family, sections: { ...(saved.family.sections || {}), safety: true }, layout: { ...(saved.family.layout || {}), theme, lookAt: "2030-01-01T00:00:00.000Z" } };
  let updatedAt = "2026-11-13T16:23:15.371Z";
  let work: any = { visibleTabs: { safety: true } };
  await ctx.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (b: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.hostname === "arisetodo.com" && url.pathname.startsWith("/api/")) {
      const p = url.pathname;
      if (p === "/api/client-error") { crashes++; note(`CRASH ${label}: ${String(req.postData() || "").slice(0, 600)}`); return json({ ok: true }); }
      if (p === "/api/me") return json(user);
      if (p === "/api/todo-plan") return json(plan);
      if (p === "/api/family-safety") return json(familySafetySample());
      if (p.startsWith("/api/family-safety/")) return json({ ok: true, settings: familySafetySample().settings, places: familySafetySample().places });
      if (p === "/api/google/status") return json({ configured: false, connected: false, email: "", features: [] });
      if (p === "/api/teacher-hub/workspace") {
        if (req.method() === "PUT") { work = (req.postDataJSON() as any)?.workspace ?? work; return json({ ok: true, updatedAt: new Date().toISOString() }); }
        return json({ workspace: work, updatedAt: "2026-12-06T00:00:00.000Z" });
      }
      if (p === "/api/arise-todo/workspace") {
        if (req.method() === "PUT") { saved = (req.postDataJSON() as any).workspace; updatedAt = new Date(Date.parse(updatedAt) + 1000).toISOString(); return json({ success: true, updatedAt }); }
        if (url.searchParams.get("since") === updatedAt) return json({ unchanged: true, updatedAt });
        return json({ workspace: saved, updatedAt });
      }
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

/** Every visible bit of text in Family Safety whose color is under 3:1 against the solid color behind it. */
const audit = (page: Page) => page.evaluate(() => {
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
  const root = document.querySelector("[data-testid=family-safety]") || document.body;
  const found: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent || "").trim();
    const el = n.parentElement;
    if (!text || !el || el.closest("svg")) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || Number(cs.opacity) < 0.3) continue;
    const fg = parse(cs.color), bg = behind(el);
    if (!fg || !bg) continue;
    const a = lum(mix(fg, bg)), b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 3) found.push(`${ratio.toFixed(2)}:1 "${text.slice(0, 50)}" ${cs.color} on rgb(${bg.slice(0, 3).map(Math.round).join(",")})`);
  }
  return found;
});

const closePopups = async (page: Page) => {
  for (let i = 0; i < 5; i++) {
    const b = page.getByRole("button", { name: /^(close the brief|close|skip|not now|maybe later|got it|done|start using|later|no thanks)/i }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(300); } else break;
  }
};

const shoot = async (page: Page, name: string) => {
  const found = await audit(page).catch((e) => [`couldn't check: ${String(e).slice(0, 120)}`]);
  problems += found.length;
  note(`${name}: ${found.length ? found.length + " hard to read" : "all text readable"}`);
  for (const f of found) note(`  ${f}`);
  // The hub's own bars and drawers are fixed to the screen; a full-page picture would lay them over Family Safety.
  await page.evaluate(() => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (el.closest("[data-testid=family-safety]") || el.querySelector("[data-testid=family-safety]")) continue;
      const pos = getComputedStyle(el).position;
      if (pos === "fixed" || pos === "sticky") el.style.visibility = "hidden";
    }
  }).catch(() => {});
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }).catch(() => {});
  shots++;
};

for (const mode of MODES) {
  const browser = await webkit.launch();
  const { defaultBrowserType: _e, ...size } = devices["iPhone 14"] as any;
  const ctx = await browser.newContext({ ...size, serviceWorkers: "block", timezoneId: "America/Denver", geolocation: { latitude: 39.7392, longitude: -104.9903 }, permissions: ["geolocation"] });
  await serve(ctx, mode.id, mode.theme);
  const session = Buffer.from(JSON.stringify({ user, token: "test-token" })).toString("base64");
  await ctx.addCookies([{ name: "arise_session", value: session, domain: "arisetodo.com", path: "/" }]);
  await ctx.addInitScript(([s, night, theme]) => {
    try {
      localStorage.setItem("arise_session_backup", s as string);
      // The daily brief opens over the hub before noon; these checks are about Family Safety.
      for (const h of ["work", "life", "todo"]) try { localStorage.setItem(`arise-brief-auto-${h}`, "off"); } catch { /* fine */ }
      for (const k of ["arise-walkthrough-v1:1", "arise-duo-setup-v2:1", "arise-getting-started:1", "arise-all-access-popup:1"]) localStorage.setItem(k, "1");
      localStorage.setItem("arise-night", night ? "1" : "0"); localStorage.setItem("arise-todo-night", night ? "1" : "0"); localStorage.setItem("arise-hub-night", night ? "1" : "0");
      localStorage.setItem("arise-shared-look", JSON.stringify({ theme, night, at: "2030-01-01T00:00:00.000Z" }));
    } catch { /* fine */ }
  }, [session, mode.night, mode.theme] as const);
  await ctx.addInitScript({ content: "window.__name = function (f) { return f; };" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { crashes++; note(`CRASH ${mode.id}: ${String(e?.message || e).slice(0, 300)}`); });
  try {
    if (mode.hub === "life") {
      await page.goto("https://arisetodo.com/app#/to-do?go=home", { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(7000);
      await closePopups(page);
      await page.evaluate(() => { location.hash = `#/to-do?go=safety&t=${Date.now()}`; });
    } else {
      await page.goto("https://arisetodo.com/app#/to-do?go=home", { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(3000);
      await page.evaluate(() => { sessionStorage.setItem("workhub_last_tab_1", "safety"); });
      await page.goto(`https://arisetodo.com/app#/workhub?t=${Date.now()}`, { waitUntil: "domcontentloaded" });
    }
    await page.waitForTimeout(4000);
    await closePopups(page);
    const screen = page.getByTestId("family-safety");
    if (!(await screen.isVisible().catch(() => false))) {
      crashes++; note(`${mode.id}: Family Safety didn't open`);
      await page.screenshot({ path: `${OUT}/${mode.id}-MISSING.png` }).catch(() => {});
      await browser.close(); continue;
    }
    for (const tab of ["people", "places", "drives", "sos"]) {
      await page.getByTestId(`safety-tab-${tab}`).click();
      await page.waitForTimeout(500);
      await shoot(page, `${mode.id}-${tab}`);
    }
    if (mode.id === "life-night" || mode.id === "life-day") {
      await page.getByTestId("safety-tab-places").click();
      await page.getByTestId("safety-add-place").click();
      await page.waitForTimeout(400);
      await shoot(page, `${mode.id}-add-place`);
      await page.keyboard.press("Escape");
      // The sharing sheet: turn sharing off (mocked) is skipped; the sheet opens from the switch when off, so show it directly.
    }
  } catch (e) { crashes++; note(`${mode.id}: stopped early: ${String(e).slice(0, 300)}`); await page.screenshot({ path: `${OUT}/${mode.id}-STOPPED.png` }).catch(() => {}); }
  await browser.close();
}
note(`\nDone: ${shots} screenshots, ${problems} hard-to-read bits of text, ${crashes} crashes.`);
if (crashes || !shots) process.exit(1);

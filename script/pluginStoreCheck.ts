// The Plugin Store in a real browser (iPhone Safari's engine and Chrome on a computer): the built app
// (dist/public) signed in to Todo Super App with the server mocked. It opens the gallery, checks its menu,
// Premium, Games, a category, searches ("final grade", "gift dates", "docs", "health lite"), clears the
// search, and opens a plugin's page. Run by plugin-store-check.yml; results go to the plugin-store-check branch.
import { readFile, stat, mkdir, writeFile, appendFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium, webkit, devices, type BrowserContext, type Page } from "playwright";

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg" };
const user = { id: 1, username: "jermaine", displayName: "Jermaine Robinson", role: "todo", isAdmin: false, email: "test@example.com" };
const plan = { unlimited: true, via: "admin", apps: { work: 2, life: 12, limit: null }, ai: { limit: null, used: 0, left: null } };
const base = JSON.parse(await readFile("script/fixtures/duo-workspace.json", "utf8"));
const OUT = process.env.SCREENS || "screens";

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/results.txt`, "");
const note = (s: string) => { console.log(s); void appendFile(`${OUT}/results.txt`, s + "\n"); };

async function serve(ctx: BrowserContext, label: string) {
  let saved = structuredClone(base), updatedAt = "2026-11-13T16:23:15.371Z";
  await ctx.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    const json = (b: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.hostname === "arisetodo.com" && url.pathname.startsWith("/api/")) {
      const p = url.pathname;
      if (p === "/api/client-error") { note(`${label}: CRASH REPORT ${String(req.postData() || "").slice(0, 1200)}`); return json({ ok: true }); }
      if (p === "/api/me") return json(user);
      if (p === "/api/todo-plan") return json(plan);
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

const closePopups = async (page: Page) => {
  for (let i = 0; i < 5; i++) {
    const b = page.getByRole("button", { name: /^(close|skip|not now|maybe later|got it|done|start using|later|no thanks)/i }).first();
    if (await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await page.waitForTimeout(400); } else break;
  }
};
for (const [label, engine, opts] of [["iphone", webkit, devices["iPhone 14"]], ["desktop", chromium, { viewport: { width: 1366, height: 900 } }]] as const) {
  const browser = await engine.launch();
  const { defaultBrowserType: _e, ...size } = opts as any;
  const ctx = await browser.newContext({ ...size, serviceWorkers: "block", timezoneId: "America/Denver" });
  await serve(ctx, label);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e?.message || e).slice(0, 300)));
  const session = Buffer.from(JSON.stringify({ user, token: "test-token" })).toString("base64");
  await ctx.addCookies([{ name: "arise_session", value: session, domain: "arisetodo.com", path: "/" }]);
  await page.addInitScript((s) => {
    try {
      localStorage.setItem("arise_session_backup", s);
      for (const k of ["arise-walkthrough-v1:1", "arise-duo-setup-v2:1", "arise-getting-started:1", "arise-all-access-popup:1"]) localStorage.setItem(k, "1");
      sessionStorage.setItem("arise_plugin_store", "1");
    } catch { /* fine */ }
  }, session);
  const shot = (n: string, full = false) => page.screenshot({ path: `${OUT}/${label}-${n}.png`, fullPage: full });
  try {
    await page.goto("https://arisetodo.com/app#/to-do?go=home", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(6000);
    if (!(await page.getByTestId("plugin-store").isVisible().catch(() => false))) {
      await closePopups(page);
      // Open it the way a person does: the Plugins button in the bottom bar (or the menu's Plugin Store).
      const btn = page.getByRole("button", { name: /^(plugins|plugin store)$/i }).first();
      if (await btn.isVisible().catch(() => false)) await btn.click(); else await page.getByText(/^Plugins$/).first().click().catch(() => {});
      await page.waitForTimeout(1500);
      if (!(await page.getByTestId("plugin-store").isVisible().catch(() => false))) {
        const gallery = page.getByText(/^(Plugin Store|Get more plugins|Browse plugins|Add plugins)/i).first();
        if (await gallery.isVisible().catch(() => false)) { await gallery.click(); await page.waitForTimeout(1500); }
      }
      await shot("0-opening");
    }
    const store = page.getByTestId("plugin-store");
    // The first-time tip covers the posters until it's closed.
    await page.getByRole("button", { name: /^got it$/i }).first().click({ timeout: 3000 }).catch(() => {});
    const tab = async (id: string) => { await page.getByTestId(`store-tab-${id}`).click(); await page.waitForTimeout(600); };
    const posters = async (n = 4) => (await page.getByTestId("store-grid").locator("li .store-poster-type").allTextContents()).slice(0, n).join(" | ");
    note(`${label}: gallery open: ${await store.isVisible().catch(() => false)}; menu: ${(await page.getByTestId("store-tabs").locator("button").allTextContents()).join(" / ")}`);
    note(`${label}: rows: ${(await page.locator('[data-testid^="poster-row-"] h2').allTextContents()).join(" | ")}`);
    await shot("1-home");
    await tab("premium"); note(`${label}: Premium shelves: ${(await page.getByTestId("store-group").allTextContents()).join(" | ")}`); await shot("2-premium");
    await tab("games"); note(`${label}: Game shelves: ${(await page.getByTestId("store-group").allTextContents()).join(" | ")}`); await shot("3-games");
    await tab("categories"); note(`${label}: categories: ${(await page.getByTestId("store-category").locator(".store-poster-type").allTextContents()).join(", ")}`);
    await page.getByTestId("store-category").getByRole("button", { name: "School & study" }).click(); await page.waitForTimeout(600);
    note(`${label}: ${(await page.getByTestId("store-page-title").textContent())?.trim()}: ${await posters()}`);
    await shot("4-shelf");
    if (label === "iphone") await page.getByTestId("store-search-btn").click();
    const search = page.getByTestId("plugin-search");
    for (const q of ["final grade", "gift dates", "docs", "podcast", "health lite", "period"]) {
      await search.fill(q); await page.waitForTimeout(500);
      note(`${label}: search "${q}": ${(await page.getByTestId("plugin-results-title").textContent().catch(() => ""))?.trim()} [${await posters(3)}]`);
      if (q === "final grade") await shot("5-search");
    }
    await page.getByTestId("plugin-search-clear").click(); await page.waitForTimeout(400);
    note(`${label}: cleared: search empty ${await search.inputValue() === ""}, back to the page ${await page.getByTestId("store-listing").isVisible()}`);
    await search.fill("final grade"); await page.waitForTimeout(400);
    await page.getByTestId("store-grid").locator("li button").first().click(); await page.waitForTimeout(800);
    note(`${label}: detail: ${(await page.getByTestId("plugin-detail").locator("h2").first().textContent().catch(() => ""))} · ${(await page.getByTestId("plugin-detail-kind").textContent().catch(() => ""))}`);
    await shot("6-detail");
    // Escape closes the page, then clears the search.
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    note(`${label}: Escape: detail closed ${!(await page.getByTestId("plugin-detail").isVisible().catch(() => false))}, search cleared ${await search.inputValue() === ""}, gallery still open ${await store.isVisible()}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    note(`${label}: sideways scroll: ${wide ? "YES (bad)" : "none"}`);
  } catch (e) {
    note(`${label}: FAILED ${String((e as Error)?.message || e).slice(0, 400)}`);
    await shot("error").catch(() => {});
  }
  note(`${label}: page errors: ${errors.length ? errors.join(" || ") : "none"}`);
  await browser.close();
}

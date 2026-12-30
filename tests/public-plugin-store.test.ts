// The Plugin Store for visitors (Dec 8, 2026): every plugin, no sign-in, live from the server; Add asks for a free
// account and the hub opens on that plugin after.
// Run with: npx tsx --test tests/public-plugin-store.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publicPlugins, publicTemplates } from "../server/publicStore";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";
import { GUEST_PLUGIN_KEY, takeGuestPlugin } from "../client/src/lib/guestPlugin";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the public catalog: every plugin once, none retired or teacher-only, with what the page shows", () => {
  const all = publicPlugins();
  assert.ok(all.length > 400, `${all.length} plugins`);
  const names = all.map((p) => p.name.toLowerCase());
  assert.equal(new Set(names).size, names.length, "each once");
  for (const p of all) {
    assert.ok(p.name && p.tagline && p.shelf && /^#[0-9a-f]{6}$/i.test(p.color), p.id);
    assert.ok(p.hub === "life" || p.hub === "work");
  }
  assert.ok(all.some((p) => p.name === "Budget & Money" && p.tier === "premium"));
  assert.ok(all.some((p) => p.featured), "Picked by Arise has plugins");
  const t = publicTemplates(STARTER_TEMPLATES);
  assert.equal(t.length, STARTER_TEMPLATES.length);
  assert.ok(t.every((x) => x.kind === "template" && x.id.startsWith("tpl:")), "Templates added on the server show too");
});

test("the route is public (no sign-in) and registered; the page reads it live", () => {
  const routes = read("server/routes.ts"), html = read("client/public/plugin-store/index.html");
  assert.match(routes, /registerPublicStoreRoutes\(app, \{ templates:/);
  assert.match(read("server/publicStore.ts"), /app\.get\("\/api\/store\/public", async \(_req, res\)/, "no auth middleware");
  assert.match(html, /fetch\("\/api\/store\/public"/);
  assert.match(html, /You're looking around as a guest\. Everything here is free to browse\./);
  assert.match(html, /"Make a free account and " \+ p\.name \+ " opens in your " \+ HUB\[p\.hub\]/);
  assert.match(html, /localStorage\.setItem\(KEY, JSON\.stringify\(\{ id: picked\.id, hub: picked\.hub/);
  assert.match(html, /\.textContent = /, "text is set as text, never as HTML");
  assert.ok(!/innerHTML/.test(html));
});

test("the homepage links to it, search engines know it, and the iPhone app leaves it out", () => {
  assert.match(read("client/public/educator.html"), /<nav class="[^"]*\bnav-links\b[^"]*" id="navLinks" aria-label="Main navigation"><a href="\/plugin-store\/">Plugin Store<\/a>/);
  assert.match(read("server/index.ts"), /\{ path: "\/plugin-store\/", lastmod: "2026-12-1\d", priority: "0\.9" \}/);
  assert.match(read(".github/scripts/prune_todo_bundle.sh"), /\n  plugin-store( plugin-shots)?\n/);
});

test("after signing up, the hub opens the Plugin Store on the plugin they picked, once", () => {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
  const now = Date.parse("2026-12-08T12:00:00Z");
  mem.set(GUEST_PLUGIN_KEY, JSON.stringify({ id: "life-flashcards", hub: "life", name: "Flashcards", at: now - 3600e3 }));
  assert.equal(takeGuestPlugin("work", now), null, "WorkHub leaves a LifeHub plugin for LifeHub");
  assert.deepEqual(takeGuestPlugin("life", now), { id: "life-flashcards" });
  assert.equal(takeGuestPlugin("life", now), null, "once");
  mem.set(GUEST_PLUGIN_KEY, JSON.stringify({ id: "tpl:habits", hub: "life", name: "Habits", at: now }));
  assert.deepEqual(takeGuestPlugin("life", now), { id: null }, "a Template opens the store");
  mem.set(GUEST_PLUGIN_KEY, JSON.stringify({ id: "x", hub: "life", name: "X", at: now - 4 * 864e5 }));
  assert.equal(takeGuestPlugin("life", now), null, "too old");
  const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx");
  assert.match(life, /const g = takeGuestPlugin\("life"\); if \(!g\) return; if \(g\.id\) setStoreOpenApp\(g\.id\); setStore\(true\);/);
  assert.match(work, /const g = takeGuestPlugin\("work"\); if \(!g\) return; if \(g\.id\) setStoreOpenApp\(g\.id\); setStore\(true\);/);
});

// Dec 10, 2026, the owner: "also add plugin marketplace on plugin store". Visitors see what people sell (listed only,
// made safe like the gallery), a Marketplace chip and shelf, and a banner to start selling.
test("the Marketplace on the public Plugin Store: listed plugins and templates, safe, with who sells them and the price", async () => {
  const { publicMarket } = await import("../server/creatorStore");
  const { publicMarketItems, renderStorePage, MARKET_SHELF } = await import("../server/publicStore");
  const { createMemoryKv } = await import("../server/fitKv");
  const { cleanCreatorDef } = await import("../shared/creatorStore");
  const kv = createMemoryKv();
  const def = cleanCreatorDef({ kind: "files", name: "Family Budget", tagline: "A monthly budget for the whole family", description: "Every bill and paycheck, with monthly totals.", features: ["Monthly totals", "Bills list"],
    files: [{ key: "u/1/0123456789abcdef.xlsx", name: "Budget.xlsx", size: 2048 }], link: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123/edit" }).def;
  const base = { owner: 1, handle: "sheetsbyme", def, price: 199, createdAt: 1, updatedAt: 1, publishedAt: 5, buyers: 3, ratingSum: 9, ratingCount: 2, reports: [] };
  await kv.set("creator:plugin:u-aaaaaaaaaaaa", { ...base, id: "u-aaaaaaaaaaaa", status: "live" });
  await kv.set("creator:plugin:u-bbbbbbbbbbbb", { ...base, id: "u-bbbbbbbbbbbb", status: "review" });
  await kv.set("creator:index", [{ id: "u-aaaaaaaaaaaa", owner: 1, status: "live" }, { id: "u-bbbbbbbbbbbb", owner: 1, status: "review" }]);
  const m = await publicMarket(kv);
  assert.deepEqual(m.map((x) => x.id), ["u-aaaaaaaaaaaa"], "only what's listed");
  assert.equal(m[0].cents, 199);
  const json = JSON.stringify(m);
  assert.ok(!json.includes("0123456789abcdef") && !json.includes("/copy") && !json.includes("docs.google.com"), "never where files are kept or the Google link");
  const items = publicMarketItems(m);
  assert.deepEqual([items[0].kind, items[0].shelf, items[0].by, items[0].files], ["market", MARKET_SHELF, "sheetsbyme", ["Budget.xlsx (Excel)", "Google Sheet: your own copy"]]);
  const page = renderStorePage(read("client/public/plugin-store/index.html"), items);
  assert.ok(page.includes('<span class="badge cost">$1.99</span>'));

  const html = read("client/public/plugin-store/index.html");
  assert.match(html, /\{ id: "@market", label: "Marketplace" \+ \(mk \? " · " \+ mk : ""\) \}/);
  assert.match(html, /if \(chip === "@market"\) return drawMarket\(v\);/);
  assert.match(html, /drawMarketBlock\(v\);/, "a Marketplace shelf on Today");
  assert.match(html, /"If you made it, you can sell it\."/);
  assert.match(html, /sell\.href = "\/app#\/signin\?create";/);
  assert.match(html, /picked\.kind === "market"\) return;/, "a Marketplace pick doesn't open a hub plugin after sign-up");
  assert.ok(!html.includes('href="/#jobs"') && !html.includes('href="/#life"'), "no links to homepage sections that are gone");
});

test("the server feeds the Marketplace to visitors and lets it keep its own file storage (the old put/url helper broke uploads)", () => {
  const routes = read("server/routes.ts");
  assert.match(routes, /market: \(\) => publicMarket\(\)/);
  const call = routes.slice(routes.indexOf("registerCreatorRoutes(app, authMiddleware"), routes.indexOf("registerTalkRoutes(app"));
  assert.ok(!/\bfiles:/.test(call) && !/\braw,/.test(call), "creatorStore's supabaseCreatorFiles is used");
});

test("Home and Pricing from other pages stay on the homepage in a full-screen browser (only the Home Screen app goes to sign-in)", () => {
  const home = read("client/public/educator.html");
  assert.match(home, /standalone = window\.navigator\.standalone === true \|\| window\.matchMedia\("\(display-mode: standalone\)"\)\.matches;/);
  assert.ok(!/display-mode: fullscreen\)"\)\.matches/.test(home), "a full-screen browser window is not the Home Screen app");
});

test("the website's Plugin Store has Arise Arcade: the games in a section of their own (Dec 16, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const { publicPlugins } = await import("../server/publicStore");
  const games = publicPlugins().filter((p) => p.tier === "game");
  assert.equal(games.length, 61, "every game is on the website: the arcade's 47, Haven City, the 8 Road trip games and the 5 action games");
  const page = readFileSync("client/public/plugin-store/index.html", "utf8");
  assert.match(page, /\{ id: "@arcade", label: "Arise Arcade · " \+ gm \}/, "its own tab");
  assert.match(page, /if \(chip === "@arcade"\) return drawArcade\(v\);/);
  assert.match(page, /drawArcadeBlock\(v\);\n\s+drawMarketBlock\(v\);/, "a row on Today");
  assert.match(page, /if \(p\.kind !== "market" && p\.tier !== "game"\) count\[p\.shelf\]/, "games aren't scattered among the other shelves");
  assert.match(page, /p\.tier === "game" \? el\("span", "badge game", "GAME"\)/);
});

test("the Todo Super App home page has no Families link (the owner, Dec 16, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const home = readFileSync("client/public/educator.html", "utf8");
  assert.ok(!/>Families<\/a>/.test(home), "neither the top menu nor the footer");
});

// Dec 22, 2026, the owner: the Plugin Store's "background color and colors match the new homepage".
test("the Plugin Store is in the homepage's white look", () => {
  const store = read("client/public/plugin-store/index.html");
  assert.match(store, /html\{color-scheme:light;/);
  assert.match(store, /--bg:#ffffff;[^}]*--acc:#5b3df5/);
  assert.match(store, /family=Inter:wght@400;500;600;700;800&family=Inter\+Tight:wght@600;700;800/);
  assert.doesNotMatch(store, /#f59e0b|#0b0b0d|#131317|Poppins/i, "none of the dark page's amber, black or Poppins");
  assert.match(store, /<a class="logo" href="\/" aria-label="Todo Super App home"><img src="\/home-v2\/img\/app-icon\.png"/, "the homepage's header");
  assert.match(store, /<meta name="theme-color" content="#ffffff">/);
});

test("arisetodo.com on a phone (Dec 22, 2026): light like a computer, a one-line banner, phones not stretched", () => {
  const html = readFileSync("client/public/educator.html", "utf8");
  assert.ok(html.includes(":root{color-scheme:light;") && !html.includes("color-scheme:light dark"));
  assert.ok(html.includes(".ann .w{flex-wrap:nowrap;") && !html.includes('Get <span class="lgw">Todo Super App </span>free →'));
  assert.ok(html.includes(".cta .ph{display:flex;justify-content:center;align-items:flex-start;") && html.includes(".cta .ph img{width:44%;height:auto;"));
});

test("arisetodo.com phone look, prototype 7 (Dec 22, 2026): no Get free in the banner, square menu, shorter line", () => {
  const html = readFileSync("client/public/educator.html", "utf8");
  const banner = html.slice(html.indexOf('id="reading-gift"'), html.indexOf("</aside>", html.indexOf('id="reading-gift"')));
  assert.ok(banner.length > 0 && !banner.includes("/app#/signin?create"));
  // Dec 24, 2026, the owner: the line "Meals to banking to Docs…" comes out of the hero
  assert.ok(!html.includes("Meals to banking to Docs: 600+ plugins in one free app, made for every kind of job."));
  assert.ok(html.includes(".mtog{width:42px;height:42px;margin-right:0;border:1.5px solid var(--ink);border-radius:10px}"));
  assert.ok(html.includes("@media(max-width:600px){.nr .btn{display:none}"));
});

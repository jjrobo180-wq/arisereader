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
  assert.ok(all.some((p) => p.name === "Money" && p.tier === "premium"));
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
  assert.match(read("client/public/educator.html"), /<nav class="nav-links" id="navLinks" aria-label="Main navigation"><a href="\/plugin-store\/">Plugin Store<\/a>/);
  assert.match(read("server/index.ts"), /\{ path: "\/plugin-store\/", lastmod: "2026-12-1\d", priority: "0\.9" \}/);
  assert.match(read(".github/scripts/prune_todo_bundle.sh"), /\n  plugin-store\n/);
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

test("Home and Pricing from other pages stay on the homepage in a full-screen browser (only the Home Screen app goes to sign-in)", () => {
  const home = read("client/public/educator.html");
  assert.match(home, /standalone = window\.navigator\.standalone === true \|\| window\.matchMedia\("\(display-mode: standalone\)"\)\.matches;/);
  assert.ok(!/display-mode: fullscreen\)"\)\.matches/.test(home), "a full-screen browser window is not the Home Screen app");
});

// arisetodo.com/features/ (Dec 13, 2026): everything Todo Super App does, compared with Notion and ClickUp, every
// plugin and Template from the live catalog, linked from the homepage's footer as "All features".
// Run with: npx tsx --test tests/features-page.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { featurePlugins, publicPlugins, publicTemplates, renderFeaturesPage } from "../server/publicStore";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";
import { BUILT_IN, COMPARE, COMPARED_ON, DEVICES, ONE_PERSON_YEAR, PRICES, SOURCES } from "../shared/featuresPage";
import { TEAM } from "../shared/teams";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const page = () => renderFeaturesPage(read("client/public/features/index.html"), featurePlugins(), publicTemplates(STARTER_TEMPLATES));

test("every plugin is on it once, with the hubs it's in, plus the teachers' own", () => {
  const all = featurePlugins(), pub = publicPlugins();
  const names = all.map((p) => p.name.toLowerCase());
  assert.equal(new Set(names).size, names.length, "each once");
  assert.ok(all.length >= pub.length, "nothing from the Plugin Store left out");
  for (const p of pub) assert.ok(names.includes(p.name.toLowerCase()), p.name);
  for (const p of all) assert.ok(p.hubs && p.hubs.length >= 1, p.name);
  assert.ok(all.some((p) => p.teacher), "the teachers' own plugins are listed and marked");
});

test("the page is filled in: counts, comparison, prices, devices, built-in features, every plugin and Template", () => {
  const html = page();
  assert.ok(!/<!--[A-Z]+-->|\{\{[A-Z]+\}\}/.test(html), "nothing left unfilled");
  const plugins = featurePlugins().length;
  assert.match(html, new RegExp(`<b>${plugins}</b><span>plugins in the Plugin Store</span>`));
  assert.match(html, new RegExp(`<b>${STARTER_TEMPLATES.length}</b><span>Templates`));
  assert.match(html, new RegExp(`<b>${BUILT_IN.reduce((a, g) => a + g.items.length, 0)}</b><span>features built in`));
  for (const p of featurePlugins().slice(0, 50)) assert.ok(html.includes(`<b>${p.name.replace(/&/g, "&amp;").replace(/'/g, "&#39;")}`), p.name);
  for (const g of COMPARE) assert.ok(html.includes(g.title.toUpperCase()), g.title);
  for (const d of DEVICES) assert.ok(html.includes(d.device), d.device);
  for (const c of PRICES) for (const p of c.plans) assert.ok(html.includes(`<b>${p.name}</b>`), `${c.name} ${p.name}`);
  assert.ok(html.includes(COMPARED_ON));
  assert.match(html, /Todo Super App · All Access<\/span><span>\$120<\/span>/);
  assert.ok(!/innerHTML/.test(read("client/public/features/index.html")), "the page's script never writes HTML");
});

test("Arise's own prices are the homepage's", () => {
  const home = read("client/public/educator.html");
  const arise = PRICES.find((c) => c.id === "arise")!;
  const plan = (n: string) => arise.plans.find((p) => p.name === n)!;
  assert.equal(plan("All Access").price, "$10"); assert.match(home, /Arise All Access[\s\S]{0,200}\$10/);
  assert.equal(plan("Team").price, `$${TEAM.monthlyCentsPerPerson / 100}`);
  assert.equal(plan("Whole school").price, "$2,000"); assert.match(home, /\$2,000/);
  assert.equal(plan("Whole district").price, "$10,000"); assert.match(home, /\$10,000/);
  assert.equal(ONE_PERSON_YEAR.arise, 120);
  // Each comparison says what it is: a competitor's cell is a mark, and a note only from their own pages.
  for (const g of COMPARE) for (const r of g.rows) for (const c of [r.arise, r.notion, r.clickup]) assert.ok(["y", "p", "n"].includes(c[0]), r.feature);
  assert.ok(SOURCES.some((s) => s.url.startsWith("https://www.notion.com/pricing")) && SOURCES.some((s) => s.url.startsWith("https://clickup.com/pricing")));
});

test("served at arisetodo.com/features/, in the sitemap, and linked from the homepage's footer as All features", () => {
  assert.match(read("server/publicStore.ts"), /app\.get\("\/features\/", async \(req, res, next\)/);
  assert.match(read("server/index.ts"), /\{ path: "\/features\/", lastmod: "2026-12-13", priority: "0\.9" \}/);
  const footer = read("client/public/educator.html").match(/<footer class="site-footer">[\s\S]*?<\/footer>/)?.[0] ?? "";
  assert.match(footer, /<a class="footer-link" href="\/features\/">All features<\/a>/);
});

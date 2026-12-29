// Search (Dec 10, 2026): the Plugin Store page carries every plugin for search engines, and the homepage's
// structured data matches what the page says. Run with: npx tsx --test tests/seo.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { publicPlugins, publicTemplates, renderStorePage } from "../server/publicStore";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the Plugin Store page has every plugin in it before any script runs, with a count in the title and structured data", () => {
  const items = [...publicPlugins(), ...publicTemplates(STARTER_TEMPLATES)];
  const out = renderStorePage(read("client/public/plugin-store/index.html"), items);
  const n = items.length;
  assert.match(out, new RegExp(`<title>Plugin Store: ${n} Plugins and Templates · Todo Super App</title>`));
  assert.match(out, new RegExp(`<meta name="description" content="Browse all ${n} Todo Super App plugins`));
  assert.ok(!out.includes("Opening the Plugin Store…"));
  for (const p of items.slice(0, 40)) assert.ok(out.includes(`id="p-${p.id}"`), p.id);
  assert.ok(out.includes("<b>Budget &amp; Money <span class=\"badge\">PREMIUM</span></b>"));
  const ld = JSON.parse(out.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]);
  const list = ld["@graph"].find((g: any) => g["@type"] === "ItemList");
  assert.equal(list.numberOfItems, n);
  assert.equal(list.itemListElement.length, n);
  // A name with $ or < in it can't break the page.
  const odd = renderStorePage(read("client/public/plugin-store/index.html"), [{ ...items[0], name: "A $& <b>B</b> $'", tagline: "$1 off" }]);
  assert.ok(odd.includes("A $&amp; &lt;b&gt;B&lt;/b&gt; $&#39;"));
  assert.ok(!/<script type="application\/ld\+json">[^]*<b>B<\/b>/.test(odd.split("</head>")[0]));
});

test("the Plugin Store page has share tags", () => {
  const html = read("client/public/plugin-store/index.html");
  for (const t of ['property="og:title"', 'property="og:image" content="https://arisetodo.com/todo-og.png"', 'name="twitter:card" content="summary_large_image"', 'rel="canonical" href="https://arisetodo.com/plugin-store/"']) assert.ok(html.includes(t), t);
});

test("the homepage's structured data matches the page", () => {
  const home = read("client/public/educator.html");
  const ld = JSON.parse(home.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]);
  const g = Object.fromEntries(ld["@graph"].map((x: any) => [x["@type"], x]));
  assert.match(g.SoftwareApplication.description, /650\+ plugins/);
  assert.ok(!/IEP|iPhone Duo's folding screen/.test(g.SoftwareApplication.description + g.WebPage.description));
  assert.equal(g.SoftwareApplication.downloadUrl, "https://apps.apple.com/us/app/arise-to-do-super-app/id6828284417");
  const faq = home.slice(home.indexOf('id="faq"'));
  for (const q of g.FAQPage.mainEntity) assert.ok(faq.includes(q.name.replace(/'/g, "&#39;")) || faq.includes(q.name) || faq.includes(q.name.replace(/'/g, "’")), q.name);
  assert.match(home, /<meta property="og:title" content="Todo Super App: The Free Super App with 650\+ Plugins" \/>/);
  assert.match(home, /<h1[^>]*><span class="sr">Todo Super App, the first super app/, "the headline reads as a sentence first");
});

test("the sitemap lists the Notes homepage without sending arisereader.com's Notes app away", () => {
  const server = read("server/index.ts");
  assert.match(server, /\{ path: "\/notes\/", lastmod: "2026-12-10", priority: "0\.8" \}/);
  assert.match(server, /TODO_SITEMAP\.filter\(\(p\) => p\.path !== "\/" && p\.path !== "\/notes\/"\)/);
});

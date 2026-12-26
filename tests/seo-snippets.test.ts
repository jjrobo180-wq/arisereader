// Search snippets for arisereader.com and arisetodo.com (Nov 26, 2026): every page in either sitemap has a
// title and description Google shows whole, a canonical on its own site, a share image and structured data.
// Run with: npx tsx --test tests/seo-snippets.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const server = readFileSync("server/index.ts", "utf8");
const todo = [...server.split("const TODO_SITEMAP")[1].split("];")[0].matchAll(/\{ path: "([^"]+)"/g)].map((m) => m[1]);
const reader = [...readFileSync("client/public/sitemap.xml", "utf8").matchAll(/<loc>https:\/\/www\.arisereader\.com([^<]+)<\/loc>/g)].map((m) => m[1]);
import { publicPlugins, publicTemplates, renderStorePage } from "../server/publicStore";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";
// The file each address serves: /notes/ is notes-landing.html (server/index.ts), and the Plugin Store page is filled
// in by the server with every plugin and its structured data (server/publicStore.ts), so it is checked as served.
// /cooked/ and /cooked-pt/ are cooked-landing.html and cooked-pt-landing.html (server/index.ts, COOKED_SITES).
const TODO_FILES: Record<string, string> = { "/notes/": "notes-landing.html", "/cooked/": "cooked-landing.html", "/cooked-pt/": "cooked-pt-landing.html" };
const fileFor = (site: string, p: string) => p === "/" ? `client/public/${site === "todo" ? "educator" : "reader-landing"}.html` : site === "todo" && TODO_FILES[p] ? `client/public/${TODO_FILES[p]}` : `client/public${p}index.html`;
const served = (site: string, p: string, f: string) => site === "todo" && p === "/plugin-store/"
  ? renderStorePage(readFileSync(f, "utf8"), [...publicPlugins(), ...publicTemplates(STARTER_TEMPLATES)])
  : readFileSync(f, "utf8");

for (const [site, pages, host] of [["todo", todo, "https://arisetodo.com"], ["reader", reader, "https://www.arisereader.com"]] as const) {
  test(`${site}: every sitemap page is ready for search`, () => {
    assert.ok(pages.length >= (site === "todo" ? 8 : 10), `${site} sitemap has ${pages.length} pages`); // To Do lost its old /for/ pages on Dec 8
    for (const p of pages) {
      const f = fileFor(site, p);
      assert.ok(existsSync(f), f);
      const h = served(site, p, f);
      const title = (h.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/&amp;/g, "&").trim();
      const desc = h.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
      assert.ok(title.length >= 20 && title.length <= 65, `${p} title is ${title.length} characters: ${title}`);
      assert.ok(desc.length >= 70 && desc.length <= 160, `${p} description is ${desc.length} characters`);
      assert.match(h, new RegExp(`rel="canonical" href="${host.replace(/\./g, "\\.")}${p.replace(/\//g, "\\/")}"`), `${p} canonical`);
      assert.match(h, /property="og:image"/, `${p} share image`);
      assert.match(h, /application\/ld\+json/, `${p} structured data`);
    }
  });
}

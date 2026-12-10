// The Plugin Store for visitors (arisetodo.com/plugin-store/, Dec 8, 2026): anyone can look at every plugin
// without signing in. GET /api/store/public sends the live catalog, built from shared/pluginStore.ts when the
// server starts and from the Templates added on the server (server/hubTemplates.ts), so a new plugin or
// Template shows up for visitors as soon as it's in, with no change to the page.
import type { Express } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { galleryName, pluginShelf, pluginTier, pluginsFor, type Plugin } from "../shared/pluginStore";
import type { HubTemplateDef } from "../shared/hubTemplates";
import { fileKindLabel, priceLabel } from "../shared/creatorStore";
import type { PublicMarketItem } from "./creatorStore";

export type PublicPlugin = {
  id: string; hub: "life" | "work"; name: string; tagline: string; description: string; features: string[];
  icon: string; color: string; shelf: string; tier: "premium" | "mini"; featured?: true; price?: number; kind: "plugin" | "template" | "market";
  /** Marketplace (Dec 10, 2026): who sells it, what it costs (US cents), and what's in a template. */
  by?: string; cents?: number; files?: string[];
};
export const MARKET_SHELF = "Marketplace";

/** The Marketplace's listed plugins and templates, for visitors (server/creatorStore.ts publicMarket). */
export function publicMarketItems(list: PublicMarketItem[]): PublicPlugin[] {
  return list.map((m) => ({
    id: m.id, hub: "life" as const, name: m.name, tagline: m.tagline, description: m.description, features: m.features.slice(0, 6), icon: m.icon,
    color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#6e5ae0", shelf: MARKET_SHELF, tier: "mini" as const, kind: "market" as const, by: m.handle, cents: m.cents,
    files: [...m.files.map((f) => `${f.name} (${fileKindLabel(f.name)})`), ...(m.linkKind ? [`${m.linkKind}: your own copy`] : [])].slice(0, 12),
  }));
}

/** Every plugin a visitor can add, once each (the same plugin in LifeHub and WorkHub shows once, LifeHub's first). */
export function publicPlugins(): PublicPlugin[] {
  const seen = new Set<string>();
  const out: PublicPlugin[] = [];
  const all: Plugin[] = [...pluginsFor("life", { teacher: false }), ...pluginsFor("work", { teacher: false })];
  for (const p of all) {
    if (p.retired || p.teacherOnly) continue;
    const name = galleryName(p.name);
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({
      id: p.id, hub: p.hub, name, tagline: p.tagline, description: p.description, features: p.features.slice(0, 6),
      icon: p.icon, color: p.color, shelf: pluginShelf(p), tier: pluginTier(p), kind: "plugin",
      ...(p.featured ? { featured: true as const } : {}), ...(p.premium ? { price: p.premium.priceMonthly } : {}),
    });
  }
  return out;
}

export function publicTemplates(templates: HubTemplateDef[]): PublicPlugin[] {
  return templates.map((t) => ({
    id: `tpl:${t.id}`, hub: t.hubs.includes("work") && !t.hubs.includes("life") ? "work" as const : "life" as const, name: t.name, tagline: t.tagline,
    description: t.description, features: [], icon: t.icon, color: t.color, shelf: "Templates", tier: "mini" as const, kind: "template" as const,
  }));
}

const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** The Plugin Store page with every plugin already in it, for search engines and for anyone before the script
 *  runs (Dec 10, 2026, search). The page's script draws the store over it as before. Each shelf gets a heading
 *  and each plugin its name and one line, and the title, description and structured data carry the count. */
export function renderStorePage(html: string, items: PublicPlugin[]): string {
  const n = items.length;
  const shelves = new Map<string, PublicPlugin[]>();
  for (const p of items) { if (!shelves.has(p.shelf)) shelves.set(p.shelf, []); shelves.get(p.shelf)!.push(p); }
  const order = [...shelves.keys()].sort((a, b) => shelves.get(b)!.length - shelves.get(a)!.length);
  const tile = (p: PublicPlugin) => `<span class="tile" style="background:${/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#6e5ae0"}" aria-hidden="true">${esc(p.name.replace(/^Arise\s+/, "").charAt(0).toUpperCase())}</span>`;
  const list = order.map((shelf) => `<section class="ssr"><h2 class="shelf"><span>${esc(shelf)}</span></h2><ul class="grid3">${shelves.get(shelf)!.map((p) =>
    `<li class="small" id="p-${esc(p.id)}">${tile(p)}<div class="t"><b>${esc(p.name)}${p.kind === "market" ? ` <span class="badge cost">${esc(priceLabel(p.cents ?? 0).toUpperCase())}</span>` : p.kind === "template" ? ' <span class="badge tpl">TEMPLATE</span>' : p.tier === "premium" ? ' <span class="badge">PREMIUM</span>' : ""}</b><span class="d">${esc(p.tagline)}</span></div></li>`).join("")}</ul></section>`).join("");
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", "@id": "https://arisetodo.com/plugin-store/", url: "https://arisetodo.com/plugin-store/", name: `Arise To Do Plugin Store: ${n} plugins and Templates`,
        description: `Browse all ${n} Arise To Do plugins, Premium apps and Templates: meal tracking, workouts, budgets, Docs, Sheets, Slides, email, classroom tools and more. Free to look, free to start.`,
        isPartOf: { "@id": "https://arisetodo.com/#site" }, about: { "@id": "https://arisetodo.com/#app" }, mainEntity: { "@id": "https://arisetodo.com/plugin-store/#list" } },
      { "@type": "ItemList", "@id": "https://arisetodo.com/plugin-store/#list", name: "Arise To Do plugins", numberOfItems: n,
        itemListElement: items.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, description: p.tagline, url: `https://arisetodo.com/plugin-store/#${encodeURIComponent(p.id)}` })) },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Arise To Do", item: "https://arisetodo.com/" },
        { "@type": "ListItem", position: 2, name: "Plugin Store", item: "https://arisetodo.com/plugin-store/" } ] },
    ],
  };
  const json = JSON.stringify(ld).replace(/</g, "\\u003c");
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>Plugin Store: ${n} Plugins and Templates · Arise To Do</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="Browse all ${n} Arise To Do plugins, Premium apps and Templates, from meal tracking and budgets to Docs, Sheets, Slides and classroom tools. No account needed to look.">`)
    .replace("</head>", () => `<script type="application/ld+json">${json}</script>\n</head>`)
    .replace('<p class="wait">Opening the Plugin Store…</p>', () => list)
    .replace('placeholder="Search plugins"', `placeholder="Search ${n} plugins"`);
}

export function registerPublicStoreRoutes(app: Express, deps: { templates(): Promise<HubTemplateDef[]>; market?(): Promise<PublicMarketItem[]> }) {
  const plugins = publicPlugins();
  const catalog = async () => {
    let templates: PublicPlugin[] = [], market: PublicPlugin[] = [];
    try { templates = publicTemplates(await deps.templates()); } catch { /* the plugins alone */ }
    try { market = publicMarketItems((await deps.market?.()) ?? []); } catch { /* without the Marketplace */ }
    return [...plugins, ...templates, ...market];
  };
  app.get("/api/store/public", async (_req, res) => {
    const items = await catalog();
    res.set("Cache-Control", "public, max-age=300").json({ count: items.length, items });
  });
  // The page itself, with the catalog in it (renderStorePage). Built at most every 5 minutes.
  let page: { at: number; html: string } | null = null;
  app.get("/plugin-store/", async (req, res, next) => {
    if (!req.originalUrl.split("?")[0].endsWith("/plugin-store/")) return next();
    try {
      if (!page || Date.now() - page.at > 300_000) {
        const file = process.env.NODE_ENV === "production"
          ? path.resolve(__dirname, "public", "plugin-store", "index.html")
          : path.resolve(process.cwd(), "client", "public", "plugin-store", "index.html");
        page = { at: Date.now(), html: renderStorePage(await readFile(file, "utf8"), await catalog()) };
      }
      res.set("Cache-Control", "public, max-age=300").type("html").send(page.html);
    } catch { next(); }
  });
}

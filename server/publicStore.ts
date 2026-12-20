// The Plugin Store for visitors (arisetodo.com/plugin-store/, Dec 8, 2026): anyone can look at every plugin
// without signing in. GET /api/store/public sends the live catalog, built from shared/pluginStore.ts when the
// server starts and from the Templates added on the server (server/hubTemplates.ts), so a new plugin or
// Template shows up for visitors as soon as it's in, with no change to the page.
import type { Express } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { galleryName, pluginShelf, pluginTier, pluginsFor, type Plugin, type PluginTier } from "../shared/pluginStore";
import type { HubTemplateDef } from "../shared/hubTemplates";
import { fileKindLabel, priceLabel } from "../shared/creatorStore";
import type { PublicMarketItem } from "./creatorStore";
import { BUILT_IN, COMING, COMPARE, COMPARED_ON, DEVICES, ONE_PERSON_YEAR, PRICES, SOURCES, type Cell } from "../shared/featuresPage";

export type PublicPlugin = {
  id: string; hub: "life" | "work"; name: string; tagline: string; description: string; features: string[];
  icon: string; color: string; shelf: string; tier: PluginTier; featured?: true; price?: number; kind: "plugin" | "template" | "market";
  /** Marketplace (Dec 10, 2026): who sells it, what it costs (US cents), and what's in a template. */
  by?: string; cents?: number; files?: string[];
  /** All features page (Dec 13, 2026): the hubs it's offered in, and whether only teachers see it. */
  hubs?: ("life" | "work")[]; teacher?: true;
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
      { "@type": "CollectionPage", "@id": "https://arisetodo.com/plugin-store/", url: "https://arisetodo.com/plugin-store/", name: `Todo Super App Plugin Store: ${n} plugins and Templates`,
        description: `Browse all ${n} Todo Super App plugins, Premium plugins and Templates: meal tracking, workouts, budgets, Docs, Sheets, Slides, email, classroom tools and more. Free to look, free to start.`,
        isPartOf: { "@id": "https://arisetodo.com/#site" }, about: { "@id": "https://arisetodo.com/#app" }, mainEntity: { "@id": "https://arisetodo.com/plugin-store/#list" } },
      { "@type": "ItemList", "@id": "https://arisetodo.com/plugin-store/#list", name: "Todo Super App plugins", numberOfItems: n,
        itemListElement: items.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, description: p.tagline, url: `https://arisetodo.com/plugin-store/#${encodeURIComponent(p.id)}` })) },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Todo Super App", item: "https://arisetodo.com/" },
        { "@type": "ListItem", position: 2, name: "Plugin Store", item: "https://arisetodo.com/plugin-store/" } ] },
    ],
  };
  const json = JSON.stringify(ld).replace(/</g, "\\u003c");
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>Plugin Store: ${n} Plugins and Templates · Todo Super App</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="Browse all ${n} Todo Super App plugins, Premium plugins and Templates: meal tracking, budgets, Docs, Sheets, Slides and classroom tools. No account needed.">`)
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
  // arisetodo.com/features/: the All features page (renderFeaturesPage), linked from the homepage's footer.
  const features = featurePlugins();
  let featuresPage: { at: number; html: string } | null = null;
  app.get("/features/", async (req, res, next) => {
    if (!req.originalUrl.split("?")[0].endsWith("/features/")) return next();
    try {
      if (!featuresPage || Date.now() - featuresPage.at > 300_000) {
        const file = process.env.NODE_ENV === "production"
          ? path.resolve(__dirname, "public", "features", "index.html")
          : path.resolve(process.cwd(), "client", "public", "features", "index.html");
        let templates: PublicPlugin[] = [], market: PublicPlugin[] = [];
        try { templates = publicTemplates(await deps.templates()); } catch { /* the plugins alone */ }
        try { market = publicMarketItems((await deps.market?.()) ?? []); } catch { /* without the Marketplace */ }
        featuresPage = { at: Date.now(), html: renderFeaturesPage(await readFile(file, "utf8"), [...features, ...market], templates) };
      }
      res.set("Cache-Control", "public, max-age=300").type("html").send(featuresPage.html);
    } catch { next(); }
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

// ─── arisetodo.com/features/ (Dec 13, 2026) ──────────────────────────────────────────────────────────────────────
// The All features page: everything Todo Super App does, compared with Notion and ClickUp (shared/featuresPage.ts),
// with every plugin and Template from the live catalog filled in here, so it never falls behind the Plugin Store.

/** Every plugin for the All features page: the public ones, the hubs each is offered in, and the teachers' own. */
export function featurePlugins(): PublicPlugin[] {
  const hubsOf = new Map<string, Set<"life" | "work">>();
  for (const hub of ["life", "work"] as const) for (const p of pluginsFor(hub, { teacher: true })) {
    if (p.retired) continue;
    const k = galleryName(p.name).toLowerCase();
    if (!hubsOf.has(k)) hubsOf.set(k, new Set());
    hubsOf.get(k)!.add(hub);
  }
  const out: PublicPlugin[] = publicPlugins().map((p) => ({ ...p, hubs: [...(hubsOf.get(p.name.toLowerCase()) ?? new Set([p.hub]))].sort() }));
  const seen = new Set(out.map((p) => p.name.toLowerCase()));
  for (const hub of ["work", "life"] as const) for (const p of pluginsFor(hub, { teacher: true })) {
    const name = galleryName(p.name);
    if (p.retired || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ id: p.id, hub: p.hub, name, tagline: p.tagline, description: p.description, features: p.features.slice(0, 6), icon: p.icon, color: p.color,
      shelf: pluginShelf(p), tier: pluginTier(p), kind: "plugin", teacher: true, hubs: [...(hubsOf.get(name.toLowerCase()) ?? new Set([p.hub]))].sort() });
  }
  return out;
}

const MARK: Record<Cell[0], { sym: string; label: string }> = { y: { sym: "✓", label: "Yes" }, p: { sym: "", label: "Partly" }, n: { sym: "–", label: "No" } };
const cellHtml = (c: Cell, n: number) => `<div class="cell"><span class="m ${c[0]}" role="img" aria-label="${MARK[c[0]].label}">${MARK[c[0]].sym}</span>${c[1] ? `<span>${esc(c[1].replace("PLUGINS", String(n)))}</span>` : ""}</div>`;
const hubLabel = (h?: ("life" | "work")[]) => !h || !h.length ? "" : h.length === 2 ? "LifeHub, FamilyHub and WorkHub" : h[0] === "life" ? "LifeHub and FamilyHub" : "WorkHub";
const tileHtml = (p: PublicPlugin) => `<span class="tile" style="background:${/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#6e5ae0"}" aria-hidden="true">${esc(p.name.replace(/^Arise\s+/, "").charAt(0).toUpperCase())}</span>`;
const itemHtml = (p: PublicPlugin) => {
  const badge = p.kind === "market" ? `<span class="badge mk">${esc(priceLabel(p.cents ?? 0).toUpperCase())}</span>` : p.kind === "template" ? '<span class="badge tpl">TEMPLATE</span>'
    : `${p.tier === "premium" ? '<span class="badge">PREMIUM</span>' : ""}${p.teacher ? '<span class="badge tch">TEACHERS</span>' : ""}`;
  const where = p.kind === "market" ? (p.by ? `Sold by ${p.by}` : "Marketplace") : hubLabel(p.hubs);
  return `<li>${tileHtml(p)}<div><b>${esc(p.name)}${badge}</b><span class="d">${esc(p.tagline)}</span>${where ? `<span class="h">${esc(where)}</span>` : ""}</div></li>`;
};

/** The All features page with everything in it. */
export function renderFeaturesPage(html: string, plugins: PublicPlugin[], templates: PublicPlugin[]): string {
  const n = plugins.length, t = templates.length;
  const builtIn = BUILT_IN.reduce((a, g) => a + g.items.length, 0);
  const head = (first: string) => `<thead><tr><th scope="col">${first}</th><th scope="col" class="us">Todo Super App</th><th scope="col">Notion</th><th scope="col">ClickUp</th></tr></thead>`;
  const cols = '<colgroup><col class="f"><col><col><col></colgroup>';
  const compare = `<div class="scroll"><table class="ctable">${cols}${head("Feature")}<tbody>${COMPARE.map((g) => `<tr class="g"><th colspan="4" scope="colgroup">${esc(g.title.toUpperCase())}</th></tr>${g.rows.map((r) =>
    `<tr><td class="f">${esc(r.feature)}</td><td class="us">${cellHtml(r.arise, n)}</td><td>${cellHtml(r.notion, n)}</td><td>${cellHtml(r.clickup, n)}</td></tr>`).join("")}`).join("")}</tbody></table></div>`;
  const devices = `<table class="ctable">${cols}${head("Device")}<tbody>${DEVICES.map((r) =>
    `<tr><td class="f">${esc(r.device)}</td><td class="us">${cellHtml(r.arise, n)}</td><td>${cellHtml(r.notion, n)}</td><td>${cellHtml(r.clickup, n)}</td></tr>`).join("")}</tbody></table>`;
  const prices = `<div class="pgrid">${PRICES.map((c) => `<div class="pcol${c.id === "arise" ? " us" : ""}"><h3>${esc(c.name)}</h3>${c.plans.map((p) =>
    `<div class="plan"><div class="row"><b>${esc(p.name)}</b><span class="price">${esc(p.price)}</span></div>${p.per ? `<div class="per">${esc(p.per)}</div>` : ""}${p.note ? `<div class="pn">${esc(p.note)}</div>` : ""}<ul>${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}${c.extras.map((x) => `<p class="extras">${esc(x)}</p>`).join("")}</div>`).join("")}</div>`;
  const most = Math.max(ONE_PERSON_YEAR.arise, ONE_PERSON_YEAR.notion, ONE_PERSON_YEAR.clickup);
  const bars: [string, number, boolean][] = [["Todo Super App · All Access", ONE_PERSON_YEAR.arise, true], ["Notion · Business (its Recommended plan)", ONE_PERSON_YEAR.notion, false], ["ClickUp · Business (its Most Popular plan)", ONE_PERSON_YEAR.clickup, false]];
  const year = `<h3 style="margin-top:28px;font-size:20px">One person, one year, paid monthly</h3><div class="year">${bars.map(([label, v, us]) =>
    `<div class="bar${us ? " us" : ""}"><div class="t"><span>${esc(label)}</span><span>$${v}</span></div><div class="track"><div class="fill" style="width:${Math.round((v / most) * 100)}%"></div></div></div>`).join("")}</div>`;
  const builtin = `<div class="bgrid">${BUILT_IN.map((g) => `<div class="bgroup"><h3>${esc(g.title)}</h3><ul>${g.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div>`;
  const shelves = new Map<string, PublicPlugin[]>();
  for (const p of plugins) { if (!shelves.has(p.shelf)) shelves.set(p.shelf, []); shelves.get(p.shelf)!.push(p); }
  const order = [...shelves.keys()].sort((a, b) => shelves.get(b)!.length - shelves.get(a)!.length);
  const list = order.map((s) => `<div class="shelf" data-name="${esc(s)}"><h3>${esc(s)} <small>${shelves.get(s)!.length}</small></h3><ul class="plist">${shelves.get(s)!
    .slice().sort((a, b) => (a.tier === b.tier ? a.name.localeCompare(b.name) : a.tier === "premium" ? -1 : 1)).map(itemHtml).join("")}</ul></div>`).join("");
  const tpl = `<ul class="plist" style="margin-top:22px">${templates.slice().sort((a, b) => a.name.localeCompare(b.name)).map(itemHtml).join("")}</ul>`;
  const coming = `<div class="cgrid">${COMING.map((c) => `<div><b>${esc(c.name)}</b><p>${esc(c.detail)}</p></div>`).join("")}</div>`;
  const sources = `<ul>${SOURCES.map((x) => `<li><a href="${esc(x.url)}" rel="noopener">${esc(x.name)}</a></li>`).join("")}</ul>`;
  const ld = { "@context": "https://schema.org", "@type": "WebPage", "@id": "https://arisetodo.com/features/", url: "https://arisetodo.com/features/",
    name: "All features · Todo Super App", description: `Everything Todo Super App does: ${builtIn} built-in features, ${n} plugins and ${t} Templates, compared with Notion and ClickUp.`,
    isPartOf: { "@id": "https://arisetodo.com/#site" }, about: { "@id": "https://arisetodo.com/#app" } };
  const fill: Record<string, string> = { "<!--COMPARE-->": compare, "<!--DEVICES-->": devices, "<!--PRICES-->": prices, "<!--YEAR-->": year, "<!--BUILTIN-->": builtin,
    "<!--PLUGINS-->": list, "<!--TEMPLATES-->": tpl, "<!--COMING-->": coming, "<!--SOURCES-->": sources };
  let out = html;
  for (const [k, v] of Object.entries(fill)) out = out.replace(k, () => v);
  return out
    .replace(/\{\{PLUGINS\}\}/g, String(n)).replace(/\{\{TEMPLATES\}\}/g, String(t)).replace(/\{\{BUILTIN\}\}/g, String(builtIn)).replace(/\{\{DATE\}\}/g, esc(COMPARED_ON))
    .replace("</head>", () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n</head>`);
}


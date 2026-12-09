// The Plugin Store for visitors (arisetodo.com/plugin-store/, Dec 8, 2026): anyone can look at every plugin
// without signing in. GET /api/store/public sends the live catalog, built from shared/pluginStore.ts when the
// server starts and from the Templates added on the server (server/hubTemplates.ts), so a new plugin or
// Template shows up for visitors as soon as it's in, with no change to the page.
import type { Express } from "express";
import { galleryName, pluginShelf, pluginTier, pluginsFor, type Plugin } from "../shared/pluginStore";
import type { HubTemplateDef } from "../shared/hubTemplates";

export type PublicPlugin = {
  id: string; hub: "life" | "work"; name: string; tagline: string; description: string; features: string[];
  icon: string; color: string; shelf: string; tier: "premium" | "mini"; featured?: true; price?: number; kind: "plugin" | "template";
};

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

export function registerPublicStoreRoutes(app: Express, deps: { templates(): Promise<HubTemplateDef[]> }) {
  const plugins = publicPlugins();
  app.get("/api/store/public", async (_req, res) => {
    let templates: PublicPlugin[] = [];
    try { templates = publicTemplates(await deps.templates()); } catch { /* the plugins alone */ }
    const items = [...plugins, ...templates];
    res.set("Cache-Control", "public, max-age=300").json({ count: items.length, items });
  });
}

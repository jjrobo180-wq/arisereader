// Templates in the Plugin Store (shared/hubTemplates.ts), served from here so a new one reaches every hub
// and every phone the next time the gallery opens, with no app update: they're data, drawn by screens the app
// already has.
//
// GET  /api/templates          everyone: the starter templates (shared/hubTemplatesStarter.ts) with the ones
//                              added here; one added here with a starter's id replaces it, and a hidden id is left out.
// PUT  /api/templates/:id      the admin: add or change one template (its version goes up).
// DELETE /api/templates/:id    the admin: take one out of the gallery (copies people made are theirs and stay).
//
// Saved in the settings table as "hub_templates" ({ added: [...], hidden: [...] }).
//
// The Plugin Store's layout (shared/storeLayout.ts) lives here too, the same way:
// GET  /api/store/layout        everyone (kept 2 minutes): the top card, the Discover rows, the pinned Plugin Maker plugins
// PUT  /api/store/layout        the admin: saves the whole layout ({} = back to the built-in one)
// Saved in the settings table as "store_layout".
import type { Express, RequestHandler } from "express";
import { cleanTemplateDef, cleanTemplateDefs, TEMPLATE_LIMITS, type HubTemplateDef } from "../shared/hubTemplates";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";
import { cleanStoreLayout, STORE_LAYOUT_KEY } from "../shared/storeLayout";
import { registerMiniAppRoutes } from "./miniApps";

export const TEMPLATES_KEY = "hub_templates";
type Stored = { added: HubTemplateDef[]; hidden: string[] };
export type HubTemplateDeps = {
  getSetting(key: string): Promise<string>;
  upsertSetting(key: string, value: string): Promise<void>;
  isAdmin(user: any): boolean;
};

export function readStored(raw: string): Stored {
  try {
    const j = raw ? JSON.parse(raw) : {};
    return { added: cleanTemplateDefs(j?.added), hidden: (Array.isArray(j?.hidden) ? j.hidden : []).filter((x: unknown): x is string => typeof x === "string").slice(0, 500) };
  } catch { return { added: [], hidden: [] }; }
}
/** The gallery's templates: the starters, replaced or joined by the ones added on the server, less the hidden ones. */
export function catalogOf(st: Stored): HubTemplateDef[] {
  const added = new Map(st.added.map((t) => [t.id, t]));
  const out = STARTER_TEMPLATES.map((t) => added.get(t.id) ?? t);
  for (const t of st.added) if (!STARTER_TEMPLATES.some((s) => s.id === t.id)) out.push(t);
  return out.filter((t) => !st.hidden.includes(t.id));
}

export function registerHubTemplateRoutes(app: Express, auth: RequestHandler, deps: HubTemplateDeps) {
  // Mini apps (server/miniApps.ts) ride along here, so routes.ts needn't change.
  registerMiniAppRoutes(app, auth, deps);
  const load = async () => readStored(await deps.getSetting(TEMPLATES_KEY).catch(() => ""));
  app.get("/api/templates", async (_req, res) => {
    try {
      res.set("Cache-Control", "public, max-age=300");
      res.json({ templates: catalogOf(await load()) });
    } catch { res.json({ templates: STARTER_TEMPLATES }); }
  });
  app.put("/api/templates/:id", auth, async (req: any, res) => {
    if (!deps.isAdmin(req.user)) return res.status(403).json({ message: "Only the admin can change templates." });
    const st = await load();
    const old = catalogOf({ ...st, hidden: [] }).find((t) => t.id === req.params.id);
    // The admin is Arise: what the admin adds shows "Made by Arise" in the gallery.
    const t = cleanTemplateDef({ ...req.body, id: req.params.id, version: (old?.version ?? 0) + 1, by: "Arise" });
    if (!t) return res.status(400).json({ message: "A template needs a name and at least one column." });
    if (!old && st.added.length >= TEMPLATE_LIMITS.templates) return res.status(400).json({ message: "That's as many templates as the gallery holds." });
    const next: Stored = { added: [...st.added.filter((x) => x.id !== t.id), t], hidden: st.hidden.filter((x) => x !== t.id) };
    await deps.upsertSetting(TEMPLATES_KEY, JSON.stringify(next));
    res.json({ template: t });
  });
  app.delete("/api/templates/:id", auth, async (req: any, res) => {
    if (!deps.isAdmin(req.user)) return res.status(403).json({ message: "Only the admin can change templates." });
    const st = await load();
    const tid = String(req.params.id);
    const next: Stored = { added: st.added.filter((x) => x.id !== tid), hidden: STARTER_TEMPLATES.some((s) => s.id === tid) ? [...new Set([...st.hidden, tid])] : st.hidden };
    await deps.upsertSetting(TEMPLATES_KEY, JSON.stringify(next));
    res.json({ ok: true });
  });

  app.get("/api/store/layout", async (_req, res) => {
    res.set("Cache-Control", "public, max-age=120");
    try { res.json({ layout: cleanStoreLayout(JSON.parse((await deps.getSetting(STORE_LAYOUT_KEY).catch(() => "")) || "{}")) }); }
    catch { res.json({ layout: {} }); }
  });
  app.put("/api/store/layout", auth, async (req: any, res) => {
    if (!deps.isAdmin(req.user)) return res.status(403).json({ message: "Only the admin can change the Plugin Store." });
    const layout = { ...cleanStoreLayout(req.body?.layout ?? req.body), at: Date.now() };
    await deps.upsertSetting(STORE_LAYOUT_KEY, JSON.stringify(layout));
    res.json({ layout });
  });
}

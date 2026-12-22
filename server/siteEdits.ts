// The website editor's server (shared/siteEdits.ts): the edits for each landing page, kept in app_settings with the last
// 20 versions for Undo, and the landing pages served with their edits in them. Reading is public (it's what the page
// shows anyway); changing is for admins.
import type { Express, RequestHandler, Response } from "express";
import { readFile } from "node:fs/promises";
import {
  EMPTY_EDITS, HISTORY_KEEP, SITE_PAGES, cleanSiteEdits, editCount, isSitePage, siteEditsKey, siteHistoryKey, withSiteEdits,
  type SiteEdits, type SitePage,
} from "../shared/siteEdits";

type Saved = { edits: SiteEdits; updatedAt: string | null; by?: string };
type History = { edits: SiteEdits; at: string; by?: string }[];
export type SiteEditDeps = { getSetting(key: string): Promise<string | null | undefined>; saveSetting(key: string, value: string): Promise<unknown>; now(): number };

const parse = <T,>(raw: unknown, fallback: T): T => { try { return raw ? JSON.parse(String(raw)) : fallback; } catch { return fallback; } };
const kept = new Map<SitePage, { at: number; saved: Saved }>();

export async function readSiteEdits(deps: SiteEditDeps, page: SitePage): Promise<Saved> {
  const hit = kept.get(page);
  if (hit && deps.now() - hit.at < 10_000) return hit.saved;
  const raw = parse<any>(await deps.getSetting(siteEditsKey(page)), null);
  const saved: Saved = raw ? { edits: cleanSiteEdits(raw.edits), updatedAt: raw.updatedAt ?? null, by: raw.by } : { edits: EMPTY_EDITS, updatedAt: null };
  kept.set(page, { at: deps.now(), saved });
  return saved;
}

async function writeSiteEdits(deps: SiteEditDeps, page: SitePage, edits: SiteEdits, by: string): Promise<Saved> {
  const before = await readSiteEdits(deps, page);
  const history = parse<History>(await deps.getSetting(siteHistoryKey(page)), []);
  // The page as it was, even the untouched original, so the first save can be undone too.
  history.unshift({ edits: before.edits, at: before.updatedAt || new Date(deps.now()).toISOString(), by: before.by });
  const saved: Saved = { edits, updatedAt: new Date(deps.now()).toISOString(), by };
  await deps.saveSetting(siteEditsKey(page), JSON.stringify(saved));
  await deps.saveSetting(siteHistoryKey(page), JSON.stringify(history.slice(0, HISTORY_KEEP)));
  kept.delete(page);
  return saved;
}

// The database, loaded the first time it's needed (so this file can be used without it, as in the tests).
const db = () => import("./storage").then((m) => m.storage);
const defaultDeps: SiteEditDeps = { getSetting: async (k) => (await db()).getSetting(k), saveSetting: async (k, v) => (await db()).upsertSetting(k, v), now: () => Date.now() };

/** Sends a landing page with its edits (and the editor) in it. If the edits can't be read, the page goes out as it is. */
export async function sendLanding(res: Response, page: SitePage, file: string, deps: SiteEditDeps = defaultDeps): Promise<void> {
  try {
    const [html, saved] = await Promise.all([readFile(file, "utf8"), readSiteEdits(deps, page).catch(() => ({ edits: EMPTY_EDITS, updatedAt: null }))]);
    res.type("html").send(withSiteEdits(html, page, saved.edits));
  } catch {
    res.type("html").sendFile(file);
  }
}

export function registerSiteEditRoutes(app: Express, auth: RequestHandler, deps: SiteEditDeps = defaultDeps): void {
  const pageOf = (req: any, res: any): SitePage | null => {
    const p = String(req.params.page || "");
    if (!isSitePage(p)) { res.status(404).json({ message: "There's no page by that name." }); return null; }
    return p;
  };
  const admin = (req: any, res: any) => { if (!req.user?.isAdmin) { res.status(403).json({ message: "Only an admin can edit the website." }); return false; } return true; };
  const who = (req: any) => String(req.user?.displayName || req.user?.username || "Admin").slice(0, 60);

  app.get("/api/site-edits/pages", auth, (req: any, res) => {
    if (!admin(req, res)) return;
    res.json({ pages: Object.entries(SITE_PAGES).map(([key, p]) => ({ key, label: p.label, url: p.url, editUrl: `${p.url}?edit` })) });
  });
  app.get("/api/site-edits/:page", async (req, res) => {
    const page = pageOf(req, res); if (!page) return;
    res.set("Cache-Control", "no-store");
    try { const s = await readSiteEdits(deps, page); res.json({ page, edits: s.edits, updatedAt: s.updatedAt }); }
    catch { res.json({ page, edits: EMPTY_EDITS, updatedAt: null }); }
  });
  app.put("/api/admin/site-edits/:page", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    const page = pageOf(req, res); if (!page) return;
    try {
      const current = await readSiteEdits(deps, page);
      // Someone else saved this page since it was opened: don't save over their changes.
      if (req.body?.base !== undefined && req.body.base !== current.updatedAt) return res.status(409).json({ message: "This page was changed somewhere else since you opened it. Reload it to see those changes, then make yours again." });
      const edits = cleanSiteEdits(req.body?.edits);
      const saved = await writeSiteEdits(deps, page, edits, who(req));
      res.json({ ok: true, updatedAt: saved.updatedAt, count: editCount(edits), edits });
    } catch (e: any) { console.error("[site-edits] save failed:", e?.message); res.status(500).json({ message: "The changes couldn't be saved. Please try again." }); }
  });
  app.get("/api/admin/site-edits/:page/history", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    const page = pageOf(req, res); if (!page) return;
    const history = parse<History>(await deps.getSetting(siteHistoryKey(page)), []);
    res.json({ history: history.map((h) => ({ at: h.at, by: h.by ?? "", count: editCount(cleanSiteEdits(h.edits)) })) });
  });
  app.post("/api/admin/site-edits/:page/undo", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    const page = pageOf(req, res); if (!page) return;
    try {
      const history = parse<History>(await deps.getSetting(siteHistoryKey(page)), []);
      const last = history.shift();
      if (!last) return res.status(400).json({ message: "There's nothing to undo." });
      const saved: Saved = { edits: cleanSiteEdits(last.edits), updatedAt: new Date(deps.now()).toISOString(), by: who(req) };
      await deps.saveSetting(siteEditsKey(page), JSON.stringify(saved));
      await deps.saveSetting(siteHistoryKey(page), JSON.stringify(history));
      kept.delete(page);
      res.json({ ok: true, updatedAt: saved.updatedAt, edits: saved.edits });
    } catch (e: any) { console.error("[site-edits] undo failed:", e?.message); res.status(500).json({ message: "Undo didn't work. Please try again." }); }
  });
  app.post("/api/admin/site-edits/:page/reset", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    const page = pageOf(req, res); if (!page) return;
    try { const saved = await writeSiteEdits(deps, page, EMPTY_EDITS, who(req)); res.json({ ok: true, updatedAt: saved.updatedAt, edits: saved.edits }); }
    catch (e: any) { console.error("[site-edits] reset failed:", e?.message); res.status(500).json({ message: "The page couldn't be put back. Please try again." }); }
  });
}

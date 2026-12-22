// Text fixes' server (shared/textFixes.ts): the list everyone's app applies, and the admin's changes to it.
//   GET    /api/text-fixes             everyone (kept a minute by browsers): the fixes
//   POST   /api/admin/text-fixes       the admin: { from, to } adds or changes one ("to" empty takes it out)
//   DELETE /api/admin/text-fixes       the admin: { from } takes one out
import type { Express, RequestHandler } from "express";
import { TEXT_FIXES_KEY, cleanTextFixes, withTextFix, type TextFix } from "../shared/textFixes";

export type TextFixDeps = { getSetting(key: string): Promise<string | null | undefined>; saveSetting(key: string, value: string): Promise<unknown>; now(): number };

export function registerTextFixRoutes(app: Express, auth: RequestHandler, deps: TextFixDeps): void {
  let kept: { at: number; list: TextFix[] } | null = null;
  const load = async () => {
    if (kept && deps.now() - kept.at < 15_000) return kept.list;
    const list = cleanTextFixes(await deps.getSetting(TEXT_FIXES_KEY));
    kept = { at: deps.now(), list };
    return list;
  };
  const save = async (list: TextFix[]) => { await deps.saveSetting(TEXT_FIXES_KEY, JSON.stringify(list)); kept = { at: deps.now(), list }; };
  const admin = (req: any, res: any) => { if (!req.user?.isAdmin) { res.status(403).json({ message: "Only an admin can fix words." }); return false; } return true; };

  app.get("/api/text-fixes", async (_req, res) => {
    try { res.set("Cache-Control", "public, max-age=60"); res.json({ fixes: await load() }); }
    catch { res.json({ fixes: [] }); }
  });
  app.post("/api/admin/text-fixes", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const from = String(req.body?.from ?? ""), to = String(req.body?.to ?? "");
      if (!from.trim()) return res.status(400).json({ message: "Pick the words to fix." });
      const list = withTextFix(await load(), from, to, new Date(deps.now()).toISOString());
      await save(list);
      res.json({ fixes: list });
    } catch (e: any) { console.error("[text-fixes] save failed:", e?.message); res.status(500).json({ message: "The fix couldn't be saved. Please try again." }); }
  });
  app.delete("/api/admin/text-fixes", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try { const list = withTextFix(await load(), String(req.body?.from ?? ""), ""); await save(list); res.json({ fixes: list }); }
    catch (e: any) { console.error("[text-fixes] delete failed:", e?.message); res.status(500).json({ message: "The fix couldn't be taken out. Please try again." }); }
  });
}

// Arise Offline AI's taught facts (shared/offlineAi): the admin teaches a fact here, and every device picks it up the
// next time it's online (client/src/lib/offlineAi.ts refreshFacts, once a day). Kept in app_settings, so it's data:
// no app build.
//   GET    /api/offline-ai/facts             everyone (kept 5 minutes): the taught facts
//   POST   /api/admin/offline-ai/facts       the admin: { ask, answer } adds one ("pool hours, when does the pool open")
//   DELETE /api/admin/offline-ai/facts/:id   the admin: takes one out
import type { Express, RequestHandler } from "express";
import { cleanTaughtFacts, factWords, type TaughtFact } from "../shared/offlineAi/taught";

export const OFFLINE_FACTS_KEY = "offline_ai_facts";
export type OfflineAiDeps = { getSetting(key: string): Promise<string | null | undefined>; saveSetting(key: string, value: string): Promise<unknown>; now(): number };

export function registerOfflineAiRoutes(app: Express, auth: RequestHandler, deps: OfflineAiDeps): void {
  let kept: { at: number; list: TaughtFact[] } | null = null;
  const load = async () => {
    if (kept && deps.now() - kept.at < 15_000) return kept.list;
    let raw: unknown = [];
    try { raw = JSON.parse((await deps.getSetting(OFFLINE_FACTS_KEY)) || "[]"); } catch { raw = []; }
    const list = cleanTaughtFacts(raw);
    kept = { at: deps.now(), list };
    return list;
  };
  const save = async (list: TaughtFact[]) => { await deps.saveSetting(OFFLINE_FACTS_KEY, JSON.stringify(list)); kept = { at: deps.now(), list }; };
  const admin = (req: any, res: any) => { if (!req.user?.isAdmin) { res.status(403).json({ message: "Only an admin can teach Arise Offline AI." }); return false; } return true; };

  app.get("/api/offline-ai/facts", async (_req, res) => {
    try { res.set("Cache-Control", "public, max-age=300"); res.json({ facts: await load() }); }
    catch { res.json({ facts: [] }); }
  });
  app.post("/api/admin/offline-ai/facts", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      const k = factWords(String(req.body?.ask ?? "").slice(0, 300));
      const a = String(req.body?.answer ?? "").replace(/\s+/g, " ").trim().slice(0, 1200);
      if (!k || k.replace(/[| ]/g, "").length < 3) return res.status(400).json({ message: "Write a few words people would use to ask, like \"pool hours\"." });
      if (!a) return res.status(400).json({ message: "Write the answer." });
      const list = await load();
      const at = new Date(deps.now()).toISOString();
      const id = `f${deps.now().toString(36)}`;
      const next = cleanTaughtFacts([...list.filter((f) => f.k !== k), { id, k, a, at }]);
      await save(next);
      res.json({ facts: next });
    } catch (e: any) { console.error("[offline-ai] save failed:", e?.message); res.status(500).json({ message: "The fact couldn't be saved. Please try again." }); }
  });
  app.delete("/api/admin/offline-ai/facts/:id", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try { const next = (await load()).filter((f) => f.id !== String(req.params.id)); await save(next); res.json({ facts: next }); }
    catch (e: any) { console.error("[offline-ai] delete failed:", e?.message); res.status(500).json({ message: "The fact couldn't be taken out. Please try again." }); }
  });
}

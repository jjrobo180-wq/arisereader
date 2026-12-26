// Arise Tips (shared/ariseTips.ts), served from here so a new or changed tip reaches every hub and every phone the
// next time Tips opens, with no app build: tips are data (words, a colour, an icon name, a place to open), drawn by
// the Tips screen the app already has. Like Templates (server/hubTemplates.ts).
//
// GET    /api/tips          everyone: the starter tips with the ones added here (one with a starter's id replaces
//                           it), less the hidden ones.
// PUT    /api/tips/:id      the admin: add or change one tip (its version goes up).
// DELETE /api/tips/:id      the admin: take one out.
//
// Saved in the settings table as "arise_tips" ({ added: [...], hidden: [...] }).
import type { Express, RequestHandler } from "express";
import { cleanTip, cleanTips, STARTER_TIPS, TIP_LIMITS, type ArisTip } from "../shared/ariseTips";

export const TIPS_KEY = "arise_tips";
type Stored = { added: ArisTip[]; hidden: string[] };
export type TipsDeps = {
  getSetting(key: string): Promise<string>;
  upsertSetting(key: string, value: string): Promise<void>;
  isAdmin(user: any): boolean;
};

export function readTips(raw: string): Stored {
  try {
    const j = raw ? JSON.parse(raw) : {};
    return { added: cleanTips(j?.added), hidden: (Array.isArray(j?.hidden) ? j.hidden : []).filter((x: unknown): x is string => typeof x === "string").slice(0, 500) };
  } catch { return { added: [], hidden: [] }; }
}

/** Every tip shown: the starters (replaced by an added one with the same id), then the added ones, less the hidden. */
export function tipsCatalog(st: Stored): ArisTip[] {
  const added = new Map(st.added.map((t) => [t.id, t]));
  const out = STARTER_TIPS.map((t) => added.get(t.id) ?? t);
  for (const t of st.added) if (!STARTER_TIPS.some((s) => s.id === t.id)) out.push(t);
  return out.filter((t) => !st.hidden.includes(t.id));
}

export function registerTipsRoutes(app: Express, auth: RequestHandler, deps: TipsDeps) {
  const load = async () => readTips(await deps.getSetting(TIPS_KEY).catch(() => ""));
  app.get("/api/tips", async (_req, res) => {
    try {
      res.set("Cache-Control", "public, max-age=120");
      res.json({ tips: tipsCatalog(await load()) });
    } catch { res.json({ tips: STARTER_TIPS }); }
  });
  app.put("/api/tips/:id", auth, async (req: any, res) => {
    if (!deps.isAdmin(req.user)) return res.status(403).json({ message: "Only the admin can change tips." });
    const st = await load();
    const old = tipsCatalog({ ...st, hidden: [] }).find((t) => t.id === req.params.id);
    const t = cleanTip({ ...req.body, id: req.params.id, version: (old?.version ?? 0) + 1 });
    if (!t) return res.status(400).json({ message: "A tip needs a title and a few words." });
    if (!old && st.added.length >= TIP_LIMITS.tips) return res.status(400).json({ message: "That's as many tips as Tips holds." });
    const next: Stored = { added: [...st.added.filter((x) => x.id !== t.id), t], hidden: st.hidden.filter((x) => x !== t.id) };
    await deps.upsertSetting(TIPS_KEY, JSON.stringify(next));
    res.json({ tip: t });
  });
  app.delete("/api/tips/:id", auth, async (req: any, res) => {
    if (!deps.isAdmin(req.user)) return res.status(403).json({ message: "Only the admin can change tips." });
    const st = await load();
    const id = String(req.params.id);
    const next: Stored = { added: st.added.filter((x) => x.id !== id), hidden: STARTER_TIPS.some((s) => s.id === id) ? [...new Set([...st.hidden, id])] : st.hidden };
    await deps.upsertSetting(TIPS_KEY, JSON.stringify(next));
    res.json({ ok: true });
  });
}

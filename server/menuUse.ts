// How often and when each plugin was opened from each hub's menu, kept with the ACCOUNT (the owner, Dec 5, 2026: what
// you open on the computer and on the phone counts together), for the menu's "Most recent" and "Most used" orders
// (shared/hubLayout.ts). Kept by the plugin's name per hub; nothing else about the person.
import type { Express, RequestHandler } from "express";
import { noteUse, type MenuUse } from "../shared/hubLayout";

type Store = { getJson<T>(path: string): Promise<T | null>; putJson(path: string, value: unknown): Promise<void> };
type Kept = { hubs: Record<string, MenuUse> };
export type MenuUseDeps = { store: Store; now?: () => number };

const hubOk = (h: unknown) => (typeof h === "string" && /^[\w:-]{1,80}$/.test(h) ? h : "");
const path = (u: number) => `u/${u}/menu-use.json`;

/** A stored map made safe: names → { n, at }, bounded. */
export function cleanUse(raw: unknown): MenuUse {
  const out: MenuUse = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, any>).slice(0, 300)) {
    const key = String(k).trim().toLowerCase().slice(0, 120);
    const n = Math.max(0, Math.min(1e6, Math.floor(Number(v?.n) || 0))), at = Math.max(0, Number(v?.at) || 0);
    if (key && n) out[key] = { n, at };
  }
  return out;
}

/** Two devices' counts put together: the larger count and the later time for each plugin. */
export function mergeUse(a: MenuUse, b: MenuUse): MenuUse {
  const out: MenuUse = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = out[k] ? { n: Math.max(out[k].n, v.n), at: Math.max(out[k].at, v.at) } : v;
  return out;
}

const chains = new Map<number, Promise<unknown>>();
function serial<T>(u: number, fn: () => Promise<T>): Promise<T> {
  const run = (chains.get(u) ?? Promise.resolve()).then(fn, fn);
  chains.set(u, run.catch(() => undefined));
  return run;
}

export function registerMenuUseRoutes(app: Express, authMiddleware: RequestHandler, deps: MenuUseDeps): void {
  const now = deps.now ?? Date.now;
  const read = async (u: number): Promise<Kept> => {
    const raw = await deps.store.getJson<Kept>(path(u)).catch(() => null);
    const hubs: Record<string, MenuUse> = {};
    for (const [h, m] of Object.entries(raw?.hubs ?? {}).slice(0, 60)) if (hubOk(h)) hubs[h] = cleanUse(m);
    return { hubs };
  };
  const who = (req: any) => Number(req.user?.id) || 0;

  app.get("/api/menu-use/:hub", authMiddleware, async (req: any, res) => {
    const u = who(req), hub = hubOk(req.params.hub);
    if (!u || !hub) return res.status(400).json({ message: "Which hub?" });
    res.set("Cache-Control", "no-store").json({ use: (await read(u)).hubs[hub] ?? {} });
  });
  // One more opening; a device's own counts (from before they were kept with the account) can come along once.
  app.post("/api/menu-use/:hub", authMiddleware, async (req: any, res) => {
    const u = who(req), hub = hubOk(req.params.hub);
    if (!u || !hub) return res.status(400).json({ message: "Which hub?" });
    const name = typeof req.body?.name === "string" ? req.body.name.slice(0, 120) : "";
    const local = cleanUse(req.body?.local);
    try {
      const use = await serial(u, async () => {
        const kept = await read(u);
        let m = mergeUse(kept.hubs[hub] ?? {}, local);
        if (name.trim()) m = noteUse(m, name, now());
        kept.hubs[hub] = m;
        await deps.store.putJson(path(u), kept);
        return m;
      });
      res.json({ use });
    } catch (e: any) { console.error("[menu-use]", e?.message); res.status(500).json({ message: "Couldn't save that." }); }
  });
}

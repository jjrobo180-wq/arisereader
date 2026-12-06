// Settings kept with the ACCOUNT instead of on one device (the owner, Dec 5, 2026: "it should be synced per account"):
// the Tasks design, views and lists picked, Ari's chats, the views and choices inside plugins,
// folded sections, the Plugin Store's layout and tips or cards put away. The app sends each one as it changes
// (client/src/lib/accountPrefs.ts) and every device takes the newest. Only the listed kinds of setting are kept.
import type { Express, RequestHandler } from "express";

type Store = { getJson<T>(path: string): Promise<T | null>; putJson(path: string, value: unknown): Promise<void> };
export type Pref = { v: string | null; at: number };
export type Prefs = Record<string, Pref>;

/** The settings that follow the account (the same list as the app's). */
export const SYNCED_PREF = /^(arise-choice:|arise-ai-chats-|arise-hub-parent-update-parts$|hub-retake-email-tone$|arise-hub-cal-view|arise-hub-day-look|arise-hub-minutes-look$|arise-hub-notes-view$|hub-schedule-look$|arise-money-month|arise-meal-eaters|arise-kitchen-layout|arise-feed-snoozed|arise-hub-collapsed|arise-lifehub-collapsed|hub-fold-|arise-store-layout|arise-store-quiet-nav|arise-get-todo-app-hidden$|arise-choice:arise-mail-hub-menu$|arise-guide-v1:|arise-walkthrough-v1:)/;
export const PREF_LIMITS = { key: 160, value: 400_000, total: 2_000_000, keys: 400 };

/** A stored or sent set of settings made safe: only listed keys, bounded sizes. */
export function cleanPrefs(raw: unknown): Prefs {
  const out: Prefs = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let total = 0;
  for (const [k, p] of Object.entries(raw as Record<string, any>).slice(0, PREF_LIMITS.keys)) {
    if (k.length > PREF_LIMITS.key || !SYNCED_PREF.test(k)) continue;
    const v = p?.v === null ? null : typeof p?.v === "string" ? p.v : undefined;
    const at = Number(p?.at);
    if (v === undefined || !Number.isFinite(at) || at <= 0) continue;
    if (v !== null && v.length > PREF_LIMITS.value) continue;
    total += k.length + (v?.length ?? 0);
    if (total > PREF_LIMITS.total) break;
    out[k] = { v, at };
  }
  return out;
}

/** The newest of each: what's kept, with what was just sent laid over it where it is newer. */
export function mergePrefs(kept: Prefs, sent: Prefs): Prefs {
  const out: Prefs = { ...kept };
  for (const [k, p] of Object.entries(sent)) if (!out[k] || p.at > out[k].at) out[k] = p;
  return cleanPrefs(out);
}

const chains = new Map<number, Promise<unknown>>();
function serial<T>(u: number, fn: () => Promise<T>): Promise<T> {
  const run = (chains.get(u) ?? Promise.resolve()).then(fn, fn);
  chains.set(u, run.catch(() => undefined));
  return run;
}

export function registerAccountPrefsRoutes(app: Express, authMiddleware: RequestHandler, deps: { store: Store }): void {
  const path = (u: number) => `u/${u}/prefs.json`;
  const read = async (u: number) => cleanPrefs(await deps.store.getJson<Prefs>(path(u)).catch(() => null));
  app.get("/api/account/prefs", authMiddleware, async (req: any, res) => {
    const u = Number(req.user?.id) || 0;
    if (!u) return res.status(401).json({ message: "Sign in again." });
    res.set("Cache-Control", "no-store").json({ prefs: await read(u) });
  });
  /** Changes from one device: kept where they are newer; answers with everything, so the device can catch up. */
  app.put("/api/account/prefs", authMiddleware, async (req: any, res) => {
    const u = Number(req.user?.id) || 0;
    if (!u) return res.status(401).json({ message: "Sign in again." });
    try {
      const prefs = await serial(u, async () => { const next = mergePrefs(await read(u), cleanPrefs(req.body?.prefs)); await deps.store.putJson(path(u), next); return next; });
      res.json({ prefs });
    } catch (e: any) { console.error("[account-prefs]", e?.message); res.status(500).json({ message: "Couldn't save that." }); }
  });
}

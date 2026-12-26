/**
 * Todo Super App's Apple Watch app talking to the account itself (Dec 13, 2026), not only through the phone:
 *   POST /api/watch/duo/session   (signed in, from the phone)  -> { token }  the watch's own session, like the Apple TV's
 *   GET  /api/watch/duo?day=…     (the watch's session)        -> the watch payload, every hub the person has
 *   POST /api/watch/duo/edit { hub, day, edits }                -> saves the changes, answers with the new payload
 *   POST /api/watch/duo/sleep { type, day, q? }                 -> Going to sleep / I'm awake / cancel / how rested,
 *                                                                  saved to Sleep Score (shared/watchSleep.ts)
 * Changes are made with shared/watchEdits.ts and saved only over the copy that was read (tried again if a phone
 * saved in between), the same rule the apps follow; open phones merge them in on their next check.
 */
import type { Express, Response } from "express";
import { cleanFamily } from "../shared/familyHub";
import { normalizeWorkspace } from "../shared/teacherHub";
import { lifeWatchPart, workWatchPart, type WatchHub } from "../shared/watchDuo";
import { applyWatchToLife, applyWatchToWork, type WatchEdit } from "../shared/watchEdits";
import { cleanFit, type FitData } from "../shared/fit";
import { applyWatchSleep, watchSleepPart, type WatchSleepAction } from "../shared/watchSleep";

type Auth = (req: any, res: Response, next: any) => unknown;
type Copy = { workspace: any; updatedAt: string | null } | null;
export type WatchDuoDeps = {
  createSession: (userId: number) => Promise<{ token: string }>;
  nameOf: (userId: number) => Promise<string>;
  readLife: (userId: number) => Promise<Copy>;
  /** Changes LifeHub over the copy read (server/ariseTodo.ts updateWorkspace). False when it couldn't be saved. */
  changeLife: (userId: number, change: (ws: Record<string, any>) => Record<string, any>) => Promise<boolean>;
  readFamily: (userId: number) => Promise<Copy>;
  saveFamily: (userId: number, workspace: any, expected: string | null) => Promise<boolean>;
  readWork: (userId: number) => Promise<Copy>;
  saveWork: (userId: number, workspace: any, expected: string | null) => Promise<boolean>;
  makeId: () => string;
  now?: () => Date;
  /** Health & Fitness (Sleep Score lives in it): read, and saved after a sleep tap. */
  readFit?: (userId: number) => Promise<unknown>;
  saveFit?: (userId: number, data: FitData) => Promise<void>;
};

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const MOST_EDITS = 60;

/** Every hub the person has, as the watch shows it. */
export async function watchDuoPayload(deps: WatchDuoDeps, userId: number, today: string): Promise<Record<string, unknown>> {
  const [life, family, work, name, fit] = await Promise.all([
    deps.readLife(userId).catch(() => null), deps.readFamily(userId).catch(() => null), deps.readWork(userId).catch(() => null), deps.nameOf(userId).catch(() => ""),
    deps.readFit ? deps.readFit(userId).catch(() => null) : Promise.resolve(null),
  ]);
  const hubs: Partial<Record<WatchHub, Record<string, unknown>>> = {};
  const lifeLike = (ws: any) => lifeWatchPart(cleanFamily(ws?.family), Array.isArray(ws?.tasks) ? ws.tasks : [], Array.isArray(ws?.lists) ? ws.lists : [], today);
  if (life?.workspace) hubs.life = lifeLike(life.workspace);
  if (family?.workspace) hubs.family = lifeLike(family.workspace);
  if (work?.workspace) hubs.work = workWatchPart(normalizeWorkspace(work.workspace), today);
  const sleep = deps.readFit ? watchSleepPart(cleanFit(fit).sleep, today) : undefined;
  return { today, name: (name || "").split(" ")[0], hubs, ...(hubs.life ?? {}), ...(sleep ? { sleep } : {}), fromServer: true };
}

/** Saves the watch's changes to one hub. True when they're saved (or there was nothing to change). */
export async function saveWatchEdits(deps: WatchDuoDeps, userId: number, hub: WatchHub, edits: WatchEdit[], today: string): Promise<boolean> {
  const now = (deps.now?.() ?? new Date()).toISOString();
  if (hub === "life") return deps.changeLife(userId, (ws) => applyWatchToLife(ws, edits, today, now, deps.makeId));
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = hub === "family" ? await deps.readFamily(userId) : await deps.readWork(userId);
    if (!row?.workspace) return false;
    const before = JSON.parse(JSON.stringify(row.workspace));
    const after = hub === "family" ? applyWatchToLife(before, edits, today, now, deps.makeId) : applyWatchToWork(before, edits, today, now, deps.makeId);
    if (after === before) return true;
    if (hub === "family" ? await deps.saveFamily(userId, after, row.updatedAt) : await deps.saveWork(userId, after, row.updatedAt)) return true;
  }
  return false;
}

export function registerWatchDuoRoutes(app: Express, auth: Auth, deps: WatchDuoDeps): void {
  const who = (req: any, res: Response): number | null => {
    const id = Number(req.user?.id);
    if (!Number.isSafeInteger(id) || id <= 0 || req.adminPreview) { res.status(403).json({ message: "Sign in to your own account." }); return null; }
    return id;
  };
  const dayOf = (v: unknown) => (isDay(v) ? v : (deps.now?.() ?? new Date()).toISOString().slice(0, 10));

  app.post("/api/watch/duo/session", auth, async (req: any, res) => {
    const id = who(req, res); if (id === null) return;
    try { const s = await deps.createSession(id); res.json({ token: s.token }); }
    catch { res.status(503).json({ message: "The watch couldn't be connected just now." }); }
  });

  app.get("/api/watch/duo", auth, async (req: any, res) => {
    const id = who(req, res); if (id === null) return;
    res.set("Cache-Control", "no-store");
    try { res.json(await watchDuoPayload(deps, id, dayOf(req.query?.day))); }
    catch { res.status(503).json({ message: "Your day couldn't be read just now." }); }
  });

  // Sleep from the watch: the same Sleep data as the phone, so a night started on one shows on the other.
  app.post("/api/watch/duo/sleep", auth, async (req: any, res) => {
    const id = who(req, res); if (id === null) return;
    if (!deps.readFit || !deps.saveFit) return res.status(404).json({ message: "Sleep isn't on this server." });
    const type = req.body?.type;
    if (!["start", "awake", "cancel", "rate"].includes(type)) return res.status(400).json({ message: "Nothing to change." });
    const action: WatchSleepAction = { type, day: dayOf(req.body?.day), ...(req.body?.q != null ? { q: Number(req.body.q) } : {}) };
    try {
      const fit = cleanFit(await deps.readFit(id));
      const done = applyWatchSleep(fit.sleep, action, (deps.now?.() ?? new Date()).getTime());
      if (done) await deps.saveFit(id, { ...fit, sleep: done.sleep });
      res.json({ said: done?.said ?? "", ...(await watchDuoPayload(deps, id, action.day)) });
    } catch { res.status(503).json({ message: "Sleep couldn't be saved just now." }); }
  });

  app.post("/api/watch/duo/edit", auth, async (req: any, res) => {
    const id = who(req, res); if (id === null) return;
    const hub: WatchHub | null = req.body?.hub === "life" || req.body?.hub === "family" || req.body?.hub === "work" ? req.body.hub : null;
    const edits: WatchEdit[] = Array.isArray(req.body?.edits) ? req.body.edits.filter((e: any) => e && typeof e === "object" && typeof e.type === "string").slice(0, MOST_EDITS) : [];
    if (!hub || !edits.length) return res.status(400).json({ message: "Nothing to change." });
    const today = dayOf(req.body?.day);
    try {
      if (!(await saveWatchEdits(deps, id, hub, edits, today))) return res.status(409).json({ message: "That hub was busy saving on another device. Try again." });
      res.json(await watchDuoPayload(deps, id, today));
    } catch { res.status(503).json({ message: "That couldn't be saved just now." }); }
  });
}

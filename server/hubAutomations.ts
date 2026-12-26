// Automations on the server (shared/automations.ts has the rules themselves):
//  - a save step on LifeHub's and WorkHub's saves that keeps Free accounts to FREE_AUTOMATIONS switched on (across
//    both hubs, like plugins; FamilyHub's don't count), and on every hub's save notes that its clock rules should be
//    looked at again (hub_automation_index);
//  - a runner, once a minute, for the time, overdue and calendar rules that are due, so they work with the app closed.
//    It changes the saved hub only over the copy it read (tried again if a phone saved in between), and sends the
//    rules' reminders as push notifications.
// Change rules (a task finished or added) run on the phone the change is made on, not here.
import type { Express, RequestHandler } from "express";
import { getAdminSupabase } from "./supabase";
import {
  AUTOMATIONS_FULL, FREE_AUTOMATIONS, automationsGrowPastFree, automationsOf, automationsOn, minutesToNextClock, runOnClock,
  type Fired, type HubKind,
} from "../shared/automations";
import { localParts } from "../shared/hubReminders";
import { occursOn } from "../shared/familyHub";

const INDEX = "hub_automation_index";
const TICK_MS = 60_000;
const PER_TICK = 40;
type IndexHub = "life" | "work" | "family";

export type AutomationDeps = {
  /** Whether this person has Todo Super App Unlimited (no limit then). */
  unlimited(user: any): Promise<boolean>;
  /** A hub's saved copy, for counting what was on before this save. */
  savedHub(hub: HubKind, userId: number): Promise<any>;
  /** Reads and changes a hub's saved copy (null when there is none or it couldn't be saved). */
  update(hub: IndexHub, ownerId: number, change: (ws: any) => { workspace: any; result: Fired[] } | null): Promise<Fired[] | null>;
  read(hub: IndexHub, ownerId: number): Promise<any | null>;
  /** Who a FamilyHub's reminders go to: everyone in the family. */
  familyMembers(ownerId: number): Promise<number[]>;
  /** The owner of the family this person is in. */
  familyOwner(userId: number): Promise<number | null>;
  notify(userId: number, message: { title: string; body: string; url?: string; tag?: string }): Promise<unknown>;
  db?: () => any;
  now?: () => number;
};

const ruleHub = (h: IndexHub): HubKind => (h === "work" ? "work" : "life");
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const localNow = (nowMs: number, tz: string) => { const p = localParts(nowMs, tz || "UTC"); return { ...p, weekday: weekdayOf(p.date) }; };

/** Notes that a hub's clock rules should be looked at (soon), or forgets it when it has none switched on. */
export async function reindex(deps: Pick<AutomationDeps, "db" | "now">, hub: IndexHub, ownerId: number, workspace: any): Promise<void> {
  const db = (deps.db ?? getAdminSupabase)();
  const set = automationsOf(ruleHub(hub), workspace);
  const nowMs = (deps.now ?? Date.now)();
  const minutes = set ? minutesToNextClock(ruleHub(hub), workspace, localNow(nowMs, set.tz), occursOn as any) : null;
  if (minutes === null) { await db.from(INDEX).delete().eq("user_id", ownerId).eq("hub", hub); return; }
  // Looked at again right away: anything already due today runs on the next tick (the runner works out what's due).
  await db.from(INDEX).upsert({ user_id: ownerId, hub, next_at: new Date(nowMs).toISOString() }, { onConflict: "user_id,hub" });
}

/** One pass of the runner: every hub whose clock rules are due. Returns how many rules ran. */
export async function runDueAutomations(deps: AutomationDeps): Promise<number> {
  const db = (deps.db ?? getAdminSupabase)();
  const nowMs = (deps.now ?? Date.now)();
  const { data: rows, error } = await db.from(INDEX).select("user_id, hub").lte("next_at", new Date(nowMs).toISOString()).order("next_at").limit(PER_TICK);
  if (error) { if (!/does not exist|PGRST20/.test(String(error.message))) console.error("[automations] index:", error.message); return 0; }
  let count = 0;
  for (const row of rows || []) {
    const ownerId = Number(row.user_id); const hub = row.hub as IndexHub; const kind = ruleHub(hub);
    try {
      const fired = await deps.update(hub, ownerId, (ws) => {
        const set = automationsOf(kind, ws);
        if (!set) return null;
        const out = runOnClock(kind, ws, localNow(nowMs, set.tz), occursOn as any);
        return out.workspace === ws ? null : { workspace: out.workspace, result: out.fired };
      });
      for (const f of fired || []) {
        count++;
        if (!f.reminders.length) continue;
        const to = hub === "family" ? await deps.familyMembers(ownerId).catch(() => [ownerId]) : [ownerId];
        const url = hub === "work" ? "/#/workhub" : hub === "family" ? "/#/familyhub" : "/#/lifehub";
        for (const text of f.reminders) for (const id of to) await deps.notify(id, { title: f.name || "Automation", body: text, url, tag: `auto-${f.ruleId}` }).catch(() => {});
      }
      // When to look again: the next time any clock rule could be due.
      const ws = await deps.read(hub, ownerId);
      const set = ws ? automationsOf(kind, ws) : undefined;
      const minutes = set ? minutesToNextClock(kind, ws, localNow(nowMs, set.tz), occursOn as any) : null;
      if (minutes === null) await db.from(INDEX).delete().eq("user_id", ownerId).eq("hub", hub);
      else await db.from(INDEX).update({ next_at: new Date(nowMs + minutes * 60_000).toISOString() }).eq("user_id", ownerId).eq("hub", hub);
    } catch (e: any) {
      console.error(`[automations] ${hub} ${ownerId}:`, e?.message || e);
      // Try again in 10 minutes rather than every minute.
      await db.from(INDEX).update({ next_at: new Date(nowMs + 10 * 60_000).toISOString() }).eq("user_id", ownerId).eq("hub", hub).then(() => {}, () => {});
    }
  }
  return count;
}

export function registerAutomationRoutes(app: Express, authMiddleware: RequestHandler, deps: AutomationDeps, options: { ticker?: boolean } = {}) {
  // LifeHub and WorkHub saves: Free's limit, then (once saved) look at the clock rules again.
  app.put(["/api/teacher-hub/workspace", "/api/arise-todo/workspace"], authMiddleware, async (req: any, res, next) => {
    try {
      const user = req.adminPreview && req.realUser ? req.realUser : req.user;
      const workspace = req.body?.workspace;
      if (!user || !workspace || typeof workspace !== "object" || req.adminPreview) return next();
      const hub: HubKind = req.path.startsWith("/api/teacher-hub") ? "work" : "life";
      const userId = Number(user.id);
      const mine = automationsOn(automationsOf(hub, workspace));
      res.on("finish", () => { if (res.statusCode < 400) void reindex(deps, hub, userId, workspace).catch((e) => console.error("[automations] reindex:", e?.message)); });
      if (mine <= FREE_AUTOMATIONS) return next();
      if (await deps.unlimited(user)) return next();
      const other: HubKind = hub === "work" ? "life" : "work";
      const [before, otherSaved] = await Promise.all([deps.savedHub(hub, userId), deps.savedHub(other, userId)]);
      const otherOn = automationsOn(automationsOf(other, otherSaved));
      if (automationsGrowPastFree(automationsOn(automationsOf(hub, before)) + otherOn, mine + otherOn)) {
        return res.status(402).json({ code: AUTOMATIONS_FULL, limit: FREE_AUTOMATIONS, message: `The free plan includes ${FREE_AUTOMATIONS} automations switched on. Switch one off, or get Todo Super App Unlimited for as many as you like.` });
      }
      next();
    } catch (error: any) {
      console.error("[automations] Could not check the allowance:", error?.message);
      return res.status(503).json({ message: "Could not check your automations allowance. Please try again." });
    }
  });
  // FamilyHub's saves: no limit, just look at its clock rules again (its row is the owner's).
  app.put("/api/family-space/workspace", authMiddleware, async (req: any, res, next) => {
    const workspace = req.body?.workspace;
    if (req.user && workspace && typeof workspace === "object") {
      res.on("finish", () => {
        if (res.statusCode >= 400) return;
        void deps.familyOwner(Number(req.user.id)).then((owner) => (owner === null ? undefined : reindex(deps, "family", owner, workspace))).catch((e) => console.error("[automations] reindex family:", e?.message));
      });
    }
    next();
  });
  if (options.ticker !== false) {
    let ticking = false;
    const timer = setInterval(async () => {
      if (ticking) return;
      ticking = true;
      try { await runDueAutomations(deps); } catch (e: any) { console.error("[automations] pass failed:", e?.message); } finally { ticking = false; }
    }, TICK_MS);
    timer.unref?.();
  }
}

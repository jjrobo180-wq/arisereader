// Where new users stop (shared/userSteps.ts): the app sends each step once (POST /api/me/step), the server adds the
// free trial, and the To Do admin page reads the counts (GET /api/todo-admin/steps). Kept in settings, steps:<id>.
// Nothing here ever gets in the way of the person using the app.
import { isDemoUsername } from "./adminStats";
import { isSampleAccount } from "../shared/sampleAccounts";
import { addStep, cleanStepRecord, furthestStep, isAppStep, stepFunnel, STEP_LABEL, type AppStep, type StepRecord } from "../shared/userSteps";

type Db = { from: (table: string) => any };
export const STEPS_KEY = (userId: number) => `steps:${userId}`;

export function createUserSteps(deps: { db: () => Db; now?: () => number; log?: (m: string) => void }) {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((m: string) => console.warn(`[steps] ${m}`));
  // One write at a time per account, so two steps sent together both stay.
  const queues = new Map<number, Promise<unknown>>();
  const serial = (id: number, fn: () => Promise<void>) => {
    const run = (queues.get(id) ?? Promise.resolve()).then(fn, fn);
    queues.set(id, run.catch(() => undefined));
    return run;
  };

  const read = async (id: number): Promise<StepRecord> => {
    const { data } = await deps.db().from("settings").select("value").eq("key", STEPS_KEY(id)).maybeSingle();
    try { return cleanStepRecord(data ? JSON.parse(String(data.value || "{}")) : {}); } catch { return cleanStepRecord({}); }
  };

  /** Notes a step for an account; never throws. */
  const record = (id: number, step: AppStep | "trial", day?: string) => serial(id, async () => {
    try {
      const before = await read(id);
      const after = addStep(before, step, new Date(now()).toISOString(), day);
      if (JSON.stringify(after) === JSON.stringify(before)) return;
      const { error } = await deps.db().from("settings").upsert({ key: STEPS_KEY(id), value: JSON.stringify(after) }, { onConflict: "key" });
      if (error) throw new Error(error.message);
    } catch (e: any) { log(`could not note ${step} for ${id}: ${e?.message || e}`); }
  });

  /** The new accounts of the last `days` days (To Do accounts and the hubs', not the admin's or samples), with their steps. */
  const report = async (days: number) => {
    const since = new Date(now() - days * 86_400_000).toISOString();
    const { data: users, error } = await deps.db().from("users").select("id, username, display_name, email, role, is_admin, created_at, archived_at")
      .gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
    if (error) throw new Error(error.message);
    const people = ((users || []) as any[]).filter((u) => !u.is_admin && !u.archived_at && !isDemoUsername(u.username) && !isSampleAccount(u) && (u.role === "todo" || u.role === "parent" || u.role === "teacher"));
    const keys = people.map((u) => STEPS_KEY(Number(u.id)));
    const recs = new Map<string, StepRecord>();
    for (let i = 0; i < keys.length; i += 200) {
      const { data } = await deps.db().from("settings").select("key, value").in("key", keys.slice(i, i + 200));
      for (const row of (data || []) as any[]) { try { recs.set(row.key, cleanStepRecord(JSON.parse(String(row.value || "{}")))); } catch { /* skip */ } }
    }
    const list = people.map((u) => {
      const rec = recs.get(STEPS_KEY(Number(u.id))) ?? cleanStepRecord({});
      const furthest = furthestStep(rec);
      return { id: Number(u.id), name: String(u.display_name || u.username || ""), email: String(u.email || ""), createdAt: u.created_at ? new Date(u.created_at).toISOString() : "",
        furthest, furthestLabel: STEP_LABEL[furthest], steps: rec.steps };
    });
    // Accounts made before steps were kept have no record at all: they're left out of the counts, not shown as stopping at the start.
    const tracked = list.filter((p) => recs.has(STEPS_KEY(p.id)));
    return { days, funnel: stepFunnel(tracked.map((p) => ({ steps: p.steps }))), tracked: tracked.length, untracked: list.length - tracked.length, people: tracked };
  };

  return { record, report, read };
}

export type UserSteps = ReturnType<typeof createUserSteps>;

/** The app's step, from a request body. */
export function stepFromBody(body: any): { step: AppStep; day?: string } | null {
  if (!body || !isAppStep(body.step)) return null;
  const day = typeof body.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : undefined;
  return { step: body.step, ...(day ? { day } : {}) };
}

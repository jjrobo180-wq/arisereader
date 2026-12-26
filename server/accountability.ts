// Accountability (a Todo Super App feature, shared/accountability.ts): shared spaces where people ask each
// other for things, get nudged until they're done, and check them off with proof (a photo or video,
// a filled-in worksheet, a quiz a child took). Spaces, members, tasks and check-ins are rows in
// Supabase (acct_* tables), so everyone in a space sees the same thing on every device. Proof files
// sit in a private bucket and are only ever opened through short signed links, by members.
import { askBestJson } from "./bestModel";
import type { Express, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import {
  LIMITS, QUIZ_PROMPT, WORKSHEET_PROMPT, aiUserMessage, cleanAiAsk, cleanAnswers, cleanCode, cleanDoneAlready, cleanQuiz, cleanTask, cleanWorksheet, dueOn,
  acctLinkName, type AcctLink, inviteCode, isDone, personStats, localNow, missedNow, missedText, newId, nudgeNow, nudgeText, scoreQuiz, cleanNotify, wantsAlert,
  type AcctTask, type Checkin, type Member, type NotifyKind, type Proof, type Space,
} from "../shared/accountability";
import { goUrl } from "../shared/todoReminders";
import {
  GOALS_PER_SPACE, cleanGoal, cleanGoalList, goalAlertText, goalNudgeText, goalState, isTrack, linkState, snapFrom, snapsFor, weekOf, weeklyReport,
  type AcctGoal, type DaySnap, type TrackKind,
} from "../shared/accountabilityTrack";
import type { FitData } from "../shared/fit";
import { ownedPath } from "../shared/ownedPath";

type Db = { from: (table: string) => any; storage: { from: (bucket: string) => any } };
type Push = (userId: number, message: { title: string; body: string; url?: string; tag?: string }) => Promise<number>;
type Ask = (system: string, user: string) => Promise<string>;
export type AccountabilityDeps = {
  db: () => Db;
  push: Push;
  ask?: Ask;
  aiReady?: () => boolean;
  nameOf: (userId: number) => Promise<string>;
  /** How many of this person's devices a notification would reach (Settings › Notifications status). */
  devices?: (userId: number) => Promise<{ apple: number; web: number }>;
  now?: () => number;
  /** Goals are kept with the space here (the settings table), with what was already sent about them. */
  kv?: { get(key: string): Promise<any | null>; set(key: string, value: unknown | null): Promise<void> };
  /** A person's trackers: Health & Fitness (food, workouts, water, weight, sleep) and their Habits. */
  trackers?: (userId: number) => Promise<TrackerData>;
};
export type TrackerData = { fit: FitData | null; habits: { name: string; days: string[] }[] };
const goalsKey = (spaceId: string) => `acct:goals:${spaceId}`;
const GOAL_SPACES = "acct:goal-spaces";
/** A member as the server sees them: with their own notification settings (never sent to the others). */
type MemberRow = Member & { notify: unknown };

const BUCKET = "accountability-proof";
const PROOF_TYPES: Record<string, { ext: string; kind: Proof["type"]; maxMb: number }> = {
  "image/jpeg": { ext: "jpg", kind: "photo", maxMb: 15 }, "image/png": { ext: "png", kind: "photo", maxMb: 15 }, "image/webp": { ext: "webp", kind: "photo", maxMb: 15 },
  "image/heic": { ext: "heic", kind: "photo", maxMb: 15 },
  "video/mp4": { ext: "mp4", kind: "video", maxMb: 100 }, "video/quicktime": { ext: "mov", kind: "video", maxMb: 100 }, "video/webm": { ext: "webm", kind: "video", maxMb: 100 },
};
const URL_FOR = (taskId: string) => goUrl("accountability", `task=${encodeURIComponent(taskId)}`);
const TZ = (v: unknown) => (typeof v === "string" && /^[A-Za-z_+\-/0-9]{1,60}$/.test(v) ? v : "");

const rowToTask = (r: any): AcctTask => ({ ...(r.data || {}), id: r.id, spaceId: r.space_id, assignee: r.assignee, createdBy: r.created_by, archived: !!r.archived, createdAt: r.created_at });
const rowToCheckin = (r: any): Checkin => ({ note: "", proof: [], answers: {}, score: null, feedback: "", reviewedBy: null, reviewedAt: null, status: "done", ...(r.data || {}), id: r.id, taskId: r.task_id, spaceId: r.space_id, day: r.day, by: r.by_user, at: r.at });

let bucketReady: Promise<void> | null = null;
function ensureBucket(db: Db) {
  bucketReady ??= Promise.resolve(db.storage.createBucket?.(BUCKET, { public: false, fileSizeLimit: "100MB", allowedMimeTypes: Object.keys(PROOF_TYPES) }))
    .then((r: any) => { if (r?.error && !/already exists|duplicate/i.test(r.error.message || "")) console.error("[accountability] bucket:", r.error.message); })
    .catch((e: any) => console.error("[accountability] bucket check:", e?.message));
  return bucketReady;
}

/** Worksheets and quizzes are made by OpenAI's best model (server/bestModel.ts), asked for a JSON object. */
const openAiJson: Ask = async (system, user) => {
  try { return await askBestJson({ system, content: user, maxTokens: 2500, temperature: 0.7, timeoutMs: 45_000, label: "accountability" }); }
  catch (e: any) { throw new Error(e?.status === 429 ? "busy" : "failed"); }
};

export function registerAccountabilityRoutes(app: Express, authMiddleware: RequestHandler, deps: AccountabilityDeps) {
  const now = deps.now ?? Date.now;
  const db = () => deps.db();
  const ask = deps.ask ?? openAiJson;
  const aiReady = deps.aiReady ?? (() => !!process.env.OPENAI_API_KEY);
  const writes = createAttemptLimiter({ max: 400, windowMs: 3600_000, now });
  const joins = createAttemptLimiter({ max: 20, windowMs: 3600_000, now });
  const pokes = createAttemptLimiter({ max: 30, windowMs: 3600_000, now });
  const ais = createAttemptLimiter({ max: 30, windowMs: 3600_000, now });
  const tests = createAttemptLimiter({ max: 12, windowMs: 3600_000, now });

  const me = (req: any, res: any): number | null => {
    const id = Number(req.user?.id);
    if (!Number.isSafeInteger(id) || req.adminPreview) { res.status(403).json({ message: "Sign in to your own account to use Accountability." }); return null; }
    return id;
  };
  const limited = (lim: ReturnType<typeof createAttemptLimiter>, key: string, res: any) => {
    const wait = lim.retryAfter(key);
    if (wait > 0) { res.status(429).json({ message: `Slow down a little. Try again in ${waitWords(wait)}.` }); return true; }
    lim.fail(key); return false;
  };
  const fail = (res: any, e: any, what: string) => { console.error(`[accountability] ${what}:`, e?.message || e); res.status(500).json({ message: "Accountability couldn't do that just now. Try again in a moment." }); };

  const mySpaceIds = async (userId: number): Promise<string[]> => {
    const { data, error } = await db().from("acct_members").select("space_id").eq("user_id", userId);
    if (error) throw error;
    return (data || []).map((r: any) => r.space_id);
  };
  const membersOf = async (spaceIds: string[]): Promise<Map<string, MemberRow[]>> => {
    const out = new Map<string, MemberRow[]>();
    if (!spaceIds.length) return out;
    const { data, error } = await db().from("acct_members").select("space_id, user_id, name, role, tz, notify").in("space_id", spaceIds);
    if (error) throw error;
    for (const r of data || []) out.set(r.space_id, [...(out.get(r.space_id) || []), { userId: r.user_id, name: r.name || "", role: r.role === "owner" ? "owner" : "member", tz: r.tz || "", notify: r.notify ?? {} } as MemberRow]);
    return out;
  };
  const memberOf = async (userId: number, spaceId: string): Promise<MemberRow[] | null> => {
    const m = (await membersOf([spaceId])).get(spaceId) || [];
    return m.some((x) => x.userId === userId) ? m : null;
  };
  const taskById = async (id: string): Promise<AcctTask | null> => {
    const { data, error } = await db().from("acct_tasks").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? rowToTask(data) : null;
  };
  const nameIn = (members: Member[], userId: number) => members.find((m) => m.userId === userId)?.name || "Your partner";
  /** Sends to one member of the space, if they want this kind of alert. Never throws. */
  const tell = (members: MemberRow[], userId: number, kind: NotifyKind, message: { title: string; body: string; url?: string; tag?: string }): Promise<number> => {
    const m = members.find((x) => x.userId === userId);
    if (!m || !wantsAlert(m.notify, kind)) return Promise.resolve(0);
    return deps.push(userId, message).catch(() => 0);
  };
  const publicMember = ({ notify: _n, ...m }: MemberRow): Member => m;

  /** Everything for this person: their spaces, members, tasks, and the last 60 days of check-ins. */
  app.get("/api/accountability", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    try {
      res.set("Cache-Control", "no-store");
      const tz = TZ(req.query.tz);
      if (tz) await db().from("acct_members").update({ tz }).eq("user_id", userId).neq("tz", tz);
      const ids = await mySpaceIds(userId);
      if (!ids.length) return res.json({ me: userId, spaces: [], tasks: [], checkins: [] });
      const [{ data: spaces, error: e1 }, members, { data: tasks, error: e2 }, { data: checks, error: e3 }] = await Promise.all([
        db().from("acct_spaces").select("id, name, code, created_by").in("id", ids),
        membersOf(ids),
        db().from("acct_tasks").select("*").in("space_id", ids).eq("archived", false).order("created_at", { ascending: true }).limit(2000),
        db().from("acct_checkins").select("*").in("space_id", ids).gte("day", new Date(now() - 62 * 86_400_000).toISOString().slice(0, 10)).order("at", { ascending: false }).limit(5000),
      ]);
      if (e1 || e2 || e3) throw e1 || e2 || e3;
      const out: Space[] = (spaces || []).map((s: any) => ({ id: s.id, name: s.name, code: s.code, createdBy: s.created_by, members: (members.get(s.id) || []).map(publicMember) }));
      // The Activity feed: reminders and missed deadlines from the last two weeks, and the names of removed
      // tasks that still have check-ins (they used to drop out of the feed).
      const liveIds = (tasks || []).map((t: any) => t.id);
      const since = new Date(now() - 15 * 86_400_000).toISOString().slice(0, 10);
      const goneIds = Array.from(new Set((checks || []).map((c: any) => c.task_id).filter((id: string) => !liveIds.includes(id)))).slice(0, 500);
      const [{ data: nrows }, { data: arows }, { data: grows }] = await Promise.all([
        liveIds.length ? db().from("acct_nudges").select("task_id, day, n, last_at").in("task_id", liveIds).gte("day", since).limit(2000) : Promise.resolve({ data: [] as any[] }),
        liveIds.length ? db().from("acct_alerts").select("task_id, day, kind, at").in("task_id", liveIds).gte("day", since).limit(2000) : Promise.resolve({ data: [] as any[] }),
        goneIds.length ? db().from("acct_tasks").select("id, data").in("id", goneIds) : Promise.resolve({ data: [] as any[] }),
      ]);
      const events = [
        ...(nrows || []).map((r: any) => ({ taskId: r.task_id, day: r.day, kind: "nudged" as const, at: r.last_at, n: r.n })),
        ...(arows || []).filter((r: any) => r.kind === "missed").map((r: any) => ({ taskId: r.task_id, day: r.day, kind: "missed" as const, at: r.at })),
      ];
      const gone = (grows || []).map((r: any) => ({ id: r.id, title: String(r.data?.title || "A removed task") }));
      const myNotify = Object.fromEntries((spaces || []).map((s: any) => [s.id, cleanNotify((members.get(s.id) || []).find((m) => m.userId === userId)?.notify)]));
      const taskList = (tasks || []).map(rowToTask);
      // Goals, and the last two weeks of each person whose numbers someone here follows (a linked to-do or a goal).
      const goals = deps.kv ? (await Promise.all(ids.map(async (id) => cleanGoalList(await deps.kv!.get(goalsKey(id)).catch(() => null), id)))).flat().filter((g) => !g.archived) : [];
      const followed = new Set<number>([...taskList.filter((t) => isTrack(t.link)).map((t) => t.assignee), ...goals.map((g) => g.who)]);
      const track: Record<number, DaySnap[]> = {};
      if (deps.trackers && followed.size) {
        const tzOf = (uid: number) => Array.from(members.values()).flat().find((m) => m.userId === uid && m.tz)?.tz || tz || "America/Denver";
        await Promise.all(Array.from(followed).slice(0, 12).map(async (uid) => {
          try { const d = await deps.trackers!(uid); const z = tzOf(uid); track[uid] = snapsFor(d, localNow(now(), z).day, z, 14); } catch { /* shown without numbers */ }
        }));
      }
      res.json({ me: userId, spaces: out, myNotify, tasks: taskList, checkins: (checks || []).map(rowToCheckin), events, gone, goals, track });
    } catch (e) { fail(res, e, "load"); }
  });

  /** A new space; whoever makes it is its first member. Body { name, myName, tz }. */
  app.post("/api/accountability/spaces", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      if ((await mySpaceIds(userId)).length >= LIMITS.spacesPerUser) return res.status(400).json({ message: `You can be in up to ${LIMITS.spacesPerUser} spaces.` });
      const name = String(req.body?.name || "").trim().slice(0, LIMITS.spaceName) || "Our space";
      const myName = String(req.body?.myName || "").trim().slice(0, LIMITS.name) || (await deps.nameOf(userId)) || "Me";
      const id = newId();
      let code = inviteCode();
      for (let i = 0; i < 4; i++) { const { data } = await db().from("acct_spaces").select("id").eq("code", code).maybeSingle(); if (!data) break; code = inviteCode(); }
      const { error } = await db().from("acct_spaces").insert({ id, name, code, created_by: userId });
      if (error) throw error;
      const { error: e2 } = await db().from("acct_members").insert({ space_id: id, user_id: userId, name: myName, role: "owner", tz: TZ(req.body?.tz) || "" });
      if (e2) throw e2;
      res.json({ ok: true, id, code });
    } catch (e) { fail(res, e, "new space"); }
  });

  /** Join with an invite code. Body { code, myName, tz }. */
  app.post("/api/accountability/join", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(joins, String(userId), res)) return;
    try {
      const code = cleanCode(req.body?.code);
      const { data: space, error } = await db().from("acct_spaces").select("id, name, created_by").eq("code", code).maybeSingle();
      if (error) throw error;
      if (!space) return res.status(404).json({ message: "That invite code didn't match a space. Check it and try again." });
      const members = (await membersOf([space.id])).get(space.id) || [];
      if (members.some((m) => m.userId === userId)) return res.json({ ok: true, id: space.id, already: true });
      if (members.length >= LIMITS.membersPerSpace) return res.status(400).json({ message: "That space is full." });
      const myName = String(req.body?.myName || "").trim().slice(0, LIMITS.name) || (await deps.nameOf(userId)) || "Partner";
      const { error: e2 } = await db().from("acct_members").insert({ space_id: space.id, user_id: userId, name: myName, role: "member", tz: TZ(req.body?.tz) || "" });
      if (e2) throw e2;
      for (const m of members) void tell(members, m.userId, "changes", { title: `${myName} joined ${space.name}`, body: "You can ask each other for things now.", url: goUrl("accountability"), tag: `acct-join-${space.id}` });
      res.json({ ok: true, id: space.id });
    } catch (e) { fail(res, e, "join"); }
  });

  /** Rename the space, change your own name, or make a new invite code. Body { name?, myName?, newCode? }. */
  app.patch("/api/accountability/spaces/:id", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const members = await memberOf(userId, String(req.params.id));
      if (!members) return res.status(404).json({ message: "That space isn't yours." });
      const owner = members.find((m) => m.userId === userId)?.role === "owner";
      const patch: any = {};
      if (typeof req.body?.name === "string" && owner) patch.name = req.body.name.trim().slice(0, LIMITS.spaceName) || "Our space";
      if (req.body?.newCode && owner) patch.code = inviteCode();
      if (Object.keys(patch).length) { const { error } = await db().from("acct_spaces").update(patch).eq("id", req.params.id); if (error) throw error; }
      if (typeof req.body?.myName === "string" && req.body.myName.trim()) {
        const { error } = await db().from("acct_members").update({ name: req.body.myName.trim().slice(0, LIMITS.name) }).eq("space_id", req.params.id).eq("user_id", userId);
        if (error) throw error;
      }
      res.json({ ok: true, code: patch.code });
    } catch (e) { fail(res, e, "space update"); }
  });

  /** Leave a space (the last one out deletes it, with its tasks, check-ins and proof). */
  app.post("/api/accountability/spaces/:id/leave", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    try {
      const id = String(req.params.id);
      const members = await memberOf(userId, id);
      if (!members) return res.json({ ok: true });
      const { error } = await db().from("acct_members").delete().eq("space_id", id).eq("user_id", userId);
      if (error) throw error;
      if (members.length <= 1) {
        const { data: files } = await db().from("acct_checkins").select("data").eq("space_id", id);
        const paths = (files || []).flatMap((r: any) => (r.data?.proof || []).map((p: Proof) => p.path)).filter(Boolean);
        if (paths.length) await db().storage.from(BUCKET).remove(paths).catch?.(() => {});
        await db().from("acct_spaces").delete().eq("id", id);
      } else {
        if (members.find((m) => m.userId === userId)?.role === "owner") {
          const next = members.find((m) => m.userId !== userId)!;
          await db().from("acct_members").update({ role: "owner" }).eq("space_id", id).eq("user_id", next.userId);
        }
        const who = nameIn(members, userId);
        for (const m of members) if (m.userId !== userId) void tell(members, m.userId, "changes", { title: `${who} left the space`, body: "Their tasks stay here. Invite them again any time.", url: goUrl("accountability"), tag: `acct-leave-${id}-${userId}` });
      }
      res.json({ ok: true });
    } catch (e) { fail(res, e, "leave"); }
  });

  /** A new task, or a change to one. Body { spaceId, task }. */
  const saveTask = async (req: any, res: any, existing: AcctTask | null) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const spaceId = existing?.spaceId || String(req.body?.spaceId || "");
      const members = await memberOf(userId, spaceId);
      if (!members) return res.status(404).json({ message: "That space isn't yours." });
      if (existing && existing.createdBy !== userId && existing.assignee !== userId) return res.status(403).json({ message: "Only the person who asked can change this." });
      const t = cleanTask(req.body?.task, members.map((m) => m.userId));
      if (!t) return res.status(400).json({ message: "Give it a name and pick who it's for." });
      if (existing) {
        const { error } = await db().from("acct_tasks").update({ data: t, assignee: t.assignee, updated_at: new Date(now()).toISOString() }).eq("id", existing.id);
        if (error) throw error;
        // The other person on it hears about the change (and a new assignee, that it's theirs now).
        const who = nameIn(members, userId);
        const told = new Set<number>([userId]);
        if (t.assignee !== existing.assignee && !told.has(t.assignee)) {
          told.add(t.assignee);
          void tell(members, t.assignee, "asked", { title: `${who} asked: ${t.title}`, body: `Now yours · by ${t.due}.`, url: URL_FOR(existing.id), tag: `acct-new-${existing.id}` });
        }
        for (const other of [existing.assignee, existing.createdBy, t.assignee]) if (!told.has(other)) {
          told.add(other);
          void tell(members, other, "changes", { title: `✏️ ${who} changed: ${t.title}`, body: t.title !== existing.title ? `Was “${existing.title}”. Now by ${t.due}.` : `By ${t.due} · ${t.repeat.every === "once" ? "once" : t.repeat.every}.`, url: URL_FOR(existing.id), tag: `acct-edit-${existing.id}` });
        }
        return res.json({ ok: true, id: existing.id });
      }
      const { count } = await db().from("acct_tasks").select("id", { count: "exact", head: true }).eq("space_id", spaceId).eq("archived", false);
      if ((count || 0) >= LIMITS.tasksPerSpace) return res.status(400).json({ message: "This space has as many tasks as it can hold. Remove a few first." });
      const id = newId();
      const { error } = await db().from("acct_tasks").insert({ id, space_id: spaceId, data: t, assignee: t.assignee, created_by: userId, created_at: new Date(now()).toISOString() });
      if (error) throw error;
      if (t.assignee !== userId) {
        const asker = nameIn(members, userId);
        void tell(members, t.assignee, "asked", { title: `${asker} asked: ${t.title}`, body: `${t.kind === "worksheet" ? "A worksheet" : t.kind === "quiz" ? "A quiz for your little one" : "A new to-do"} · ${t.repeat.every === "once" ? "once" : t.repeat.every === "daily" ? "every day" : t.repeat.every === "weekdays" ? "weekdays" : "weekly"}, by ${t.due}.`, url: URL_FOR(id), tag: `acct-new-${id}` });
      }
      res.json({ ok: true, id });
    } catch (e) { fail(res, e, "task save"); }
  };
  app.post("/api/accountability/tasks", authMiddleware, (req: any, res) => void saveTask(req, res, null));
  app.put("/api/accountability/tasks/:id", authMiddleware, async (req: any, res) => {
    try { const t = await taskById(String(req.params.id)); if (!t || t.archived) return res.status(404).json({ message: "That task is gone." }); await saveTask(req, res, t); } catch (e) { fail(res, e, "task change"); }
  });
  app.delete("/api/accountability/tasks/:id", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    try {
      const t = await taskById(String(req.params.id));
      if (!t || !(await memberOf(userId, t.spaceId))) return res.json({ ok: true });
      if (t.createdBy !== userId && t.assignee !== userId) return res.status(403).json({ message: "Only the person who asked can remove this." });
      const { error } = await db().from("acct_tasks").update({ archived: true }).eq("id", t.id);
      if (error) throw error;
      const members = (await memberOf(userId, t.spaceId)) || [];
      const other = t.createdBy === userId ? t.assignee : t.createdBy;
      if (other !== userId) void tell(members, other, "changes", { title: `🗑 ${nameIn(members, userId)} removed: ${t.title}`, body: "It's off the list. Nothing more to do for it.", url: goUrl("accountability"), tag: `acct-del-${t.id}` });
      res.json({ ok: true });
    } catch (e) { fail(res, e, "task remove"); }
  });

  // ---- goals (shared/accountabilityTrack.ts): weekly targets and a weight to reach, tracked from Health & Fitness and Habits ----
  const readGoals = async (spaceId: string) => cleanGoalList(await deps.kv!.get(goalsKey(spaceId)), spaceId);
  const writeGoals = async (spaceId: string, goals: AcctGoal[]) => {
    await deps.kv!.set(goalsKey(spaceId), goals);
    const list: string[] = (await deps.kv!.get(GOAL_SPACES).catch(() => null)) || [];
    const has = goals.some((g) => !g.archived);
    if (has && !list.includes(spaceId)) await deps.kv!.set(GOAL_SPACES, [...list, spaceId].slice(-5000));
    if (!has && list.includes(spaceId)) await deps.kv!.set(GOAL_SPACES, list.filter((x) => x !== spaceId));
  };
  /** A new goal or a change to one. Body { spaceId, goal }. */
  app.post("/api/accountability/goals", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    if (!deps.kv) return res.status(503).json({ message: "Goals aren't available right now." });
    try {
      const spaceId = String(req.body?.spaceId || "");
      const members = await memberOf(userId, spaceId);
      if (!members) return res.status(404).json({ message: "That space isn't yours." });
      const goals = await readGoals(spaceId);
      const old = goals.find((g) => g.id === req.body?.goal?.id && !g.archived);
      if (old && old.by !== userId && old.who !== userId) return res.status(403).json({ message: "Only the two people on a goal can change it." });
      let startKg = old?.startKg || 0;
      if (!old && req.body?.goal?.metric === "weight" && deps.trackers) {
        try { const d = await deps.trackers(Number(req.body.goal.who)); const ws = [...(d.fit?.weights || [])].sort((a, b) => a.date.localeCompare(b.date)); startKg = ws[ws.length - 1]?.kg || 0; } catch { /* no start */ }
      }
      const g = cleanGoal({ ...req.body?.goal, id: old?.id, createdAt: old?.createdAt }, members.map((m) => m.userId), old?.by ?? userId, spaceId, new Date(now()).toISOString(), startKg);
      if (!g) return res.status(400).json({ message: "Pick what to track, who it's for, and a target." });
      if (!old && goals.filter((x) => !x.archived).length >= GOALS_PER_SPACE) return res.status(400).json({ message: `A space can have up to ${GOALS_PER_SPACE} goals.` });
      await writeGoals(spaceId, [...goals.filter((x) => x.id !== g.id), g]);
      if (!old && g.who !== userId) void tell(members, g.who, "asked", { title: `${nameIn(members, userId)} set you a goal`, body: `${g.title}${g.reward ? ` · Reward: ${g.reward}` : ""}. It's tracked from what you log.`, url: goUrl("accountability", "tab=goals"), tag: `acct-goal-${g.id}` });
      res.json({ ok: true, goal: g });
    } catch (e) { fail(res, e, "goal save"); }
  });
  app.delete("/api/accountability/goals/:id", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (!deps.kv) return res.json({ ok: true });
    try {
      const spaceId = String(req.query.space || "");
      if (!(await memberOf(userId, spaceId))) return res.json({ ok: true });
      const goals = await readGoals(spaceId);
      const g = goals.find((x) => x.id === req.params.id);
      if (!g) return res.json({ ok: true });
      if (g.by !== userId && g.who !== userId) return res.status(403).json({ message: "Only the two people on a goal can remove it." });
      await writeGoals(spaceId, goals.map((x) => (x.id === g.id ? { ...x, archived: true } : x)).filter((x) => !x.archived || Date.parse(x.createdAt) > now() - 90 * 86_400_000));
      res.json({ ok: true });
    } catch (e) { fail(res, e, "goal remove"); }
  });

  /** Somewhere to put a photo or video of the finished work. Body { spaceId, type, size }. */
  app.post("/api/accountability/upload-url", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const spaceId = String(req.body?.spaceId || "");
      if (!(await memberOf(userId, spaceId))) return res.status(404).json({ message: "That space isn't yours." });
      const type = String(req.body?.type || "").split(";")[0].toLowerCase();
      const kind = PROOF_TYPES[type];
      if (!kind) return res.status(400).json({ message: "Photos can be JPG, PNG, WebP or HEIC; videos MP4 or MOV." });
      const size = Number(req.body?.size) || 0;
      if (size <= 0 || size > kind.maxMb * 1024 * 1024) return res.status(400).json({ message: kind.kind === "video" ? "Videos can be up to 100 MB. Try a shorter clip." : "Photos can be up to 15 MB." });
      await ensureBucket(db());
      const path = `${spaceId}/${userId}/${Date.now().toString(36)}-${randomUUID().slice(0, 8)}.${kind.ext}`;
      const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      res.json({ url: data.signedUrl, path, kind: kind.kind });
    } catch (e) { fail(res, e, "upload link"); }
  });

  /** Short links to look at proof. Body { paths }. Only files in the person's spaces. */
  app.post("/api/accountability/proof-urls", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    try {
      const mine = new Set(await mySpaceIds(userId));
      const paths = (Array.isArray(req.body?.paths) ? req.body.paths : []).map(String).filter((p: string) => /^[A-Za-z0-9_-]+\/\d+\/[A-Za-z0-9.-]+$/.test(p) && mine.has(p.split("/")[0])).slice(0, 40);
      const out: Record<string, string> = {};
      for (const p of paths) {
        const { data } = await db().storage.from(BUCKET).createSignedUrl(p, 3600);
        if (data?.signedUrl) out[p] = data.signedUrl;
      }
      res.json({ urls: out });
    } catch (e) { fail(res, e, "proof links"); }
  });

  /** Check it off for a day. Body { taskId, day, note, proof, answers }. One check-in per task and
   *  day: checking off again (after a redo) replaces it. Tells the one who asked. */
  app.post("/api/accountability/checkins", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const t = await taskById(String(req.body?.taskId || ""));
      const members = t ? await memberOf(userId, t.spaceId) : null;
      if (!t || !members || t.archived) return res.status(404).json({ message: "That task is gone." });
      const day = String(req.body?.day || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return res.status(400).json({ message: "Which day is this for?" });
      const proof: Proof[] = (Array.isArray(req.body?.proof) ? req.body.proof : []).slice(0, LIMITS.proofs)
        .filter((p: any) => typeof p?.path === "string" && ownedPath(p.path, `${t.spaceId}/${userId}/`) && /^[A-Za-z0-9_/.-]+$/.test(p.path))
        .map((p: any) => ({ path: p.path, type: p.type === "video" ? "video" : "photo" }));
      if (t.proof !== "none" && !proof.length && t.kind === "task") return res.status(400).json({ message: t.proof === "video" ? "Add a video of the finished work." : "Add a photo of the finished work." });
      const answers = cleanAnswers(req.body?.answers);
      const score = t.kind === "quiz" && t.quiz ? scoreQuiz(t.quiz, answers) : null;
      const status = t.review && t.createdBy !== userId ? "done" : "approved";
      const data = { note: String(req.body?.note || "").slice(0, LIMITS.note), proof, answers, score, status, feedback: "", reviewedBy: null, reviewedAt: null };
      const { data: old } = await db().from("acct_checkins").select("id").eq("task_id", t.id).eq("day", day).maybeSingle();
      const id = old?.id || newId();
      const row = { id, task_id: t.id, space_id: t.spaceId, day, by_user: userId, at: new Date(now()).toISOString(), data };
      const { error } = old ? await db().from("acct_checkins").update(row).eq("id", id) : await db().from("acct_checkins").insert(row);
      if (error) throw error;
      const who = nameIn(members, userId);
      const extra = score ? ` · ${score.right}/${score.total} right` : proof.length ? ` · ${proof.some((p) => p.type === "video") ? "video" : "photo"} attached` : "";
      for (const m of members) if (m.userId !== userId && (m.userId === t.createdBy || t.createdBy === userId)) {
        void tell(members, m.userId, "done", { title: `✓ ${who} did it: ${t.title}`, body: `${status === "done" ? "Tap to look and approve." : "Checked off."}${extra}`, url: URL_FOR(t.id), tag: `acct-done-${t.id}-${day}` });
      }
      res.json({ ok: true, id, status, score });
    } catch (e) { fail(res, e, "check-in"); }
  });

  /** Something already done that nobody asked for yet ("I did the dishes"): sent with its photo or
   *  video in one go. Makes a one-time to-do for the sender, already checked off for that day and
   *  waiting for someone else in the space to look and approve. Body { spaceId, title, note, proof, day }. */
  app.post("/api/accountability/done", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const spaceId = String(req.body?.spaceId || "");
      const members = await memberOf(userId, spaceId);
      if (!members) return res.status(404).json({ message: "That space isn't yours." });
      const asked = cleanDoneAlready(req.body, members.find((m) => m.userId === userId)?.tz || "", now());
      if (!asked) return res.status(400).json({ message: "Say what you did." });
      const proof: Proof[] = (Array.isArray(req.body?.proof) ? req.body.proof : []).slice(0, LIMITS.proofs)
        .filter((p: any) => typeof p?.path === "string" && ownedPath(p.path, `${spaceId}/${userId}/`) && /^[A-Za-z0-9_/.-]+$/.test(p.path))
        .map((p: any) => ({ path: p.path, type: p.type === "video" ? "video" : "photo" }));
      if (!proof.length) return res.status(400).json({ message: "Add a photo or video of it." });
      const others = members.filter((m) => m.userId !== userId);
      const t = cleanTask({ title: asked.title, kind: "task", assignee: userId, repeat: { every: "once", date: asked.day }, due: "23:59", nag: 0, proof: "either", review: others.length > 0 }, members.map((m) => m.userId))!;
      const taskId = newId();
      const { error } = await db().from("acct_tasks").insert({ id: taskId, space_id: spaceId, data: t, assignee: userId, created_by: userId, created_at: new Date(now()).toISOString() });
      if (error) throw error;
      // Waiting for someone else to approve (status "done"), unless they're alone in the space.
      const status = others.length ? "done" : "approved";
      const checkId = newId();
      const data = { note: asked.note, proof, answers: {}, score: null, status, feedback: "", reviewedBy: null, reviewedAt: null };
      const { error: e2 } = await db().from("acct_checkins").insert({ id: checkId, task_id: taskId, space_id: spaceId, day: asked.day, by_user: userId, at: new Date(now()).toISOString(), data });
      if (e2) throw e2;
      const who = nameIn(members, userId);
      const kind = proof.some((p) => p.type === "video") ? "video" : "photo";
      for (const m of others) void tell(members, m.userId, "done", { title: `✓ ${who} did it: ${asked.title}`, body: `${kind === "video" ? "Video" : "Photo"} attached. Tap to look and approve.`, url: URL_FOR(taskId), tag: `acct-done-${taskId}-${asked.day}` });
      res.json({ ok: true, id: checkId, taskId, status });
    } catch (e) { fail(res, e, "done already"); }
  });

  /** The one who asked approves it, or sends it back. Body { status: "approved"|"redo", feedback }. */
  app.post("/api/accountability/checkins/:id/review", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const { data: row, error } = await db().from("acct_checkins").select("*").eq("id", String(req.params.id)).maybeSingle();
      if (error) throw error;
      const c = row ? rowToCheckin(row) : null;
      const t = c ? await taskById(c.taskId) : null;
      const members = t ? await memberOf(userId, t.spaceId) : null;
      if (!c || !t || !members) return res.status(404).json({ message: "That check-in is gone." });
      if (c.by === userId) return res.status(403).json({ message: "Someone else checks your work." });
      const status = req.body?.status === "redo" ? "redo" : "approved";
      const feedback = String(req.body?.feedback || "").slice(0, LIMITS.feedback);
      const data = { ...row.data, status, feedback, reviewedBy: userId, reviewedAt: new Date(now()).toISOString() };
      const { error: e2 } = await db().from("acct_checkins").update({ data }).eq("id", c.id);
      if (e2) throw e2;
      // A redo starts the nudges again.
      if (status === "redo") await db().from("acct_nudges").delete().eq("task_id", t.id).eq("day", c.day);
      const who = nameIn(members, userId);
      void tell(members, c.by, "reviews", status === "approved"
        ? { title: `⭐ ${who} approved: ${t.title}`, body: feedback || "Great job!", url: URL_FOR(t.id), tag: `acct-ok-${c.id}` }
        : { title: `↺ ${who} asked for a redo: ${t.title}`, body: feedback || "Take another look.", url: URL_FOR(t.id), tag: `acct-redo-${c.id}` });
      res.json({ ok: true });
    } catch (e) { fail(res, e, "review"); }
  });

  /** A friendly poke right now, from the one who asked. */
  app.post("/api/accountability/tasks/:id/poke", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(pokes, `${userId}:${req.params.id}`, res)) return;
    try {
      const t = await taskById(String(req.params.id));
      const members = t ? await memberOf(userId, t.spaceId) : null;
      if (!t || !members) return res.status(404).json({ message: "That task is gone." });
      if (t.assignee === userId) return res.status(400).json({ message: "That one's yours." });
      if (!wantsAlert(members.find((m) => m.userId === t.assignee)?.notify, "pokes")) return res.json({ ok: true, sent: 0, off: true });
      const sent = await deps.push(t.assignee, { title: `👋 ${nameIn(members, userId)}: ${t.title}`, body: String(req.body?.message || "").slice(0, 200) || "Just checking in on this one.", url: URL_FOR(t.id), tag: `acct-poke-${t.id}` });
      res.json({ ok: true, sent });
    } catch (e) { fail(res, e, "poke"); }
  });

  /** Your own notification settings for a space. Body { notify: { asked: true, missed: false, … } }. */
  app.put("/api/accountability/spaces/:id/notify", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(writes, String(userId), res)) return;
    try {
      const id = String(req.params.id);
      if (!(await memberOf(userId, id))) return res.status(404).json({ message: "That space isn't yours." });
      const notify = cleanNotify(req.body?.notify);
      const { error } = await db().from("acct_members").update({ notify }).eq("space_id", id).eq("user_id", userId);
      if (error) throw error;
      res.json({ ok: true, notify });
    } catch (e) { fail(res, e, "notify settings"); }
  });

  /** Who in the space will actually get alerts: how many devices each person has notifications on for,
   *  and whether they've turned any kind off. Counts only, never the devices themselves. */
  app.get("/api/accountability/spaces/:id/notify-status", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    try {
      const members = await memberOf(userId, String(req.params.id));
      if (!members) return res.status(404).json({ message: "That space isn't yours." });
      const people = await Promise.all(members.map(async (m) => {
        const d = deps.devices ? await deps.devices(m.userId).catch(() => null) : null;
        const prefs = cleanNotify(m.notify);
        return { userId: m.userId, name: m.name, apple: d?.apple ?? 0, web: d?.web ?? 0, known: !!d, off: Object.entries(prefs).filter(([, v]) => !v).map(([k]) => k) };
      }));
      res.set("Cache-Control", "no-store").json({ people });
    } catch (e) { fail(res, e, "notify status"); }
  });

  /** A real test notification to everyone in the space (you too), so you can see it arrive on each
   *  phone. Answers with how many devices each person's test reached. */
  app.post("/api/accountability/spaces/:id/test", authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    if (limited(tests, String(userId), res)) return;
    try {
      const id = String(req.params.id);
      const members = await memberOf(userId, id);
      if (!members) return res.status(404).json({ message: "That space isn't yours." });
      const who = nameIn(members, userId);
      const results = await Promise.all(members.map(async (m) => ({
        userId: m.userId, name: m.name,
        delivered: await deps.push(m.userId, m.userId === userId
          ? { title: "🔔 Accountability test", body: "Notifications work on this device. Your partner got one too.", url: goUrl("accountability"), tag: `acct-test-${id}-${m.userId}` }
          : { title: `🔔 Test from ${who}`, body: `${who} is checking that Accountability alerts reach you. You're all set!`, url: goUrl("accountability"), tag: `acct-test-${id}-${m.userId}` }).catch(() => 0),
      })));
      res.json({ ok: true, results });
    } catch (e) { fail(res, e, "notify test"); }
  });

  /** The AI makes a worksheet or a quiz (metered like every AI call in server/routes.ts). The app
   *  falls back to the built-in maker (shared/accountability.ts) when this fails. */
  app.post(["/api/accountability/ai/worksheet", "/api/accountability/ai/quiz"], authMiddleware, async (req: any, res) => {
    const userId = me(req, res); if (userId == null) return;
    const a = cleanAiAsk(req.body);
    if (!a) return res.status(400).json({ message: "What should it be about?" });
    if (!aiReady()) return res.status(503).json({ message: "AI isn't set up here.", builtin: true });
    if (limited(ais, String(userId), res)) return;
    const quiz = req.path.endsWith("/quiz");
    try {
      const text = await ask(quiz ? QUIZ_PROMPT : WORKSHEET_PROMPT, aiUserMessage(a));
      let parsed: any = null; try { parsed = JSON.parse(text); } catch { /* below */ }
      const made = quiz ? cleanQuiz(parsed) : cleanWorksheet(parsed);
      if (!made) return res.status(502).json({ message: "The AI's answer couldn't be used.", builtin: true });
      res.json(quiz ? { quiz: made } : { worksheet: made });
    } catch (e: any) {
      res.status(e?.message === "busy" ? 503 : 502).json({ message: "The AI is busy right now.", builtin: true });
    }
  });
}

// ---- every minute: nudges for the assignee of anything due and not done, and a one-time alert to
// the one who asked when a deadline passes without it being done ----

export async function sendDueAccountabilityNudges(deps: Pick<AccountabilityDeps, "db" | "push" | "now">): Promise<number> {
  const db = deps.db(); const nowMs = (deps.now ?? Date.now)();
  const { data: rows, error } = await db.from("acct_tasks").select("*").eq("archived", false).limit(5000);
  if (error) throw error;
  // Nudges need a nag interval; missed-deadline alerts need someone else to have asked.
  const tasks = (rows || []).map(rowToTask).filter((t: AcctTask) => t.nag > 0 || t.createdBy !== t.assignee);
  if (!tasks.length) return 0;
  const spaceIds = Array.from(new Set(tasks.map((t: AcctTask) => t.spaceId)));
  const { data: mrows } = await db.from("acct_members").select("space_id, user_id, name, tz, notify").in("space_id", spaceIds);
  const members = (mrows || []) as { space_id: string; user_id: number; name: string; tz: string; notify?: unknown }[];
  const member = (spaceId: string, userId: number) => members.find((m) => m.space_id === spaceId && m.user_id === userId);
  const tzOf = (userId: number) => members.find((m) => m.user_id === userId && m.tz)?.tz || "America/Denver";
  const days = new Set<string>(); const localByTask = new Map<string, { day: string; minutes: number }>();
  for (const t of tasks) { const l = localNow(nowMs, tzOf(t.assignee)); localByTask.set(t.id, l); days.add(l.day); }
  // Only tasks whose people are still in the space.
  const due = tasks.filter((t: AcctTask) => dueOn(t, localByTask.get(t.id)!.day) && member(t.spaceId, t.assignee));
  if (!due.length) return 0;
  const ids = due.map((t: AcctTask) => t.id);
  const [{ data: crows }, { data: nrows }, { data: arows }] = await Promise.all([
    db.from("acct_checkins").select("task_id, day, data").in("task_id", ids).in("day", Array.from(days)),
    db.from("acct_nudges").select("task_id, day, n, last_at").in("task_id", ids).in("day", Array.from(days)),
    db.from("acct_alerts").select("task_id, day, kind").in("task_id", ids).in("day", Array.from(days)),
  ]);
  let sent = 0;
  for (const t of due) {
    const l = localByTask.get(t.id)!;
    const c = (crows || []).find((r: any) => r.task_id === t.id && r.day === l.day);
    const done = isDone(c ? { status: c.data?.status } as Checkin : null);
    const assignee = member(t.spaceId, t.assignee)!;
    const asker = member(t.spaceId, t.createdBy);

    // The nudge to the one doing it.
    const n = (nrows || []).find((r: any) => r.task_id === t.id && r.day === l.day);
    const last = n ? { at: Date.parse(n.last_at), n: n.n } : null;
    if (wantsAlert(assignee.notify, "reminders") && nudgeNow(t, done, l, last, nowMs)) {
      const text = nudgeText(t, t.createdBy === t.assignee ? "" : asker?.name || "", last?.n ?? 0);
      // Marked first, so a slow send can't make the next minute's pass send it twice.
      await db.from("acct_nudges").upsert({ task_id: t.id, day: l.day, n: (last?.n ?? 0) + 1, last_at: new Date(nowMs).toISOString() });
      try { if (await deps.push(t.assignee, { ...text, url: URL_FOR(t.id), tag: `acct-nudge-${t.id}` })) sent++; } catch { /* next time */ }
    }

    // The heads-up to the one who asked, once.
    if (asker && missedNow(t, done, l, nowMs) && !(arows || []).some((r: any) => r.task_id === t.id && r.day === l.day && r.kind === "missed")) {
      const { error: e } = await db.from("acct_alerts").upsert({ task_id: t.id, day: l.day, kind: "missed", at: new Date(nowMs).toISOString() });
      if (e) { console.error("[accountability] missed mark:", e.message); continue; }
      if (wantsAlert(asker.notify, "missed")) {
        try { if (await deps.push(t.createdBy, { ...missedText(t, assignee.name), url: URL_FOR(t.id), tag: `acct-missed-${t.id}-${l.day}` })) sent++; } catch { /* sent once only */ }
      }
    }
  }
  return sent;
}

/** Something was logged in a linked app (Potty Training): each of this person's to-dos linked to it that's due
 *  today is checked off for today, as if they had tapped Done, and whoever asked hears about it.
 *  `what` says what was logged ("Pee in the potty"). Returns how many were checked off. */
export async function checkOffLinkedTasks(deps: Pick<AccountabilityDeps, "db" | "push" | "now">, userId: number, link: Exclude<AcctLink, "">, what: string): Promise<number> {
  const db = deps.db(); const nowMs = (deps.now ?? Date.now)();
  const { data: rows, error } = await db.from("acct_tasks").select("*").eq("assignee", userId).eq("archived", false).limit(500);
  if (error) throw error;
  const tasks = (rows || []).map(rowToTask).filter((t: AcctTask) => t.link === link && t.kind === "task");
  if (!tasks.length) return 0;
  const { data: mrows } = await db.from("acct_members").select("space_id, user_id, name, tz, notify").in("space_id", Array.from(new Set(tasks.map((t: AcctTask) => t.spaceId))));
  const members = (mrows || []) as { space_id: string; user_id: number; name: string; tz: string; notify?: unknown }[];
  const member = (spaceId: string, id: number) => members.find((m) => m.space_id === spaceId && m.user_id === id);
  const app = acctLinkName(link);
  let done = 0;
  for (const t of tasks) {
    const me = member(t.spaceId, userId);
    if (!me) continue;
    const day = localNow(nowMs, me.tz || members.find((m) => m.user_id === userId && m.tz)?.tz || "America/Denver").day;
    if (!dueOn(t, day)) continue;
    const { data: old } = await db.from("acct_checkins").select("id").eq("task_id", t.id).eq("day", day).maybeSingle();
    if (old) continue;
    const status = t.review && t.createdBy !== userId ? "done" : "approved";
    const data = { note: `Logged in ${app}: ${what}`.slice(0, LIMITS.note), proof: [], answers: {}, score: null, status, feedback: "", reviewedBy: null, reviewedAt: null, via: link };
    const { error: e } = await db.from("acct_checkins").insert({ id: newId(), task_id: t.id, space_id: t.spaceId, day, by_user: userId, at: new Date(nowMs).toISOString(), data });
    if (e) { console.error("[accountability] linked check-off:", e.message); continue; }
    done++;
    const asker = t.createdBy !== userId ? member(t.spaceId, t.createdBy) : undefined;
    if (asker && wantsAlert(asker.notify, "done")) {
      try { await deps.push(t.createdBy, { title: `✓ ${me.name || "They"} did it: ${t.title}`, body: `${what} · logged in ${app}`, url: URL_FOR(t.id), tag: `acct-done-${t.id}-${day}` }); } catch { /* the check-off still counts */ }
    }
  }
  return done;
}

/** Something was logged in Health & Fitness or Habits: each of this person's to-dos linked to a tracker that's due
 *  today and now met ("3 of 3 meals logged", "Water goal reached") is checked off, and whoever asked hears about it.
 *  Returns how many were checked off. */
export async function checkOffTracked(deps: Pick<AccountabilityDeps, "db" | "push" | "now">, userId: number, data: TrackerData, only?: TrackKind[]): Promise<number> {
  const db = deps.db(); const nowMs = (deps.now ?? Date.now)();
  const { data: rows, error } = await db.from("acct_tasks").select("*").eq("assignee", userId).eq("archived", false).limit(500);
  if (error) throw error;
  const tasks = (rows || []).map(rowToTask).filter((t: AcctTask) => t.kind === "task" && isTrack(t.link) && (!only || only.includes(t.link as TrackKind)));
  if (!tasks.length) return 0;
  const { data: mrows } = await db.from("acct_members").select("space_id, user_id, name, tz, notify").in("space_id", Array.from(new Set(tasks.map((t: AcctTask) => t.spaceId))));
  const members = (mrows || []) as { space_id: string; user_id: number; name: string; tz: string; notify?: unknown }[];
  const member = (spaceId: string, id: number) => members.find((m) => m.space_id === spaceId && m.user_id === id);
  const snaps = new Map<string, DaySnap>();
  let done = 0;
  for (const t of tasks) {
    const me = member(t.spaceId, userId);
    if (!me) continue;
    const tz = me.tz || members.find((m) => m.user_id === userId && m.tz)?.tz || "America/Denver";
    const day = localNow(nowMs, tz).day;
    if (!dueOn(t, day)) continue;
    const key = `${tz}|${day}`;
    if (!snaps.has(key)) snaps.set(key, snapFrom(data, day, tz));
    const st = linkState({ link: t.link as TrackKind, goal: t.linkGoal, ref: t.linkRef }, snaps.get(key)!);
    if (!st.met) continue;
    const { data: old } = await db.from("acct_checkins").select("id").eq("task_id", t.id).eq("day", day).maybeSingle();
    if (old) continue;
    const app = acctLinkName(t.link);
    const status = t.review && t.createdBy !== userId ? "done" : "approved";
    const cdata = { note: `Logged in ${app}: ${st.text}`.slice(0, LIMITS.note), proof: [], answers: {}, score: null, status, feedback: "", reviewedBy: null, reviewedAt: null, via: t.link };
    const { error: e } = await db.from("acct_checkins").insert({ id: newId(), task_id: t.id, space_id: t.spaceId, day, by_user: userId, at: new Date(nowMs).toISOString(), data: cdata });
    if (e) { console.error("[accountability] tracked check-off:", e.message); continue; }
    done++;
    const asker = t.createdBy !== userId ? member(t.spaceId, t.createdBy) : undefined;
    if (asker && wantsAlert(asker.notify, "done")) {
      try { await deps.push(t.createdBy, { title: `✓ ${me.name || "They"} did it: ${t.title}`, body: `${st.text} · from ${app}`, url: URL_FOR(t.id), tag: `acct-done-${t.id}-${day}` }); } catch { /* the check-off still counts */ }
    }
  }
  return done;
}

/** Goals: a heads-up when one slips (Thursday on, once a week), a cheer when one is reached, last week's misses on
 *  Monday, and a short report for everyone on Sunday evening. What was sent is kept so nothing goes twice. */
export async function sendGoalAlerts(deps: Pick<AccountabilityDeps, "db" | "push" | "now" | "kv" | "trackers">): Promise<number> {
  if (!deps.kv || !deps.trackers) return 0;
  const db = deps.db(); const nowMs = (deps.now ?? Date.now)();
  const spaces: string[] = (await deps.kv.get(GOAL_SPACES).catch(() => null)) || [];
  let sent = 0;
  for (const spaceId of spaces.slice(0, 2000)) {
    const goals = cleanGoalList(await deps.kv.get(goalsKey(spaceId)).catch(() => null), spaceId).filter((g) => !g.archived);
    if (!goals.length) continue;
    const { data: mrows } = await db.from("acct_members").select("user_id, name, tz, notify").eq("space_id", spaceId);
    const members = (mrows || []) as { user_id: number; name: string; tz: string; notify?: unknown }[];
    const member = (id: number) => members.find((m) => m.user_id === id);
    const marks: Record<string, string> = (await deps.kv.get(`acct:goalsent:${spaceId}`).catch(() => null)) || {};
    let changed = false;
    const mark = (key: string) => { if (marks[key]) return false; marks[key] = new Date(nowMs).toISOString(); changed = true; return true; };
    const send = async (to: number, kind: NotifyKind, m: { title: string; body: string }, tag: string) => {
      const mm = member(to); if (!mm || !wantsAlert(mm.notify, kind)) return;
      try { if (await deps.push(to, { ...m, url: goUrl("accountability", "tab=goals"), tag })) sent++; } catch { /* once only */ }
    };
    const data = new Map<number, TrackerData>();
    for (const g of goals) {
      const who = member(g.who); if (!who) continue;
      if (!data.has(g.who)) data.set(g.who, await deps.trackers(g.who).catch(() => ({ fit: null, habits: [] })));
      const tz = who.tz || "America/Denver";
      const local = localNow(nowMs, tz);
      const d = data.get(g.who)!;
      const units = d.fit?.profile?.units === "kg" ? "kg" : "lb";
      const snaps = snapsFor(d, local.day, tz, 14);
      const st = goalState(g, snaps, local.day, units);
      const week = weekOf(local.day)[0];
      const asker = g.by !== g.who ? member(g.by) : undefined;
      if (st.reached && mark(g.metric === "weight" ? `reached:${g.id}` : `reached:${g.id}:${week}`)) {
        if (asker) await send(g.by, "done", goalAlertText(g, who.name, "reached", st), `acct-goal-${g.id}`);
        await send(g.who, "reviews", { title: `🎯 Goal reached: ${g.title}`, body: `${st.text}.${g.reward ? ` Reward: ${g.reward}` : " Nice work."}` }, `acct-goal-${g.id}`);
        continue;
      }
      const weekday = (new Date(`${local.day}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday 0
      if (!st.onTrack && !st.reached && weekday >= 3 && local.minutes >= 17 * 60 && local.minutes <= 20 * 60 && mark(`behind:${g.id}:${week}`)) {
        if (asker) await send(g.by, "missed", goalAlertText(g, who.name, "behind", st), `acct-goal-${g.id}`);
        await send(g.who, "reminders", goalNudgeText(g, asker?.name || "", st), `acct-goal-${g.id}`);
      }
      // Monday morning: last week's result for weekly goals that weren't made.
      if (g.metric !== "weight" && weekday === 0 && local.minutes >= 8 * 60 && local.minutes <= 11 * 60) {
        const lastDay = addDaysIso(local.day, -1);
        if (g.createdAt.slice(0, 10) <= lastDay) {
          const last = goalState(g, snaps, lastDay, units);
          if (!last.reached && mark(`missed:${g.id}:${weekOf(lastDay)[0]}`) && asker) await send(g.by, "missed", goalAlertText(g, who.name, "missed", last), `acct-goal-${g.id}`);
        }
      }
    }
    // Sunday evening: one short report each.
    for (const m of members) {
      const local = localNow(nowMs, m.tz || "America/Denver");
      const weekday = (new Date(`${local.day}T12:00:00Z`).getUTCDay() + 6) % 7;
      if (weekday !== 6 || local.minutes < 18 * 60 || local.minutes > 21 * 60) continue;
      if (!mark(`report:${m.user_id}:${weekOf(local.day)[0]}`)) continue;
      const [{ data: trows }, { data: crows }] = await Promise.all([
        db.from("acct_tasks").select("*").eq("space_id", spaceId).eq("archived", false).limit(500),
        db.from("acct_checkins").select("*").eq("space_id", spaceId).gte("day", addDaysIso(local.day, -8)).limit(3000),
      ]);
      const tasks = (trows || []).map(rowToTask), checks = (crows || []).map(rowToCheckin);
      const people = members.map((p) => {
        const d = data.get(p.user_id);
        const mine = goals.filter((g) => g.who === p.user_id);
        const snaps = d ? snapsFor(d, local.day, p.tz || "America/Denver", 7) : [];
        const st = personStats(p.user_id, tasks, checks, local.day);
        const due = st.week.reduce((n, x) => n + x.due, 0), done = st.week.reduce((n, x) => n + x.done, 0);
        return { name: p.user_id === m.user_id ? "You" : p.name || "Partner", goals: mine.map((g) => ({ title: g.title, st: goalState(g, snaps, local.day) })), rate: st.rate, done, due };
      }).filter((p) => p.goals.length || p.due);
      if (people.length) await send(m.user_id, "done", weeklyReport(people), `acct-week-${spaceId}`);
    }
    if (changed) {
      // Keep the last ten weeks of marks.
      const cutoff = new Date(nowMs - 70 * 86_400_000).toISOString();
      for (const [k, at] of Object.entries(marks)) if (at < cutoff && !k.startsWith("reached:") ) delete marks[k];
      await deps.kv.set(`acct:goalsent:${spaceId}`, marks).catch(() => {});
    }
  }
  return sent;
}
const addDaysIso = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function startAccountabilityTicker(deps: Pick<AccountabilityDeps, "db" | "push" | "kv" | "trackers">) {
  let busy = false, n = 0;
  const timer = setInterval(async () => {
    if (busy) return; busy = true;
    try { await sendDueAccountabilityNudges(deps); } catch (e: any) { console.error("[accountability] nudge pass failed", e?.message); }
    // Goals every 15 minutes.
    if (n++ % 15 === 0) { try { await sendGoalAlerts(deps); } catch (e: any) { console.error("[accountability] goal pass failed", e?.message); } }
    busy = false;
  }, 60_000);
  timer.unref?.();
  return timer;
}

// ---- linked profiles: "Accountability" turned on for someone you link with ----

/** Makes sure two people share an Accountability space: nothing to do if they already do; otherwise the
 *  owner's space that has only them in it gets the other person, or a new space for the two is made.
 *  Returns the space's id, and whether anything changed. The person added hears about it. */
export async function ensureSharedSpace(
  deps: Pick<AccountabilityDeps, "db" | "push" | "nameOf">,
  ownerId: number, otherId: number, names: { owner?: string; other?: string } = {},
): Promise<{ spaceId: string; changed: boolean }> {
  const db = deps.db();
  const { data: rows, error } = await db.from("acct_members").select("space_id, user_id").in("user_id", [ownerId, otherId]);
  if (error) throw error;
  const spacesOf = (id: number) => new Set((rows || []).filter((r: any) => r.user_id === id).map((r: any) => r.space_id as string));
  const mine = spacesOf(ownerId), theirs = spacesOf(otherId);
  const both = Array.from(mine).find((s) => theirs.has(s));
  if (both) return { spaceId: both, changed: false };
  const ownerName = (names.owner || (await deps.nameOf(ownerId)) || "Partner").slice(0, LIMITS.name);
  const otherName = (names.other || (await deps.nameOf(otherId)) || "Partner").slice(0, LIMITS.name);
  if (theirs.size >= LIMITS.spacesPerUser) throw new Error("They're in as many Accountability spaces as they can be.");
  // The owner's space with only the owner in it (their own to-dos so far) becomes the shared one.
  let spaceId = "";
  if (mine.size) {
    const { data: all } = await db.from("acct_members").select("space_id, user_id").in("space_id", Array.from(mine));
    spaceId = Array.from(mine).find((s) => (all || []).filter((r: any) => r.space_id === s).length === 1) || "";
  }
  let spaceName = "";
  if (!spaceId) {
    if (mine.size >= LIMITS.spacesPerUser) throw new Error("You're in as many Accountability spaces as you can be.");
    spaceId = newId(); spaceName = `${ownerName} & ${otherName}`.slice(0, LIMITS.spaceName);
    let code = inviteCode();
    for (let i = 0; i < 4; i++) { const { data } = await db.from("acct_spaces").select("id").eq("code", code).maybeSingle(); if (!data) break; code = inviteCode(); }
    const { error: e1 } = await db.from("acct_spaces").insert({ id: spaceId, name: spaceName, code, created_by: ownerId });
    if (e1) throw e1;
    const { error: e2 } = await db.from("acct_members").insert({ space_id: spaceId, user_id: ownerId, name: ownerName, role: "owner", tz: "" });
    if (e2) throw e2;
  } else {
    const { data: sp } = await db.from("acct_spaces").select("name").eq("id", spaceId).maybeSingle();
    spaceName = sp?.name || "Accountability";
  }
  const { error: e3 } = await db.from("acct_members").insert({ space_id: spaceId, user_id: otherId, name: otherName, role: "member", tz: "" });
  if (e3) throw e3;
  void deps.push(otherId, { title: `${ownerName} shared Accountability with you`, body: `You're both in “${spaceName}” now. Ask each other for things.`, url: goUrl("accountability"), tag: `acct-join-${spaceId}` }).catch(() => 0);
  void deps.push(ownerId, { title: `${otherName} joined ${spaceName}`, body: "You can ask each other for things now.", url: goUrl("accountability"), tag: `acct-join-${spaceId}` }).catch(() => 0);
  return { spaceId, changed: true };
}

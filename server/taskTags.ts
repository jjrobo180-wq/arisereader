// Tagging people on to-dos (shared/taskTags.ts): the owner's app sends its tagged to-dos here, tagged people read
// theirs, check them off or take themselves off. Kept in the site's key-value store, one record per to-do, with a
// list of record ids per owner and per tagged person. Changes to one person's lists happen one at a time.
import type { Express, RequestHandler } from "express";
import type { KV } from "./podcastDirectory";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import {
  HUB_KEY, TAG_LIMITS, applyPush, cleanPush, isRecordId, leaveByTagged, newlyTagged, newsFor, recordId, tickByTagged, viewFor,
  type TagPerson, type TagRecord,
} from "../shared/taskTags";

export type TaskTagDeps = {
  kv: KV;
  /** Who this person may tag: the people they share a Messenger chat or team with, and their family. */
  peopleOf(userId: number): Promise<TagPerson[]>;
  notify(userId: number, message: { title: string; body: string; url: string; tag: string }): Promise<unknown>;
  now?: () => number;
};

const K = { rec: (id: string) => `tt:rec:${id}`, own: (u: number) => `tt:own:${u}`, inn: (u: number) => `tt:in:${u}` };

export function registerTaskTagRoutes(app: Express, auth: RequestHandler, deps: TaskTagDeps) {
  const kv = deps.kv;
  const now = () => new Date((deps.now ?? Date.now)()).toISOString();
  const pushes = createAttemptLimiter({ max: 240, windowMs: 10 * 60_000, now: deps.now });
  const acts = createAttemptLimiter({ max: 120, windowMs: 10 * 60_000, now: deps.now });
  const chains = new Map<string, Promise<unknown>>();
  const serial = <T>(key: string, work: () => Promise<T>): Promise<T> => {
    const run = (chains.get(key) ?? Promise.resolve()).then(work);
    const tail: Promise<unknown> = run.catch(() => {}).finally(() => { if (chains.get(key) === tail) chains.delete(key); });
    chains.set(key, tail);
    return run;
  };
  const get = async <T>(key: string): Promise<T | null> => ((await kv.get(key))?.value ?? null) as T | null;
  const getMany = async (keys: string[]) => (kv.getMany ? kv.getMany(keys) : new Map((await Promise.all(keys.map(async (k) => [k, await kv.get(k)] as const))).filter((r) => r[1]) as [string, { value: any; at: number }][]));
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter(isRecordId) : []);
  /** Adds or takes a record id off one person's list. */
  const listEdit = (key: string, id: string, on: boolean, max: number) => serial(key, async () => {
    const have = ids(await get(key));
    const next = on ? (have.includes(id) ? have : [...have, id].slice(-max)) : have.filter((x) => x !== id);
    if (next.length !== have.length || next.some((x, i) => x !== have[i])) await kv.set(key, next);
  });
  const records = async (list: string[]) => {
    const rows = await getMany(list.map(K.rec));
    return list.map((id) => rows.get(K.rec(id))?.value as TagRecord | undefined).filter((r): r is TagRecord => !!r && typeof r === "object" && Array.isArray(r.tags));
  };

  const userOf = (req: any, res: any): TagPerson | null => {
    const id = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(id)) { res.status(403).json({ message: "Sign in to your own account to tag people." }); return null; }
    return { id, name: String(req.user.displayName || req.user.display_name || req.user.username || "Someone").slice(0, TAG_LIMITS.name) };
  };
  const route = (fn: (req: any, res: any, me: TagPerson) => Promise<unknown>) => async (req: any, res: any) => {
    const me = userOf(req, res); if (!me) return;
    res.set?.("Cache-Control", "no-store");
    try { await fn(req, res, me); } catch (e: any) {
      if (e?.status) return res.status(e.status).json({ message: e.message });
      console.error(`[task-tags] ${req.path}:`, e?.message);
      res.status(503).json({ message: "Tags are unavailable for a moment. Nothing was lost. Please try again." });
    }
  };
  const oops = (status: number, message: string) => Object.assign(new Error(message), { status });
  const people = async (me: TagPerson) => new Map((await deps.peopleOf(me.id).catch(() => [])).filter((p) => p.id !== me.id).map((p) => [p.id, p.name.slice(0, TAG_LIMITS.name)] as const));

  /** Who this person can tag. */
  app.get("/api/task-tags/people", auth, route(async (_req, res, me) => {
    const list = [...(await people(me))].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ people: list });
  }));

  /** The to-dos this person is tagged on, and news for their own tagged to-dos. */
  app.get("/api/task-tags", auth, route(async (_req, res, me) => {
    const [inList, ownList] = await Promise.all([get(K.inn(me.id)), get(K.own(me.id))]);
    const [tagged, own] = await Promise.all([records(ids(inList)), records(ids(ownList))]);
    res.json({
      tagged: tagged.map((r) => viewFor(r, me.id)).filter(Boolean).sort((a: any, b: any) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999")),
      news: own.filter((r) => r.ownerId === me.id).map(newsFor).filter(Boolean),
    });
  }));

  /** The owner's app: every tagged to-do in one hub as it is now. One left out has been untagged or deleted. */
  app.put("/api/task-tags/mine", auth, route(async (req, res, me) => {
    const hub = String(req.body?.hub || "");
    if (!HUB_KEY.test(hub)) return res.status(400).json({ message: "That hub isn't one tags work in." });
    if (pushes.retryAfter(String(me.id))) return res.status(429).json({ message: `Too many changes at once. Try again ${waitWords(pushes.retryAfter(String(me.id)))}.` });
    pushes.fail(String(me.id));
    const raw: unknown[] = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, TAG_LIMITS.perHub) : [];
    const sent = raw.map((t) => cleanPush(t, me.id)).filter((t): t is NonNullable<typeof t> => !!t);
    const allowed = await people(me);
    const at = now();
    const result = await serial(`own:${me.id}`, async () => {
      const ownIds = ids(await get(K.own(me.id)));
      const mine = await records(ownIds);
      const here = new Map(mine.filter((r) => r.hub === hub && r.ownerId === me.id).map((r) => [r.id, r]));
      let refused = 0;
      const told: { to: number; rec: TagRecord }[] = [];
      const keep = new Set<string>();
      for (const p of sent) {
        const id = recordId(me.id, hub, p.taskId);
        // Each record changes one at a time, so a check from someone tagged is never lost to the owner's app.
        await serial(`rec:${id}`, async () => {
          const was = here.has(id) ? await get<TagRecord>(K.rec(id)) : null;
          const next = applyPush(was, p, me, hub, allowed, at);
          refused += p.tags.filter((t) => !next.tags.some((x) => x.id === t) && !(was?.left ?? []).includes(t)).length;
          // Nobody on it and nothing for the owner's app to hear: it isn't kept.
          if (!next.tags.length && !next.left.length) return;
          keep.add(id);
          const strip = (r: TagRecord | null) => (r ? JSON.stringify({ ...r, updatedAt: "" }) : "");
          if (strip(was) === strip(next)) return;
          await kv.set(K.rec(id), next);
          for (const t of next.tags) if (!was?.tags.some((w) => w.id === t.id)) await listEdit(K.inn(t.id), id, true, TAG_LIMITS.taggedIn);
          for (const t of was?.tags ?? []) if (!next.tags.some((n) => n.id === t.id)) await listEdit(K.inn(t.id), id, false, TAG_LIMITS.taggedIn);
          for (const t of newlyTagged(was, next)) told.push({ to: t.id, rec: next });
        });
      }
      // Untagged everyone, deleted, or no longer sent: off every list.
      const gone: string[] = [];
      for (const id of here.keys()) {
        if (keep.has(id)) continue;
        gone.push(id);
        await serial(`rec:${id}`, async () => {
          const r = await get<TagRecord>(K.rec(id));
          await kv.set(K.rec(id), null);
          for (const t of r?.tags ?? []) await listEdit(K.inn(t.id), id, false, TAG_LIMITS.taggedIn);
        });
      }
      const nowOwn = [...ownIds.filter((x) => !gone.includes(x)), ...[...keep].filter((x) => !ownIds.includes(x))];
      if (nowOwn.length !== ownIds.length || nowOwn.some((x, i) => x !== ownIds[i])) await kv.set(K.own(me.id), nowOwn.slice(-TAG_LIMITS.perHub * 4));
      return { refused, told };
    });
    for (const { to, rec } of result.told) {
      void deps.notify(to, {
        title: `${me.name} tagged you on a to-do`.slice(0, 90), body: rec.title.slice(0, 170),
        url: rec.hub === "work" ? "/#/workhub?go=tasks" : "/#/lifehub?go=tasks", tag: `tt-${rec.id}`,
      }).catch(() => {});
    }
    res.json({ ok: true, refused: result.refused });
  }));

  /** Someone tagged on a to-do checks it off or back on. */
  const tagged = async (req: any, me: TagPerson) => {
    const id = String(req.params.id || "");
    if (!isRecordId(id)) throw oops(404, "That to-do isn't there.");
    if (acts.retryAfter(String(me.id))) throw oops(429, "Too many changes at once. Try again in a few minutes.");
    acts.fail(String(me.id));
    return id;
  };
  app.post("/api/task-tags/r/:id/done", auth, route(async (req, res, me) => {
    const id = await tagged(req, me);
    const done = req.body?.done === true;
    const rec = await serial(`rec:${id}`, async () => {
      const r = await get<TagRecord>(K.rec(id));
      if (!r || r.archived || !r.tags.some((t) => t.id === me.id)) throw oops(404, "That to-do isn't there, or you're no longer tagged on it.");
      const next = tickByTagged(r, me, done, now());
      if (next !== r) await kv.set(K.rec(id), next);
      return next;
    });
    if (done) void deps.notify(rec.ownerId, { title: `${me.name} checked off a to-do`.slice(0, 90), body: rec.title.slice(0, 170), url: rec.hub === "work" ? "/#/workhub?go=tasks" : "/#/lifehub?go=tasks", tag: `tt-${rec.id}` }).catch(() => {});
    res.json({ task: viewFor(rec, me.id) });
  }));
  app.post("/api/task-tags/r/:id/leave", auth, route(async (req, res, me) => {
    const id = await tagged(req, me);
    await serial(`rec:${id}`, async () => {
      const r = await get<TagRecord>(K.rec(id));
      if (r && r.tags.some((t) => t.id === me.id)) await kv.set(K.rec(id), leaveByTagged(r, me.id, now()));
    });
    await listEdit(K.inn(me.id), id, false, TAG_LIMITS.taggedIn);
    res.json({ ok: true });
  }));
}

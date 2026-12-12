// Your own hubs and sub-hubs (shared/hubSpaces.ts): make one, name and colour it, share it with a code, and save
// and read its workspace. Saving works like LifeHub's and FamilyHub's: a copy is saved only over the version the
// phone last saw, or the phone is told to merge first (HUB_CONFLICT).
//
// Kept in the account storage (server/userDocs.ts DocStore), not new tables:
//   _hubspaces/<id>.json       the hub: name, colour, kind, parent, owner, members, code
//   _hubspaces/<id>.ws.json    its workspace and when it was saved
//   _hubspaces/codes/<CODE>    which hub a code joins
//   <user>/_hubspaces.json     the hubs this person is in
import type { Express, RequestHandler } from "express";
import type { DocStore } from "./userDocs";
import { clientAddress, createAttemptLimiter, waitWords } from "./attemptLimiter";
import { HUB_CONFLICT, MAX_WORKSPACE_BYTES } from "../shared/hubSave";
import { cleanFamily } from "../shared/familyHub";
import { validateWorkspace } from "../shared/todoWorkspace";
import {
  HUB_MAX_MEMBERS, HUB_MAX_OWNED, cleanHubCode, cleanHubColor, cleanHubName, cleanHubSpace, isHubSpaceId, isParent, makeHubCode, makeHubId,
  type HubSpace,
} from "../shared/hubSpaces";

type Names = (ids: number[]) => Promise<Map<number, string>>;
const metaPath = (id: string) => `_hubspaces/${id}.json`;
const wsPath = (id: string) => `_hubspaces/${id}.ws.json`;
const codePath = (code: string) => `_hubspaces/codes/${code}.json`;
const minePath = (u: number) => `${u}/_hubspaces.json`;

const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  void next.finally(() => { if (locks.get(key) === next) locks.delete(key); }).catch(() => {});
  return next;
}

export function registerHubSpaceRoutes(app: Express, authMiddleware: RequestHandler, store: DocStore, names: Names, now: () => number = Date.now) {
  // A hub code opens the whole hub, so it can't be guessed: wrong codes are counted per person and per
  // address, and after too many the next try has to wait.
  const wrongByPerson = createAttemptLimiter({ max: 10, windowMs: 15 * 60_000, now });
  const wrongByPlace = createAttemptLimiter({ max: 30, windowMs: 15 * 60_000, now });
  const me = (req: any, res: any): number | null => {
    const id = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(id)) { res.status(403).json({ message: "Sign in to your own account to use your hubs." }); return null; }
    return id;
  };
  const fail = (res: any, where: string, e: any) => { console.error(`[hub-spaces] ${where}:`, e?.message); return res.status(503).json({ message: "Your hubs are unavailable for a moment. Nothing was changed. Try again." }); };
  const readJson = async (p: string): Promise<any> => { const raw = await store.read(p); if (!raw) return null; try { return JSON.parse(raw); } catch { return null; } };
  const meta = async (id: string): Promise<HubSpace | null> => cleanHubSpace(await readJson(metaPath(id)));
  const saveMeta = (s: HubSpace) => store.write(metaPath(s.id), JSON.stringify(s));
  const mine = async (u: number): Promise<string[]> => { const v = await readJson(minePath(u)); return Array.isArray(v) ? v.filter(isHubSpaceId) : []; };
  const setMine = (u: number, ids: string[]) => store.write(minePath(u), JSON.stringify([...new Set(ids)].slice(0, 200)));
  /** What a member sees: the code only for the owner. */
  const view = (s: HubSpace, u: number): HubSpace => { const { code, ...rest } = s; return s.ownerId === u ? s : rest as HubSpace; };
  const member = (s: HubSpace | null, u: number) => !!s && s.members.some((m) => m.id === u);
  const withNames = async (s: HubSpace): Promise<HubSpace> => {
    const n = await names(s.members.map((m) => m.id)).catch(() => new Map<number, string>());
    return { ...s, members: s.members.map((m) => ({ ...m, name: n.get(m.id) || m.name })) };
  };
  const freshCode = async (id: string): Promise<string> => {
    for (let i = 0; i < 8; i++) { const c = makeHubCode(); if (!(await store.read(codePath(c)))) { await store.write(codePath(c), JSON.stringify({ id })); return c; } }
    throw new Error("no free code");
  };

  // Every hub I'm in.
  app.get("/api/hub-spaces", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    res.set("Cache-Control", "no-store");
    try {
      const ids = await mine(u);
      const all = (await Promise.all(ids.map(meta))).filter((s): s is HubSpace => member(s, u));
      if (all.length !== ids.length) await setMine(u, all.map((s) => s.id)).catch(() => {});
      return res.json({ spaces: all.map((s) => view(s, u)) });
    } catch (e) { return fail(res, "list", e); }
  });

  // A new hub (or a hub inside a hub), started with the setup of the hub it's made from.
  app.post("/api/hub-spaces", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    const base = req.body?.base;
    if (base !== "work" && base !== "life") return res.status(400).json({ message: "Choose what the hub is like: WorkHub or LifeHub." });
    const parent = req.body?.parent ?? null;
    if (parent !== null && !isParent(parent)) return res.status(400).json({ message: "That hub to put it in doesn't exist." });
    // Nothing to copy: a LifeHub-like hub opens fresh (the page makes its usual start), a WorkHub-like one empty.
    const workspace = req.body?.workspace ?? (base === "life" ? null : {});
    if (workspace !== null && (typeof workspace !== "object" || Array.isArray(workspace))) return res.status(400).json({ message: "The new hub's setup isn't right." });
    if (base === "life" && workspace !== null && !validateWorkspace(workspace)) return res.status(400).json({ message: "The new hub's setup isn't a LifeHub." });
    if (Buffer.byteLength(JSON.stringify(workspace)) > MAX_WORKSPACE_BYTES) return res.status(413).json({ message: "That setup is too big to copy." });
    try {
      const ids = await mine(u);
      if (parent && isHubSpaceId(parent) && !member(await meta(parent), u)) return res.status(403).json({ message: "You're not in the hub to put it in." });
      const owned = (await Promise.all(ids.map(meta))).filter((s) => s && s.ownerId === u).length;
      if (owned >= HUB_MAX_OWNED) return res.status(409).json({ message: `You can make up to ${HUB_MAX_OWNED} hubs.` });
      const id = makeHubId();
      const s: HubSpace = { id, name: cleanHubName(req.body?.name), color: cleanHubColor(req.body?.color), base, parent, ownerId: u, members: [{ id: u, name: "You", owner: true }], createdAt: new Date(now()).toISOString() };
      s.code = await freshCode(id);
      if (base === "life" && workspace?.version === 2) workspace.family = cleanFamily(workspace.family);
      await store.write(wsPath(id), JSON.stringify(workspace === null ? { workspace: null, updatedAt: null } : { workspace, updatedAt: new Date(now()).toISOString() }));
      await saveMeta(s);
      await withLock(`mine:${u}`, async () => setMine(u, [...(await mine(u)), id]));
      return res.json({ space: await withNames(s) });
    } catch (e) { return fail(res, "create", e); }
  });

  // Join with a code.
  app.post("/api/hub-spaces/join", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    const code = cleanHubCode(req.body?.code);
    if (!code) return res.status(400).json({ message: "A hub code is 6 letters and numbers." });
    const place = clientAddress(req);
    const wait = Math.max(wrongByPerson.retryAfter(String(u)), wrongByPlace.retryAfter(place));
    if (wait) return res.status(429).json({ message: `Too many wrong codes. Try again in ${waitWords(wait)}.` });
    try {
      const at = await readJson(codePath(code));
      const s = at && isHubSpaceId(at.id) ? await meta(at.id) : null;
      if (!s || s.code !== code) { wrongByPerson.fail(String(u)); wrongByPlace.fail(place); return res.status(404).json({ message: "No hub has that code. Check it with the person who sent it." }); }
      if (member(s, u)) return res.json({ space: view(await withNames(s), u) });
      if (s.members.length >= HUB_MAX_MEMBERS) return res.status(409).json({ message: `A hub can have up to ${HUB_MAX_MEMBERS} people.` });
      const next = await withLock(`space:${s.id}`, async () => { const cur = (await meta(s.id))!; const n = { ...cur, members: [...cur.members, { id: u, name: "Member", owner: false }] }; await saveMeta(n); return n; });
      await withLock(`mine:${u}`, async () => setMine(u, [...(await mine(u)), s.id]));
      return res.json({ space: view(await withNames(next), u) });
    } catch (e) { return fail(res, "join", e); }
  });

  const owned = async (req: any, res: any, ownerOnly: boolean): Promise<{ u: number; s: HubSpace } | null> => {
    const u = me(req, res); if (u === null) return null;
    if (!isHubSpaceId(req.params.id)) { res.status(400).json({ message: "That isn't a hub." }); return null; }
    const s = await meta(req.params.id);
    if (!member(s, u)) { res.status(404).json({ code: "NO_HUB", message: "That hub doesn't exist any more, or you're not in it." }); return null; }
    if (ownerOnly && s!.ownerId !== u) { res.status(403).json({ message: "Only the person who made this hub can do that." }); return null; }
    return { u, s: s! };
  };

  // Name and colour: anyone in the hub.
  app.patch("/api/hub-spaces/:id", authMiddleware, async (req: any, res) => {
    try {
      const got = await owned(req, res, false); if (!got) return;
      const next = await withLock(`space:${got.s.id}`, async () => {
        const cur = (await meta(got.s.id))!;
        const n = { ...cur, ...(req.body?.name !== undefined ? { name: cleanHubName(req.body.name, cur.name) } : {}), ...(req.body?.color !== undefined ? { color: cleanHubColor(req.body.color, cur.color) } : {}) };
        await saveMeta(n); return n;
      });
      return res.json({ space: view(await withNames(next), got.u) });
    } catch (e) { return fail(res, "rename", e); }
  });

  // Members and the code (the owner sees the code).
  app.get("/api/hub-spaces/:id", authMiddleware, async (req: any, res) => {
    try { const got = await owned(req, res, false); if (!got) return; res.set("Cache-Control", "no-store"); return res.json({ space: view(await withNames(got.s), got.u) }); }
    catch (e) { return fail(res, "read", e); }
  });
  app.post("/api/hub-spaces/:id/code", authMiddleware, async (req: any, res) => {
    try {
      const got = await owned(req, res, true); if (!got) return;
      if (got.s.code) await store.remove([codePath(got.s.code)]).catch(() => {});
      const code = await freshCode(got.s.id);
      const n = await withLock(`space:${got.s.id}`, async () => { const cur = (await meta(got.s.id))!; const x = { ...cur, code }; await saveMeta(x); return x; });
      return res.json({ space: view(await withNames(n), got.u) });
    } catch (e) { return fail(res, "new code", e); }
  });
  app.post("/api/hub-spaces/:id/remove", authMiddleware, async (req: any, res) => {
    try {
      const got = await owned(req, res, true); if (!got) return;
      const who = Number(req.body?.userId);
      if (!Number.isSafeInteger(who) || who === got.u) return res.status(400).json({ message: "Choose someone else in the hub." });
      const n = await withLock(`space:${got.s.id}`, async () => { const cur = (await meta(got.s.id))!; const x = { ...cur, members: cur.members.filter((m) => m.id !== who) }; await saveMeta(x); return x; });
      await withLock(`mine:${who}`, async () => setMine(who, (await mine(who)).filter((x) => x !== got.s.id))).catch(() => {});
      return res.json({ space: view(await withNames(n), got.u) });
    } catch (e) { return fail(res, "remove", e); }
  });
  app.post("/api/hub-spaces/:id/leave", authMiddleware, async (req: any, res) => {
    try {
      const got = await owned(req, res, false); if (!got) return;
      if (got.s.ownerId === got.u) return res.status(409).json({ message: "You made this hub, so delete it instead (that removes it for everyone)." });
      await withLock(`space:${got.s.id}`, async () => { const cur = (await meta(got.s.id))!; await saveMeta({ ...cur, members: cur.members.filter((m) => m.id !== got.u) }); });
      await withLock(`mine:${got.u}`, async () => setMine(got.u, (await mine(got.u)).filter((x) => x !== got.s.id)));
      return res.json({ ok: true });
    } catch (e) { return fail(res, "leave", e); }
  });
  // Deleting a hub deletes it for everyone. Its sub-hubs stay, as hubs of their own.
  app.delete("/api/hub-spaces/:id", authMiddleware, async (req: any, res) => {
    try {
      const got = await owned(req, res, true); if (!got) return;
      await store.remove([metaPath(got.s.id), wsPath(got.s.id), ...(got.s.code ? [codePath(got.s.code)] : [])]);
      await withLock(`mine:${got.u}`, async () => setMine(got.u, (await mine(got.u)).filter((x) => x !== got.s.id)));
      return res.json({ ok: true });
    } catch (e) { return fail(res, "delete", e); }
  });

  // The workspace: the same answers as /api/arise-todo/workspace and /api/teacher-hub/workspace.
  app.get("/api/hub-spaces/:id/workspace", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const got = await owned(req, res, false); if (!got) return;
      const row = await readJson(wsPath(got.s.id));
      const updatedAt = typeof row?.updatedAt === "string" ? row.updatedAt : null;
      if (typeof req.query?.since === "string" && req.query.since && updatedAt === req.query.since) return res.json({ unchanged: true, updatedAt, seats: null });
      return res.json({ workspace: row?.workspace ?? (got.s.base === "life" ? null : {}), updatedAt, seats: null });
    } catch (e) { return fail(res, "workspace read", e); }
  });
  app.put("/api/hub-spaces/:id/workspace", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    const { workspace, baseUpdatedAt, overwrite } = req.body || {};
    if (!workspace || typeof workspace !== "object" || Array.isArray(workspace)) return res.status(400).json({ message: "That isn't a hub to save." });
    try {
      const got = await owned(req, res, false); if (!got) return;
      if (got.s.base === "life") {
        if (!validateWorkspace(workspace)) return res.status(400).json({ message: "This hub has invalid task or list data." });
        if (workspace.version === 2) workspace.family = cleanFamily(workspace.family);
      }
      const body = JSON.stringify(workspace);
      if (Buffer.byteLength(body) > MAX_WORKSPACE_BYTES) return res.status(413).json({ message: "This hub is too large to save.", code: "hub_too_large" });
      const out = await withLock(`ws:${got.s.id}`, async () => {
        const row = await readJson(wsPath(got.s.id));
        const previous = typeof row?.updatedAt === "string" ? row.updatedAt : null;
        if (!overwrite && previous && baseUpdatedAt !== previous) return { conflict: previous };
        const at = new Date(Math.max(now(), Date.parse(previous || "") + 1 || 0)).toISOString();
        await store.write(wsPath(got.s.id), JSON.stringify({ workspace, updatedAt: at }));
        return { at };
      });
      if ("conflict" in out) return res.status(409).json({ code: HUB_CONFLICT, message: "Someone changed this hub on another device. Choose which copy to keep.", updatedAt: out.conflict });
      return res.json({ success: true, updatedAt: out.at, workspace: undefined });
    } catch (e) { return fail(res, "workspace save", e); }
  });
}

// Arise WorkHub Essentials and the premium plugins: each person's own saved files, kept on the server.
//
// Sheets, Docs and Slides files can be big (a workbook with thousands of cells, a document with
// many pages), far too big to ride along inside the one JSON a hub is saved as (capped at a few
// megabytes for everything in it). So each file is its own JSON object in a private Supabase
// Storage bucket, with a small index per person for the file lists. The premium plugins keep their
// data here too (one object per app), so they never eat into the hub's space either.
//
//   GET    /api/docs?kind=sheet            list my files of a kind (newest first)
//   POST   /api/docs                       make a file  { kind, name, content }
//   GET    /api/docs/:id                   open one
//   PUT    /api/docs/:id                   save         { name?, content?, baseUpdatedAt? }  409 if it changed elsewhere
//   DELETE /api/docs/:id                   move to trash (kept 30 days) — POST /api/docs/:id/restore brings it back
//   GET    /api/docs/:id/versions          version history (a copy at most every 10 minutes, 25 kept)
//   GET    /api/docs/:id/versions/:at      one old version
//   GET/PUT /api/app-data/:app             a premium plugin's saved data (?owner=<id>: a linked profile's, if shared)
//
// Everything is private: paths start with the signed-in person's id, and only signed URLs or the
// server itself ever read them.
import { inSubHub, subHubOf } from "../shared/subHubScope";
import type { Express, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { setAppDataReader } from "./appDataReader";
import { cleanFolders, isDocColor, isFolderId } from "@shared/office/docOrganize";

const BUCKET = "arise-user-docs";
export const DOC_KINDS = ["sheet", "doc", "slides", "design"] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const MAX_DOC_BYTES = 10_000_000;
export const MAX_APP_BYTES = 2_000_000;
const MAX_FILES = 2000;
const VERSION_EVERY_MS = 10 * 60_000;
const VERSIONS_KEPT = 25;
const TRASH_DAYS = 30;

export type DocEntry = { id: string; kind: DocKind; name: string; createdAt: string; updatedAt: string; size: number; trashedAt?: string; starred?: boolean;
  /** Made by Arise Intelligence (the AI Files plugin lists these). */ ai?: boolean;
  /** Organizing (Dec 2, 2026, shared/office/docOrganize.ts): its folder, pinned to the top, a colour. */
  folder?: string; pinned?: boolean; color?: string;
  /** Made in a sub hub (shared/subHubScope.ts, Dec 13, 2026): listed only there. None: the main hubs'. */ sub?: string;
  /** Locked with the notes password: the file holds only a sealed copy (docsLock.tsx). */
  locked?: boolean;
  /** Shared with people or teams (Dec 13, 2026): who, and whether they can edit or only view. */
  shared?: DocShared };
export type ShareLevel = "view" | "edit";
export type DocShared = { ownerName: string; people: { id: number; name: string; level: ShareLevel }[]; teams: { id: string; name: string; level: ShareLevel }[] };
/** Sharing a file (the owner, Dec 13, 2026: "there is no share collab button on arise docs"). */
export type DocSharing = {
  findUser(who: string): Promise<{ id: number; name: string } | null>;
  teamsOf(userId: number): Promise<{ id: string; name: string; members: { id: number; name: string }[] }[]>;
  peopleOf?(userId: number): Promise<{ id: number; name: string }[]>;
  notify(userId: number, m: { title: string; body: string; url: string; tag: string }): Promise<unknown>;
};
const SHARE_MAX = 100;

/** What a storage bucket needs to do here. The real one is Supabase Storage; tests pass a map. */
export type DocStore = {
  read(path: string): Promise<string | null>;
  write(path: string, body: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  list(prefix: string): Promise<string[]>;
};

export function supabaseDocStore(getAdminSupabase: () => any): DocStore {
  let ready: Promise<void> | null = null;
  const bucket = () => {
    const db = getAdminSupabase();
    const r: Promise<void> = ready ??= db.storage.createBucket(BUCKET, { public: false, fileSizeLimit: "12MB" })
      .then(({ error }: any) => { if (error && !/already exists|duplicate/i.test(error.message || "")) console.error("[docs] bucket:", error.message); })
      .catch((e: any) => console.error("[docs] bucket check failed:", e?.message || e));
    return r.then(() => db.storage.from(BUCKET));
  };
  return {
    async read(path) {
      const { data, error } = await (await bucket()).download(path);
      if (error) {
        const status = String((error as any).statusCode || (error as any).status || "");
        if (status === "404" || /not found|does not exist/i.test(error.message || "")) return null;
        // A temporary storage failure is NOT the same thing as an empty account.
        // Returning null here could cause the next save to overwrite the file index.
        throw new Error(error.message || "Document storage unavailable");
      }
      return data ? await data.text() : null;
    },
    async write(path, body) {
      const { error } = await (await bucket()).upload(path, Buffer.from(body, "utf8"), { contentType: "application/json", upsert: true, cacheControl: "0" });
      if (error) throw new Error(error.message || "save failed");
    },
    async remove(paths) {
      if (!paths.length) return;
      const { error } = await (await bucket()).remove(paths);
      if (error) throw new Error(error.message || "remove failed");
    },
    async list(prefix) {
      const { data, error } = await (await bucket()).list(prefix, { limit: 1000, sortBy: { column: "name", order: "desc" } });
      if (error) return [];
      return (data || []).map((f: any) => String(f.name));
    },
  };
}

const isKind = (k: unknown): k is DocKind => (DOC_KINDS as readonly string[]).includes(String(k));
const cleanName = (v: unknown, kind: DocKind) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 120) || (kind === "sheet" ? "Untitled spreadsheet" : kind === "doc" ? "Untitled document" : kind === "design" ? "Untitled design" : "Untitled presentation");
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9_-]{6,64}$/.test(v);
const isAppId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{2,60}$/.test(v);

/** One lock per person, so two saves at once can't both rewrite the index from the same old copy. */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => { if (locks.get(key) === next) locks.delete(key); }).catch(() => {});
  return next;
}

/** Linked profiles (server/profileLinks.ts): may this person read or change another account's app? */
export type OwnerAppAccess = (req: any, ownerId: number, appKey: string, need: "view" | "edit") => Promise<boolean>;

/** A premium plugin was saved: what it held before and after, whose it is and who saved it (server/pottySync.ts). */
export type AppSaved = { app: string; ownerId: number; editorId: number; before: unknown; after: unknown };
export function registerUserDocRoutes(app: Express, authMiddleware: RequestHandler, store: DocStore, now: () => number = Date.now, ownerAccess?: OwnerAppAccess, onSaved?: (s: AppSaved) => Promise<void> | void, watched: (app: string) => boolean = () => false, sharing?: DocSharing) {
  const uid = (req: any) => (req.user?.id ? String(req.user.id) : "");
  let afterPlainSave: ((owner: string, id: string) => Promise<void>) | null = null;
  const indexPath = (u: string) => `${u}/_index.json`;
  const docPath = (u: string, id: string) => `${u}/docs/${id}.json`;
  const verDir = (u: string, id: string) => `${u}/versions/${id}`;

  async function readIndex(u: string): Promise<DocEntry[]> {
    const raw = await store.read(indexPath(u));
    if (!raw) return [];
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter((e: any) => e && isId(e.id) && isKind(e.kind)) : [];
    } catch { return []; }
  }
  const writeIndex = (u: string, list: DocEntry[]) => store.write(indexPath(u), JSON.stringify(list.slice(0, MAX_FILES)));

  /** Files in the trash past 30 days are deleted for good the next time the list is read. */
  async function sweepTrash(u: string, list: DocEntry[]): Promise<DocEntry[]> {
    const cutoff = now() - TRASH_DAYS * 86_400_000;
    const old = list.filter((e) => e.trashedAt && Date.parse(e.trashedAt) < cutoff);
    if (!old.length) return list;
    await store.remove(old.map((e) => docPath(u, e.id))).catch(() => {});
    const keep = list.filter((e) => !old.includes(e));
    await writeIndex(u, keep).catch(() => {});
    return keep;
  }

  app.get("/api/docs", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    if (!u) return res.status(401).json({ message: "Sign in to see your files." });
    try {
      const kind = req.query?.kind;
      const list = (await sweepTrash(u, await readIndex(u))).filter((e) => inSubHub(e.sub, subHubOf(req.query?.sub)));
      const trash = req.query?.trash === "1";
      res.set("Cache-Control", "no-store");
      res.json({ docs: list.filter((e) => (!kind || e.kind === kind) && (trash ? !!e.trashedAt : !e.trashedAt)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
    } catch (e: any) {
      console.error("[docs] list failed:", e?.message);
      res.status(500).json({ message: "Couldn't load your files. Try again." });
    }
  });

  app.post("/api/docs", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    if (!u) return res.status(401).json({ message: "Sign in to save files." });
    const kind = req.body?.kind;
    if (!isKind(kind)) return res.status(400).json({ message: "Unknown kind of file." });
    const content = req.body?.content ?? null;
    const body = JSON.stringify(content);
    if (Buffer.byteLength(body) > MAX_DOC_BYTES) return res.status(413).json({ message: "That file is too big to save (10 MB at most)." });
    try {
      const entry = await withLock(u, async () => {
        const list = await readIndex(u);
        if (list.length >= MAX_FILES) throw Object.assign(new Error("full"), { status: 409 });
        const at = new Date(now()).toISOString();
        const e: DocEntry = { id: randomUUID().replace(/-/g, "").slice(0, 20), kind, name: cleanName(req.body?.name, kind), createdAt: at, updatedAt: at, size: Buffer.byteLength(body), ...(req.body?.madeBy === "ai" ? { ai: true } : {}), ...(subHubOf(req.query?.sub) ? { sub: subHubOf(req.query?.sub)! } : {}) };
        await store.write(docPath(u, e.id), JSON.stringify({ ...e, content }));
        await writeIndex(u, [e, ...list]);
        return e;
      });
      res.json({ doc: entry });
    } catch (e: any) {
      if (e?.status === 409) return res.status(409).json({ message: `You have ${MAX_FILES} files. Delete some to make more.` });
      console.error("[docs] create failed:", e?.message);
      res.status(500).json({ message: "Couldn't make that file. Try again." });
    }
  });

  app.get("/api/docs/:id", authMiddleware, async (req: any, res) => {
    const me = uid(req);
    if (!me) return res.status(401).json({ message: "Sign in to open files." });
    if (!isId(req.params.id)) return res.status(400).json({ message: "That isn't a file." });
    try {
      // Someone else's file shared with me (?owner=<their id>).
      let u = me, access: ShareLevel | "owner" = "owner";
      if (req.query?.owner && String(req.query.owner) !== me) {
        const s = await sharedAccess(me, String(req.query.owner), req.params.id);
        if (!s) return res.status(404).json({ message: "This file isn't shared with you anymore." });
        u = String(req.query.owner); access = s.access;
      }
      const raw = await store.read(docPath(u, req.params.id));
      if (raw && access !== "owner") { res.set("Cache-Control", "no-store"); return res.json({ ...JSON.parse(raw), access }); }
      if (!raw) return res.status(404).json({ message: "That file couldn't be found. It may have been deleted." });
      res.set("Cache-Control", "no-store");
      res.type("application/json").send(raw);
    } catch {
      res.status(500).json({ message: "Couldn't open that file. Try again." });
    }
  });

  app.put("/api/docs/:id", authMiddleware, async (req: any, res) => {
    const me = uid(req), id = req.params.id;
    if (!me) return res.status(401).json({ message: "Sign in to save." });
    if (!isId(id)) return res.status(400).json({ message: "That isn't a file." });
    let u = me;
    if (req.query?.owner && String(req.query.owner) !== me) {
      // Someone else's file shared with me: with edit access I change its contents and name, nothing else.
      const s = await sharedAccess(me, String(req.query.owner), id).catch(() => null);
      if (!s) return res.status(404).json({ message: "This file isn't shared with you anymore." });
      if (s.access !== "edit") return res.status(403).json({ message: "You can view this file but not change it. Ask its owner for edit access.", code: "doc_view_only" });
      u = String(req.query.owner);
      req.body = { ...(req.body && "content" in req.body ? { content: req.body.content } : {}), ...(req.body?.name !== undefined ? { name: req.body.name } : {}), baseUpdatedAt: req.body?.baseUpdatedAt, force: req.body?.force, live: req.body?.live };
    }
    const hasContent = req.body && "content" in req.body;
    const body = hasContent ? JSON.stringify(req.body.content) : "";
    if (Buffer.byteLength(body) > MAX_DOC_BYTES) return res.status(413).json({ message: "That file is too big to save (10 MB at most)." });
    try {
      const out = await withLock(u, async () => {
        const list = await readIndex(u);
        const entry = list.find((e) => e.id === id);
        if (!entry) throw Object.assign(new Error("gone"), { status: 404 });
        const base = req.body?.baseUpdatedAt;
        if (hasContent && typeof base === "string" && base && base !== entry.updatedAt && req.body?.force !== true) {
          throw Object.assign(new Error("conflict"), { status: 409, updatedAt: entry.updatedAt });
        }
        const at = new Date(now()).toISOString();
        let content: unknown;
        if (hasContent) {
          content = req.body.content;
          // A copy for version history, at most every ten minutes.
          const versions = (await store.list(verDir(u, id)).catch(() => [])).filter((n) => n.endsWith(".json")).sort().reverse();
          const last = versions[0] ? Number(versions[0].replace(".json", "")) : 0;
          const sealing = !!(req.body.content as any)?.locked;
          if (sealing && !entry.locked) {
            // Being locked: the older, unlocked versions go, so nothing plain is left behind.
            if (versions.length) await store.remove(versions.map((n) => `${verDir(u, id)}/${n}`)).catch(() => {});
          } else if (now() - last >= VERSION_EVERY_MS) {
            const prev = await store.read(docPath(u, id)).catch(() => null);
            if (prev) {
              await store.write(`${verDir(u, id)}/${now()}.json`, prev).catch(() => {});
              const extra = versions.slice(VERSIONS_KEPT - 1);
              if (extra.length) await store.remove(extra.map((n) => `${verDir(u, id)}/${n}`)).catch(() => {});
            }
          }
        } else {
          const raw = await store.read(docPath(u, id));
          content = raw ? JSON.parse(raw).content : null;
        }
        // Moving, pinning or colouring a file doesn't count as changing it, so it keeps its place by date.
        const onlyOrganized = !hasContent && req.body?.name === undefined && typeof req.body?.starred !== "boolean";
        const org: Partial<DocEntry> = {};
        if ("folder" in (req.body || {})) org.folder = isFolderId(req.body.folder) ? req.body.folder : undefined;
        if (typeof req.body?.pinned === "boolean") org.pinned = req.body.pinned || undefined;
        if ("color" in (req.body || {})) org.color = isDocColor(req.body.color) ? req.body.color : undefined;
        if (typeof req.body?.locked === "boolean") org.locked = req.body.locked || undefined;
        if (hasContent) org.locked = (req.body.content as any)?.locked ? true : undefined;
        const next: DocEntry = {
          ...entry, ...org,
          name: req.body?.name !== undefined ? cleanName(req.body.name, entry.kind) : entry.name,
          ...(typeof req.body?.starred === "boolean" ? { starred: req.body.starred } : {}),
          updatedAt: onlyOrganized ? entry.updatedAt : at, size: hasContent ? Buffer.byteLength(body) : entry.size,
        };
        for (const k of ["folder", "pinned", "color", "locked"] as const) if (next[k] === undefined) delete next[k];
        await store.write(docPath(u, id), JSON.stringify({ ...next, content }));
        await writeIndex(u, [next, ...list.filter((e) => e.id !== id)]);
        // Saved some other way than live editing (an older app, a restored version, AI): the live copy is dropped.
        if (hasContent && req.body?.live !== true) await afterPlainSave?.(u, id);
        return next;
      });
      res.json({ doc: out });
    } catch (e: any) {
      if (e?.status === 404) return res.status(404).json({ message: "That file was deleted." });
      if (e?.status === 409) return res.status(409).json({ message: "This file was changed on another device.", updatedAt: e.updatedAt, code: "doc_conflict" });
      console.error("[docs] save failed:", e?.message);
      res.status(500).json({ message: "Couldn't save. Your changes are kept on this device and will save when you're back online." });
    }
  });

  // ── Sharing a file with people or a whole team (Dec 13, 2026) ────────────────────────────────────────────
  //   GET    /api/docs-shared?kind=doc        files others shared with me (open them with ?owner=<their id>)
  //   GET    /api/docs/:id/share              who it's shared with, my teams and people I work with (owner)
  //   POST   /api/docs/:id/share              { who | userId | teamId, level }  share it, or change someone's access
  //   DELETE /api/docs/:id/share?userId=|teamId=   take them off (owner) — or ?owner=<id> and my own id to leave
  const sharedWithPath = (u: string) => `${u}/_shared.json`;
  const teamSharedPath = (t: string) => `_teams/${t.replace(/[^A-Za-z0-9_-]/g, "")}.json`;
  type Ref = { o: string; id: string };
  const readRefs = async (path: string): Promise<Ref[]> => {
    try { const v = JSON.parse((await store.read(path)) || "[]"); return Array.isArray(v) ? v.filter((r: any) => r && /^\d+$/.test(String(r.o)) && isId(r.id)).map((r: any) => ({ o: String(r.o), id: r.id })) : []; } catch { return []; }
  };
  const addRef = (path: string, r: Ref) => withLock(path, async () => { const l = await readRefs(path); if (!l.some((x) => x.o === r.o && x.id === r.id)) await store.write(path, JSON.stringify([r, ...l].slice(0, 1000))); });
  const dropRef = (path: string, r: Ref) => withLock(path, async () => { const l = await readRefs(path); if (l.some((x) => x.o === r.o && x.id === r.id)) await store.write(path, JSON.stringify(l.filter((x) => !(x.o === r.o && x.id === r.id)))); });
  /** Whether this file of `owner` is shared with `me`, and how (directly or through a team; the higher wins). */
  async function sharedAccess(me: string, owner: string, id: string): Promise<{ entry: DocEntry; access: ShareLevel } | null> {
    if (!sharing || !/^\d+$/.test(owner) || !isId(id)) return null;
    const entry = (await readIndex(owner)).find((e) => e.id === id);
    if (!entry?.shared || entry.trashedAt) return null;
    const levels: ShareLevel[] = [];
    const p = entry.shared.people.find((x) => String(x.id) === me); if (p) levels.push(p.level);
    if (entry.shared.teams.length) {
      const mine = (await sharing.teamsOf(Number(me)).catch(() => [])).map((t) => t.id);
      for (const t of entry.shared.teams) if (mine.includes(t.id)) levels.push(t.level);
    }
    return levels.length ? { entry, access: levels.includes("edit") ? "edit" : "view" } : null;
  }
  const meName = (req: any) => String(req.user?.displayName || req.user?.display_name || req.user?.username || "Someone").slice(0, 60);
  const kindWord = (k: DocKind) => (k === "sheet" ? "spreadsheet" : k === "slides" ? "presentation" : k === "design" ? "design" : "document");
  const fileUrl = (k: DocKind) => `/#/workhub?go=pro&app=essentials-${k}&shared=1`;
  /** Changes a file's sharing (owner only), keeping its date. */
  const setShared = (u: string, id: string, fn: (s: DocShared, e: DocEntry) => DocShared) => withLock(u, async () => {
    const list = await readIndex(u);
    const entry = list.find((e) => e.id === id && !e.trashedAt);
    if (!entry) throw Object.assign(new Error("gone"), { status: 404 });
    const shared = fn(entry.shared ?? { ownerName: "", people: [], teams: [] }, entry);
    const next: DocEntry = { ...entry };
    if (shared.people.length || shared.teams.length) next.shared = shared; else delete next.shared;
    await writeIndex(u, list.map((e) => (e.id === id ? next : e)));
    // The file keeps the same details, so its copy is updated too.
    const raw = await store.read(docPath(u, id));
    if (raw) { const doc = JSON.parse(raw); await store.write(docPath(u, id), JSON.stringify({ ...doc, ...next, content: doc.content })); }
    return next;
  });
  const shareReply = async (u: string, entry: DocEntry | undefined) => ({
    shared: entry?.shared ?? null,
    teams: sharing ? (await sharing.teamsOf(Number(u)).catch(() => [])).map((t) => ({ id: t.id, name: t.name, size: t.members.length })) : [],
    people: sharing?.peopleOf ? (await sharing.peopleOf(Number(u)).catch(() => [])).slice(0, 200) : [],
  });

  app.get("/api/docs-shared", authMiddleware, async (req: any, res) => {
    const me = uid(req);
    if (!me) return res.status(401).json({ message: "Sign in to see shared files." });
    if (!sharing) return res.json({ docs: [] });
    try {
      const kind = isKind(req.query?.kind) ? req.query.kind : null;
      const refs = await readRefs(sharedWithPath(me));
      for (const t of await sharing.teamsOf(Number(me)).catch(() => [])) for (const r of await readRefs(teamSharedPath(t.id))) refs.push(r);
      const seen = new Set<string>(); const out: (DocEntry & { ownerId: number; ownerName: string; access: ShareLevel })[] = [];
      for (const r of refs) {
        const key = `${r.o}/${r.id}`;
        if (seen.has(key) || r.o === me) continue; seen.add(key);
        const s = await sharedAccess(me, r.o, r.id).catch(() => null);
        if (!s || (kind && s.entry.kind !== kind)) continue;
        const { shared: _s, folder: _f, pinned: _p, starred: _st, ...rest } = s.entry;
        out.push({ ...rest, ownerId: Number(r.o), ownerName: s.entry.shared?.ownerName || "Someone", access: s.access });
      }
      res.set("Cache-Control", "no-store");
      res.json({ docs: out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) });
    } catch (e: any) {
      console.error("[docs] shared list failed:", e?.message);
      res.status(500).json({ message: "Couldn't load shared files. Try again." });
    }
  });

  app.get("/api/docs/:id/share", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    if (!u || !isId(req.params.id)) return res.status(400).json({ message: "That isn't a file." });
    const entry = (await readIndex(u)).find((e) => e.id === req.params.id);
    if (!entry) return res.status(404).json({ message: "Only the file's owner can share it." });
    res.set("Cache-Control", "no-store");
    res.json(await shareReply(u, entry));
  });

  app.post("/api/docs/:id/share", authMiddleware, async (req: any, res) => {
    const u = uid(req), id = req.params.id;
    if (!u || !isId(id)) return res.status(400).json({ message: "That isn't a file." });
    if (!sharing) return res.status(503).json({ message: "Sharing isn't available right now." });
    if (req.user?.role === "student") return res.status(403).json({ message: "Sharing is for grown-ups' accounts." });
    const level: ShareLevel = req.body?.level === "view" ? "view" : "edit";
    try {
      const list = await readIndex(u);
      const entry = list.find((e) => e.id === id && !e.trashedAt);
      if (!entry) return res.status(404).json({ message: "Only the file's owner can share it." });
      if (entry.locked) return res.status(400).json({ message: "Unlock this file before sharing it." });
      const name = meName(req);
      if (typeof req.body?.teamId === "string") {
        const team = (await sharing.teamsOf(Number(u))).find((t) => t.id === req.body.teamId);
        if (!team) return res.status(404).json({ message: "You're not in that team." });
        const had = !!entry.shared?.teams.some((t) => t.id === team.id);
        const next = await setShared(u, id, (s) => ({ ...s, ownerName: name, teams: had ? s.teams.map((t) => (t.id === team.id ? { ...t, level } : t)) : [...s.teams, { id: team.id, name: team.name, level }].slice(0, 20) }));
        if (!had) {
          await addRef(teamSharedPath(team.id), { o: u, id });
          for (const m of team.members) if (String(m.id) !== u) void sharing.notify(m.id, { title: `${name} shared a ${kindWord(entry.kind)} with ${team.name}`, body: entry.name, url: fileUrl(entry.kind), tag: `doc-${id}` }).catch(() => {});
        }
        return res.json(await shareReply(u, next));
      }
      let person: { id: number; name: string } | null = null;
      const byId = Number(req.body?.userId);
      if (Number.isSafeInteger(byId) && byId > 0) {
        person = entry.shared?.people.find((p) => p.id === byId) ?? (sharing.peopleOf ? (await sharing.peopleOf(Number(u)).catch(() => [])).find((p) => p.id === byId) ?? null : null);
      } else if (typeof req.body?.who === "string" && req.body.who.trim()) person = await sharing.findUser(req.body.who.trim().slice(0, 200));
      if (!person) return res.status(404).json({ message: "No Arise account has that email or username. Check it, or ask them to sign up first." });
      if (String(person.id) === u) return res.status(400).json({ message: "That's you." });
      const had = !!entry.shared?.people.some((p) => p.id === person!.id);
      if (!had && (entry.shared?.people.length ?? 0) >= SHARE_MAX) return res.status(400).json({ message: "It's shared with as many people as it can be." });
      const next = await setShared(u, id, (s) => ({ ...s, ownerName: name, people: had ? s.people.map((p) => (p.id === person!.id ? { ...p, level } : p)) : [...s.people, { id: person!.id, name: person!.name, level }] }));
      if (!had) {
        await addRef(sharedWithPath(String(person.id)), { o: u, id });
        void sharing.notify(person.id, { title: `${name} shared a ${kindWord(entry.kind)} with you`, body: `${entry.name}${level === "view" ? " (view only)" : ""}`, url: fileUrl(entry.kind), tag: `doc-${id}` }).catch(() => {});
      }
      res.json(await shareReply(u, next));
    } catch (e: any) {
      if (e?.status === 404) return res.status(404).json({ message: "That file was deleted." });
      console.error("[docs] share failed:", e?.message);
      res.status(500).json({ message: "Couldn't share it. Try again." });
    }
  });

  app.delete("/api/docs/:id/share", authMiddleware, async (req: any, res) => {
    const me = uid(req), id = req.params.id;
    if (!me || !isId(id)) return res.status(400).json({ message: "That isn't a file." });
    try {
      // Leaving a file someone shared with me.
      if (req.query?.owner && String(req.query.owner) !== me) {
        const owner = String(req.query.owner);
        if (!/^\d+$/.test(owner)) return res.status(400).json({ message: "That isn't a file." });
        await dropRef(sharedWithPath(me), { o: owner, id });
        await setShared(owner, id, (s) => ({ ...s, people: s.people.filter((p) => String(p.id) !== me) })).catch(() => null);
        return res.json({ ok: true });
      }
      const userId = Number(req.query?.userId), teamId = typeof req.query?.teamId === "string" ? req.query.teamId : "";
      const next = await setShared(me, id, (s) => ({ ...s, people: s.people.filter((p) => p.id !== userId), teams: s.teams.filter((t) => t.id !== teamId) }));
      if (userId) await dropRef(sharedWithPath(String(userId)), { o: me, id });
      if (teamId) await dropRef(teamSharedPath(teamId), { o: me, id });
      res.json(await shareReply(me, next));
    } catch (e: any) {
      if (e?.status === 404) return res.status(404).json({ message: "That file was deleted." });
      res.status(500).json({ message: "Couldn't do that. Try again." });
    }
  });

  const trashMove = (trashed: boolean) => async (req: any, res: any) => {
    const u = uid(req), id = req.params.id;
    if (!u) return res.status(401).json({ message: "Sign in first." });
    if (!isId(id)) return res.status(400).json({ message: "That isn't a file." });
    try {
      await withLock(u, async () => {
        const list = await readIndex(u);
        await writeIndex(u, list.map((e) => (e.id !== id ? e : trashed ? { ...e, trashedAt: new Date(now()).toISOString() } : (({ trashedAt: _t, ...rest }) => rest)(e))));
      });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ message: "Couldn't do that. Try again." });
    }
  };
  app.delete("/api/docs/:id", authMiddleware, trashMove(true));

  // Folders for files (Docs, Sheets, Slides). A file in a folder that's gone just shows with no folder.
  // A sub hub has its own folders too (shared/subHubScope.ts).
  const foldersPath = (u: string, sub: string | null = null) => `${u}/_folders${sub ? `.${sub}` : ""}.json`;
  app.get("/api/docs-folders", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    if (!u) return res.status(401).json({ message: "Sign in first." });
    try {
      const raw = await store.read(foldersPath(u, subHubOf(req.query?.sub)));
      let list: unknown = [];
      try { list = raw ? JSON.parse(raw) : []; } catch { list = []; }
      res.set("Cache-Control", "no-store");
      res.json({ folders: cleanFolders(list) });
    } catch { res.status(500).json({ message: "Couldn't load your folders. Try again." }); }
  });
  app.put("/api/docs-folders", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    if (!u) return res.status(401).json({ message: "Sign in first." });
    if (!Array.isArray(req.body?.folders)) return res.status(400).json({ message: "Send the folders." });
    try {
      const folders = cleanFolders(req.body.folders);
      await withLock(`${u}:folders`, () => store.write(foldersPath(u, subHubOf(req.query?.sub)), JSON.stringify(folders)));
      res.json({ folders });
    } catch { res.status(500).json({ message: "Couldn't save your folders. Try again." }); }
  });
  app.post("/api/docs/:id/restore", authMiddleware, trashMove(false));

  // Locking a document clears its older versions, which weren't locked.
  app.delete("/api/docs/:id/versions", authMiddleware, async (req: any, res) => {
    const u = uid(req), id = req.params.id;
    if (!u) return res.status(401).json({ message: "Sign in first." });
    if (!isId(id)) return res.status(400).json({ message: "That isn't a file." });
    try {
      const names = (await store.list(verDir(u, id)).catch(() => [])).filter((n) => n.endsWith(".json"));
      if (names.length) await store.remove(names.map((n) => `${verDir(u, id)}/${n}`));
      res.json({ ok: true, removed: names.length });
    } catch { res.status(500).json({ message: "Couldn't clear the older versions. Try again." }); }
  });
  app.get("/api/docs/:id/versions", authMiddleware, async (req: any, res) => {
    const u = uid(req), id = req.params.id;
    if (!u || !isId(id)) return res.status(400).json({ message: "That isn't a file." });
    const names = (await store.list(verDir(u, id)).catch(() => [])).filter((n) => /^\d+\.json$/.test(n)).sort().reverse();
    res.json({ versions: names.map((n) => ({ at: Number(n.replace(".json", "")) })) });
  });
  app.get("/api/docs/:id/versions/:at", authMiddleware, async (req: any, res) => {
    const u = uid(req), id = req.params.id, at = String(req.params.at);
    if (!u || !isId(id) || !/^\d{10,15}$/.test(at)) return res.status(400).json({ message: "That isn't a version." });
    const raw = await store.read(`${verDir(u, id)}/${at}.json`).catch(() => null);
    if (!raw) return res.status(404).json({ message: "That version is gone." });
    res.type("application/json").send(raw);
  });

  // ── A premium plugin's own saved data ──
  // Also readable on the server (server/appDataReader.ts): the Kindle pages read the Kindle plugin's settings.
  setAppDataReader((u, appId) => store.read(`${u}/apps/${appId}.json`));
  // With ?owner=<id>, the app's data of someone who shares it with this person (Linked profiles):
  // reading needs View, saving needs Edit, checked on the server every time.
  async function appOwner(req: any, res: any, need: "view" | "edit"): Promise<string | null> {
    const u = uid(req);
    if (!u) { res.status(401).json({ message: "Sign in first." }); return null; }
    const raw = req.query?.owner;
    if (raw === undefined || raw === "" || String(raw) === u) return u;
    const ownerId = Number(raw);
    if (!ownerAccess || !Number.isInteger(ownerId) || ownerId <= 0) { res.status(400).json({ message: "Unknown account." }); return null; }
    if (!(await ownerAccess(req, ownerId, String(req.params.app), need).catch(() => false))) {
      res.status(403).json({ message: need === "edit" ? "You can look at this, but not change it. Ask them for Edit access." : "This isn't shared with you any more." });
      return null;
    }
    return String(ownerId);
  }
  app.get("/api/app-data/:app", authMiddleware, async (req: any, res) => {
    const appId = req.params.app;
    if (!isAppId(appId)) return res.status(400).json({ message: "Unknown app." });
    const u = await appOwner(req, res, "view");
    if (!u) return;
    try {
      const raw = await store.read(`${u}/apps/${appId}.json`);
      res.set("Cache-Control", "no-store");
      if (!raw) return res.json({ data: null, updatedAt: null });
      res.type("application/json").send(raw);
    } catch {
      res.status(500).json({ message: "Couldn't load this app's data." });
    }
  });
  app.put("/api/app-data/:app", authMiddleware, async (req: any, res) => {
    const appId = req.params.app;
    if (!isAppId(appId)) return res.status(400).json({ message: "Unknown app." });
    const u = await appOwner(req, res, "edit");
    if (!u) return;
    const body = JSON.stringify({ data: req.body?.data ?? null, updatedAt: new Date(now()).toISOString() });
    if (Buffer.byteLength(body) > MAX_APP_BYTES) return res.status(413).json({ message: "This app is full. Delete some older entries to save more." });
    try {
      // Watched apps (Potty Training) tell the others what's new, so the copy before this save is kept to compare.
      const watch = !!onSaved && watched(appId);
      const before = watch ? await store.read(`${u}/apps/${appId}.json`).then((r) => (r ? JSON.parse(r).data : null)).catch(() => null) : null;
      await store.write(`${u}/apps/${appId}.json`, body);
      res.json({ ok: true, updatedAt: JSON.parse(body).updatedAt });
      if (watch) void Promise.resolve(onSaved!({ app: appId, ownerId: Number(u), editorId: Number(uid(req)), before, after: req.body?.data ?? null })).catch((e) => console.error("[app-data] after save:", e?.message));
    } catch {
      res.status(500).json({ message: "Couldn't save. It's kept on this device and will save when you're back online." });
    }
  });

  /** Live editing (server/liveDocs.ts): may `me` open this file, and how. "owner" for my own file. */
  const setAfterPlainSave = (fn: (owner: string, id: string) => Promise<void>) => { afterPlainSave = fn; };
  const access = async (me: string, owner: string, id: string): Promise<{ kind: DocKind; access: "owner" | ShareLevel } | null> => {
    if (!me || !isId(id)) return null;
    if (owner === me) { const e = (await readIndex(me)).find((x) => x.id === id && !x.trashedAt); return e ? { kind: e.kind, access: "owner" } : null; }
    const s = await sharedAccess(me, owner, id).catch(() => null);
    return s ? { kind: s.entry.kind, access: s.access } : null;
  };
  return { access, setAfterPlainSave };
}

// Arise Business Hub (Dec 12, 2026): a company's pages and docs (and next, projects), each its own row, with sharing.
//
// Every route works out the signed-in person's access to the item from shared/business/access.ts before it reads or
// changes anything: their role, their teams, the item's general access ("Everyone at <company>") and its shares, down
// from the items it's inside. A guest gets only what's shared with them. A save is taken only over the version the
// person last saw; every earlier version is kept (the last 50) and can be put back. Deleting moves it to the trash.
// "Anyone with the link" pages are read-only, can have a password and an end date, and need no account.
import type { Express, RequestHandler } from "express";
import { randomInt, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { clientAddress, createAttemptLimiter, waitWords } from "../attemptLimiter";
import { BizClash, type BizDb } from "./db";
import type { BizDeps } from "./workspaces";
import { activityView, logActivity, notify, type BizActivityRow } from "./events";
import { accessTo, atLeast, canShareAt, chainOf, generalOf, isGeneral, isShareLevel, type AccessItem, type BizLevel } from "../../shared/business/access";
import { can, type BizActor } from "../../shared/business/roles";
import { cleanProjectFields, cleanTaskFields, newlyAssigned, type BizStage } from "../../shared/business/projects";
import {
  BIZ_MAX_ITEMS, ITEM_VERSIONS_KEPT, cleanItemHtml, cleanItemTitle, inTrash, isItemId, isItemKind, isLinkToken, isShareId, itemTextOf, makeItemId,
  makeLinkToken, makeShareId, makesLoop, shareLink,
  type BizItemCard, type BizItemRow, type BizItemView, type BizShareRow, type BizShareView, type BizVersionRow, type BizVersionView,
} from "../../shared/business/items";
import { BIZ_EMAIL_INVITE_DAYS, cleanInviteEmail, cleanMemberRow, inviteLink, isBizId, makeInviteCode, type BizInviteRow, type BizMemberRow, type BizWorkspaceRow } from "../../shared/business/types";

const rand = (n: number) => randomInt(n);
const iso = (ms: number) => new Date(ms).toISOString();
const DAY = 86_400_000;

export function hashLinkPassword(pw: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
}
export function linkPasswordOk(pw: unknown, stored: string | null): boolean {
  if (!stored) return true;
  if (typeof pw !== "string" || !pw) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const got = scryptSync(pw, salt, 32), want = Buffer.from(hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

type Ctx = { u: number; ws: BizWorkspaceRow; m: BizMemberRow; actor: BizActor; teams: string[]; items: BizItemRow[]; byId: Map<string, BizItemRow>; shares: BizShareRow[] };

export function registerBusinessItemRoutes(app: Express, authMiddleware: RequestHandler, deps: BizDeps) {
  const { db } = deps;
  const now = deps.now ?? Date.now;
  const wrongPassword = createAttemptLimiter({ max: 10, windowMs: 15 * 60_000, now });
  const wrongLink = createAttemptLimiter({ max: 30, windowMs: 15 * 60_000, now });

  const fail = (res: any, where: string, e: any) => {
    console.error(`[business items] ${where}:`, e?.message);
    return res.status(503).json({ message: "The Business Hub is unavailable for a moment. Nothing was changed. Try again." });
  };

  /** Me, the workspace, everything in it and every share: what the access check needs. */
  async function ctx(req: any, res: any): Promise<Ctx | null> {
    const u = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(u) || u <= 0) { res.status(403).json({ message: "Sign in to your own account to use the Business Hub." }); return null; }
    const id = req.params?.id;
    const ws = isBizId(id, "w") ? (await db.select<BizWorkspaceRow>("biz_workspaces", { id }))[0] : null;
    const m = ws ? cleanMemberRow((await db.select("biz_members", { workspace_id: ws.id, user_id: u }))[0]) : null;
    if (!ws || !m || m.status !== "active") { res.status(404).json({ message: "This workspace isn't here, or you're not in it." }); return null; }
    const [items, shares, teamRows] = await Promise.all([
      db.select<BizItemRow>("biz_objects", { workspace_id: ws.id }),
      db.select<BizShareRow>("biz_shares", { workspace_id: ws.id }),
      m.role === "guest" ? Promise.resolve([]) : db.select<any>("biz_team_members", { workspace_id: ws.id, user_id: u }),
    ]);
    return { u, ws, m, actor: { userId: u, role: m.role, perms: m.perms, status: "active" }, teams: teamRows.map((t: any) => String(t.team_id)), items, byId: new Map(items.map((i) => [i.id, i])), shares };
  }
  const access = (c: Ctx, id: string): BizLevel => accessTo(c.actor, chainOf(id, c.byId as Map<string, AccessItem>), c.shares.filter((s) => s.to_kind !== "link"), c.teams, now());
  const card = (c: Ctx, i: BizItemRow): BizItemCard => ({
    id: i.id, kind: i.kind, parentId: i.parent_id && c.byId.has(i.parent_id) ? i.parent_id : null, title: i.title, general: i.general, level: access(c, i.id),
    version: i.version, sort: Number(i.sort) || 0, createdBy: Number(i.created_by), updatedBy: Number(i.updated_by), updatedAt: i.updated_at, deletedAt: i.deleted_at,
    ...((i.kind === "project" || i.kind === "task") && i.body?.fields ? { fields: i.body.fields as Record<string, unknown> } : {}),
  });
  /** A project's stages (a task's are its project's). */
  const stagesOf = (c: Ctx, projectId: string | null): BizStage[] => cleanProjectFields((projectId ? c.byId.get(projectId)?.body?.fields : null) ?? {}).stages;
  /** "<name> assigned you …" for people newly on a task who can open it. */
  const tellAssigned = async (c: Ctx, task: BizItemRow, before: number[], after: number[]) => {
    const fresh = newlyAssigned(before, after).filter((u) => u !== c.u);
    if (!fresh.length) return;
    const members = (await db.select("biz_members", { workspace_id: c.ws.id, status: "active" })).map(cleanMemberRow).filter((x): x is BizMemberRow => !!x);
    const teamRows = await db.select<any>("biz_team_members", { workspace_id: c.ws.id });
    const chain = chainOf(task.id, c.byId as Map<string, AccessItem>), shares = c.shares.filter((s) => s.to_kind !== "link");
    const opens = (u: number) => { const m = members.find((x) => x.user_id === u); return !!m && accessTo({ userId: u, role: m.role, perms: m.perms, status: "active" }, chain, shares, m.role === "guest" ? [] : teamRows.filter((t) => Number(t.user_id) === u).map((t) => String(t.team_id)), now()) !== "none"; };
    const me = (await deps.people([c.u]).catch(() => new Map())).get(c.u)?.name || "Someone";
    const project = task.parent_id ? c.byId.get(task.parent_id)?.title : "";
    await notify(db, fresh.filter(opens).map((u) => ({ workspace_id: c.ws.id, user_id: u, kind: "assign" as const, object_id: task.id, actor: c.u, text: `${me} assigned you “${task.title}”${project ? ` in ${project}` : ""}` })), now());
  };
  const shareView = (s: BizShareRow): BizShareView => ({
    id: s.id, to: s.to_kind, userId: s.to_user == null ? null : Number(s.to_user), teamId: s.to_team, level: s.level, expiresAt: s.expires_at,
    hasPassword: !!s.password_hash, link: s.to_kind === "link" && s.token ? shareLink(deps.origin, s.token) : null, by: Number(s.created_by),
  });
  function view(c: Ctx, i: BizItemRow): BizItemView {
    const level = access(c, i.id);
    const chain = chainOf(i.id, c.byId as Map<string, AccessItem>);
    const from = chain.find((x) => x.general)?.id ?? null;
    const ids = new Set(chain.map((x) => x.id));
    // Who it's shared with: for people who can share it (a guest sees only their own access).
    const shares = atLeast(level, "edit") && c.m.role !== "guest" ? c.shares.filter((s) => ids.has(s.object_id)).map(shareView) : [];
    return { ...card(c, i), body: { html: typeof i.body?.html === "string" ? (i.body.html as string) : "" }, shares, generalNow: generalOf(chain), inheritedFrom: from && from !== i.id ? from : null };
  }
  /** The item, if I can open it at `need`. Otherwise answers for me. */
  function itemFor(c: Ctx, req: any, res: any, need: BizLevel, trashed = false): BizItemRow | null {
    const id = req.params?.oid;
    const i = isItemId(id) ? c.byId.get(id) : undefined;
    const lvl = i ? access(c, i.id) : "none";
    if (!i || lvl === "none" || (!trashed && inTrash(i.id, c.byId))) { res.status(404).json({ message: "This isn't here, or it isn't shared with you." }); return null; }
    if (!atLeast(lvl, need)) { res.status(403).json({ message: need === "full" ? "Only people with full access can do that." : need === "edit" ? "You can view this, but not change it." : "You can't open this." }); return null; }
    return i;
  }
  const deleteAllowed = (c: Ctx, i: BizItemRow) => can(c.actor, "items.delete") || Number(i.created_by) === c.u;

  // Everything I can open (or, with ?trash=1, what's in the trash that I could put back).
  app.get("/api/business/workspaces/:id/items", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const c = await ctx(req, res); if (!c) return;
      const trash = req.query?.trash === "1";
      const kind = isItemKind(req.query?.kind) ? req.query.kind : null;
      const out = c.items.filter((i) => (!kind || i.kind === kind) && (trash ? !!i.deleted_at && atLeast(access(c, i.id), "full") && deleteAllowed(c, i) : !inTrash(i.id, c.byId) && access(c, i.id) !== "none"))
        .map((i) => card(c, i)).sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
      return res.json({ items: out });
    } catch (e) { return fail(res, "list", e); }
  });

  // A new page, doc, project or folder: at the top (people in the company) or inside something I can edit.
  app.post("/api/business/workspaces/:id/items", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const kind = req.body?.kind;
      if (!isItemKind(kind)) return res.status(400).json({ message: "Choose what to make." });
      const parent = req.body?.parentId ? (isItemId(req.body.parentId) ? c.byId.get(req.body.parentId) : undefined) : null;
      if (req.body?.parentId && (!parent || inTrash(parent.id, c.byId))) return res.status(404).json({ message: "That isn't here any more." });
      if (parent ? !atLeast(access(c, parent.id), "edit") : c.m.role === "guest") return res.status(403).json({ message: "You can't add things here." });
      if (kind === "project" && !can(c.actor, "projects.create") && !parent) return res.status(403).json({ message: "You can't start projects here." });
      if (kind === "task" && parent?.kind !== "project") return res.status(400).json({ message: "A task goes in a project." });
      if (c.items.length >= BIZ_MAX_ITEMS) return res.status(409).json({ message: "This workspace is full." });
      const html = cleanItemHtml(req.body?.html);
      if (html === null) return res.status(413).json({ message: "That's too long to save in one page. Split it into two." });
      const t = iso(now());
      const siblings = c.items.filter((i) => (i.parent_id ?? null) === (parent?.id ?? null));
      const row: BizItemRow = {
        id: makeItemId(rand), workspace_id: c.ws.id, kind, parent_id: parent?.id ?? null, title: cleanItemTitle(req.body?.title) || "Untitled",
        body: kind === "project" ? { fields: cleanProjectFields(req.body?.fields) } : kind === "task" ? { fields: cleanTaskFields(req.body?.fields, stagesOf(c, parent!.id)) } : html ? { html } : {},
        text: kind === "task" ? itemTextOf(String((req.body?.fields as any)?.notes ?? "")) : itemTextOf(html), general: isGeneral(req.body?.general) ? req.body.general : null, version: 1,
        sort: siblings.reduce((mx, i) => Math.max(mx, Number(i.sort) || 0), 0) + 1, created_by: c.u, created_at: t, updated_by: c.u, updated_at: t, deleted_at: null, deleted_by: null,
      };
      await db.insert("biz_objects", row);
      c.items.push(row); c.byId.set(row.id, row);
      await logActivity(db, { workspace_id: c.ws.id, object_id: row.id, actor: c.u, verb: "created", detail: { title: row.title, kind } }, now());
      if (kind === "task") await tellAssigned(c, row, [], ((row.body.fields as any)?.assignees as number[]) ?? []);
      return res.json({ item: view(c, row) });
    } catch (e) { return fail(res, "new", e); }
  });

  app.get("/api/business/workspaces/:id/items/:oid", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { const c = await ctx(req, res); if (!c) return; const i = itemFor(c, req, res, "view"); if (!i) return; return res.json({ item: view(c, i) }); }
    catch (e) { return fail(res, "open", e); }
  });

  // Saving: title and text over the version last seen; moving it; its general access (full access only).
  app.patch("/api/business/workspaces/:id/items/:oid", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "edit"); if (!i) return;
      const level = access(c, i.id);
      const patch: Record<string, unknown> = {};
      // Tasks and projects change field by field (a title too), with no version to name.
      const quick = (i.kind === "task" || i.kind === "project") && req.body?.baseVersion === undefined;
      const writes = !quick && (req.body?.title !== undefined || req.body?.html !== undefined);
      if (writes) {
        if (Number(req.body?.baseVersion) !== i.version) return res.status(409).json({ code: "changed", message: "Someone else changed this while you were editing.", item: view(c, i) });
        if (req.body.title !== undefined) patch.title = cleanItemTitle(req.body.title) || "Untitled";
        if (req.body.html !== undefined) {
          const html = cleanItemHtml(req.body.html);
          if (html === null) return res.status(413).json({ message: "That's too long to save in one page. Split it into two." });
          patch.body = { ...(i.body || {}), html }; patch.text = itemTextOf(html);
        }
      }
      if (req.body?.general !== undefined) {
        if (level !== "full") return res.status(403).json({ message: "Only people with full access change who can see this." });
        if (req.body.general !== null && !isGeneral(req.body.general)) return res.status(400).json({ message: "Pick who can see it." });
        patch.general = req.body.general;
      }
      if (req.body?.parentId !== undefined) {
        const to = req.body.parentId === null ? null : isItemId(req.body.parentId) ? c.byId.get(req.body.parentId) ?? null : undefined;
        if (to === undefined || (to && inTrash(to.id, c.byId))) return res.status(404).json({ message: "That isn't here any more." });
        if (level !== "full" || (to ? !atLeast(access(c, to.id), "edit") : c.m.role === "guest")) return res.status(403).json({ message: "You can't move this there." });
        if (to && makesLoop(i.id, to.id, c.byId)) return res.status(400).json({ message: "A page can't go inside itself." });
        patch.parent_id = to?.id ?? null;
      }
      if (req.body?.sort !== undefined && Number.isFinite(Number(req.body.sort))) patch.sort = Number(req.body.sort);
      // A task's stage, people, dates and notes, or a project's stages: merged field by field, no version needed (two
      // people moving two cards, or one moving a card while another sets its date, both stick).
      let assignedBefore: number[] | null = null;
      if (quick && (req.body?.fields !== undefined || req.body?.title !== undefined)) {
        const prev = (i.body?.fields ?? {}) as any;
        if (req.body?.title !== undefined) patch.title = cleanItemTitle(req.body.title) || "Untitled";
        if (req.body?.fields === undefined) { /* only the title */ }
        else if (i.kind === "task") {
          const next = cleanTaskFields(req.body.fields, stagesOf(c, i.parent_id), prev);
          assignedBefore = Array.isArray(prev.assignees) ? prev.assignees : [];
          patch.body = { ...(i.body || {}), fields: next }; patch.text = itemTextOf(next.notes);
        } else patch.body = { ...(i.body || {}), fields: cleanProjectFields(req.body.fields) };
        const n = await db.update("biz_objects", { id: i.id }, { ...patch, version: i.version + 1, updated_by: c.u, updated_at: iso(now()) });
        if (!n) return res.status(404).json({ message: "This isn't here any more." });
        const saved = (await db.select<BizItemRow>("biz_objects", { id: i.id }))[0];
        c.byId.set(i.id, saved);
        await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "edited" }, now());
        if (assignedBefore) await tellAssigned(c, saved, assignedBefore, ((saved.body?.fields as any)?.assignees as number[]) ?? []);
        return res.json({ item: view(c, saved) });
      }
      if (!Object.keys(patch).length) return res.json({ item: view(c, i) });
      const t = iso(now());
      if (writes) {
        // Keep the version being replaced, then save over it only if nobody saved in between.
        const old: BizVersionRow = { object_id: i.id, workspace_id: c.ws.id, version: i.version, title: i.title, body: i.body || {}, saved_by: Number(i.updated_by), saved_at: i.updated_at };
        try { await db.insert("biz_object_versions", old); } catch (e) { if (!(e instanceof BizClash)) throw e; }
        const n = await db.update("biz_objects", { id: i.id, version: i.version }, { ...patch, version: i.version + 1, updated_by: c.u, updated_at: t });
        if (!n) { const fresh = (await db.select<BizItemRow>("biz_objects", { id: i.id }))[0]; if (fresh) c.byId.set(i.id, fresh); return res.status(409).json({ code: "changed", message: "Someone else changed this while you were editing.", item: view(c, fresh || i) }); }
        const kept = await db.select<BizVersionRow>("biz_object_versions", { object_id: i.id }, { order: ["version", "desc"] });
        for (const v of kept.slice(ITEM_VERSIONS_KEPT)) await db.remove("biz_object_versions", { object_id: i.id, version: v.version });
      } else await db.update("biz_objects", { id: i.id }, patch);
      const saved = (await db.select<BizItemRow>("biz_objects", { id: i.id }))[0] ?? { ...i, ...patch };
      c.byId.set(i.id, saved);
      const base = { workspace_id: c.ws.id, object_id: i.id, actor: c.u };
      if (patch.body !== undefined) await logActivity(db, { ...base, verb: "edited" }, now());
      else if (patch.title !== undefined && patch.title !== i.title) await logActivity(db, { ...base, verb: "renamed", detail: { from: i.title, to: patch.title } }, now());
      if (patch.parent_id !== undefined && patch.parent_id !== i.parent_id) await logActivity(db, { ...base, verb: "moved", detail: { to: patch.parent_id } }, now());
      if (patch.general !== undefined) await logActivity(db, { ...base, verb: "shared", detail: { general: patch.general } }, now());
      return res.json({ item: view(c, saved) });
    } catch (e) { return fail(res, "save", e); }
  });

  // To the trash (what's inside goes with it), and back.
  app.delete("/api/business/workspaces/:id/items/:oid", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "full"); if (!i) return;
      if (!deleteAllowed(c, i)) return res.status(403).json({ message: "You can't delete this. Ask whoever made it, or an admin." });
      await db.update("biz_objects", { id: i.id }, { deleted_at: iso(now()), deleted_by: c.u });
      await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "trashed" }, now());
      return res.json({ ok: true });
    } catch (e) { return fail(res, "trash", e); }
  });
  app.post("/api/business/workspaces/:id/items/:oid/restore", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "full", true); if (!i) return;
      if (!i.deleted_at || !deleteAllowed(c, i)) return res.status(400).json({ message: "This isn't in the trash." });
      // Back where it was, or at the top if what it was inside is gone.
      const parentGone = i.parent_id && (!c.byId.has(i.parent_id) || inTrash(i.parent_id, c.byId));
      await db.update("biz_objects", { id: i.id }, { deleted_at: null, deleted_by: null, ...(parentGone ? { parent_id: null } : {}) });
      const saved = (await db.select<BizItemRow>("biz_objects", { id: i.id }))[0];
      c.byId.set(i.id, saved);
      await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "restored" }, now());
      return res.json({ item: view(c, saved) });
    } catch (e) { return fail(res, "restore", e); }
  });

  // Earlier versions, and putting one back (as a new version, so nothing is lost).
  app.get("/api/business/workspaces/:id/items/:oid/versions", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "view"); if (!i) return;
      const rows = await db.select<BizVersionRow>("biz_object_versions", { object_id: i.id }, { order: ["version", "desc"], limit: ITEM_VERSIONS_KEPT });
      const versions: BizVersionView[] = rows.map((v) => ({ version: v.version, title: v.title, savedBy: Number(v.saved_by), savedAt: v.saved_at }));
      return res.json({ versions });
    } catch (e) { return fail(res, "versions", e); }
  });
  app.get("/api/business/workspaces/:id/items/:oid/versions/:v", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "view"); if (!i) return;
      const v = (await db.select<BizVersionRow>("biz_object_versions", { object_id: i.id, version: Number(req.params?.v) }))[0];
      if (!v) return res.status(404).json({ message: "That version isn't kept any more." });
      return res.json({ version: v.version, title: v.title, html: typeof v.body?.html === "string" ? v.body.html : "", savedBy: Number(v.saved_by), savedAt: v.saved_at });
    } catch (e) { return fail(res, "version", e); }
  });
  app.post("/api/business/workspaces/:id/items/:oid/versions/:v/restore", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "edit"); if (!i) return;
      const v = (await db.select<BizVersionRow>("biz_object_versions", { object_id: i.id, version: Number(req.params?.v) }))[0];
      if (!v) return res.status(404).json({ message: "That version isn't kept any more." });
      const t = iso(now());
      try { await db.insert("biz_object_versions", { object_id: i.id, workspace_id: c.ws.id, version: i.version, title: i.title, body: i.body || {}, saved_by: Number(i.updated_by), saved_at: i.updated_at }); } catch (e) { if (!(e instanceof BizClash)) throw e; }
      const html = typeof v.body?.html === "string" ? v.body.html : "";
      const n = await db.update("biz_objects", { id: i.id, version: i.version }, { title: v.title, body: v.body || {}, text: itemTextOf(html), version: i.version + 1, updated_by: c.u, updated_at: t });
      if (!n) return res.status(409).json({ code: "changed", message: "Someone else changed this just now. Try again." });
      const saved = (await db.select<BizItemRow>("biz_objects", { id: i.id }))[0];
      c.byId.set(i.id, saved);
      await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "reverted", detail: { version: v.version } }, now());
      return res.json({ item: view(c, saved) });
    } catch (e) { return fail(res, "put back", e); }
  });

  // --- sharing ---

  // With a person or team in the company, a guest by email (invited in, free), or anyone with a link (view only).
  app.post("/api/business/workspaces/:id/items/:oid/shares", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "edit"); if (!i) return;
      if (c.m.role === "guest") return res.status(403).json({ message: "Guests can't share things." });
      const level = access(c, i.id);
      const give = req.body?.level ?? "view";
      if (!isShareLevel(give) || !canShareAt(level, give)) return res.status(403).json({ message: "You can't share it at that level." });
      const expires = req.body?.expiresAt ? Date.parse(req.body.expiresAt) : NaN;
      if (req.body?.expiresAt && (!Number.isFinite(expires) || expires <= now())) return res.status(400).json({ message: "Pick an end date in the future." });
      const expiresAt = Number.isFinite(expires) ? iso(expires) : null;
      const to = req.body?.to || {};
      const t = now();
      const base = { workspace_id: c.ws.id, object_id: i.id, level: give, expires_at: expiresAt, token: null, password_hash: null, created_by: c.u, created_at: iso(t) };
      const upsert = async (where: Record<string, string | number>, row: Omit<BizShareRow, "id">) => {
        const had = c.shares.find((s) => s.object_id === i.id && Object.entries(where).every(([k, v]) => (s as any)[k] === v));
        if (had) await db.update("biz_shares", { id: had.id }, { level: row.level, expires_at: row.expires_at });
        else await db.insert("biz_shares", { id: makeShareId(rand), ...row });
      };
      // Who gets "<name> shared … with you" in their inbox.
      let targets: number[] = [];
      let sharedTo = "";
      if (to.link === true) {
        if (!can(c.actor, "share.outside")) return res.status(403).json({ message: "You can't share outside the company." });
        sharedTo = "link";
        const pw = typeof req.body?.password === "string" ? req.body.password : "";
        if (pw && (pw.length < 4 || pw.length > 100)) return res.status(400).json({ message: "Use a password of 4 to 100 characters." });
        await db.insert("biz_shares", { id: makeShareId(rand), ...base, to_kind: "link", to_user: null, to_team: null, level: "view", token: makeLinkToken(rand), password_hash: pw ? hashLinkPassword(pw) : null });
      } else if (isBizId(to.teamId, "t")) {
        if (!(await db.select("biz_teams", { id: to.teamId, workspace_id: c.ws.id })).length) return res.status(404).json({ message: "That team isn't here." });
        await upsert({ to_kind: "team", to_team: to.teamId }, { ...base, to_kind: "team", to_user: null, to_team: to.teamId });
        targets = (await db.select<any>("biz_team_members", { team_id: to.teamId })).map((t) => Number(t.user_id)); sharedTo = "team";
      } else if (Number.isSafeInteger(Number(to.userId)) && to.userId !== undefined) {
        const who = cleanMemberRow((await db.select("biz_members", { workspace_id: c.ws.id, user_id: Number(to.userId) }))[0]);
        if (!who || who.status !== "active") return res.status(404).json({ message: "That person isn't in this workspace." });
        if (who.role === "guest" && !(can(c.actor, "guests.invite") || can(c.actor, "share.outside"))) return res.status(403).json({ message: "You can't share with guests." });
        await upsert({ to_kind: "user", to_user: who.user_id }, { ...base, to_kind: "user", to_user: who.user_id, to_team: null });
        targets = [who.user_id]; sharedTo = "person";
      } else if (to.email !== undefined) {
        const email = cleanInviteEmail(to.email);
        if (!email) return res.status(400).json({ message: "Enter an email address." });
        // Someone already in the company: shared with them. Anyone else: invited in as a free guest, to this item.
        const members = (await db.select("biz_members", { workspace_id: c.ws.id, status: "active" })).map(cleanMemberRow).filter((x): x is BizMemberRow => !!x);
        const info = await deps.people(members.map((x) => x.user_id)).catch(() => new Map<number, { name: string; email: string | null }>());
        const known = members.find((x) => (info.get(x.user_id)?.email || "").toLowerCase() === email);
        if (known) { await upsert({ to_kind: "user", to_user: known.user_id }, { ...base, to_kind: "user", to_user: known.user_id, to_team: null }); targets = [known.user_id]; sharedTo = "person"; }
        else {
          if (!can(c.actor, "guests.invite")) return res.status(403).json({ message: "You can't invite guests. Ask a manager." });
          let inv: BizInviteRow | null = null;
          for (let k = 0; k < 5 && !inv; k++) {
            const row: BizInviteRow = { id: makeInviteCode(rand), workspace_id: c.ws.id, email, role: "guest", team_ids: [], created_by: c.u, created_at: iso(t), expires_at: iso(t + BIZ_EMAIL_INVITE_DAYS * DAY), max_uses: 1, uses: 0, revoked: false, object_id: i.id, share_level: give };
            try { await db.insert("biz_invites", row); inv = row; } catch (e) { if (!(e instanceof BizClash)) throw e; }
          }
          if (!inv) throw new Error("no free invite code");
          const link = inviteLink(deps.origin, inv.id);
          const from = (await deps.people([c.u]).catch(() => new Map())).get(c.u)?.name || "Someone";
          const emailed = deps.sendInvite ? await deps.sendInvite(email, { workspace: c.ws.name, from, role: "guest", link }).catch(() => false) : false;
          await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "shared", detail: { to: "guest", level: give } }, now());
          const fresh = await ctx(req, res); if (!fresh) return;
          return res.json({ item: view(fresh, fresh.byId.get(i.id)!), invited: { email, emailed, link } });
        }
      } else return res.status(400).json({ message: "Choose who to share it with." });
      await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "shared", detail: { to: sharedTo, level: give } }, now());
      if (targets.length) {
        const me = (await deps.people([c.u]).catch(() => new Map())).get(c.u)?.name || "Someone";
        await notify(db, targets.map((u) => ({ workspace_id: c.ws.id, user_id: u, kind: "share" as const, object_id: i.id, actor: c.u, text: `${me} shared “${i.title}” with you` })), now());
      }
      const fresh = await ctx(req, res); if (!fresh) return;
      return res.json({ item: view(fresh, fresh.byId.get(i.id)!) });
    } catch (e) { return fail(res, "share", e); }
  });

  app.delete("/api/business/workspaces/:id/items/:oid/shares/:sid", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "edit"); if (!i) return;
      const s = isShareId(req.params?.sid) ? c.shares.find((x) => x.id === req.params.sid && x.object_id === i.id) : undefined;
      if (!s) return res.status(404).json({ message: "That share isn't here." });
      // Full access removes any share; editing access removes the ones it could have given.
      if (access(c, i.id) !== "full" && (s.to_kind === "link" || Number(s.created_by) !== c.u)) return res.status(403).json({ message: "Only people with full access can remove that." });
      await db.remove("biz_shares", { id: s.id });
      await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "unshared", detail: { to: s.to_kind } }, now());
      const fresh = await ctx(req, res); if (!fresh) return;
      return res.json({ item: view(fresh, fresh.byId.get(i.id)!) });
    } catch (e) { return fail(res, "unshare", e); }
  });

  // --- activity, comments, who's viewing, search ---

  /** What happened to one item, or (with no item) in the workspace, keeping only what I can open. */
  const activityFor = async (c: Ctx, objectId: string | null) => {
    const rows = await db.select<BizActivityRow>("biz_activity", objectId ? { workspace_id: c.ws.id, object_id: objectId } : { workspace_id: c.ws.id }, { order: ["at", "desc"], limit: objectId ? 100 : 400 });
    return rows.filter((r) => !r.object_id ? c.m.role !== "guest" : c.byId.has(r.object_id) && !inTrash(r.object_id, c.byId) && access(c, r.object_id) !== "none").slice(0, 150).map(activityView);
  };
  app.get("/api/business/workspaces/:id/items/:oid/activity", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { const c = await ctx(req, res); if (!c) return; const i = itemFor(c, req, res, "view"); if (!i) return; return res.json({ activity: await activityFor(c, i.id) }); }
    catch (e) { return fail(res, "activity", e); }
  });
  app.get("/api/business/workspaces/:id/activity", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { const c = await ctx(req, res); if (!c) return; return res.json({ activity: await activityFor(c, null), titles: Object.fromEntries(c.items.map((i) => [i.id, i.title])) }); }
    catch (e) { return fail(res, "activity", e); }
  });

  type CommentRow = { id: string; workspace_id: string; object_id: string; author: number; body: string; mentions: number[]; at: string; edited_at: string | null; deleted_at: string | null; resolved: boolean };
  const commentView = (r: CommentRow) => ({ id: r.id, author: Number(r.author), body: r.body, mentions: (r.mentions ?? []).map(Number), at: r.at, editedAt: r.edited_at, resolved: !!r.resolved });
  const commentsOf = async (i: BizItemRow) => (await db.select<CommentRow>("biz_comments", { object_id: i.id }, { order: ["at", "asc"] })).filter((r) => !r.deleted_at).map(commentView);

  app.get("/api/business/workspaces/:id/items/:oid/comments", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { const c = await ctx(req, res); if (!c) return; const i = itemFor(c, req, res, "view"); if (!i) return; return res.json({ comments: await commentsOf(i) }); }
    catch (e) { return fail(res, "comments", e); }
  });
  // A comment, with @mentions: each person mentioned who can open the item gets it in their inbox; the people who
  // can't are named back, so the writer can share it with them.
  app.post("/api/business/workspaces/:id/items/:oid/comments", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "comment"); if (!i) return;
      const body = typeof req.body?.body === "string" ? req.body.body.replace(/\r\n?/g, "\n").trim().slice(0, 4000) : "";
      if (!body) return res.status(400).json({ message: "Write a comment first." });
      const members = (await db.select("biz_members", { workspace_id: c.ws.id, status: "active" })).map(cleanMemberRow).filter((x): x is BizMemberRow => !!x);
      const asked: number[] = Array.isArray(req.body?.mentions) ? [...new Set<number>(req.body.mentions.map(Number).filter((n: number) => Number.isSafeInteger(n)))].slice(0, 30) : [];
      const mentions = asked.filter((u) => members.some((m) => m.user_id === u));
      // Whether someone can open it (their role, their teams, its shares), the same check as everywhere.
      const teamRows = await db.select<any>("biz_team_members", { workspace_id: c.ws.id });
      const chain = chainOf(i.id, c.byId as Map<string, AccessItem>), shares = c.shares.filter((s) => s.to_kind !== "link");
      const opens = (u: number) => { const m = members.find((x) => x.user_id === u); return !!m && accessTo({ userId: u, role: m.role, perms: m.perms, status: "active" }, chain, shares, m.role === "guest" ? [] : teamRows.filter((t) => Number(t.user_id) === u).map((t) => String(t.team_id)), now()) !== "none"; };
      const row: CommentRow = { id: "c" + Array.from({ length: 13 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[rand(32)]).join(""), workspace_id: c.ws.id, object_id: i.id, author: c.u, body, mentions, at: iso(now()), edited_at: null, deleted_at: null, resolved: false };
      await db.insert("biz_comments", row);
      const me = (await deps.people([c.u]).catch(() => new Map())).get(c.u)?.name || "Someone";
      const reached = mentions.filter(opens);
      const before = await db.select<CommentRow>("biz_comments", { object_id: i.id });
      const followers = [...new Set([Number(i.created_by), ...before.filter((x) => !x.deleted_at).map((x) => Number(x.author))])].filter((u) => !reached.includes(u) && opens(u));
      const snippet = body.length > 80 ? `${body.slice(0, 80)}…` : body;
      await notify(db, [
        ...reached.map((u) => ({ workspace_id: c.ws.id, user_id: u, kind: "mention" as const, object_id: i.id, actor: c.u, text: `${me} mentioned you on “${i.title}”: ${snippet}` })),
        ...followers.map((u) => ({ workspace_id: c.ws.id, user_id: u, kind: "comment" as const, object_id: i.id, actor: c.u, text: `${me} commented on “${i.title}”: ${snippet}` })),
      ], now());
      await logActivity(db, { workspace_id: c.ws.id, object_id: i.id, actor: c.u, verb: "commented" }, now());
      return res.json({ comments: await commentsOf(i), cannotSee: mentions.filter((u) => !opens(u)) });
    } catch (e) { return fail(res, "comment", e); }
  });
  // Editing my comment, resolving one (anyone who can edit), deleting (mine, or full access).
  app.patch("/api/business/workspaces/:id/items/:oid/comments/:cid", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "comment"); if (!i) return;
      const cm = (await db.select<CommentRow>("biz_comments", { id: String(req.params?.cid), object_id: i.id }))[0];
      if (!cm || cm.deleted_at) return res.status(404).json({ message: "That comment isn't here." });
      const patch: Record<string, unknown> = {};
      if (req.body?.body !== undefined) {
        if (Number(cm.author) !== c.u) return res.status(403).json({ message: "You can only edit your own comments." });
        const body = typeof req.body.body === "string" ? req.body.body.trim().slice(0, 4000) : "";
        if (!body) return res.status(400).json({ message: "A comment can't be empty." });
        patch.body = body; patch.edited_at = iso(now());
      }
      if (req.body?.resolved !== undefined) {
        if (!atLeast(access(c, i.id), "edit") && Number(cm.author) !== c.u) return res.status(403).json({ message: "You can't resolve that." });
        patch.resolved = req.body.resolved === true;
      }
      if (Object.keys(patch).length) await db.update("biz_comments", { id: cm.id }, patch);
      return res.json({ comments: await commentsOf(i) });
    } catch (e) { return fail(res, "edit comment", e); }
  });
  app.delete("/api/business/workspaces/:id/items/:oid/comments/:cid", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "view"); if (!i) return;
      const cm = (await db.select<CommentRow>("biz_comments", { id: String(req.params?.cid), object_id: i.id }))[0];
      if (!cm || cm.deleted_at) return res.status(404).json({ message: "That comment isn't here." });
      if (Number(cm.author) !== c.u && access(c, i.id) !== "full") return res.status(403).json({ message: "You can only delete your own comments." });
      await db.update("biz_comments", { id: cm.id }, { deleted_at: iso(now()) });
      return res.json({ comments: await commentsOf(i) });
    } catch (e) { return fail(res, "delete comment", e); }
  });

  // Who's looking at an item right now: each open page says so every 20 seconds (kept in memory, nothing saved).
  const viewing = new Map<string, Map<number, number>>();
  app.post("/api/business/workspaces/:id/items/:oid/presence", authMiddleware, async (req: any, res) => {
    try {
      const c = await ctx(req, res); if (!c) return;
      const i = itemFor(c, req, res, "view"); if (!i) return;
      const key = `${c.ws.id}:${i.id}`, t = now();
      const here = viewing.get(key) ?? new Map<number, number>();
      if (req.body?.leaving === true) here.delete(c.u); else here.set(c.u, t);
      for (const [u, at] of here) if (t - at > 45_000) here.delete(u);
      if (here.size) viewing.set(key, here); else viewing.delete(key);
      if (viewing.size > 5000) for (const k of [...viewing.keys()].slice(0, 1000)) viewing.delete(k);
      return res.json({ viewing: [...here.keys()].filter((u) => u !== c.u) });
    } catch (e) { return fail(res, "presence", e); }
  });

  // One search across the workspace: pages, docs and projects I can open (title and text), people and teams.
  app.get("/api/business/workspaces/:id/search", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const c = await ctx(req, res); if (!c) return;
      const q = typeof req.query?.q === "string" ? req.query.q.trim().toLowerCase().slice(0, 80) : "";
      if (q.length < 2) return res.json({ items: [], people: [], teams: [] });
      const words = q.split(/\s+/).filter(Boolean);
      const hits = c.items.filter((i) => !inTrash(i.id, c.byId) && access(c, i.id) !== "none").map((i) => {
        const title = i.title.toLowerCase(), text = (i.text || "").toLowerCase();
        if (!words.every((w) => title.includes(w) || text.includes(w))) return null;
        const at = text.indexOf(words[0]);
        const snippet = at >= 0 ? `${at > 40 ? "…" : ""}${(i.text || "").slice(Math.max(0, at - 40), at + 100)}` : "";
        return { score: (words.every((w) => title.includes(w)) ? 2 : 0) + (title.startsWith(words[0]) ? 1 : 0), item: { ...card(c, i), snippet } };
      }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.score - a.score || (a.item.updatedAt < b.item.updatedAt ? 1 : -1)).slice(0, 30).map((x) => x.item);
      let people: { userId: number; name: string }[] = [], teams: { id: string; name: string }[] = [];
      if (c.m.role !== "guest") {
        const members = (await db.select("biz_members", { workspace_id: c.ws.id, status: "active" })).map(cleanMemberRow).filter((x): x is BizMemberRow => !!x);
        const info = await deps.people(members.map((m) => m.user_id)).catch(() => new Map<number, { name: string; email: string | null }>());
        people = members.map((m) => ({ userId: m.user_id, name: info.get(m.user_id)?.name || "Member", title: m.title }))
          .filter((p) => words.every((w) => `${p.name} ${p.title}`.toLowerCase().includes(w))).slice(0, 10).map(({ userId, name }) => ({ userId, name }));
        teams = (await db.select<any>("biz_teams", { workspace_id: c.ws.id })).filter((t) => words.every((w) => String(t.name).toLowerCase().includes(w))).slice(0, 10).map((t) => ({ id: String(t.id), name: String(t.name) }));
      }
      return res.json({ items: hits, people, teams });
    } catch (e) { return fail(res, "search", e); }
  });

  // "Anyone with the link": read-only, no account. Wrong passwords and made-up links are limited.
  app.post("/api/business/links/:token", async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    const place = clientAddress(req);
    try {
      const token = req.params?.token;
      const waitLink = wrongLink.retryAfter(place);
      if (waitLink > 0) return res.status(429).json({ message: `Too many tries. Try again in ${waitWords(waitLink)}.` });
      const s = isLinkToken(token) ? (await db.select<BizShareRow>("biz_shares", { token, to_kind: "link" }))[0] : undefined;
      const items = s ? await db.select<BizItemRow>("biz_objects", { workspace_id: s.workspace_id }) : [];
      const byId = new Map(items.map((x) => [x.id, x]));
      const item = s ? byId.get(s.object_id) : undefined;
      const ws = s ? (await db.select<BizWorkspaceRow>("biz_workspaces", { id: s.workspace_id }))[0] : undefined;
      if (!s || !item || !ws || inTrash(item.id, byId)) { wrongLink.fail(place); return res.status(404).json({ message: "This link doesn't work. It may have been turned off." }); }
      if (s.expires_at && Date.parse(s.expires_at) <= now()) return res.status(410).json({ message: "This link has ended." });
      if (s.password_hash) {
        const key = `${place}:${s.id}`;
        const wait = wrongPassword.retryAfter(key);
        if (wait > 0) return res.status(429).json({ message: `Too many wrong passwords. Try again in ${waitWords(wait)}.` });
        if (!linkPasswordOk(req.body?.password, s.password_hash)) {
          if (req.body?.password) wrongPassword.fail(key);
          return res.status(401).json({ code: "password", message: req.body?.password ? "That password isn't right." : "This page has a password." });
        }
        wrongPassword.reset(key);
      }
      return res.json({ title: item.title, kind: item.kind, html: typeof item.body?.html === "string" ? item.body.html : "", workspace: ws.name, updatedAt: item.updated_at });
    } catch (e) { return fail(res, "link", e); }
  });
}

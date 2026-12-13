// Arise Business Hub (Dec 12, 2026): companies, their people, roles, teams and invites.
//
// A workspace is made when someone signs up as a business (server/ariseTodo.ts, and Sign in with Apple in
// routes.ts, call startBusiness). Its owner invites people by email or with a link; each person has a role
// and, if wanted, their own powers (shared/business/roles.ts). Every route checks the signed-in person's
// row in biz_members before doing anything, so being in one company never opens another.
import type { Express, RequestHandler } from "express";
import { randomInt } from "node:crypto";
import { clientAddress, createAttemptLimiter, waitWords } from "../attemptLimiter";
import { BizClash, type BizDb } from "./db";
import { logActivity } from "./events";
import {
  canEditPerms, canInvite, canRemove, canSetRole, canTransfer, cleanPermEdits, isBizRole, permsOf, ROLE_RANK, tidyEdits,
  type BizActor, type BizRole,
} from "../../shared/business/roles";
import {
  BIZ_COLORS, BIZ_EMAIL_INVITE_DAYS, BIZ_LINK_INVITE_DAYS, BIZ_LINK_MAX_USES, BIZ_MAX_MEMBERS, BIZ_MAX_OPEN_INVITES, BIZ_MAX_OWNED, BIZ_MAX_TEAMS,
  cleanBizColor, cleanBizName, cleanInviteCode, cleanInviteEmail, cleanMemberRow, cleanTeamName, cleanTitle, inviteLink, inviteOpen, isBizId,
  makeBizId, makeInviteCode,
  type BizInviteRow, type BizInviteView, type BizMe, type BizMemberRow, type BizMine, type BizTeamMemberRow, type BizTeamRow, type BizWorkspaceRow, type BizWorkspaceView,
} from "../../shared/business/types";

export type BizPeople = (ids: number[]) => Promise<Map<number, { name: string; email: string | null }>>;
export type BizDeps = {
  db: BizDb;
  people: BizPeople;
  /** Emails an invite. False when it couldn't be sent (the link still works). */
  sendInvite?: (to: string, info: { workspace: string; from: string; role: BizRole; link: string }) => Promise<boolean>;
  /** The site invites point to. */
  origin: string;
  now?: () => number;
};

const DAY = 86_400_000;
const rand = (n: number) => randomInt(n);
const iso = (ms: number) => new Date(ms).toISOString();

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const ROLE_WORDS: Record<BizRole, string> = { owner: "an owner", admin: "an admin", manager: "a manager", member: "a member", guest: "a guest" };

/** The invite email: who, which company, the button, and the code for typing in the app. */
export function inviteEmail(info: { workspace: string; from: string; role: BizRole; link: string }): { subject: string; html: string } {
  const code = info.link.split("join=")[1] || "";
  const ink = 'style="color: #3d3a4b; font-size: 16px; line-height: 1.6;"';
  return {
    subject: `${info.from} invited you to ${info.workspace} on Arise`,
    html: `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #ffffff; color: #111018; padding: 36px 32px; border-radius: 16px; border: 1px solid #e7e5f2;">
      <div style="text-align: center; margin-bottom: 26px;">
        <div style="display: inline-block; width: 48px; height: 48px; line-height: 48px; border-radius: 14px; background: #2f5bea; color: #ffffff; font-size: 24px; font-weight: 800;">A</div>
        <h1 style="color: #111018; font-size: 24px; margin: 12px 0 0 0;">Arise Business Hub</h1>
      </div>
      <h2 style="color: #111018; font-size: 20px; margin: 0 0 8px 0;">You're invited to ${esc(info.workspace)}</h2>
      <p ${ink}>${esc(info.from)} invited you to join ${esc(info.workspace)} as ${ROLE_WORDS[info.role]}${info.role === "guest" ? ". Guests are free and see only what's shared with them" : ""}.</p>
      <p style="text-align: center; margin: 26px 0;"><a href="${esc(info.link)}" style="display: inline-block; background: #2f5bea; color: #ffffff; text-decoration: none; font-weight: 700; padding: 14px 26px; border-radius: 12px;">Join ${esc(info.workspace)}</a></p>
      <p ${ink}>Or, in Arise To Do, tap + next to your hubs, then Join, and enter this code:</p>
      <div style="background: #eef2ff; border-radius: 12px; padding: 16px; margin: 12px 0 20px; text-align: center;"><p style="color: #1e3a8a; font-size: 26px; letter-spacing: 5px; margin: 0; font-weight: bold;">${esc(code)}</p></div>
      <p style="color: #77748a; font-size: 14px; margin-top: 24px;">If you weren't expecting this, you can ignore this email.</p>
    </div>`,
  };
}

/** A new company, with `userId` as its owner. Used by the sign-up and by "New workspace". */
export async function startBusiness(db: BizDb, userId: number, name: unknown, now = Date.now()): Promise<BizWorkspaceRow> {
  const owned = await db.select<BizWorkspaceRow>("biz_workspaces", { owner_id: userId });
  const ws: BizWorkspaceRow = {
    id: makeBizId("w", rand), name: cleanBizName(name) || "My business", color: BIZ_COLORS[owned.length % BIZ_COLORS.length],
    owner_id: userId, created_at: iso(now), settings: {},
  };
  await db.insert("biz_workspaces", ws);
  const owner: BizMemberRow = { workspace_id: ws.id, user_id: userId, role: "owner", perms: { add: [], remove: [] }, title: "", status: "active", joined_at: iso(now), invited_by: null };
  await db.insert("biz_members", owner);
  return ws;
}

/** Shares one item with one person (or raises their level), once per person. */
export async function shareWith(db: BizDb, wsId: string, objectId: string, userId: number, level: "view" | "comment" | "edit", by: number, now: number): Promise<void> {
  const had = (await db.select<any>("biz_shares", { workspace_id: wsId, object_id: objectId, to_kind: "user", to_user: userId }))[0];
  if (had) { await db.update("biz_shares", { id: had.id }, { level, expires_at: null }); return; }
  const id = "s" + Array.from({ length: 13 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[rand(32)]).join("");
  await db.insert("biz_shares", { id, workspace_id: wsId, object_id: objectId, to_kind: "user", to_user: userId, to_team: null, level, expires_at: null, token: null, password_hash: null, created_by: by, created_at: iso(now) });
}

/** The companies someone works in, for Chat (server/teamChat.ts): everyone in each but guests; owners and admins run
 *  its channels. A guest's own workspaces aren't listed (guests are kept out of company channels). */
export async function businessChatTeams(db: BizDb, people: BizPeople, userId: number) {
  const mine = (await db.select("biz_members", { user_id: userId, status: "active" })).map(cleanMemberRow).filter((m): m is BizMemberRow => !!m && m.role !== "guest");
  if (!mine.length) return [];
  const spaces = await db.select<BizWorkspaceRow>("biz_workspaces", {}, { in: ["id", mine.map((m) => m.workspace_id)] });
  const out: { id: string; name: string; color: string; ownerId: number; members: { id: number; name: string; admin: boolean }[] }[] = [];
  for (const ws of spaces) {
    const members = (await db.select("biz_members", { workspace_id: ws.id, status: "active" })).map(cleanMemberRow).filter((m): m is BizMemberRow => !!m && m.role !== "guest");
    const names = await people(members.map((m) => m.user_id)).catch(() => new Map<number, { name: string; email: string | null }>());
    out.push({ id: ws.id, name: ws.name, color: ws.color, ownerId: Number(ws.owner_id), members: members.map((m) => ({ id: m.user_id, name: names.get(m.user_id)?.name || "Member", admin: m.role === "owner" || m.role === "admin" })) });
  }
  return out;
}

/** Is this account part of any business (signed up as one, or invited into one)? */
export async function inBusiness(db: BizDb, userId: number): Promise<boolean> {
  return (await db.select("biz_members", { user_id: userId, status: "active" }, { limit: 1 })).length > 0;
}

export function registerBusinessRoutes(app: Express, authMiddleware: RequestHandler, deps: BizDeps) {
  const { db } = deps;
  const now = deps.now ?? Date.now;
  // An invite code joins a company, so wrong codes are counted per person and per address.
  const wrongByPerson = createAttemptLimiter({ max: 10, windowMs: 15 * 60_000, now });
  const wrongByPlace = createAttemptLimiter({ max: 30, windowMs: 15 * 60_000, now });

  const me = (req: any, res: any): number | null => {
    const id = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(id) || id <= 0) { res.status(403).json({ message: "Sign in to your own account to use the Business Hub." }); return null; }
    return id;
  };
  const fail = (res: any, where: string, e: any) => {
    console.error(`[business] ${where}:`, e?.message);
    return res.status(503).json({ message: "The Business Hub is unavailable for a moment. Nothing was changed. Try again." });
  };
  const workspace = async (id: unknown): Promise<BizWorkspaceRow | null> => {
    if (!isBizId(id, "w")) return null;
    return (await db.select<BizWorkspaceRow>("biz_workspaces", { id }))[0] ?? null;
  };
  const memberRow = async (wsId: string, userId: number): Promise<BizMemberRow | null> =>
    cleanMemberRow((await db.select("biz_members", { workspace_id: wsId, user_id: userId }))[0]);
  const actor = (m: BizMemberRow | null): BizActor | null => (m ? { userId: m.user_id, role: m.role, perms: m.perms, status: m.status } : null);
  /** The workspace and my row in it, or an answer that I'm not in it (the same answer whether it exists or not). */
  const mine = async (req: any, res: any): Promise<{ u: number; ws: BizWorkspaceRow; m: BizMemberRow } | null> => {
    const u = me(req, res); if (u === null) return null;
    const ws = await workspace(req.params?.id);
    const m = ws ? await memberRow(ws.id, u) : null;
    if (!ws || !m || m.status !== "active") { res.status(404).json({ message: "This workspace isn't here, or you're not in it." }); return null; }
    return { u, ws, m };
  };
  const activeMembers = async (wsId: string) =>
    (await db.select("biz_members", { workspace_id: wsId, status: "active" })).map(cleanMemberRow).filter((m): m is BizMemberRow => !!m);

  async function view(ws: BizWorkspaceRow, m: BizMemberRow): Promise<BizWorkspaceView> {
    const guest = m.role === "guest";
    const all = await activeMembers(ws.id);
    // A guest isn't shown the company's directory: just themselves and the owner.
    const shown = guest ? all.filter((x) => x.user_id === m.user_id || x.role === "owner") : all;
    const ids = new Set(all.map((x) => x.user_id));
    const teams = guest ? [] : await db.select<BizTeamRow>("biz_teams", { workspace_id: ws.id }, { order: ["created_at", "asc"] });
    const links = guest ? [] : (await db.select<BizTeamMemberRow>("biz_team_members", { workspace_id: ws.id })).filter((t) => ids.has(Number(t.user_id)));
    const info = await deps.people(shown.map((x) => x.user_id)).catch(() => new Map<number, { name: string; email: string | null }>());
    const perms = permsOf(actor(m));
    const t = now();
    const invites: BizInviteView[] = !(perms.has("members.invite") || perms.has("guests.invite")) ? [] :
      (await db.select<BizInviteRow>("biz_invites", { workspace_id: ws.id }))
        .filter((i) => inviteOpen(i, t) && (perms.has("members.invite") || Number(i.created_by) === m.user_id))
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .map((i) => ({ code: i.id, email: i.email, role: i.role, teamIds: i.team_ids ?? [], expiresAt: i.expires_at, uses: i.uses, maxUses: i.max_uses, link: !i.email, by: Number(i.created_by) }));
    const people = shown.map((x) => ({
      userId: x.user_id, name: info.get(x.user_id)?.name || "Member", email: guest ? null : info.get(x.user_id)?.email ?? null,
      role: x.role, title: x.title, perms: x.perms, joinedAt: x.joined_at,
      teams: links.filter((l) => Number(l.user_id) === x.user_id).map((l) => l.team_id),
    })).sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role] || a.name.localeCompare(b.name));
    return {
      id: ws.id, name: ws.name, color: ws.color, ownerId: Number(ws.owner_id), createdAt: ws.created_at,
      me: { userId: m.user_id, role: m.role, perms: [...perms], title: m.title },
      people, teams: teams.map((tm) => ({ id: tm.id, name: tm.name, color: tm.color, members: links.filter((l) => l.team_id === tm.id).map((l) => ({ userId: Number(l.user_id), lead: !!l.lead })) })),
      invites,
    };
  }
  const sendView = async (res: any, wsId: string, u: number) => {
    const ws = await workspace(wsId); const m = ws ? await memberRow(wsId, u) : null;
    if (!ws || !m || m.status !== "active") return res.json({ gone: true });
    return res.json({ workspace: await view(ws, m) });
  };

  // The companies I'm in, and whether I may start another.
  app.get("/api/business/me", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    res.set("Cache-Control", "no-store");
    try {
      const rows = (await db.select("biz_members", { user_id: u, status: "active" })).map(cleanMemberRow).filter((m): m is BizMemberRow => !!m);
      const spaces = rows.length ? await db.select<BizWorkspaceRow>("biz_workspaces", {}, { in: ["id", rows.map((r) => r.workspace_id)] }) : [];
      const workspaces: BizMine[] = rows.map((r) => { const w = spaces.find((s) => s.id === r.workspace_id); return w ? { id: w.id, name: w.name, color: w.color, role: r.role } : null; })
        .filter((w): w is BizMine => !!w).sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role] || a.name.localeCompare(b.name));
      const owned = workspaces.filter((w) => w.role === "owner").length;
      const body: BizMe = { workspaces, canStart: (req.user?.isAdmin === true || owned > 0) && owned < BIZ_MAX_OWNED };
      return res.json(body);
    } catch (e) { return fail(res, "me", e); }
  });

  // Another company, for someone who already runs one (or the site admin). Personal accounts get the
  // Business Hub only by signing up as a business or being invited (the owner, Dec 12, 2026).
  app.post("/api/business/workspaces", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    const name = cleanBizName(req.body?.name);
    if (!name) return res.status(400).json({ message: "Give your business a name." });
    try {
      const owned = (await db.select<BizWorkspaceRow>("biz_workspaces", { owner_id: u })).length;
      if (!(req.user?.isAdmin === true || owned > 0)) return res.status(403).json({ code: "not_business", message: "The Business Hub comes with business accounts. Sign up as a business to start one." });
      if (owned >= BIZ_MAX_OWNED) return res.status(409).json({ message: `You can run up to ${BIZ_MAX_OWNED} workspaces.` });
      const ws = await startBusiness(db, u, name, now());
      return sendView(res, ws.id, u);
    } catch (e) { return fail(res, "start", e); }
  });

  app.get("/api/business/workspaces/:id", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { const x = await mine(req, res); if (!x) return; return res.json({ workspace: await view(x.ws, x.m) }); }
    catch (e) { return fail(res, "read", e); }
  });

  // Name and color.
  app.patch("/api/business/workspaces/:id", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      if (!permsOf(actor(x.m)).has("workspace.manage")) return res.status(403).json({ message: "You can't change this workspace's settings." });
      const patch: Record<string, unknown> = {};
      if (req.body?.name !== undefined) { const n = cleanBizName(req.body.name); if (!n) return res.status(400).json({ message: "Give the workspace a name." }); patch.name = n; }
      if (req.body?.color !== undefined) patch.color = cleanBizColor(req.body.color);
      if (Object.keys(patch).length) await db.update("biz_workspaces", { id: x.ws.id }, patch);
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "rename", e); }
  });

  // Deleting a company: the owner only, and only after typing its name.
  app.delete("/api/business/workspaces/:id", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      if (x.m.role !== "owner") return res.status(403).json({ message: "Only the owner can delete the workspace." });
      if (String(req.body?.name ?? "").trim().toLowerCase() !== x.ws.name.toLowerCase()) return res.status(400).json({ message: "Type the workspace's name to delete it." });
      for (const t of ["biz_comments", "biz_inbox", "biz_activity", "biz_shares", "biz_object_versions", "biz_objects", "biz_team_members", "biz_teams", "biz_invites", "biz_members"] as const) await db.remove(t, { workspace_id: x.ws.id });
      await db.remove("biz_workspaces", { id: x.ws.id });
      return res.json({ ok: true, deleted: true });
    } catch (e) { return fail(res, "delete", e); }
  });

  // --- invites ---

  app.post("/api/business/workspaces/:id/invites", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      const role = isBizRole(req.body?.role) ? req.body.role : "member";
      if (!canInvite(actor(x.m), role)) return res.status(403).json({ message: role === "guest" ? "You can't invite guests here." : "You can't invite people with that role." });
      const link = req.body?.link === true;
      const email = link ? null : cleanInviteEmail(req.body?.email);
      if (!link && !email) return res.status(400).json({ message: "Enter an email address, or make an invite link." });
      const t = now();
      const open = (await db.select<BizInviteRow>("biz_invites", { workspace_id: x.ws.id })).filter((i) => inviteOpen(i, t));
      if (open.length >= BIZ_MAX_OPEN_INVITES) return res.status(409).json({ message: "There are too many open invites. Cancel some first." });
      const all = await activeMembers(x.ws.id);
      if (all.length >= BIZ_MAX_MEMBERS) return res.status(409).json({ message: `A workspace can have up to ${BIZ_MAX_MEMBERS} people.` });
      if (email) {
        const info = await deps.people(all.map((m) => m.user_id)).catch(() => new Map());
        if (all.some((m) => (info.get(m.user_id)?.email || "").toLowerCase() === email)) return res.status(409).json({ message: "That person is already in this workspace." });
      }
      // Guests are kept out of teams.
      const teamIds = role === "guest" ? [] : [...new Set(Array.isArray(req.body?.teamIds) ? req.body.teamIds.filter((v: unknown) => isBizId(v, "t")) : [])].slice(0, 20) as string[];
      const known = teamIds.length ? (await db.select<BizTeamRow>("biz_teams", { workspace_id: x.ws.id })).map((tm) => tm.id) : [];
      let invite: BizInviteRow | null = null;
      for (let i = 0; i < 5 && !invite; i++) {
        const row: BizInviteRow = {
          id: makeInviteCode(rand), workspace_id: x.ws.id, email, role, team_ids: teamIds.filter((id) => known.includes(id)),
          created_by: x.u, created_at: iso(t), expires_at: iso(t + (email ? BIZ_EMAIL_INVITE_DAYS : BIZ_LINK_INVITE_DAYS) * DAY),
          max_uses: email ? 1 : BIZ_LINK_MAX_USES, uses: 0, revoked: false,
        };
        try { await db.insert("biz_invites", row); invite = row; } catch (e) { if (!(e instanceof BizClash)) throw e; }
      }
      if (!invite) throw new Error("no free invite code");
      const url = inviteLink(deps.origin, invite.id);
      let emailed = false;
      if (email && deps.sendInvite) {
        const from = (await deps.people([x.u]).catch(() => new Map())).get(x.u)?.name || "Someone";
        emailed = await deps.sendInvite(email, { workspace: x.ws.name, from, role, link: url }).catch(() => false);
      }
      const ws = await workspace(x.ws.id);
      return res.json({ code: invite.id, link: url, emailed, workspace: ws ? await view(ws, x.m) : null });
    } catch (e) { return fail(res, "invite", e); }
  });

  app.delete("/api/business/workspaces/:id/invites/:code", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      const code = cleanInviteCode(req.params?.code);
      const inv = code ? (await db.select<BizInviteRow>("biz_invites", { id: code, workspace_id: x.ws.id }))[0] : null;
      if (!inv) return res.status(404).json({ message: "That invite isn't here." });
      const p = permsOf(actor(x.m));
      if (!(p.has("members.invite") || Number(inv.created_by) === x.u)) return res.status(403).json({ message: "You can't cancel that invite." });
      await db.update("biz_invites", { id: inv.id }, { revoked: true });
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "cancel invite", e); }
  });

  /** The invite behind a code, counting wrong tries. */
  const inviteFor = async (req: any, res: any, u: number): Promise<{ inv: BizInviteRow; ws: BizWorkspaceRow } | null> => {
    const place = clientAddress(req), person = String(u);
    const wait = Math.max(wrongByPerson.retryAfter(person), wrongByPlace.retryAfter(place));
    if (wait > 0) { res.status(429).json({ message: `Too many wrong codes. Try again in ${waitWords(wait)}.` }); return null; }
    const code = cleanInviteCode(req.params?.code);
    const inv = code ? (await db.select<BizInviteRow>("biz_invites", { id: code }))[0] : null;
    const ws = inv ? await workspace(inv.workspace_id) : null;
    if (!inv || !ws) { wrongByPerson.fail(person); wrongByPlace.fail(place); res.status(404).json({ message: "That invite code isn't right. Check it, or ask for a new invite." }); return null; }
    return { inv, ws };
  };

  // What an invite is for, before joining.
  app.get("/api/business/invites/:code", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    res.set("Cache-Control", "no-store");
    try {
      const got = await inviteFor(req, res, u); if (!got) return;
      const { inv, ws } = got;
      const m = await memberRow(ws.id, u);
      const already = m?.status === "active";
      if (!already && !inviteOpen(inv, now())) return res.status(410).json({ message: "This invite has expired or was cancelled. Ask for a new one." });
      const from = (await deps.people([Number(inv.created_by)]).catch(() => new Map())).get(Number(inv.created_by))?.name || "Someone";
      const obj = inv.object_id ? (await db.select<any>("biz_objects", { id: inv.object_id, workspace_id: ws.id }))[0] : null;
      return res.json({ code: inv.id, workspace: { id: ws.id, name: ws.name, color: ws.color }, role: inv.role, from, already, item: obj && !obj.deleted_at ? { title: String(obj.title || "Untitled"), kind: String(obj.kind) } : null });
    } catch (e) { return fail(res, "invite preview", e); }
  });

  // Joining with an invite.
  app.post("/api/business/invites/:code/accept", authMiddleware, async (req: any, res) => {
    const u = me(req, res); if (u === null) return;
    try {
      const got = await inviteFor(req, res, u); if (!got) return;
      const { inv, ws } = got;
      const was = await memberRow(ws.id, u);
      if (was?.status === "active") return sendView(res, ws.id, u);
      const t = now();
      if (!inviteOpen(inv, t)) return res.status(410).json({ message: "This invite has expired or was cancelled. Ask for a new one." });
      if ((await activeMembers(ws.id)).length >= BIZ_MAX_MEMBERS) return res.status(409).json({ message: "This workspace is full." });
      // Take one use of the invite (only over the count read, so two people can't both take the last one).
      let claimed = false;
      for (let i = 0; i < 4 && !claimed; i++) {
        const cur = (await db.select<BizInviteRow>("biz_invites", { id: inv.id }))[0];
        if (!cur || !inviteOpen(cur, t)) break;
        claimed = (await db.update("biz_invites", { id: inv.id, uses: cur.uses }, { uses: cur.uses + 1 })) > 0;
      }
      if (!claimed) return res.status(410).json({ message: "This invite has just been used up. Ask for a new one." });
      const row: BizMemberRow = { workspace_id: ws.id, user_id: u, role: inv.role, perms: { add: [], remove: [] }, title: was?.title ?? "", status: "active", joined_at: iso(t), invited_by: Number(inv.created_by) };
      if (was) await db.update("biz_members", { workspace_id: ws.id, user_id: u }, { role: row.role, perms: row.perms, status: "active", joined_at: row.joined_at, invited_by: row.invited_by });
      else { try { await db.insert("biz_members", row); } catch (e) { if (!(e instanceof BizClash)) throw e; } }
      const teams = (await db.select<BizTeamRow>("biz_teams", { workspace_id: ws.id })).map((tm) => tm.id);
      for (const team of (inv.team_ids ?? []).filter((id) => teams.includes(id))) {
        try { await db.insert("biz_team_members", { team_id: team, workspace_id: ws.id, user_id: u, lead: false }); } catch (e) { if (!(e instanceof BizClash)) throw e; }
      }
      // Invited to one item (a guest asked in on a project or page): it's shared with them now.
      if (inv.object_id && inv.share_level) await shareWith(db, ws.id, inv.object_id, u, inv.share_level, Number(inv.created_by), t).catch((e) => console.error("[business] invite share:", e?.message));
      wrongByPerson.reset(String(u));
      await logActivity(db, { workspace_id: ws.id, object_id: null, actor: u, verb: "joined", detail: { role: inv.role } }, t);
      return sendView(res, ws.id, u);
    } catch (e) { return fail(res, "join", e); }
  });

  // --- people ---

  const target = async (wsId: string, raw: unknown) => {
    const id = Number(raw);
    if (!Number.isSafeInteger(id)) return null;
    const m = await memberRow(wsId, id);
    return m?.status === "active" ? m : null;
  };

  // Role, own powers, job title.
  app.patch("/api/business/workspaces/:id/members/:userId", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      const who = await target(x.ws.id, req.params?.userId);
      if (!who) return res.status(404).json({ message: "That person isn't in this workspace." });
      const patch: Record<string, unknown> = {};
      const role: BizRole = req.body?.role !== undefined ? req.body.role : who.role;
      if (req.body?.role !== undefined && req.body.role !== who.role) {
        if (!canSetRole(actor(x.m), actor(who), req.body.role)) return res.status(403).json({ message: "You can't give that role." });
        patch.role = req.body.role;
        // A new role starts clean (and a guest leaves their teams).
        patch.perms = { add: [], remove: [] };
        if (req.body.role === "guest") await db.remove("biz_team_members", { workspace_id: x.ws.id, user_id: who.user_id });
      }
      if (req.body?.perms !== undefined && role !== "guest") {
        const edits = tidyEdits(role, cleanPermEdits(req.body.perms));
        const base = actor({ ...who, role, perms: (patch.perms as any) ?? who.perms });
        if (!canEditPerms(actor(x.m), base, edits)) return res.status(403).json({ message: "You can't change those permissions." });
        patch.perms = edits;
      }
      if (req.body?.title !== undefined) {
        if (who.user_id !== x.u && !permsOf(actor(x.m)).has("members.manage")) return res.status(403).json({ message: "You can't change that." });
        patch.title = cleanTitle(req.body.title);
      }
      if (Object.keys(patch).length) await db.update("biz_members", { workspace_id: x.ws.id, user_id: who.user_id }, patch);
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "change member", e); }
  });

  // Removing someone, or leaving.
  app.delete("/api/business/workspaces/:id/members/:userId", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      const who = await target(x.ws.id, req.params?.userId);
      if (!who) return res.status(404).json({ message: "That person isn't in this workspace." });
      if (!canRemove(actor(x.m), actor(who))) return res.status(403).json({ message: who.role === "owner" ? "The owner can't be removed. Hand the workspace to someone first." : "You can't remove that person." });
      await db.update("biz_members", { workspace_id: x.ws.id, user_id: who.user_id }, { status: "removed", perms: { add: [], remove: [] } });
      await db.remove("biz_team_members", { workspace_id: x.ws.id, user_id: who.user_id });
      await logActivity(db, { workspace_id: x.ws.id, object_id: null, actor: who.user_id, verb: "left", detail: who.user_id === x.u ? {} : { removedBy: x.u } }, now());
      if (who.user_id === x.u) return res.json({ left: true });
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "remove member", e); }
  });

  // Handing the company to someone else: they become the owner, the old owner an admin.
  app.post("/api/business/workspaces/:id/transfer", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      const who = await target(x.ws.id, req.body?.userId);
      if (!canTransfer(actor(x.m), actor(who))) return res.status(403).json({ message: "Only the owner can hand the workspace to someone in it (not a guest)." });
      await db.update("biz_members", { workspace_id: x.ws.id, user_id: who!.user_id }, { role: "owner", perms: { add: [], remove: [] } });
      await db.update("biz_members", { workspace_id: x.ws.id, user_id: x.u }, { role: "admin", perms: { add: [], remove: [] } });
      await db.update("biz_workspaces", { id: x.ws.id }, { owner_id: who!.user_id });
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "transfer", e); }
  });

  // --- teams ---

  const team = async (wsId: string, raw: unknown) => (isBizId(raw, "t") ? (await db.select<BizTeamRow>("biz_teams", { id: raw, workspace_id: wsId }))[0] ?? null : null);
  const runsTeams = (m: BizMemberRow) => permsOf(actor(m)).has("teams.manage");

  app.post("/api/business/workspaces/:id/teams", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      if (!runsTeams(x.m)) return res.status(403).json({ message: "You can't make teams here." });
      const name = cleanTeamName(req.body?.name);
      if (!name) return res.status(400).json({ message: "Give the team a name." });
      const teams = await db.select<BizTeamRow>("biz_teams", { workspace_id: x.ws.id });
      if (teams.length >= BIZ_MAX_TEAMS) return res.status(409).json({ message: `A workspace can have up to ${BIZ_MAX_TEAMS} teams.` });
      if (teams.some((tm) => tm.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ message: "There's already a team with that name." });
      const row: BizTeamRow = { id: makeBizId("t", rand), workspace_id: x.ws.id, name, color: req.body?.color ? cleanBizColor(req.body.color) : BIZ_COLORS[teams.length % BIZ_COLORS.length], created_at: iso(now()) };
      await db.insert("biz_teams", row);
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "new team", e); }
  });

  app.patch("/api/business/workspaces/:id/teams/:teamId", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      if (!runsTeams(x.m)) return res.status(403).json({ message: "You can't change teams here." });
      const tm = await team(x.ws.id, req.params?.teamId);
      if (!tm) return res.status(404).json({ message: "That team isn't here." });
      const patch: Record<string, unknown> = {};
      if (req.body?.name !== undefined) { const n = cleanTeamName(req.body.name); if (!n) return res.status(400).json({ message: "Give the team a name." }); patch.name = n; }
      if (req.body?.color !== undefined) patch.color = cleanBizColor(req.body.color);
      if (Object.keys(patch).length) await db.update("biz_teams", { id: tm.id }, patch);
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "change team", e); }
  });

  app.delete("/api/business/workspaces/:id/teams/:teamId", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      if (!runsTeams(x.m)) return res.status(403).json({ message: "You can't delete teams here." });
      const tm = await team(x.ws.id, req.params?.teamId);
      if (!tm) return res.status(404).json({ message: "That team isn't here." });
      await db.remove("biz_team_members", { team_id: tm.id });
      await db.remove("biz_shares", { workspace_id: x.ws.id, to_kind: "team", to_team: tm.id });
      await db.remove("biz_teams", { id: tm.id });
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "delete team", e); }
  });

  // Adding someone to a team, taking them off, or making them its lead.
  app.put("/api/business/workspaces/:id/teams/:teamId/members", authMiddleware, async (req: any, res) => {
    try {
      const x = await mine(req, res); if (!x) return;
      if (!runsTeams(x.m)) return res.status(403).json({ message: "You can't change teams here." });
      const tm = await team(x.ws.id, req.params?.teamId);
      if (!tm) return res.status(404).json({ message: "That team isn't here." });
      const who = await target(x.ws.id, req.body?.userId);
      if (!who) return res.status(404).json({ message: "That person isn't in this workspace." });
      if (req.body?.on === false) await db.remove("biz_team_members", { team_id: tm.id, user_id: who.user_id });
      else {
        if (who.role === "guest") return res.status(400).json({ message: "Guests aren't put in teams. Share a project with them instead." });
        const lead = req.body?.lead === true;
        const n = await db.update("biz_team_members", { team_id: tm.id, user_id: who.user_id }, { lead });
        if (!n) { try { await db.insert("biz_team_members", { team_id: tm.id, workspace_id: x.ws.id, user_id: who.user_id, lead }); } catch (e) { if (!(e instanceof BizClash)) throw e; } }
      }
      return sendView(res, x.ws.id, x.u);
    } catch (e) { return fail(res, "team member", e); }
  });
}

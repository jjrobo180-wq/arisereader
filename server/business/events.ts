// Arise Business Hub (Dec 12, 2026): what happened (activity) and what each person should see (their inbox).
//
// Activity is written next to every change (made, edited, renamed, shared, trashed, put back, commented, joined) and
// read back only through the access check, so nobody learns about a page they can't open. The inbox holds what's for
// one person: @mentions, things shared with them, comments on their pages. Writing either never stops the change
// itself: a failure here is logged and the change goes ahead.
import type { Express, RequestHandler } from "express";
import { randomInt } from "node:crypto";
import type { BizDb } from "./db";
import { cleanMemberRow, isBizId } from "../../shared/business/types";

const rand = (n: number) => randomInt(n);
const id = (p: string) => p + Array.from({ length: 13 }, () => "abcdefghijkmnpqrstuvwxyz23456789"[rand(32)]).join("");
const iso = (ms: number) => new Date(ms).toISOString();

export type BizVerb = "created" | "edited" | "renamed" | "shared" | "unshared" | "trashed" | "restored" | "reverted" | "commented" | "joined" | "left" | "moved";
export type BizActivityRow = { id: string; workspace_id: string; object_id: string | null; actor: number; verb: BizVerb; detail: Record<string, unknown>; at: string };
export type BizInboxKind = "mention" | "share" | "comment" | "assign";
export type BizInboxRow = { id: string; workspace_id: string; user_id: number; kind: BizInboxKind; object_id: string | null; actor: number; text: string; at: string; read_at: string | null };
export type BizInboxView = { id: string; kind: BizInboxKind; objectId: string | null; actor: number; text: string; at: string; read: boolean };
export type BizActivityView = { id: string; objectId: string | null; actor: number; verb: BizVerb; detail: Record<string, unknown>; at: string };

/** Edits by the same person to the same page within this long are one line in the activity, not dozens. */
const EDIT_WINDOW_MS = 15 * 60_000;
export const INBOX_KEPT = 200;

export async function logActivity(db: BizDb, e: Omit<BizActivityRow, "id" | "at" | "detail"> & { detail?: Record<string, unknown> }, now: number): Promise<void> {
  try {
    if (e.verb === "edited" && e.object_id) {
      const last = (await db.select<BizActivityRow>("biz_activity", { workspace_id: e.workspace_id, object_id: e.object_id, verb: "edited", actor: e.actor }, { order: ["at", "desc"], limit: 1 }))[0];
      if (last && now - Date.parse(last.at) < EDIT_WINDOW_MS) { await db.update("biz_activity", { id: last.id }, { at: iso(now) }); return; }
    }
    await db.insert("biz_activity", { id: id("a"), workspace_id: e.workspace_id, object_id: e.object_id, actor: e.actor, verb: e.verb, detail: e.detail ?? {}, at: iso(now) });
  } catch (err: any) { console.error("[business] activity:", err?.message); }
}

/** Puts a line in each person's inbox (never the person who did it). */
export async function notify(db: BizDb, rows: Omit<BizInboxRow, "id" | "at" | "read_at">[], now: number): Promise<void> {
  const seen = new Set<string>();
  for (const r of rows) {
    const key = `${r.user_id}:${r.kind}:${r.object_id}`;
    if (r.user_id === r.actor || seen.has(key)) continue;
    seen.add(key);
    try { await db.insert("biz_inbox", { id: id("n"), ...r, text: r.text.slice(0, 300), at: iso(now), read_at: null }); }
    catch (err: any) { console.error("[business] inbox:", err?.message); }
  }
}

export const inboxView = (r: BizInboxRow): BizInboxView => ({ id: r.id, kind: r.kind, objectId: r.object_id, actor: Number(r.actor), text: r.text, at: r.at, read: !!r.read_at });
export const activityView = (r: BizActivityRow): BizActivityView => ({ id: r.id, objectId: r.object_id, actor: Number(r.actor), verb: r.verb, detail: r.detail ?? {}, at: r.at });

/** My inbox in a workspace, and marking it read. */
export function registerBusinessInboxRoutes(app: Express, authMiddleware: RequestHandler, deps: { db: BizDb; now?: () => number }) {
  const { db } = deps;
  const now = deps.now ?? Date.now;
  const member = async (req: any, res: any): Promise<{ u: number; ws: string } | null> => {
    const u = Number(req.user?.id);
    if (!req.user || req.adminPreview || !Number.isSafeInteger(u) || u <= 0) { res.status(403).json({ message: "Sign in to your own account to use the Business Hub." }); return null; }
    const ws = req.params?.id;
    const m = isBizId(ws, "w") ? cleanMemberRow((await db.select("biz_members", { workspace_id: ws, user_id: u }))[0]) : null;
    if (!m || m.status !== "active") { res.status(404).json({ message: "This workspace isn't here, or you're not in it." }); return null; }
    return { u, ws };
  };
  app.get("/api/business/workspaces/:id/inbox", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const x = await member(req, res); if (!x) return;
      const rows = await db.select<BizInboxRow>("biz_inbox", { workspace_id: x.ws, user_id: x.u }, { order: ["at", "desc"], limit: INBOX_KEPT });
      return res.json({ inbox: rows.map(inboxView), unread: rows.filter((r) => !r.read_at).length });
    } catch (e: any) { console.error("[business] inbox:", e?.message); return res.status(503).json({ message: "Your inbox didn't load. Try again." }); }
  });
  app.post("/api/business/workspaces/:id/inbox/read", authMiddleware, async (req: any, res) => {
    try {
      const x = await member(req, res); if (!x) return;
      const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.filter((v: unknown) => typeof v === "string" && /^n[a-z2-9]{13}$/.test(v)).slice(0, 200) : [];
      const rows = await db.select<BizInboxRow>("biz_inbox", { workspace_id: x.ws, user_id: x.u }, { order: ["at", "desc"], limit: INBOX_KEPT });
      const t = iso(now());
      for (const r of rows) if (!r.read_at && (req.body?.all === true || ids.includes(r.id))) await db.update("biz_inbox", { id: r.id, user_id: x.u }, { read_at: t });
      // Older lines than the kept ones go.
      const old = (await db.select<BizInboxRow>("biz_inbox", { workspace_id: x.ws, user_id: x.u }, { order: ["at", "desc"] })).slice(INBOX_KEPT).map((r) => r.id);
      if (old.length) await db.remove("biz_inbox", { user_id: x.u }, { in: ["id", old] });
      const after = await db.select<BizInboxRow>("biz_inbox", { workspace_id: x.ws, user_id: x.u }, { order: ["at", "desc"], limit: INBOX_KEPT });
      return res.json({ inbox: after.map(inboxView), unread: after.filter((r) => !r.read_at).length });
    } catch (e: any) { console.error("[business] inbox read:", e?.message); return res.status(503).json({ message: "That didn't save. Try again." }); }
  });
}

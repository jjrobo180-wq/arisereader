// The Arise Business Hub on this device (Dec 12, 2026): which companies I'm in (the hub switcher shows the hub only
// to business accounts), and the calls the hub makes (server/business/workspaces.ts).
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import type { BizInvitePreview, BizMe, BizWorkspaceView } from "@shared/business/types";
import type { BizPermEdits, BizRole } from "@shared/business/roles";
import type { BizItemCard, BizItemKind, BizItemView, BizLinkView, BizVersionView } from "@shared/business/items";
import type { BizGeneral, BizShareLevel } from "@shared/business/access";

/** What the inbox, activity and comments look like here (server/business/events.ts, items.ts). */
export type BizInboxView = { id: string; kind: "mention" | "share" | "comment"; objectId: string | null; actor: number; text: string; at: string; read: boolean };
export type BizActivityView = { id: string; objectId: string | null; actor: number; verb: string; detail: Record<string, unknown>; at: string };
export type BizComment = { id: string; author: number; body: string; mentions: number[]; at: string; editedAt: string | null; resolved: boolean };

const ME_KEY = (u: string) => `arise-biz-me:${u}`;
const OPEN_KEY = (u: string) => `arise-biz-open:${u}`;
/** An invite code held while signing in or making an account (App.tsx sends the person back to the hub). */
export const BIZ_JOIN_KEY = "arise-biz-join";
const CHANGED = "arise-biz-changed";

/** Just signed up as a business: the first sign-in opens the Business Hub, with a welcome (App.tsx AfterSignIn). */
const WELCOME_KEY = "arise-biz-welcome";
export function markBizWelcome() { try { localStorage.setItem(WELCOME_KEY, "1"); } catch { /* opens LifeHub instead */ } }
export function bizWelcomePending(): boolean { try { return localStorage.getItem(WELCOME_KEY) === "1"; } catch { return false; } }
export function clearBizWelcome() { try { localStorage.removeItem(WELCOME_KEY); } catch { /* fine */ } }

export const bizChanged = () => window.dispatchEvent(new Event(CHANGED));
export function rememberBizJoin(code: string) { try { localStorage.setItem(BIZ_JOIN_KEY, code); } catch { /* the link still works */ } }
export function pendingBizJoin(): string { try { const c = localStorage.getItem(BIZ_JOIN_KEY) || ""; return /^[A-HJ-NP-Z2-9]{10}$/.test(c) ? c : ""; } catch { return ""; } }
export function forgetBizJoin() { try { localStorage.removeItem(BIZ_JOIN_KEY); } catch { /* fine */ } }
/** The join code in the address (#/businesshub?join=CODE). */
export function joinInAddress(): string {
  const m = /[?&]join=([A-Za-z0-9-]{10,12})/.exec(window.location.hash);
  const c = m ? m[1].toUpperCase().replace(/-/g, "") : "";
  return /^[A-HJ-NP-Z2-9]{10}$/.test(c) ? c : "";
}
export function lastOpenWorkspace(userId: string): string { try { return localStorage.getItem(OPEN_KEY(userId)) || ""; } catch { return ""; } }
export function rememberOpenWorkspace(userId: string, id: string) { try { localStorage.setItem(OPEN_KEY(userId), id); } catch { /* fine */ } }

export class BizError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }

export function bizApi(token: string | null | undefined) {
  async function call<T = any>(path: string, init: RequestInit = {}): Promise<T> {
    let r: Response;
    try { r = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, cache: "no-store" }); }
    catch { throw new BizError("You're offline. Nothing was changed.", 0); }
    const body: any = await r.json().catch(() => null);
    if (!r.ok) throw new BizError(body?.message || "That didn't work. Try again.", r.status, body?.code);
    return body as T;
  }
  const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
  type WithView = { workspace?: BizWorkspaceView; gone?: boolean };
  const w = (id: string) => `/api/business/workspaces/${encodeURIComponent(id)}`;
  return {
    me: () => call<BizMe>("/api/business/me"),
    start: (name: string) => call<WithView>("/api/business/workspaces", json("POST", { name })),
    get: (id: string) => call<WithView>(w(id)),
    update: (id: string, patch: { name?: string; color?: string }) => call<WithView>(w(id), json("PATCH", patch)),
    remove: (id: string, name: string) => call<{ ok: true; deleted: true }>(w(id), json("DELETE", { name })),
    invite: (id: string, body: { email?: string; link?: boolean; role: BizRole; teamIds?: string[] }) =>
      call<{ code: string; link: string; emailed: boolean; workspace: BizWorkspaceView | null }>(`${w(id)}/invites`, json("POST", body)),
    cancelInvite: (id: string, code: string) => call<WithView>(`${w(id)}/invites/${encodeURIComponent(code)}`, json("DELETE")),
    preview: (code: string) => call<BizInvitePreview>(`/api/business/invites/${encodeURIComponent(code)}`),
    accept: (code: string) => call<WithView>(`/api/business/invites/${encodeURIComponent(code)}/accept`, json("POST")),
    setMember: (id: string, userId: number, patch: { role?: BizRole; perms?: BizPermEdits; title?: string }) => call<WithView>(`${w(id)}/members/${userId}`, json("PATCH", patch)),
    removeMember: (id: string, userId: number) => call<WithView & { left?: boolean }>(`${w(id)}/members/${userId}`, json("DELETE")),
    transfer: (id: string, userId: number) => call<WithView>(`${w(id)}/transfer`, json("POST", { userId })),
    newTeam: (id: string, name: string) => call<WithView>(`${w(id)}/teams`, json("POST", { name })),
    setTeam: (id: string, teamId: string, patch: { name?: string; color?: string }) => call<WithView>(`${w(id)}/teams/${teamId}`, json("PATCH", patch)),
    deleteTeam: (id: string, teamId: string) => call<WithView>(`${w(id)}/teams/${teamId}`, json("DELETE")),
    teamMember: (id: string, teamId: string, body: { userId: number; on: boolean; lead?: boolean }) => call<WithView>(`${w(id)}/teams/${teamId}/members`, json("PUT", body)),
    // Pages, docs and projects (server/business/items.ts).
    items: (id: string, opts: { trash?: boolean; kind?: BizItemKind } = {}) => call<{ items: BizItemCard[] }>(`${w(id)}/items?${opts.trash ? "trash=1&" : ""}${opts.kind ? `kind=${opts.kind}` : ""}`),
    newItem: (id: string, body: { kind: BizItemKind; title?: string; parentId?: string | null; html?: string; general?: BizGeneral | null; fields?: Record<string, unknown> }) => call<{ item: BizItemView }>(`${w(id)}/items`, json("POST", body)),
    item: (id: string, oid: string) => call<{ item: BizItemView }>(`${w(id)}/items/${oid}`),
    saveItem: (id: string, oid: string, body: { title?: string; html?: string; baseVersion?: number; general?: BizGeneral | null; parentId?: string | null; sort?: number; fields?: Record<string, unknown> }) => call<{ item: BizItemView }>(`${w(id)}/items/${oid}`, json("PATCH", body)),
    trashItem: (id: string, oid: string) => call<{ ok: true }>(`${w(id)}/items/${oid}`, json("DELETE")),
    restoreItem: (id: string, oid: string) => call<{ item: BizItemView }>(`${w(id)}/items/${oid}/restore`, json("POST")),
    versions: (id: string, oid: string) => call<{ versions: BizVersionView[] }>(`${w(id)}/items/${oid}/versions`),
    version: (id: string, oid: string, v: number) => call<{ version: number; title: string; html: string; savedBy: number; savedAt: string }>(`${w(id)}/items/${oid}/versions/${v}`),
    restoreVersion: (id: string, oid: string, v: number) => call<{ item: BizItemView }>(`${w(id)}/items/${oid}/versions/${v}/restore`, json("POST")),
    share: (id: string, oid: string, body: { to: { userId?: number; teamId?: string; email?: string; link?: true }; level?: BizShareLevel; expiresAt?: string | null; password?: string }) =>
      call<{ item: BizItemView; invited?: { email: string; emailed: boolean; link: string } }>(`${w(id)}/items/${oid}/shares`, json("POST", body)),
    unshare: (id: string, oid: string, sid: string) => call<{ item: BizItemView }>(`${w(id)}/items/${oid}/shares/${sid}`, json("DELETE")),
    // The inbox, activity, comments, who's viewing and search (server/business/events.ts, items.ts).
    inbox: (id: string) => call<{ inbox: BizInboxView[]; unread: number }>(`${w(id)}/inbox`),
    readInbox: (id: string, body: { ids?: string[]; all?: boolean }) => call<{ inbox: BizInboxView[]; unread: number }>(`${w(id)}/inbox/read`, json("POST", body)),
    activity: (id: string) => call<{ activity: BizActivityView[]; titles: Record<string, string> }>(`${w(id)}/activity`),
    itemActivity: (id: string, oid: string) => call<{ activity: BizActivityView[] }>(`${w(id)}/items/${oid}/activity`),
    comments: (id: string, oid: string) => call<{ comments: BizComment[] }>(`${w(id)}/items/${oid}/comments`),
    comment: (id: string, oid: string, body: string, mentions: number[]) => call<{ comments: BizComment[]; cannotSee: number[] }>(`${w(id)}/items/${oid}/comments`, json("POST", { body, mentions })),
    editComment: (id: string, oid: string, cid: string, patch: { body?: string; resolved?: boolean }) => call<{ comments: BizComment[] }>(`${w(id)}/items/${oid}/comments/${cid}`, json("PATCH", patch)),
    deleteComment: (id: string, oid: string, cid: string) => call<{ comments: BizComment[] }>(`${w(id)}/items/${oid}/comments/${cid}`, json("DELETE")),
    presence: (id: string, oid: string, leaving = false) => call<{ viewing: number[] }>(`${w(id)}/items/${oid}/presence`, json("POST", { leaving })),
    search: (id: string, q: string) => call<{ items: (BizItemCard & { snippet: string })[]; people: { userId: number; name: string }[]; teams: { id: string; name: string }[] }>(`${w(id)}/search?q=${encodeURIComponent(q)}`),
  };
}

/** A share link, opened by anyone (no account): read only, maybe with a password. */
export async function openBizLink(token: string, password?: string): Promise<{ ok: true; page: BizLinkView } | { ok: false; status: number; code?: string; message: string }> {
  try {
    const r = await fetch(`${API_BASE}/api/business/links/${encodeURIComponent(token)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(password ? { password } : {}), cache: "no-store" });
    const body: any = await r.json().catch(() => null);
    if (r.ok && body && typeof body.title === "string") return { ok: true, page: body };
    return { ok: false, status: r.status, code: body?.code, message: body?.message || "This link doesn't work." };
  } catch { return { ok: false, status: 0, message: "You're offline." }; }
}
export type BizApi = ReturnType<typeof bizApi>;

// One answer shared by every switcher on the page (the top bar and the side menu), asked again when it changes.
let inFlight: { user: string; at: number; p: Promise<BizMe | null> } | null = null;
function fetchMe(user: string, token: string | null | undefined, fresh = false): Promise<BizMe | null> {
  // Every switcher on the page hears the same "changed": the first asks, the rest share its answer.
  if (inFlight && inFlight.user === user && Date.now() - inFlight.at < (fresh ? 1_000 : 30_000)) return inFlight.p;
  // Only a real answer counts (an older server, or a stand-in, answers something else: no Business Hub then).
  const p = bizApi(token).me().then((me) => {
    if (!me || !Array.isArray(me.workspaces)) return null;
    const clean: BizMe = { workspaces: me.workspaces.filter((w) => w && typeof w.id === "string"), canStart: me.canStart === true };
    try { localStorage.setItem(ME_KEY(user), JSON.stringify(clean)); } catch { /* fine */ }
    return clean;
  }).catch(() => null);
  inFlight = { user, at: Date.now(), p };
  return p;
}
function cachedMe(user: string): BizMe | null {
  if (!user) return null;
  try { const v = JSON.parse(localStorage.getItem(ME_KEY(user)) || "null"); return v && Array.isArray(v.workspaces) ? v : null; } catch { return null; }
}

/** The companies I'm in. Business accounts only: a personal account gets an empty list and no hub. */
export function useBusinessMe(): { me: BizMe | null; loaded: boolean; refresh: () => void } {
  const { user, token } = useAuth();
  const uid = user?.id ? String(user.id) : "";
  const [me, setMe] = useState<BizMe | null>(() => cachedMe(uid));
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!uid || !token) { setMe(null); setLoaded(true); return; }
    let live = true;
    setMe(cachedMe(uid));
    const load = (fresh: boolean) => fetchMe(uid, token, fresh).then((m) => { if (!live) return; if (m) setMe(m); setLoaded(true); });
    void load(false);
    const again = () => void load(true);
    window.addEventListener(CHANGED, again);
    return () => { live = false; window.removeEventListener(CHANGED, again); };
  }, [uid, token]);
  return { me, loaded, refresh: bizChanged };
}

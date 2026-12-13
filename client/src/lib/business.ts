// The Arise Business Hub on this device (Dec 12, 2026): which companies I'm in (the hub switcher shows the hub only
// to business accounts), and the calls the hub makes (server/business/workspaces.ts).
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import type { BizInvitePreview, BizMe, BizWorkspaceView } from "@shared/business/types";
import type { BizPermEdits, BizRole } from "@shared/business/roles";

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
    remove: (id: string, name: string) => call<{ ok: true }>(w(id), json("DELETE", { name })),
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
  };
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

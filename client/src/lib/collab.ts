// Shared lists, notes, calendars and boards on this device (shared/collab.ts, server/collab.ts): the calls, and
// useCollab(kind), which keeps the shared things of one kind fresh (asking again about every 15 seconds while the
// app is open) and changes them safely: a change made on an older copy is made again on the newest one.
import { useCallback, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import type { CollabData, CollabEvent, CollabHub, CollabKind, CollabView, Level } from "@shared/collab";

/** Which hub this is, from the address (WorkHub, FamilyHub, or LifeHub). */
export const collabHub = (): CollabHub =>
  typeof window !== "undefined" && /#\/(workhub|teacher-hub)/.test(window.location.hash) ? "work" : typeof window !== "undefined" && /#\/familyhub/.test(window.location.hash) ? "family" : "life";
/** The shared thing a notification or the activity feed asked to open (…&shared=<id>). */
export const sharedInAddress = (): string => (typeof window !== "undefined" ? /[?&]shared=([a-z0-9]{6,40})/.exec(window.location.hash)?.[1] ?? "" : "");

export class CollabError extends Error { constructor(message: string, public status: number, public item?: CollabView) { super(message); } }
export type CollabPeople = { teams: { id: string; name: string; color: string; size: number }[]; people: { id: number; name: string }[] };
export type CollabFeedItem = CollabEvent & { itemId: string; title: string; kind: CollabKind; url: string };

export function collabApi(token: string | null | undefined) {
  async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    let r: Response;
    try { r = await fetch(`${API_BASE}/api/collab${path}`, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" }); }
    catch { throw new CollabError("You're offline. Nothing was changed.", 0); }
    const data: any = await r.json().catch(() => null);
    if (!r.ok) throw new CollabError(data?.message || "That didn't work. Try again.", r.status, data?.item);
    return data as T;
  }
  type One = { item: CollabView };
  return {
    list: (kind: CollabKind, hub: CollabHub) => call<{ items: CollabView[] }>(`?kind=${kind}&hub=${hub}`),
    get: (id: string) => call<One>(`/${id}`),
    make: (body: { kind: CollabKind; hub: CollabHub; title: string; data?: unknown; color?: string }) => call<One>("", "POST", body),
    save: (id: string, body: { rev: number; data?: unknown; title?: string; color?: string }) => call<One>(`/${id}`, "PUT", body),
    people: () => call<CollabPeople>("/people"),
    addPerson: (id: string, body: { who?: string; userId?: number; level: Level }) => call<One>(`/${id}/people`, "POST", body),
    removePerson: (id: string, uid: number) => call<One | { ok: true }>(`/${id}/people/${uid}`, "DELETE"),
    addTeam: (id: string, teamId: string, level: Level) => call<One>(`/${id}/teams`, "POST", { teamId, level }),
    removeTeam: (id: string, teamId: string) => call<One>(`/${id}/teams/${encodeURIComponent(teamId)}`, "DELETE"),
    comment: (id: string, text: string, target = "") => call<One>(`/${id}/comments`, "POST", { text, target }),
    uncomment: (id: string, cid: string) => call<One>(`/${id}/comments/${cid}`, "DELETE"),
    remove: (id: string) => call<{ ok: true }>(`/${id}`, "DELETE"),
    activity: (hub: CollabHub) => call<{ activity: CollabFeedItem[] }>(`/activity?hub=${hub}`),
  };
}
export type CollabApi = ReturnType<typeof collabApi>;

/** The shared things of one kind in this hub, kept fresh, and safe changes to them. */
export function useCollab<K extends CollabKind>(kind: K) {
  const { token, user } = useAuth();
  const api = useRef(collabApi(token));
  api.current = collabApi(token);
  const hub = collabHub();
  const [items, setItems] = useState<CollabView<K>[] | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    if (!user) return;
    try { const r = await api.current.list(kind, hub); setItems(r.items as CollabView<K>[]); setError(""); }
    catch (e: any) { setError(e?.message || "Shared things didn't load."); setItems((x) => x ?? []); }
  }, [kind, hub, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void reload();
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void reload(); }, 15_000);
    const back = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [reload]);
  /** Puts one item's newest copy in the list (or takes it out). */
  const put = useCallback((item: CollabView<K> | null, id?: string) => setItems((list) => {
    const l = list ?? [];
    if (!item) return l.filter((x) => x.id !== id);
    return l.some((x) => x.id === item.id) ? l.map((x) => (x.id === item.id ? item : x)) : [item, ...l];
  }), []);
  /** Changes an item's contents with `fn`. Made on an older copy, it's made again on the newest one (up to 3 tries). */
  const change = useCallback(async (item: CollabView<K>, fn: (data: CollabData[K]) => CollabData[K], extra: { title?: string; color?: string } = {}): Promise<CollabView<K>> => {
    let base = item;
    for (let i = 0; i < 3; i++) {
      try { const r = await api.current.save(base.id, { rev: base.rev, data: fn(base.data as CollabData[K]), ...extra }); put(r.item as CollabView<K>); return r.item as CollabView<K>; }
      catch (e: any) { if (e instanceof CollabError && e.status === 409 && e.item) { base = e.item as CollabView<K>; put(base); continue; } throw e; }
    }
    throw new CollabError("Lots of people are changing this right now. Try again in a moment.", 409);
  }, [put]);
  return { items, error, reload, put, change, api: api.current, hub };
}

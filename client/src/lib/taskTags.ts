// Tagging people on to-dos (shared/taskTags.ts, server/taskTags.ts), in the app: who can be tagged, the to-dos others
// tagged you on (one store for the whole app, kept fresh), and keeping the server up to date with the to-dos you
// tagged people on (useTaskTagSync, run by each hub over its own to-dos, whichever screen is open).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { API_BASE } from "@/lib/queryClient";
import { toggleTask } from "@shared/hubTasks";
import { pushesFrom, takeNews, type OwnerNews, type TagPerson, type TaggedView } from "@shared/taskTags";
import type { Task } from "@shared/teacherHub";

type State = { token: string | null; tagged: TaggedView[]; news: OwnerNews[]; loaded: boolean; people: TagPerson[] | null };
let state: State = { token: null, tagged: [], news: [], loaded: false, people: null };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

async function api(path: string, init: RequestInit = {}): Promise<any> {
  const token = state.token;
  const res = await fetch(`${API_BASE}/api/task-tags${path}`, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } }).catch(() => null);
  if (!res) throw new Error("You seem to be offline. Try again when you're connected.");
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d?.message || "That didn't work. Try again.");
  return d;
}

const useToken = (token: string | null | undefined) => {
  useEffect(() => {
    const t = token || null;
    if (t === state.token) return;
    set({ token: t, tagged: [], news: [], loaded: false, people: null });
    if (t) void refreshTags();
  }, [token]);
};

/** Reads the to-dos you're tagged on, and news for the ones you tagged people on. */
export async function refreshTags(): Promise<void> {
  if (!state.token) return;
  try {
    const d = await api("");
    set({ tagged: Array.isArray(d?.tagged) ? d.tagged : [], news: Array.isArray(d?.news) ? d.news : [], loaded: true });
  } catch { set({ loaded: true }); }
}

/** The to-dos others tagged you on, checked every minute while the app is in front and when it comes back. */
export function useTaggedTasks(token: string | null | undefined) {
  useToken(token);
  const snap = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (!token) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void refreshTags(); }, 60_000);
    const back = () => { if (document.visibilityState === "visible") void refreshTags(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [token]);
  return { tagged: snap.tagged, loaded: snap.loaded };
}

/** Who you can tag (people you share a Chat or team with, and your family). Asked for once, when first needed. */
export function useTagPeople(token: string | null | undefined): { people: TagPerson[] | null; failed: boolean } {
  useToken(token);
  const snap = useSyncExternalStore(subscribe, () => state);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!token || state.people) return;
    let live = true;
    api("/people").then((d) => { if (live) set({ people: Array.isArray(d?.people) ? d.people : [] }); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [token]);
  return { people: snap.people, failed };
}

/** Someone tagged checks a to-do off or back on (shown at once, put right if the server says no). */
export async function tickTagged(id: string, done: boolean): Promise<void> {
  const before = state.tagged;
  set({ tagged: before.map((t) => (t.id === id ? { ...t, done } : t)) });
  try {
    const d = await api(`/r/${encodeURIComponent(id)}/done`, { method: "POST", body: JSON.stringify({ done }) });
    if (d?.task) set({ tagged: state.tagged.map((t) => (t.id === id ? d.task : t)) });
  } catch (e) { set({ tagged: before }); throw e; }
}

/** Someone tagged takes themselves off a to-do. */
export async function leaveTagged(id: string): Promise<void> {
  const before = state.tagged;
  set({ tagged: before.filter((t) => t.id !== id) });
  try { await api(`/r/${encodeURIComponent(id)}/leave`, { method: "POST", body: "{}" }); } catch (e) { set({ tagged: before }); throw e; }
}

/** The hub's name for tags: "life", "family", "work", or "space-…" for one of your own hubs. */
export const tagHubKey = (kind: "life" | "family" | "work", space?: string | null) =>
  space ? `space-${String(space).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 60)}` : kind;

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/**
 * Keeps the server up to date with the to-dos you tagged people on in one hub, and puts what tagged people did (a
 * check, someone leaving) on those to-dos. `ready` is false until the hub's to-dos have loaded, so a hub that hasn't
 * loaded yet never tells the server its tags are gone.
 */
export function useTaskTagSync({ token, me, hub, tasks, setTasks, ready }: {
  token: string | null | undefined; me: number | undefined; hub: string; tasks: Task[]; ready: boolean;
  setTasks: (update: (tasks: Task[]) => Task[]) => void;
}) {
  useToken(token);
  const snap = useSyncExternalStore(subscribe, () => state);
  const sent = useRef<string | null>(null);
  /** News already put on the to-dos ("task@when"), so the same news is never put on twice. */
  const applied = useRef(new Set<string>());
  const [took, setTook] = useState<Record<string, string>>({});
  // News for this hub: put on the to-dos, then told back to the server with the next send.
  useEffect(() => {
    if (!ready || !me) return;
    const news = snap.news.filter((n) => n.hub === hub && !applied.current.has(`${n.taskId}@${n.at}`));
    if (!news.length) return;
    for (const n of news) applied.current.add(`${n.taskId}@${n.at}`);
    const today = localDay();
    setTasks((list) => takeNews(list, news, (t, done, at) => (t.done === done ? t : toggleTask([t], t.id, today, at).tasks[0])));
    setTook((p) => ({ ...p, ...Object.fromEntries(news.map((n) => [n.taskId, n.at])) }));
  }, [snap.news, ready, me, hub]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sent a moment after the last change, and only when something the server keeps changed.
  useEffect(() => {
    if (!token || !ready || !me) return;
    const body = JSON.stringify({ hub, tasks: pushesFrom(tasks, me, took) });
    if (body === sent.current) return;
    const told = took;
    const t = window.setTimeout(() => {
      api("/mine", { method: "PUT", body }).then(() => {
        sent.current = body;
        if (!Object.keys(told).length) return;
        setTook((p) => Object.fromEntries(Object.entries(p).filter(([k, v]) => told[k] !== v)));
        void refreshTags();
      }).catch(() => { /* tried again on the next change */ });
    }, 1500);
    return () => window.clearTimeout(t);
  }, [token, ready, me, hub, tasks, took]);
}

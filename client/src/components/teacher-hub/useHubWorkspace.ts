// Opens the teacher's Hub, keeps it saved, and keeps it fresh.
//
// What it promises:
//  - a Hub that did not load properly is never saved over the real one;
//  - changes are saved a moment after typing stops, one save at a time, and again by themselves
//    if the signal drops;
//  - leaving the page, switching apps or signing out saves first;
//  - a phone or computer left open picks up newer work done elsewhere (and if both changed,
//    the teacher is asked which copy to keep, so nothing is written over silently).
import { openWithTimeLimit } from "@/lib/openWithTimeLimit";
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { API_BASE } from "@/lib/queryClient";
import { HubSaver, type SaveView } from "@/lib/hubSaver";
import { announceSaved, onOtherCopySaved } from "@/lib/paneSync";
import { markHubOpen, prefetchHub, recallHub, rememberHub, type HubMemKey } from "@/lib/hubMemory";
import { HUB_REQUIRED } from "@shared/plans";
import { MIRROR_LIVE_MS } from "@shared/hubMirror";
import { workspaceBytes } from "@shared/hubSave";
import { emptyWorkspace, normalizeWorkspace, type Workspace } from "@shared/teacherHub";
import { isNativeApp } from "@/lib/nativeApp";

// The iPhone app keeps the last copy of WorkHub on the phone, so it opens with no signal (it used to
// stop at "Could not load Arise WorkHub"). Changes made with no signal are kept with it and saved, and
// merged with anything another device saved, once the signal is back. Only in the app: a browser on a
// shared school computer keeps nothing. Signing out removes it.
const copyKey = (id: number | string) => `arise-workhub-copy-v1:${id}`;
type DeviceCopy = { workspace: Workspace; saved: Workspace; updatedAt: string; seats: number | null };
function readDeviceCopy(userId: number | string | undefined): DeviceCopy | null {
  if (!userId || !isNativeApp()) return null;
  try {
    const kept = JSON.parse(localStorage.getItem(copyKey(userId)) || "null");
    if (!kept || typeof kept.updatedAt !== "string" || !kept.workspace || typeof kept.workspace !== "object" || Array.isArray(kept.workspace)) return null;
    const workspace = normalizeWorkspace(kept.workspace);
    const seats = typeof kept.seats === "number" ? kept.seats : null;
    if (kept.dirty !== true) return { workspace, saved: workspace, updatedAt: kept.updatedAt, seats };
    // Unsaved changes are only usable with the account copy they were made on.
    if (!kept.base || typeof kept.base !== "object" || Array.isArray(kept.base)) return null;
    return { workspace, saved: normalizeWorkspace(kept.base), updatedAt: kept.updatedAt, seats };
  } catch { return null; }
}
function writeDeviceCopy(userId: number | string | undefined, instance: HubSaver<Workspace>, seats: number | null): void {
  if (!userId || !isNativeApp()) return;
  const updatedAt = instance.baseUpdatedAt;
  if (typeof updatedAt !== "string") return;
  const dirty = instance.hasUnsaved();
  try {
    localStorage.setItem(copyKey(userId), JSON.stringify({ workspace: instance.current(), dirty, ...(dirty ? { base: instance.saved } : {}), updatedAt, seats }));
  } catch {
    // No room for both copies (a very large Hub): keep the saved one, so the Hub still opens with no
    // signal. If even that doesn't fit, keep nothing rather than an old copy.
    try { localStorage.setItem(copyKey(userId), JSON.stringify({ workspace: instance.saved, dirty: false, updatedAt, seats })); }
    catch { try { localStorage.removeItem(copyKey(userId)); } catch { /* nothing kept */ } }
  }
}
if (typeof window !== "undefined") window.addEventListener("arise-logout", () => {
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith("arise-workhub-copy-v1:")) localStorage.removeItem(k); } } catch { /* nothing to remove */ }
});

export type HubSync = {
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  loaded: boolean;
  loadError: string;
  needsPlan: boolean;
  seats: number | null;
  view: SaveView;
  /** How much of the saved Hub's space is used, in bytes. */
  bytes: number;
  /** Tries a save that failed again right now. */
  retryNow(): void;
  /** Saves what's waiting and takes other devices' changes, right now (Arise Intelligence, before each message). */
  syncNow(): Promise<void>;
  /** Two devices changed the Hub: keep this one. */
  keepMine(): void;
  /** Two devices changed the Hub: take the other one. */
  useNewest(): Promise<void>;
  /** Saves anything waiting (before signing out). */
  flush(): Promise<void>;
  /** A copy was brought back from the backups: show it. */
  adopt(workspace: Workspace, updatedAt: string | null): void;
  /** Opens the Hub again from the server. */
  reload(): void;
};

const authHeaders = (token: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

/** The workspace out of a server answer, or an error if the answer is not a Hub. */
function workspaceFrom(data: any): Workspace {
  if (!data || typeof data.workspace !== "object" || data.workspace === null || Array.isArray(data.workspace)) {
    throw new Error("Arise WorkHub sent back something unexpected, so nothing was opened or changed. Try again in a moment.");
  }
  return normalizeWorkspace(data.workspace);
}

/** WorkHub's copy, fetched in the background while LifeHub is open, so switching over is instant. */
export function prefetchWorkHub(userId: number | undefined, token: string | null): Promise<void> {
  return prefetchHub<Workspace>("work", userId, async () => {
    if (!token) return null;
    const r = await fetch(`${API_BASE}/api/teacher-hub/workspace`, { headers: authHeaders(token), cache: "no-store" });
    if (!r.ok) return null;
    const data = await r.json().catch(() => null);
    const start = workspaceFrom(data);
    return { workspace: start, updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : null, extra: { seats: typeof data.seats === "number" ? data.seats : null } };
  });
}

/** One of your own WorkHub-like hubs, fetched ahead so opening it is instant (Dec 5, 2026). */
export function prefetchWorkSpace(userId: number | undefined, token: string | null, id: string): Promise<void> {
  return prefetchHub<Workspace>(`space:${id}`, userId, async () => {
    if (!token || !/^[\w-]{1,80}$/.test(id)) return null;
    const r = await fetch(`${API_BASE}/api/hub-spaces/${id}/workspace`, { headers: authHeaders(token), cache: "no-store" });
    if (!r.ok) return null;
    const data = await r.json().catch(() => null);
    return { workspace: workspaceFrom(data), updatedAt: typeof data?.updatedAt === "string" ? data.updatedAt : null };
  });
}

export function useHubWorkspace({ enabled, token, userId, space, live = false, viewOnly = false }: { enabled: boolean; token: string | null; userId?: number;
  /** One of your own hubs that's like WorkHub (shared/hubSpaces.ts): its own saved copy, kept apart on the phone and in memory. */
  space?: string;
  /** A mirrored hub (shared/hubMirror.ts): asks for the newest copy every few seconds, so changes show up live. */
  live?: boolean;
  /** A mirror's viewer: nothing is saved (the server would refuse), and the next copy from the owner replaces any change. */
  viewOnly?: boolean }): HubSync {
  const viewOnlyRef = useRef(viewOnly);
  viewOnlyRef.current = viewOnly;
  const liveRef = useRef(live);
  liveRef.current = live;
  const wsUrl = space ? `${API_BASE}/api/hub-spaces/${space}/workspace` : `${API_BASE}/api/teacher-hub/workspace`;
  const MEM: HubMemKey = space ? `space:${space}` : "work";
  const copyId = space && userId ? `${userId}~${space}` : userId;
  // The copy WorkHub opens with, before the first draw (memory, or the phone's copy): set in the effect below it came
  // one draw late, and switching hubs flashed a blank waiting screen (Dec 2, 2026).
  const [first] = useState<Workspace | null>(() => {
    if (!enabled || !token) return null;
    try { return recallHub<Workspace>(MEM, userId)?.workspace ?? readDeviceCopy(copyId)?.workspace ?? null; } catch { return null; }
  });
  const [workspace, setWorkspace] = useState<Workspace>(() => first ?? emptyWorkspace());
  const [loaded, setLoaded] = useState(!!first);
  const [loadError, setLoadError] = useState("");
  const [needsPlan, setNeedsPlan] = useState(false);
  const [seats, setSeats] = useState<number | null>(null);
  const [view, setView] = useState<SaveView>({ kind: "saved" });
  const [bytes, setBytes] = useState(0);
  const [round, setRound] = useState(0);
  const saver = useRef<HubSaver<Workspace> | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const lastCheck = useRef(0);
  const userRef = useRef(userId);
  userRef.current = userId;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const checkRef = useRef<() => Promise<void>>(async () => {});
  const copyTimer = useRef<number | null>(null);
  /** Writes the phone's copy now (turning a whole Hub into text takes a moment, so it waits for a pause in typing). */
  const keepCopy = useCallback(() => {
    if (copyTimer.current !== null) { window.clearTimeout(copyTimer.current); copyTimer.current = null; }
    if (saver.current) writeDeviceCopy(space && userRef.current ? `${userRef.current}~${space}` : userRef.current, saver.current, seatsRef.current);
  }, []);
  const keepCopySoon = useCallback(() => {
    if (!isNativeApp()) return;
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(keepCopy, 1200);
  }, [keepCopy]);

  const makeSaver = useCallback((start: Workspace, updatedAt: string | null, isLive: () => boolean) => new HubSaver<Workspace>(
    {
      put: async (request, options) => {
        const body = JSON.stringify(request);
        // A save sent while the page is closing has to be small enough to be allowed to finish.
        const res = await fetch(wsUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...authHeaders(tokenRef.current) },
          body,
          keepalive: options.keepalive && body.length < 60_000,
        });
        return { status: res.status, body: await res.json().catch(() => null) };
      },
      onView: (next) => { if (isLive()) { setView(next); if (next.kind === "saved") keepCopySoon(); } },
      onSaved: ({ bytes: size }) => { if (isLive()) setBytes(size); announceSaved(space ? `space:${space}` : "workhub", userRef.current); },
      setTimer: (run, ms) => window.setTimeout(run, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
      // Two devices saved at once: both sets of changes are merged and saved, no "which copy?" question.
      fetchLatest: async () => {
        const r = await fetch(wsUrl, { headers: authHeaders(tokenRef.current), cache: "no-store" });
        const data = await r.json().catch(() => null);
        if (!r.ok) throw new Error("not reached");
        return { workspace: workspaceFrom(data), updatedAt: typeof data?.updatedAt === "string" ? data.updatedAt : null };
      },
      onMerged: (merged) => { if (isLive()) { const clean = normalizeWorkspace(merged); setWorkspace(clean); setBytes(workspaceBytes(clean)); } },
    },
    { workspace: start, updatedAt },
  ), []);

  // Opening the Hub.
  useEffect(() => {
    if (!enabled || !token) return;
    let cancelled = false;
    const live = () => !cancelled;
    markHubOpen(MEM, userId, true);
    setLoadError("");
    setNeedsPlan(false);
    // Coming back from LifeHub (or anywhere else on this page): show the copy kept in memory at once
    // and catch up with the server in the background — no "Opening your Arise WorkHub…" screen.
    // Opening the app fresh: the copy kept on the phone shows the same way, signal or not.
    const kept = recallHub<Workspace>(MEM, userId) ? null : readDeviceCopy(copyId);
    const memo = recallHub<Workspace>(MEM, userId) ?? (kept ? { workspace: kept.workspace, saved: kept.saved, updatedAt: kept.updatedAt, extra: { seats: kept.seats }, pending: undefined as Promise<void> | undefined } : null);
    if (memo) {
      setWorkspace(memo.workspace);
      setBytes(workspaceBytes(memo.workspace));
      const seatCount = memo.extra?.seats;
      setSeats(typeof seatCount === "number" ? seatCount : null);
      setView(JSON.stringify(memo.workspace) === JSON.stringify(memo.saved) ? { kind: "saved" } : { kind: "waiting" });
      setLoaded(true);
      void (async () => {
        if (memo.pending) await memo.pending.catch(() => {});
        if (cancelled) return;
        const latest = recallHub<Workspace>(MEM, userId) ?? memo;
        saver.current?.dispose();
        saver.current = makeSaver(latest.saved, latest.updatedAt, live);
        if (!viewOnlyRef.current) saver.current.change(memo.pending ? workspaceRef.current : memo.workspace);
        window.setTimeout(() => { if (!cancelled) { lastCheck.current = 0; void checkRef.current(); } }, 60);
      })();
      return () => { cancelled = true; leave(); markHubOpen(MEM, userId, false); };
    }
    setLoaded(false);
    // A request the phone never hears back from (a weak signal, the server restarting) used to leave "Opening your
    // Arise WorkHub…" up for good (Dec 4, 2026): each try now gives up after 12 seconds and is tried again, twice,
    // before the page says it couldn't load (with Try again).
    openWithTimeLimit(wsUrl, { headers: authHeaders(token), cache: "no-store" }, live)
      .then(async (r) => {
        const data = await r.json().catch(() => null);
        if (r.status === 402 && data?.code === HUB_REQUIRED) return { needsPlan: true } as const;
        if (!r.ok) throw new Error(data?.message || "Could not load Arise WorkHub.");
        return { data, start: workspaceFrom(data) } as const;
      })
      .then((result) => {
        if (cancelled) return;
        if ("needsPlan" in result) { setNeedsPlan(true); setLoaded(true); return; }
        const { data, start } = result;
        saver.current?.dispose();
        saver.current = makeSaver(start, typeof data.updatedAt === "string" ? data.updatedAt : null, live);
        setSeats(typeof data.seats === "number" ? data.seats : null);
        setWorkspace(start);
        setBytes(workspaceBytes(start));
        setView({ kind: "saved" });
        setLoaded(true);
        keepCopySoon();
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err?.message || "Could not load Arise WorkHub.");
        setLoaded(true);
      });
    return () => { cancelled = true; leave(); markHubOpen(MEM, userId, false); };
  }, [enabled, token, userId, round]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every change goes to the saver — once a real copy is showing. (On an instant open the saver can
  // exist before the remembered copy has rendered; the empty placeholder must never be handed over.)
  useEffect(() => { if (loaded && saver.current && !viewOnlyRef.current) { saver.current.change(workspace); keepCopySoon(); } }, [workspace, loaded, keepCopySoon]);

  /** Leaving WorkHub (for LifeHub, say): what is waiting is saved first, and the copy is kept in
   *  memory so coming back is instant. Not after signing out (there is no token by then). */
  function leave() {
    keepCopy();
    const instance = saver.current;
    saver.current = null;
    if (!instance) return;
    const uid = userRef.current;
    const signedIn = !!tokenRef.current;
    const unsaved = instance.hasUnsaved();
    const pending = unsaved
      ? instance.finish().then(() => { if (signedIn) rememberHub<Workspace>(MEM, uid, { saved: instance.saved, updatedAt: instance.baseUpdatedAt, pending: undefined }); })
      : undefined;
    if (!unsaved) instance.dispose();
    if (signedIn) rememberHub<Workspace>(MEM, uid, { workspace: instance.current(), saved: instance.saved, updatedAt: instance.baseUpdatedAt, pending, extra: { seats: seatsRef.current } });
  }

  // Has the Hub been changed somewhere else? Only asked when nothing here is waiting to be saved.
  const check = useCallback(async () => {
    const current = saver.current;
    const key = tokenRef.current;
    if (!current || !key || current.hasUnsaved()) return;
    if (Date.now() - lastCheck.current < (liveRef.current ? MIRROR_LIVE_MS - 500 : 10_000)) return;
    lastCheck.current = Date.now();
    try {
      const since = current.baseUpdatedAt;
      const r = await fetch(`${wsUrl}${since ? `?since=${encodeURIComponent(since)}` : ""}`, { headers: authHeaders(key), cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json().catch(() => null);
      if (!data || data.unchanged || !data.workspace) return;
      const next = workspaceFrom(data);
      // Something was typed while the answer came back: the next save will ask which copy to keep.
      if (saver.current !== current || current.hasUnsaved()) return;
      current.rebase(next, typeof data.updatedAt === "string" ? data.updatedAt : null);
      setWorkspace(next);
      setBytes(workspaceBytes(next));
      keepCopySoon();
    } catch {
      /* offline: nothing to refresh */
    }
  }, []);
  checkRef.current = check;

  useEffect(() => {
    const save = () => { keepCopy(); void saver.current?.flush(); };
    const onVisibility = () => { if (document.visibilityState === "hidden") save(); else void check(); };
    const onOnline = () => { saver.current?.retryNow(); void check(); };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (saver.current?.hasUnsaved()) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    // A tab left open all day still catches up with work done on another device.
    // A mirror asks every few seconds, so what the owner (or an editor) changes shows up live.
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void check(); }, live ? MIRROR_LIVE_MS : 90_000);
    // The other pane (or tab) just saved: catch up now.
    const stopListening = onOtherCopySaved(space ? `space:${space}` : "workhub", userId, () => { lastCheck.current = 0; void check(); });
    return () => {
      stopListening();
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.clearInterval(timer);
    };
  }, [check, keepCopy, live]);

  const useNewest = useCallback(async () => {
    const key = tokenRef.current;
    if (!key) return;
    const r = await fetch(wsUrl, { headers: authHeaders(key), cache: "no-store" });
    const data = await r.json().catch(() => null);
    if (!r.ok) throw new Error(data?.message || "Could not load the newest copy.");
    const next = workspaceFrom(data);
    saver.current?.rebase(next, typeof data.updatedAt === "string" ? data.updatedAt : null);
    setWorkspace(next);
    setBytes(workspaceBytes(next));
  }, []);

  const adopt = useCallback((next: Workspace, updatedAt: string | null) => {
    const clean = normalizeWorkspace(next);
    saver.current?.rebase(clean, updatedAt);
    setWorkspace(clean);
    setBytes(workspaceBytes(clean));
  }, []);

  return {
    workspace, setWorkspace, loaded, loadError, needsPlan, seats, view, bytes,
    retryNow: () => saver.current?.retryNow(),
    keepMine: () => saver.current?.keepMine(),
    useNewest,
    flush: async () => { await saver.current?.flush(); },
    adopt,
    reload: () => setRound((n) => n + 1),
    /** Right now, for Arise Intelligence: sends what's waiting, then takes changes from other devices (2.5s at most). */
    syncNow: () => Promise.race([
      (async () => { await (saver.current?.flush() ?? Promise.resolve()).catch(() => {}); lastCheck.current = 0; await checkRef.current?.(); })(),
      new Promise<void>((done) => setTimeout(done, 2500)),
    ]),
  };
}

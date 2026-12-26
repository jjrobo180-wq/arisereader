// Account-backed LifeHub sync: local safety copy + automatic cloud saves,
// periodic cross-device refresh, and an explicit choice when two devices edit at once.
import { MIRROR_LIVE_MS } from "@shared/hubMirror";
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { API_BASE } from "@/lib/queryClient";
import { HubSaver, type SaveView } from "@/lib/hubSaver";
import { announceSaved, onOtherCopySaved } from "@/lib/paneSync";
import { markHubOpen, prefetchHub, recallHub, rememberHub, type HubMemKey } from "@/lib/hubMemory";
import { merge3 } from "@shared/mergeJson";

const api = `${API_BASE}/api/arise-todo/workspace`;
const lifeApi = api;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const backupKey = (id: number) => `arise-todo-draft-v2:${id}`;
const lifeBackupKey = backupKey;

/** LifeHub's copy, fetched in the background while WorkHub is open, so switching over is instant.
 *  Not when this device holds changes that never reached the account: then LifeHub opens the normal
 *  way, which offers to bring them back. */
export function prefetchLifeHub(userId: number | undefined, token: string | null): Promise<void> {
  return prefetchHub<object>("todo", userId, async () => {
    if (!token || !userId) return null;
    try { const raw = localStorage.getItem(backupKey(userId)); if (raw && JSON.parse(raw)?.dirty === true) return null; } catch { return null; }
    const response = await fetch(api, { headers: auth(token), cache: "no-store" });
    if (!response.ok) return null;
    const body = await response.json().catch(() => null);
    const remote = body?.workspace;
    if (!remote || typeof remote !== "object" || Array.isArray(remote)) return null;
    return { workspace: remote, updatedAt: typeof body?.updatedAt === "string" ? body.updatedAt : null };
  });
}

/** FamilyHub: one shared workspace for everyone in the family (server/familySpace.ts), saved and merged the same way. */
const familyApi = `${API_BASE}/api/family-space/workspace`;
const familyBackupKey = (id: number) => `arise-family-draft-v1:${id}`;

/** FamilyHub's copy, fetched in the background while LifeHub or WorkHub is open, so switching is instant (no
 *  loading screen), the same as LifeHub ⇄ WorkHub. Skipped when this device has family changes not yet saved. */
export function prefetchFamilyHub(userId: number | undefined, token: string | null): Promise<void> {
  return prefetchHub<object>("family", userId, async () => {
    if (!token || !userId) return null;
    try { const raw = localStorage.getItem(familyBackupKey(userId)); if (raw && JSON.parse(raw)?.dirty === true) return null; } catch { return null; }
    const response = await fetch(familyApi, { headers: auth(token), cache: "no-store" });
    if (!response.ok) return null;
    const body = await response.json().catch(() => null);
    const remote = body?.workspace;
    if (!remote || typeof remote !== "object" || Array.isArray(remote)) return null;
    return { workspace: remote, updatedAt: typeof body?.updatedAt === "string" ? body.updatedAt : null };
  });
}

/** One of your own LifeHub-like hubs, fetched ahead the same way, so opening it from the hubs strip is instant
 *  (Dec 5, 2026). Skipped when this device holds changes to it that never reached the account. */
export function prefetchLifeSpace(userId: number | undefined, token: string | null, id: string): Promise<void> {
  return prefetchHub<object>(`space:${id}`, userId, async () => {
    if (!token || !userId || !/^[\w-]{1,80}$/.test(id)) return null;
    try { const raw = localStorage.getItem(`arise-hubspace-draft-v1:${userId}:${id}`); if (raw && JSON.parse(raw)?.dirty === true) return null; } catch { return null; }
    const response = await fetch(`${API_BASE}/api/hub-spaces/${id}/workspace`, { headers: auth(token), cache: "no-store" });
    if (!response.ok) return null;
    const body = await response.json().catch(() => null);
    const remote = body?.workspace;
    if (!remote || typeof remote !== "object" || Array.isArray(remote)) return null;
    return { workspace: remote, updatedAt: typeof body?.updatedAt === "string" ? body.updatedAt : null };
  });
}

export function useTodoCloud<W extends object>({
  userId, token, blank, isValid, space = "life", live = false, viewOnly = false,
}: {
  userId?: number;
  token: string | null;
  blank: () => W;
  isValid: (value: unknown) => value is W;
  /** "family": the family's shared FamilyHub instead of this person's LifeHub; "custom:<id>": one of your own hubs
   *  that's like LifeHub (shared/hubSpaces.ts). Fixed for the life of the hook. */
  space?: "life" | "family" | `custom:${string}`;
  /** A mirrored hub (shared/hubMirror.ts): asks for the newest copy every few seconds, so changes show up live. */
  live?: boolean;
  /** A mirror's viewer: nothing is saved (the server would refuse), and the next copy from the owner replaces any change. */
  viewOnly?: boolean;
}) {
  const viewOnlyRef = useRef(viewOnly);
  viewOnlyRef.current = viewOnly;
  const family = space === "family";
  const custom = space.startsWith("custom:") ? space.slice(7) : "";
  const api = custom ? `${API_BASE}/api/hub-spaces/${custom}/workspace` : family ? familyApi : lifeApi;
  const backupKey = custom ? (id: number) => `arise-hubspace-draft-v1:${id}:${custom}` : family ? familyBackupKey : lifeBackupKey;
  const MEM: HubMemKey = custom ? `space:${custom}` : family ? "family" : "todo";
  // The copy this hub opens with, worked out before the first draw: the one kept in memory (coming back from another
  // hub) or on this device. Set in the effect below, it came one draw late, and switching hubs flashed a blank
  // waiting screen for a moment (Dec 2, 2026).
  const [first] = useState<{ workspace: W } | null>(() => {
    if (!token || !userId) return null;
    const mem = recallHub<W>(MEM, userId);
    if (mem && isValid(mem.workspace) && isValid(mem.saved)) return { workspace: mem.workspace };
    try {
      const kept = JSON.parse(localStorage.getItem(backupKey(userId)) || "null");
      if (!kept || typeof kept.updatedAt !== "string" || !isValid(kept.workspace)) return null;
      return kept.dirty !== true || isValid(kept.base) ? { workspace: kept.workspace } : null;
    } catch { return null; }
  });
  const [workspace, rawSetWorkspace] = useState<W>(() => first?.workspace ?? blank());
  const [loaded, setLoaded] = useState(!!first);
  const [error, setError] = useState("");
  const [view, setView] = useState<SaveView>({ kind: "saved" });
  const [recovery, setRecovery] = useState<W | null>(null);
  const [round, setRound] = useState(0);
  const saver = useRef<HubSaver<W> | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const lastCheck = useRef(0);
  const userRef = useRef(userId);
  userRef.current = userId;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const recoveryRef = useRef(recovery);
  recoveryRef.current = recovery;
  const checkRef = useRef<() => Promise<void>>(async () => {});

  // The safety copy on this device. Writing it means turning the WHOLE hub (every task, note, recipe…)
  // into text and storing it, which on a phone can take a noticeable moment; done on every keystroke it
  // made typing and tapping stutter. So it is written once things go quiet (and at once when the app
  // goes to the background or this page closes), with the newest copy and whether it's still unsaved.
  const draft = useRef<{ current: W; dirty: boolean | null; timer: number | null; user: typeof userId }>({ current: undefined as unknown as W, dirty: null, timer: null, user: undefined as typeof userId });
  const writeDraft = useCallback(() => {
    const d = draft.current;
    if (d.timer !== null) { window.clearTimeout(d.timer); d.timer = null; }
    if (d.dirty === null || !d.user) return;
    // Another account signed in meanwhile: its saver isn't this copy's, so keep the flag as it was.
    const dirty = d.dirty || (d.user === userRef.current && !!saver.current?.hasUnsaved());
    d.dirty = null;
    // The copy last saved to the account goes with it, so changes made offline merge cleanly later.
    const mine = saver.current && d.user === userRef.current ? saver.current : null;
    const base = mine ? mine.saved : undefined;
    // ...and when the account's copy was saved, so the next opening can show this copy at once and
    // only ask the server "anything newer than this?".
    const updatedAt = mine ? mine.baseUpdatedAt : null;
    try { localStorage.setItem(backupKey(d.user), JSON.stringify({ workspace: d.current, dirty, ...(dirty && base ? { base } : {}), ...(typeof updatedAt === "string" ? { updatedAt } : {}) })); } catch {}
  }, []);
  const saveDraft = useCallback((current: W, dirty: boolean, now = false) => {
    if (!userRef.current) return;
    const d = draft.current;
    if (d.user && d.user !== userRef.current && d.dirty !== null) writeDraft();
    d.current = current;
    d.dirty = dirty;
    d.user = userRef.current;
    if (now) { writeDraft(); return; }
    if (d.timer !== null) window.clearTimeout(d.timer);
    d.timer = window.setTimeout(writeDraft, 1200);
  }, [writeDraft]);

  useEffect(() => {
    if (!token || !userId) {
      saver.current?.dispose();
      saver.current = null;
      rawSetWorkspace(blank());
      setLoaded(false);
      setRecovery(null);
      return;
    }
    let cancelled = false;
    markHubOpen(MEM, userId, true);
    // Coming back from WorkHub (or anywhere else on this page): show the copy kept in memory at
    // once, and catch up with the server in the background — no loading screen. (A copy fetched
    // ahead of time is checked like one from the server.)
    const remembered = recallHub<W>(MEM, userId);
    // Opening the app fresh: the copy kept on this device shows at once, the same way, instead of a
    // loading screen while the whole hub downloads. It names the account copy it came from, so the
    // server is only asked for anything newer, and changes that never reached the account (no signal,
    // app closed) go out as a normal save and merge with whatever another device saved meanwhile.
    const onDevice = (): { workspace: W; saved: W; updatedAt: string | null; pending?: Promise<void> } | null => {
      try {
        const raw = localStorage.getItem(backupKey(userId));
        const kept = raw ? JSON.parse(raw) : null;
        if (!kept || typeof kept.updatedAt !== "string" || !isValid(kept.workspace)) return null;
        if (kept.dirty !== true) return { workspace: kept.workspace, saved: kept.workspace, updatedAt: kept.updatedAt };
        return isValid(kept.base) ? { workspace: kept.workspace, saved: kept.base, updatedAt: kept.updatedAt } : null;
      } catch { return null; }
    };
    const memo = remembered && isValid(remembered.workspace) && isValid(remembered.saved) ? remembered : onDevice();
    setError("");
    setRecovery(null);
    if (memo) {
      rawSetWorkspace(memo.workspace);
      setView(JSON.stringify(memo.workspace) === JSON.stringify(memo.saved) ? { kind: "saved" } : { kind: "waiting" });
      setLoaded(true);
    } else {
      setLoaded(false);
    }
    const makeSaver = (start: W, updatedAt: string | null) => new HubSaver<W>({
      put: async (request, options) => {
        const json = JSON.stringify(request);
        const res = await fetch(api, {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...auth(tokenRef.current || "") },
          body: json, keepalive: options.keepalive && json.length < 60_000,
        });
        return { status: res.status, body: await res.json().catch(() => null) };
      },
      onView: next => {
        if (cancelled) return;
        setView(next);
        if (next.kind === "saved" && saver.current) saveDraft(saver.current.current(), false);
      },
      onSaved: () => announceSaved(MEM, userRef.current),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: timer => window.clearTimeout(timer as number),
      debounceMs: 650,
      // Two devices saved at once: merged by itself, never a "which copy?" question.
      fetchLatest: async () => {
        const res = await fetch(api, { headers: auth(tokenRef.current || ""), cache: "no-store" });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error("not reached");
        const remote = body?.workspace === null ? blank() : body?.workspace;
        return isValid(remote) ? { workspace: remote, updatedAt: typeof body?.updatedAt === "string" ? body.updatedAt : null } : null;
      },
      onMerged: merged => { if (!cancelled) { rawSetWorkspace(merged); saveDraft(merged, true); } },
    }, { workspace: start, updatedAt });
    (async () => {
      try {
        if (memo) {
          // A save left running when this hub was last closed finishes first, so this one names the right copy.
          if (memo.pending) await memo.pending.catch(() => {});
          const latest = recallHub<W>(MEM, userId) ?? memo;
          if (cancelled) return;
          saver.current?.dispose();
          const instance = makeSaver(latest.saved, latest.updatedAt);
          saver.current = instance;
          // Anything changed in memory, or while that save finished, goes out as a normal save. (With
          // no save to wait for this runs before the remembered copy has even rendered, so it is
          // handed over directly — never the blank placeholder from before the first render.)
          if (!viewOnlyRef.current) instance.change(memo.pending ? workspaceRef.current : memo.workspace);
          // Then ask the server for anything newer, once the page has caught up with `loaded`.
          window.setTimeout(() => { if (!cancelled) { lastCheck.current = 0; void checkRef.current(); } }, 60);
          // A slow first draw (a phone opening the app) can still be going at that moment: ask once
          // more shortly after. If the first one already went out, this one does nothing.
          window.setTimeout(() => { if (!cancelled) void checkRef.current(); }, 1500);
          return;
        }
        const response = await fetch(api, { headers: auth(token), cache: "no-store" });
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.message || "Could not load your account's tasks.");
        const remote = body?.workspace === null ? blank() : body?.workspace;
        if (!isValid(remote)) throw new Error("The account returned an invalid task list. Nothing was changed.");
        if (cancelled) return;
        saver.current?.dispose();
        const instance = makeSaver(remote, typeof body?.updatedAt === "string" ? body.updatedAt : null);
        saver.current = instance;
        // Changes on this device that never reached the account (no signal, app closed) are merged
        // with the account's copy and saved, by themselves: nothing to choose.
        let merged: W | null = null;
        try {
          const raw = localStorage.getItem(backupKey(userId));
          if (raw) {
            const cached = JSON.parse(raw);
            if (cached?.dirty === true && isValid(cached.workspace) && JSON.stringify(cached.workspace) !== JSON.stringify(remote)) {
              const m = merge3(isValid(cached.base) ? cached.base : undefined, cached.workspace, remote);
              if (isValid(m)) merged = m;
            }
          }
        } catch {}
        setRecovery(null);
        rawSetWorkspace(merged ?? remote);
        setView({ kind: merged ? "waiting" : "saved" });
        setLoaded(true);
        if (merged && !viewOnlyRef.current) { instance.change(merged); saveDraft(merged, true); } else saveDraft(remote, false);
      } catch (err: any) {
        if (cancelled) return;
        setError(err?.message || "Unable to load your saved tasks.");
        setLoaded(false); // Never allow an empty copy to overwrite cloud data after a failed load.
      }
    })();
    return () => {
      cancelled = true;
      markHubOpen(MEM, userId, false);
      const instance = saver.current;
      saver.current = null;
      if (!instance) return;
      // Leaving LifeHub (for WorkHub, say): anything typed in the last moment is still saved — it
      // used to be dropped here — and the copy is kept in memory for an instant way back. Not after
      // signing out (no token any more), and not while a recovered copy is waiting to be chosen.
      const signedIn = !!tokenRef.current && userRef.current === userId;
      const unsaved = instance.hasUnsaved();
      const pending = unsaved
        ? instance.finish().then(() => { if (signedIn) rememberHub<W>(MEM, userId, { saved: instance.saved, updatedAt: instance.baseUpdatedAt, pending: undefined }); })
        : undefined;
      if (!unsaved) instance.dispose();
      if (signedIn && !recoveryRef.current) rememberHub<W>(MEM, userId, { workspace: instance.current(), saved: instance.saved, updatedAt: instance.baseUpdatedAt, pending });
    };
  }, [token, userId, round, blank, isValid, saveDraft]);

  // Every change creates an account-specific safety copy before being synced.
  useEffect(() => {
    if (!loaded || recovery || !saver.current || viewOnlyRef.current) return;
    saver.current.change(workspace);
    // Changed since the last save to the account (hasUnsaved is asked again when the copy is written).
    saveDraft(workspace, false);
  }, [workspace, loaded, recovery, saveDraft]);

  const check = useCallback(async () => {
    const instance = saver.current;
    if (!instance || !tokenRef.current || !loaded || recovery || instance.hasUnsaved()) return;
    if (Date.now() - lastCheck.current < (live ? MIRROR_LIVE_MS - 500 : 10000)) return;
    lastCheck.current = Date.now();
    try {
      const since = instance.baseUpdatedAt;
      const response = await fetch(`${api}${since ? `?since=${encodeURIComponent(since)}` : ""}`, {
        headers: auth(tokenRef.current), cache: "no-store",
      });
      if (!response.ok) return;
      const body = await response.json().catch(() => null);
      if (!body || body.unchanged) return;
      const latest = body.workspace === null ? blank() : body.workspace;
      if (!isValid(latest) || saver.current !== instance || instance.hasUnsaved()) return;
      instance.rebase(latest, typeof body.updatedAt === "string" ? body.updatedAt : null);
      rawSetWorkspace(latest);
      saveDraft(latest, false);
    } catch { /* reconnecting later */ }
  }, [loaded, recovery, blank, isValid, saveDraft, live]);
  checkRef.current = check;

  useEffect(() => {
    const send = () => { writeDraft(); void saver.current?.flush(); };
    const visibility = () => { if (document.visibilityState === "hidden") send(); else void check(); };
    const online = () => { saver.current?.retryNow(); void check(); };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (saver.current?.hasUnsaved()) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("pagehide", send);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", beforeUnload);
    // A mirror asks every few seconds, so what the owner (or an editor) changes shows up live.
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void check(); }, live ? MIRROR_LIVE_MS : 30000);
    // The other pane (or tab) just saved: catch up now.
    const stopListening = onOtherCopySaved(MEM, userRef.current, () => { lastCheck.current = 0; void check(); });
    return () => {
      stopListening();
      window.removeEventListener("pagehide", send);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", beforeUnload);
      window.clearInterval(timer);
      writeDraft();
    };
  }, [check, writeDraft, live]);

  const setWorkspace: Dispatch<SetStateAction<W>> = useCallback(next => {
    rawSetWorkspace(previous => typeof next === "function"
      ? (next as (value: W) => W)(previous) : next);
  }, []);
  const keepMine = useCallback(() => saver.current?.keepMine(), []);
  const useNewest = useCallback(async () => {
    const current = saver.current;
    if (!current || !tokenRef.current) return;
    const response = await fetch(api, { headers: auth(tokenRef.current), cache: "no-store" });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.message || "Could not load the newer copy.");
    const remote = body?.workspace === null ? blank() : body?.workspace;
    if (!isValid(remote)) throw new Error("The newer copy could not be opened.");
    if (saver.current !== current) return;
    current.rebase(remote, typeof body.updatedAt === "string" ? body.updatedAt : null);
    rawSetWorkspace(remote);
    saveDraft(remote, false);
  }, [blank, isValid, saveDraft]);
  const recoverMine = useCallback(() => {
    if (!recovery) return;
    const copy = recovery;
    setRecovery(null);
    rawSetWorkspace(copy);
    saver.current?.change(copy);
    saveDraft(copy, true);
  }, [recovery, saveDraft]);
  const discardRecovery = useCallback(() => {
    setRecovery(null);
    saveDraft(workspace, false);
  }, [workspace, saveDraft]);

  return {
    workspace, setWorkspace, loaded, error, view, recovery,
    keepMine, useNewest, recoverMine, discardRecovery,
    flush: () => saver.current?.flush() || Promise.resolve(),
    retry: () => { if (error) setRound(r => r + 1); else saver.current?.retryNow(); },
    refresh: () => { void check(); },
    /** Right now, for Arise Intelligence: sends what's waiting to be saved, then takes any change made on another
     *  device, so it answers from the account as it is this second. Never waits more than 2.5 seconds. */
    syncNow: () => Promise.race([
      (async () => { await (saver.current?.flush() || Promise.resolve()).catch(() => {}); lastCheck.current = 0; await checkRef.current?.(); })(),
      new Promise<void>((done) => setTimeout(done, 2500)),
    ]),
  };
}

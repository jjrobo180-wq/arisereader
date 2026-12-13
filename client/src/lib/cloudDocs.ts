// Saving Arise WorkHub Essentials files and premium-app data to the person's account (server/userDocs.ts).
//
// Every change saves by itself a moment after typing stops. A copy is also kept on this device the
// whole time, so nothing is lost if the signal drops or the tab closes mid-save: it is sent the next
// time the file opens. Two devices editing one file never write over each other and are never asked
// which copy to keep: both devices' changes are merged by themselves (shared/mergeJson.ts).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { openSubHub, withSubHub } from "./hubScope";
import { scopedAppId } from "@shared/subHubScope";
import { useAuth } from "@/context/AuthContext";
import { merge3 } from "@shared/mergeJson";
import * as Y from "yjs";
import { LiveRoom, type LivePerson, type LiveStatus } from "@/lib/liveDoc";
import { readShared, syncMap } from "@/lib/liveJson";

export type DocKind = "sheet" | "doc" | "slides" | "design";
export type DocEntry = { id: string; kind: DocKind; name: string; createdAt: string; updatedAt: string; size: number; trashedAt?: string; starred?: boolean; ai?: boolean; folder?: string; pinned?: boolean; color?: string; locked?: boolean };
export type SaveState = "saved" | "saving" | "unsaved" | "offline" | "conflict" | "error";

async function call<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  // Docs, Sheets and Slides in a sub hub are its own (shared/subHubScope.ts).
  if (/^\/api\/docs(-folders)?([/?]|$)/.test(path)) path = withSubHub(path);
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((data as any).message || "Something went wrong. Try again."), { status: res.status, data });
  return data as T;
}

export const docsApi = (token: string | null) => ({
  list: (kind?: DocKind, trash = false) => call<{ docs: DocEntry[] }>(token, `/api/docs?${kind ? `kind=${kind}&` : ""}${trash ? "trash=1" : ""}`).then((r) => r.docs),
  create: (kind: DocKind, name: string, content: unknown, madeBy?: "ai") => call<{ doc: DocEntry }>(token, "/api/docs", { method: "POST", body: JSON.stringify({ kind, name, content, ...(madeBy ? { madeBy } : {}) }) }).then((r) => r.doc),
  open: <C>(id: string) => call<DocEntry & { content: C; access?: "view" | "edit" }>(token, docUrl(id)),
  save: (id: string, body: { name?: string; content?: unknown; baseUpdatedAt?: string; force?: boolean; starred?: boolean; folder?: string | null; pinned?: boolean; color?: string | null; locked?: boolean; live?: boolean }) => call<{ doc: DocEntry }>(token, docUrl(id), { method: "PUT", body: JSON.stringify(body) }).then((r) => r.doc),
  folders: () => call<{ folders: { id: string; name: string }[] }>(token, "/api/docs-folders").then((r) => r.folders),
  saveFolders: (folders: { id: string; name: string }[]) => call<{ folders: { id: string; name: string }[] }>(token, "/api/docs-folders", { method: "PUT", body: JSON.stringify({ folders }) }).then((r) => r.folders),
  trash: (id: string) => call<{ ok: true }>(token, `/api/docs/${id}`, { method: "DELETE" }),
  restore: (id: string) => call<{ ok: true }>(token, `/api/docs/${id}/restore`, { method: "POST" }),
  clearVersions: (id: string) => call<{ ok: true }>(token, `/api/docs/${id}/versions`, { method: "DELETE" }),
  versions: (id: string) => call<{ versions: { at: number }[] }>(token, `/api/docs/${id}/versions`).then((r) => r.versions),
  version: <C>(id: string, at: number) => call<DocEntry & { content: C }>(token, `/api/docs/${id}/versions/${at}`),
  // Sharing (Dec 13, 2026): a file someone shared with me is opened as "<id>@<their id>".
  shared: (kind?: DocKind) => call<{ docs: SharedDoc[] }>(token, `/api/docs-shared${kind ? `?kind=${kind}` : ""}`).then((r) => r.docs),
  shareInfo: (id: string) => call<ShareInfo>(token, `/api/docs/${id}/share`),
  share: (id: string, body: { who?: string; userId?: number; teamId?: string; level: "view" | "edit" }) => call<ShareInfo>(token, `/api/docs/${id}/share`, { method: "POST", body: JSON.stringify(body) }),
  unshare: (id: string, who: { userId?: number; teamId?: string }) => call<ShareInfo>(token, `/api/docs/${id}/share?${who.userId ? `userId=${who.userId}` : `teamId=${encodeURIComponent(who.teamId || "")}`}`, { method: "DELETE" }),
  leave: (shareId: string) => { const s = splitShareId(shareId); return call<{ ok: true }>(token, `/api/docs/${s.id}/share?owner=${s.owner}`, { method: "DELETE" }); },
});

/** Files shared with me: someone else's, opened with ?owner=. */
export type SharedDoc = DocEntry & { ownerId: number; ownerName: string; access: "view" | "edit" };
export type ShareLevel = "view" | "edit";
export type ShareInfo = {
  shared: { ownerName: string; people: { id: number; name: string; level: ShareLevel }[]; teams: { id: string; name: string; level: ShareLevel }[] } | null;
  teams: { id: string; name: string; size: number }[]; people: { id: number; name: string }[];
};
/** "<id>@<owner>" for a file someone shared with me; a plain id for my own. */
export const sharedDocId = (id: string, ownerId: number) => `${id}@${ownerId}`;
export const splitShareId = (id: string): { id: string; owner: string | null } => { const m = /^([A-Za-z0-9]+)@(\d+)$/.exec(id); return m ? { id: m[1], owner: m[2] } : { id, owner: null }; };
export const isSharedId = (id: string) => splitShareId(id).owner !== null;
const docUrl = (id: string) => { const s = splitShareId(id); return `/api/docs/${s.id}${s.owner ? `?owner=${s.owner}` : ""}`; };

/** Transaction origins for live files: my changes ("local"), my quiet ones (not undo steps) and the first fill. */
const QUIET = "local-quiet";
const SEED = "seed";

const pendingKey = (id: string) => `arise-doc-pending:${id}`;
const readPending = <C,>(id: string): { content: C; name: string; base: string } | null => {
  try { const raw = localStorage.getItem(pendingKey(id)); return raw ? JSON.parse(raw) : null; } catch { return null; }
};
const writePending = (id: string, v: unknown) => { try { localStorage.setItem(pendingKey(id), JSON.stringify(v)); } catch { /* full: the server copy still saves */ } };
const clearPending = (id: string) => { try { localStorage.removeItem(pendingKey(id)); } catch { /* nothing */ } };

/**
 * One open file. `content` and `name` are what's on screen; `setContent` changes it and saving
 * follows by itself. `flush` saves right now (before closing).
 */
export function useCloudDoc<C>(id: string | null, clean: (raw: unknown) => C, opts?: {
  /** Live editing for Sheets, Slides and Designs (lib/liveJson.ts): once shared, everyone's changes show up as they're
   *  made. `skip`: this screen's own fields, never shared (Sheets' open tab). Docs does its own (docsTiptap.ts). */
  live?: { skip?: string[] };
}) {
  const { token, user } = useAuth();
  const api = docsApi(token);
  const [content, setContentState] = useState<C | null>(null);
  const [name, setNameState] = useState("");
  const [state, setState] = useState<SaveState>("saved");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const base = useRef("");
  const timer = useRef<number | null>(null);
  const latest = useRef<{ content: C | null; name: string }>({ content: null, name: "" });
  const dirty = useRef(false);
  const saving = useRef<Promise<void> | null>(null);
  /** The content the server last agreed with: what both devices started from, for merging. */
  const baseContent = useRef<unknown>(undefined);
  const merges = useRef(0);
  /** Shared files (Dec 13, 2026): mine, or someone else's I can edit or only view. */
  const [access, setAccessState] = useState<"owner" | "view" | "edit">("owner");
  const accessRef = useRef<"owner" | "view" | "edit">("owner");
  const [sharedNow, setSharedNow] = useState(false);
  /** Edited live (lib/liveDoc.ts): everyone has the same copy, so saving it never waits on anyone else's. */
  const liveRef = useRef(false);
  const liveRoomRef = useRef<LiveRoom | null>(null);
  const liveSkip = useRef<string[]>(opts?.live?.skip ?? []);
  const [livePeople, setLivePeople] = useState<LivePerson[]>([]);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  /** Live: Undo and Redo take back only MY changes (Yjs's undo manager follows changes made with origin "local"),
   *  so pressing Undo never wipes out what someone else did in the meantime (Dec 13, 2026). */
  const undoRef = useRef<Y.UndoManager | null>(null);
  const [, setUndoTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true); setError("");
    api.open<C>(id).then((doc) => {
      if (!alive) return;
      accessRef.current = doc.access ?? "owner"; setAccessState(accessRef.current);
      setSharedNow(isSharedId(id) || !!(doc as any).shared);
      const pending = accessRef.current === "view" ? null : readPending<C>(id);
      // A save that never reached the server (closed tab, no signal) comes back and goes out now.
      const diverged = !!pending && pending.base !== doc.updatedAt;
      base.current = doc.updatedAt;
      baseContent.current = doc.content;
      // Never discard unsent edits just because another device saved first: merge them with its copy.
      const c = clean(pending ? (diverged ? merge3(undefined, pending.content, doc.content) : pending.content) : doc.content);
      latest.current = { content: c, name: pending ? pending.name : doc.name };
      setContentState(c); setNameState(latest.current.name);
      if (diverged) { dirty.current = true; schedule(50); }
      else if (pending) { dirty.current = true; schedule(50); }
      else { clearPending(id); setState("saved"); }
    }).catch((e) => {
      if (!alive) return;
      const pending = readPending<C>(id);
      if (pending) { const c = clean(pending.content); latest.current = { content: c, name: pending.name }; setContentState(c); setNameState(pending.name); base.current = pending.base; dirty.current = true; setState("offline"); }
      else setError(e.message);
    }).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  const save = useCallback(async (force = false) => {
    if (!id || !dirty.current) return;
    // View only: nothing is sent (the page says so).
    if (accessRef.current === "view") { dirty.current = false; setState("saved"); return; }
    if (saving.current) { await saving.current; if (!dirty.current) return; }
    dirty.current = false;
    setState("saving");
    const snap = latest.current;
    const run = api.save(id, { name: snap.name, content: snap.content, baseUpdatedAt: base.current, force: force || liveRef.current, ...(liveRef.current ? { live: true } : {}) }).then((doc) => {
      base.current = doc.updatedAt;
      baseContent.current = snap.content;
      merges.current = 0;
      if (!dirty.current) { clearPending(id); setState("saved"); }
    }).catch(async (e: any) => {
      if (e.status === 409 && merges.current < 5) {
        // Another device saved first: take its copy, put this device's changes on top, save again.
        merges.current += 1;
        try {
          const doc = await api.open<C>(id);
          const merged = clean(merge3(baseContent.current as C | undefined, latest.current.content, doc.content));
          base.current = doc.updatedAt; baseContent.current = doc.content;
          latest.current = { ...latest.current, content: merged };
          setContentState(merged);
          dirty.current = true; setState("saving");
          writePending(id, { content: merged, name: latest.current.name, base: base.current });
          if (timer.current) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => void save(), 50);
        } catch { dirty.current = true; setState("offline"); if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void save(), 5000); }
        return;
      }
      if (e.status === 409) { setState("conflict"); return; }
      dirty.current = true;
      setState(navigator.onLine === false ? "offline" : "error");
      setError(e.message);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void save(), 8000);
    }).finally(() => { saving.current = null; });
    saving.current = run;
    await run;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  const schedule = (ms = 900) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), ms);
  };

  const touch = () => {
    dirty.current = true;
    setState("unsaved");
    if (id) writePending(id, { content: latest.current.content, name: latest.current.name, base: base.current });
    schedule();
  };
  const setContent = useCallback((update: C | ((prev: C) => C), opts2?: { quiet?: boolean }) => {
    // View only (a file someone shared with me to look at): nothing changes, not even on this screen, and the page
    // is told so it can say why (Dec 13, 2026; it used to change here and be wiped by the next live update).
    if (accessRef.current === "view" || liveRoomRef.current?.readOnly) { try { window.dispatchEvent(new Event(READ_ONLY_EVENT)); } catch { /* fine */ } return; }
    // Update the ref synchronously. React may defer a functional state updater:
    // writing the pending backup before it runs used to back up the OLD value.
    const next = typeof update === "function" ? (update as (p: C) => C)(latest.current.content as C) : update;
    latest.current = { ...latest.current, content: next };
    setContentState(next);
    // Live: the change goes to everyone else in the file at once. A quiet change (a text box growing to fit its
    // words) is shared too but isn't an undo step of its own.
    const r = liveRoomRef.current;
    if (r?.synced && !r.readOnly && next && typeof next === "object") r.doc.transact(() => syncMap(r.doc.getMap("data"), next as any, liveSkip.current), opts2?.quiet ? QUIET : "local");
    touch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const setName = (n: string) => { latest.current = { ...latest.current, name: n }; setNameState(n); touch(); };

  // Save on leaving the page or switching apps.
  useEffect(() => {
    const go = () => { if (dirty.current) void save(); };
    const vis = () => { if (document.visibilityState === "hidden") go(); };
    window.addEventListener("beforeunload", go);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", go);
    return () => { window.removeEventListener("beforeunload", go); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", go); go(); };
  }, [save]);

  // A shared file shows other people's changes within seconds, whenever nothing of mine is waiting to save.
  useEffect(() => {
    if (!id || !sharedNow) return;
    let alive = true;
    const tick = window.setInterval(async () => {
      if (liveRef.current || dirty.current || saving.current || document.visibilityState === "hidden") return;
      try {
        const doc = await api.open<C>(id);
        if (!alive || dirty.current || saving.current || doc.updatedAt === base.current) return;
        base.current = doc.updatedAt; baseContent.current = doc.content;
        const c = clean(doc.content); latest.current = { content: c, name: doc.name };
        setContentState(c); setNameState(doc.name);
      } catch { /* try again next time */ }
    }, 6000);
    return () => { alive = false; window.clearInterval(tick); };
  }, [id, sharedNow]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live Sheets, Slides and Designs: join the file's live room once it's shared.
  const liveOn = !!opts?.live && sharedNow && !!id && !!user && !loading;
  useEffect(() => {
    if (!liveOn || !id || !user) return;
    const skip = liveSkip.current;
    const r = new LiveRoom(id, token, { name: String((user as any).displayName || (user as any).display_name || user.username || "Someone"), id: user.id });
    const map = r.doc.getMap("data") as Y.Map<unknown>;
    let first = true;
    // Someone else's change: shown here (they save it).
    const pull = () => {
      const local = (latest.current.content ?? {}) as Record<string, unknown>;
      const next = clean(readShared(map, local, skip));
      latest.current = { ...latest.current, content: next };
      setContentState(next);
    };
    // Undo / Redo for my own changes only. Filling an empty live copy and quiet changes aren't undo steps.
    const um = new Y.UndoManager(map, { trackedOrigins: new Set(["local"]), captureTimeout: 500 });
    const tick = () => setUndoTick((x) => x + 1);
    um.on("stack-item-added", tick); um.on("stack-item-popped", tick); um.on("stack-cleared", tick);
    undoRef.current = um;
    map.observeDeep((_e, tr) => {
      if (!r.synced || tr.origin === "local" || tr.origin === QUIET || tr.origin === SEED) return;
      pull();
      // My own Undo or Redo: shown here, and saved by me like any change of mine.
      if (tr.origin === um) touch();
    });
    // The first one into an empty live copy fills it from the saved one.
    r.onSeed = () => { const c = latest.current.content; if (c && typeof c === "object") { r.doc.transact(() => syncMap(map, c as any, skip), SEED); um.clear(); } };
    const off = r.subscribe(() => {
      setLivePeople(r.people()); setLiveStatus(r.status);
      if (r.synced && first) { first = false; if (map.size) pull(); }
    });
    liveRoomRef.current = r; liveRef.current = true;
    return () => { off(); um.destroy(); undoRef.current = null; tick(); liveRoomRef.current = null; liveRef.current = false; setLivePeople([]); setLiveStatus(null); r.destroy(); };
  }, [liveOn, id]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    content, name, setContent, setName, state, error, loading,
    /** Live: who's in this file now, whether it's connected, and telling them where I am (a cell, a slide). */
    live: liveStatus ? { people: livePeople, status: liveStatus, setWhere: (w: string | null) => liveRoomRef.current?.setWhere(w) } : null,
    /** "owner" for my own file; "edit" or "view" for one someone shared with me. */
    access,
    /** View only: nothing on screen can change (Sheets, Slides and Designs check this before editing starts). */
    viewOnly: access === "view" || !!liveRoomRef.current?.readOnly,
    /** While the file is live: Undo and Redo that take back only my changes, never someone else's. Null when not
     *  live; the editors then use their own history as before. */
    liveUndo: undoRef.current ? {
      canUndo: undoRef.current.undoStack.length > 0,
      canRedo: undoRef.current.redoStack.length > 0,
      undo: () => { if (accessRef.current !== "view") undoRef.current?.undo(); },
      redo: () => { if (accessRef.current !== "view") undoRef.current?.redo(); },
    } : null,
    /** Shared with anyone (mine or theirs): the file is edited live. */
    shared: sharedNow,
    /** Being edited live: saves go straight through, and nothing is polled. */
    setLive: (on: boolean) => { liveRef.current = on; },
    /** Turned on once I share it, so other people's changes start showing up. */
    markShared: (on: boolean) => setSharedNow(on || isSharedId(id || "")),
    flush: () => save(),
    /** Two devices changed it: keep what's on this screen. */
    keepMine: () => { dirty.current = true; void save(true); },
    /** Two devices changed it: take the other copy. */
    reload: async () => { if (!id) return; const doc = await api.open<C>(id); base.current = doc.updatedAt; const c = clean(doc.content); latest.current = { content: c, name: doc.name }; setContentState(c); setNameState(doc.name); clearPending(id); setState("saved"); },
  };
}

export function saveLabel(s: SaveState): string {
  return s === "saved" ? "All changes saved" : s === "saving" ? "Saving…" : s === "unsaved" ? "Saving soon…" : s === "offline" ? "Offline — kept on this device" : s === "conflict" ? "Changed on another device" : "Couldn't save — retrying";
}

// ─── A premium plugin's own data ───────────────────────────────────────────────

const appKey = (app: string, userId: string | number | undefined, ownerId?: number) => `arise-app-data:${userId ?? "guest"}:${ownerId ? `of${ownerId}:` : ""}${app}`;

/** Linked profiles: inside this, a premium plugin shows (and, with Edit, saves to) another account's copy.
 *  Set by the premium plugins page when it is opened from "Shared with me" (pages/ProApps.tsx). */
export type SharedOwner = { ownerId: number; ownerName: string; access: "view" | "edit" };
export const SharedOwnerContext = createContext<SharedOwner | null>(null);
/** Fired when someone with View-only access tries to change something, so the page can say why nothing changed. */
export const READ_ONLY_EVENT = "arise-shared-read-only";
/** Something else (Arise Intelligence) saved an app's data: an open copy of that app reloads it. */
export const APP_DATA_CHANGED = "arise-app-data-changed";

/**
 * State for a premium plugin that saves itself to the account (and to this device, so it opens
 * instantly and works offline). `clean` makes whatever comes back safe to use.
 */
export function useAppData<T>(appName: string, clean: (raw: unknown) => T) {
  // The Notes apps and Kanban keep their own copy in each sub hub (shared/subHubScope.ts).
  const app = scopedAppId(appName, openSubHub());
  const { token, user } = useAuth();
  const shared = useContext(SharedOwnerContext);
  const ownerQ = shared ? `?owner=${shared.ownerId}` : "";
  const readOnly = shared?.access === "view";
  const cacheKey = appKey(app, user?.id, shared?.ownerId);
  const [data, setDataState] = useState<T>(() => {
    try { const raw = localStorage.getItem(cacheKey); return clean(raw ? JSON.parse(raw).data : null); } catch { return clean(null); }
  });
  const [state, setState] = useState<SaveState>("saved");
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(data);
  const timer = useRef<number | null>(null);
  const dirty = useRef(false);
  const sending = useRef(false);
  const refused = useRef(false);
  /** The copy last agreed with the server, so two people or devices editing at once both keep their changes. */
  const baseData = useRef<unknown>(undefined);

  useEffect(() => {
    // Account changes must not expose another person's previously cached content.
    let cached: T;
    try { const raw = localStorage.getItem(cacheKey); cached = clean(raw ? JSON.parse(raw).data : null); }
    catch { cached = clean(null); }
    latest.current = cached;
    setDataState(cached);
    setLoaded(false);
  }, [cacheKey]);

  useEffect(() => {
    let alive = true;
    if (!token) { setLoaded(true); return; }
    call<{ data: unknown; updatedAt: string | null }>(token, `/api/app-data/${app}${ownerQ}`).then((r) => {
      if (!alive) return;
      let localAt = "";
      try { localAt = JSON.parse(localStorage.getItem(cacheKey) || "{}").at || ""; } catch { /* none */ }
      const unsent = (() => { try { return !!JSON.parse(localStorage.getItem(cacheKey) || "{}").unsent; } catch { return false; } })();
      if (unsent && r.data !== null) {
        // Changes on this device that never went up: merged with the server's copy, then saved.
        let cachedBase: unknown; try { cachedBase = JSON.parse(localStorage.getItem(cacheKey) || "{}").base; } catch { cachedBase = undefined; }
        baseData.current = r.data;
        const m = clean(merge3(cachedBase, latest.current, r.data as T));
        latest.current = m; setDataState(m);
        dirty.current = true; void push();
      } else if (r.data !== null && !(unsent && localAt > (r.updatedAt || ""))) {
        const c = clean(r.data);
        baseData.current = r.data;
        latest.current = c; setDataState(c);
        try { localStorage.setItem(cacheKey, JSON.stringify({ data: r.data, at: r.updatedAt })); } catch { /* fine */ }
      } else if (unsent) { dirty.current = true; void push(); }
    }).catch(() => setState("offline")).finally(() => alive && setLoaded(true));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, token, cacheKey, ownerQ]);

  // Arise Intelligence changed this app's data (lib/aiAppActions.ts): load the saved copy now, so the screen shows
  // it at once. Edits on this screen that haven't gone up yet are merged with it, never lost.
  useEffect(() => {
    if (!token || shared) return;
    const reload = (ev: Event) => {
      if ((ev as CustomEvent).detail?.app !== app) return;
      call<{ data: unknown; updatedAt: string | null }>(token, `/api/app-data/${app}`).then((r) => {
        if (r.data === null) return;
        const next = dirty.current ? clean(merge3(baseData.current, latest.current, r.data as T)) : clean(r.data);
        baseData.current = r.data;
        latest.current = next; setDataState(next);
        try { localStorage.setItem(cacheKey, JSON.stringify({ data: r.data, at: r.updatedAt })); } catch { /* fine */ }
      }).catch(() => {});
    };
    window.addEventListener(APP_DATA_CHANGED, reload);
    return () => window.removeEventListener(APP_DATA_CHANGED, reload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, token, cacheKey, shared]);

  const push = useCallback(async () => {
    if (!dirty.current || !token || sending.current || readOnly) return;
    sending.current = true;
    dirty.current = false;
    let snapshot = latest.current;
    setState("saving");
    try {
      // Someone else (another device, or a family member it's shared with) saved since: merge first.
      try {
        const now = await call<{ data: unknown }>(token, `/api/app-data/${app}${ownerQ}`);
        if (now.data !== null && baseData.current !== undefined && JSON.stringify(now.data) !== JSON.stringify(baseData.current)) {
          const old = baseData.current as T;
          snapshot = clean(merge3(old, snapshot, now.data as T));
          // Edits made while this was checking keep the other side's changes too.
          const shown = latest.current === snapshot ? snapshot : clean(merge3(old, latest.current, now.data as T));
          latest.current = shown; setDataState(shown);
        }
      } catch { /* can't check: the save below decides */ }
      const r = await call<{ updatedAt: string }>(token, `/api/app-data/${app}${ownerQ}`, { method: "PUT", body: JSON.stringify({ data: snapshot }) });
      baseData.current = snapshot;
      // Only mark the specific sent snapshot as saved. Later edits stay pending.
      if (!dirty.current) {
        try { localStorage.setItem(cacheKey, JSON.stringify({ data: snapshot, at: r.updatedAt })); } catch { /* fine */ }
        setState("saved");
      }
    } catch (e: any) {
      dirty.current = true;
      // 403: a linked profile's Edit access was taken away. Retrying can't help.
      if (e.status === 403) refused.current = true;
      setState(e.status === 413 || e.status === 403 ? "error" : "offline");
    } finally {
      sending.current = false;
      if (dirty.current && !refused.current) {
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void push(), 3000);
      }
    }
  }, [app, token, cacheKey, ownerQ, readOnly]);

  const setData = useCallback((update: T | ((prev: T) => T)) => {
    // View-only access to someone else's app: nothing changes, and the page says why.
    if (readOnly) { try { window.dispatchEvent(new Event(READ_ONLY_EVENT)); } catch { /* fine */ } return; }
    const next = typeof update === "function" ? (update as (p: T) => T)(latest.current) : update;
    latest.current = next;
    setDataState(next);
    try { localStorage.setItem(cacheKey, JSON.stringify({ data: next, at: new Date().toISOString(), unsent: true, ...(baseData.current !== undefined ? { base: baseData.current } : {}) })); } catch { /* fine */ }
    dirty.current = true;
    setState("unsaved");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void push(), 800);
  }, [app, push, cacheKey, readOnly]);

  // Picks up what another device or a family member saved (when nothing here is waiting to go up).
  useEffect(() => {
    if (!token) return;
    const pull = () => {
      if (dirty.current || sending.current || document.visibilityState !== "visible") return;
      call<{ data: unknown; updatedAt: string | null }>(token, `/api/app-data/${app}${ownerQ}`).then((r) => {
        if (dirty.current || sending.current || r.data === null || JSON.stringify(r.data) === JSON.stringify(baseData.current)) return;
        const c = clean(r.data); baseData.current = r.data; latest.current = c; setDataState(c);
        try { localStorage.setItem(cacheKey, JSON.stringify({ data: r.data, at: r.updatedAt })); } catch { /* fine */ }
      }).catch(() => { /* offline */ });
    };
    const every = window.setInterval(pull, 30_000);
    document.addEventListener("visibilitychange", pull);
    return () => { window.clearInterval(every); document.removeEventListener("visibilitychange", pull); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, token, cacheKey, ownerQ]);

  useEffect(() => {
    const go = () => { if (dirty.current) void push(); };
    const vis = () => { if (document.visibilityState === "hidden") go(); };
    window.addEventListener("beforeunload", go);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("beforeunload", go); document.removeEventListener("visibilitychange", vis); go(); };
  }, [push]);

  return { data, setData, state, loaded };
}

/** Ask the premium plugins' AI (server/proAppsAI.ts) for one of its fixed tasks. */
export async function askAppAi<T = any>(token: string | null, task: string, input: Record<string, string | number>): Promise<T> {
  const r = await call<{ result: T }>(token, "/api/apps/ai", { method: "POST", body: JSON.stringify({ task, input }) });
  return r.result;
}

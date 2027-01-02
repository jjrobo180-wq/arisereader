// Arise's data on this phone and on the server (server/fit.ts). The app opens from the copy on the
// phone at once, then the server's copy; every change is saved a moment later, and kept on the phone
// if the server can't be reached (it goes up next time). Two phones never overwrite each other: before
// each save the server's copy is checked, and if another device changed it, both sets of changes are
// merged (shared/mergeJson.ts). Coming back to the app picks up what other devices saved.
import { useCallback, useEffect, useReducer, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { cleanFit, emptyFit, type FitData } from "@shared/fit";
import { merge3 } from "@shared/mergeJson";
import type { LibraryExercise } from "../../../../server/fit";

const KEY = "arise-fit-data";
const DIRTY = "arise-fit-dirty";
/** The copy last agreed with the server: what both devices started from, for merging. */
const BASE = "arise-fit-base";
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage full or off */ } };

export async function fitApi<T>(token: string | null, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/api/fit${path}`, {
    ...init,
    headers: { ...(init?.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.body ? { "Content-Type": "application/json" } : {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || "Arise can't reach the server right now.");
  return body as T;
}

export type Update = (fn: (d: FitData) => FitData) => void;

const FIT_SAVED = "arise-fit-saved";

// One copy of the data for the whole app (the owner, Jan 2, 2027, a screen recording: Delete in Water showed 0, then
// the 160 oz came back a second later). Water, Arise Intelligence, the daily check-ins, the food diary and Home's
// health card each used to keep a copy of their own, sharing one "changes waiting" flag in storage. A copy opened
// earlier still held the old total; its save found nothing new, cleared the shared flag and told the others to
// reload, so Water read the old total back from the server and the delete was never sent. Now every screen reads and
// changes the same copy, and there is one save at a time.
type Saving = "idle" | "saving" | "offline";
type Store = {
  token: string | null; data: FitData; loaded: boolean; saving: Saving;
  subs: Set<() => void>; timer: number | null; pushing: boolean; id: number; stop: (() => void) | null;
};
const stores = new Map<string, Store>();
const localCopy = (): FitData => { try { return cleanFit(JSON.parse(read(KEY) || "null")); } catch { return emptyFit(); } };
function storeFor(token: string | null): Store {
  const k = token || "";
  let st = stores.get(k);
  if (!st) { st = { token, data: localCopy(), loaded: false, saving: "idle", subs: new Set(), timer: null, pushing: false, id: Math.random(), stop: null }; stores.set(k, st); }
  return st;
}
const tell = (st: Store) => { for (const f of Array.from(st.subs)) f(); };
const put = (st: Store, data: FitData) => { st.data = data; tell(st); };
const status = (st: Store, saving: Saving) => { if (st.saving !== saving) { st.saving = saving; tell(st); } };
/** A save booked `ms` from now (one at a time; booking again moves it). */
const later = (st: Store, ms: number) => { if (st.timer) window.clearTimeout(st.timer); st.timer = window.setTimeout(() => { st.timer = null; void push(st); }, ms); };

async function push(st: Store): Promise<void> {
  if (st.pushing) { later(st, 800); return; }
  st.pushing = true; status(st, "saving");
  try {
    // What's on the server now: if another device saved since our last agreed copy, merge first.
    const server = cleanFit((await fitApi<{ data: FitData }>(st.token, "/data")).data);
    let base: FitData | undefined; try { const b = read(BASE); base = b ? cleanFit(JSON.parse(b)) : undefined; } catch { base = undefined; }
    const mine = st.data;
    let send = mine;
    if (!same(server, mine) && (!base || !same(server, base))) {
      send = cleanFit(merge3(base, mine, server));
      // What the merge added shows here; anything changed here while the server was asked stays, and goes next.
      if (st.data === mine) { write(KEY, JSON.stringify(send)); put(st, send); }
    }
    if (!same(send, server)) await fitApi(st.token, "/data", { method: "PUT", body: JSON.stringify({ data: send }) });
    write(BASE, JSON.stringify(send));
    // Anything changed while this save was out goes in the next one.
    if (same(st.data, send)) write(DIRTY, null); else later(st, 600);
    status(st, "idle");
    // Another copy (another sign-in on this phone) picks it up now, not in 30 seconds.
    window.dispatchEvent(new CustomEvent(FIT_SAVED, { detail: st.id }));
  } catch { status(st, "offline"); }
  finally { st.pushing = false; }
}

/** Picks up what other devices saved (when nothing here is waiting to go up). */
async function pull(st: Store): Promise<void> {
  if (read(DIRTY) === "1" || st.pushing || st.timer) return;
  try {
    const server = cleanFit((await fitApi<{ data: FitData }>(st.token, "/data")).data);
    if (read(DIRTY) === "1" || st.pushing || st.timer) return;
    if (!same(server, st.data)) { write(KEY, JSON.stringify(server)); put(st, server); }
    write(BASE, JSON.stringify(server));
  } catch { /* offline: try next time */ }
}

/** Loads the data once and keeps it in step while any screen shows it. */
function start(st: Store): void {
  if (st.stop) return;
  let live = true;
  fitApi<{ data: FitData }>(st.token, "/data").then((b) => {
    if (!live) return;
    // Changes made offline on this phone win; otherwise the server's copy.
    if (read(DIRTY) === "1") void push(st);
    else { const d = cleanFit(b.data); write(KEY, JSON.stringify(d)); write(BASE, JSON.stringify(d)); put(st, d); }
    st.loaded = true; tell(st);
  }).catch(() => { if (live) { st.loaded = true; st.saving = "offline"; tell(st); } });
  // Saved before the app goes to the background; picked up again when it comes back.
  const away = () => { if (read(DIRTY) === "1") void push(st); else if (document.visibilityState === "visible") void pull(st); };
  const online = () => { if (read(DIRTY) === "1") void push(st); else void pull(st); };
  const other = (e: Event) => { if ((e as CustomEvent).detail !== st.id) void pull(st); };
  document.addEventListener("visibilitychange", away);
  window.addEventListener("online", online);
  window.addEventListener(FIT_SAVED, other);
  const every = window.setInterval(() => { if (document.visibilityState === "visible") void pull(st); }, 30_000);
  st.stop = () => {
    live = false;
    document.removeEventListener("visibilitychange", away); window.removeEventListener("online", online); window.removeEventListener(FIT_SAVED, other); window.clearInterval(every);
    // Something still waiting goes up now rather than being left until next time.
    if (read(DIRTY) === "1") void push(st);
    st.stop = null;
  };
}

/** Changes the one copy (every screen showing it redraws) and saves it a moment later. */
function change(st: Store, fn: (d: FitData) => FitData): void {
  const n = fn(st.data);
  if (n === st.data) return;
  write(KEY, JSON.stringify(n)); write(DIRTY, "1");
  put(st, n);
  later(st, 1200);
}

export function useFitData(token: string | null) {
  const st = storeFor(token);
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    st.subs.add(redraw);
    start(st);
    return () => { st.subs.delete(redraw); if (!st.subs.size) st.stop?.(); };
  }, [st]);
  const update: Update = useCallback((fn) => change(st, fn), [st]);
  return { data: st.data, update, loaded: st.loaded, saving: st.saving };
}

let libraryCache: LibraryExercise[] | null = null;
export function useLibrary(token: string | null) {
  const [list, setList] = useState<LibraryExercise[] | null>(libraryCache);
  useEffect(() => {
    if (libraryCache) return;
    fitApi<{ exercises: LibraryExercise[] }>(token, "/exercises").then((b) => { libraryCache = b.exercises || []; setList(libraryCache); }).catch(() => setList([]));
  }, [token]);
  return list;
}
export type { LibraryExercise };

/** For tests (tests/fit-store-one-copy.test.ts): the store's own steps, run without React. */
export const fitStoreSteps = { storeFor, change, push, pull };

// Where the phone keeps Ari's knowledge pack (Dec 24, 2026): the phone's database storage (IndexedDB). It has room for
// many megabytes and doesn't share the small space the app's other saves use (localStorage, about 5 MB), so a big pack
// can never make those saves fail. Only Ari's knowledge is kept here; nothing the person made.
// Every step gives up quietly: with no database storage, client/src/lib/offlineAi.ts keeps a small pack the old way.
const DB = "arise-offline-ai", STORE = "pack", KEY = "current";
export type StoredPack = { pack: unknown; at: number };

let opening: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  return (opening ??= new Promise<IDBDatabase | null>((resolve) => {
    const give = (db: IDBDatabase | null) => { clearTimeout(slow); resolve(db); };
    const slow = setTimeout(() => resolve(null), 4000); // a database that never answers counts as none
    try {
      if (typeof indexedDB === "undefined" || !indexedDB) return give(null);
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore(STORE); } catch { /* already there */ } };
      r.onsuccess = () => give(r.result);
      r.onerror = () => give(null);
      r.onblocked = () => give(null);
    } catch { give(null); }
  }).then((db) => { if (!db) opening = null; return db; }));
}

/** This device can keep the pack in its database storage. */
export const packDbAvailable = async () => !!(await open());

/** `key`: "current" is the knowledge pack; "foods" is the big food list (Jan 1, 2027). */
export async function getStoredPack(key: string = KEY): Promise<StoredPack | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const r = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
      r.onsuccess = () => { const v = r.result as StoredPack | undefined; resolve(v && typeof v === "object" ? { pack: v.pack ?? null, at: Number(v.at) || 0 } : null); };
      r.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function putStoredPack(v: StoredPack, key: string = KEY): Promise<boolean> {
  const db = await open();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const t = db.transaction(STORE, "readwrite");
      t.objectStore(STORE).put(v, key);
      t.oncomplete = () => resolve(true);
      t.onerror = () => resolve(false);
      t.onabort = () => resolve(false);
    } catch { resolve(false); }
  });
}

/** For tests: forget the open database so the next call opens it again. */
export function resetPackStore() { opening = null; }

// Ari's knowledge pack in the phone's database storage (Dec 24, 2026): room for a big pack without crowding the
// small space the app's other saves share. Older builds still get a small pack from the server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cutQa, installPack, PACK_LIMITS, PACK_SMALL_CHARS } from "../shared/offlineAi/pack";
import { buildPack, registerOfflineAiRoutes, OFFLINE_PACK_KEY } from "../server/offlineAi";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// A small stand-in for the phone's database storage (IndexedDB): one store, get and put.
function fakeIndexedDb() {
  const data = new Map<string, unknown>();
  const later = (f: () => void) => setTimeout(f, 0);
  const db = {
    createObjectStore() {},
    transaction() {
      const t: any = { objectStore: () => ({
        get: (k: string) => { const r: any = {}; later(() => { r.result = data.get(k); r.onsuccess?.(); }); return r; },
        put: (v: unknown, k: string) => { data.set(k, structuredClone(v)); later(() => t.oncomplete?.()); },
      }) };
      return t;
    },
  };
  return { data, api: { open: () => { const r: any = { result: db }; later(() => { r.onupgradeneeded?.(); r.onsuccess?.(); }); return r; } } };
}

test("cutQa cuts at the end of a line, so no answer is left half-written", () => {
  assert.equal(cutQa("a => 1\nb => 2\nc => 3", 10), "a => 1");
  assert.equal(cutQa("a => 1", 100), "a => 1");
  assert.ok(PACK_LIMITS.qaChars >= 10_000_000 && PACK_SMALL_CHARS === 400_000);
});

test("installPack skips the same pack before doing any work on it", () => {
  const p = buildPack(JSON.stringify({ qa: "db test ; pack db test => yes." }));
  installPack(p);
  let touched = false;
  const same = { version: p.version, get qa() { touched = true; return p.qa; }, news: p.news } as any;
  assert.equal(installPack(same), false);
  assert.equal(touched, false, "the big Q&A text isn't even read again");
});

test("the server sends the whole pack to builds with database storage, and a small one to older builds", async () => {
  const big = Array.from({ length: 6000 }, (_, i) => `thing number ${i} ; what is item ${i} => Item ${i} is a test answer that is a little long on purpose.`).join("\n");
  const store = new Map<string, string>([[OFFLINE_PACK_KEY, JSON.stringify({ qa: big })]]);
  const routes: Record<string, any[]> = {};
  const server: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h), post() {}, delete() {}, put: (p: string, ...h: any[]) => (routes[`PUT ${p}`] = h) };
  registerOfflineAiRoutes(server, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => store.get(k), saveSetting: async (k, v) => { store.set(k, v); }, now: () => 1 });
  const get = async (query: Record<string, string>) => { let out: any; await routes["GET /api/offline-ai/pack"].at(-1)({ query }, { set() {}, json: (b: any) => (out = b) }); return out; };
  const small = (await get({})).pack, whole = (await get({ store: "db" })).pack;
  assert.ok(small.qa.length <= PACK_SMALL_CHARS, `older builds got ${small.qa.length}`);
  assert.ok(whole.qa.length > PACK_SMALL_CHARS, "database builds get it all");
  assert.match(whole.qa, /Item 5999 is a test answer/);
  assert.notEqual(small.version, whole.version);
  assert.deepEqual(await get({ store: "db", have: whole.version }), { same: true, version: whole.version });
  assert.ok((await get({ store: "db", have: small.version })).pack, "a phone moving up from the small pack gets the whole one");
  assert.equal((await get({ have: small.version })).same, true);
});

test("the phone's database storage keeps and gives back the pack", async () => {
  const fake = fakeIndexedDb();
  (globalThis as any).indexedDB = fake.api;
  const s = await import("../client/src/lib/packStore");
  s.resetPackStore();
  assert.equal(await s.packDbAvailable(), true);
  assert.equal(await s.getStoredPack(), null);
  assert.equal(await s.putStoredPack({ pack: { version: "v9", qa: "x => y", news: [] }, at: 5 }), true);
  assert.deepEqual(await s.getStoredPack(), { pack: { version: "v9", qa: "x => y", news: [] }, at: 5 });
  delete (globalThis as any).indexedDB;
  s.resetPackStore();
  assert.equal(await s.packDbAvailable(), false, "no database storage: says so");
  assert.equal(await s.putStoredPack({ pack: null, at: 1 }), false);
});

test("the app asks for the whole pack, keeps it in database storage, and moves it out of the shared space", async () => {
  const fake = fakeIndexedDb();
  (globalThis as any).indexedDB = fake.api;
  const ls = new Map<string, string>([["arise-offline-ai-pack", JSON.stringify({ pack: { version: "old", qa: "a => b", news: [] }, at: 1 })]]);
  (globalThis as any).localStorage = { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) };
  // Jan 1, 2027 (commit 2c64c5041, the owner): checking for new knowledge also brings the food list up to date, so
  // a second request (/api/offline-ai/foods) follows the pack's. Every request is kept and the pack's is checked.
  const urls: string[] = [];
  (globalThis as any).fetch = async (url: string) => { urls.push(url); return { ok: true, json: async () => ({ pack: { version: "big1", qa: "c => d", news: [] } }) }; };
  let m: typeof import("../client/src/lib/offlineAi");
  try { m = await import("../client/src/lib/offlineAi"); } catch { return; } // needs the app's packages (there in CI)
  (await import("../client/src/lib/packStore")).resetPackStore();
  assert.equal(await m.checkPackNow(), "new");
  const asked = urls.find((u) => u.includes("/api/offline-ai/pack")) ?? "";
  assert.match(asked, /store=db/);
  assert.ok(urls.some((u) => u.includes("/api/offline-ai/foods")), "the food list is checked too");
  assert.match(asked, /have=old/, "it read the old pack first, so the server knows what it has");
  assert.equal((fake.data.get("current") as any)?.pack?.version, "big1");
  assert.equal(ls.has("arise-offline-ai-pack"), false, "the shared space is freed");
  assert.equal((await m.loadSavedPack()).pack?.version, "big1");
});

test("the app code reads the pack from database storage before answering and counting", () => {
  const s = read("client/src/lib/offlineAi.ts");
  assert.match(s, /import \{ getStoredPack, packDbAvailable, putStoredPack \} from "@\/lib\/packStore";/);
  assert.match(s, /const saved = await loadSavedPack\(\);\n    void refreshPack\(\);\n    m\.installPack\(saved\.pack as any\);/);
  assert.match(s, /if \(await packDbAvailable\(\)\) q\.set\("store", "db"\)/);
  assert.match(read("client/src/components/offline-ai/OfflineAiApp.tsx"), /Promise\.all\(\[loadOfflineAi\(\), loadSavedPack\(\)\]\)/);
});

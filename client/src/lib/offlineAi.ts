// Arise Offline AI on this device (shared/offlineAi): loaded only when it's used, so the app's startup stays small.
// Facts the admin teaches come from the server once a day when there's internet, and are kept here for offline.
// So does the knowledge pack (more Q&A and news, shared/offlineAi/pack.ts): data only, so it needs no app build. It's
// kept in the phone's database storage (./packStore), not the small space the app's other saves share.
import { API_BASE } from "@/lib/queryClient";
import { hasNativePlugin, isNativeApp, nativeCall } from "@/lib/nativeApp";
import type { Action, AppInfo, Picture } from "@shared/lifeAssistant";
import { getStoredPack, packDbAvailable, putStoredPack } from "@/lib/packStore";

const FIRST_KEY = "arise-offline-ai-first";
const FACTS_KEY = "arise-offline-ai-facts";
const PACK_KEY = "arise-offline-ai-pack"; // where builds before Dec 24, 2026 kept the pack; moved out on first use
const PACK_SMALL = 400_000; // with no database storage, only a pack this small is kept in the shared space
const DAY = 24 * 60 * 60 * 1000;
// Ari checks for new knowledge every time it opens (at most once every 10 minutes, so a run of questions
// doesn't ask again and again). The check is tiny: the server answers "same" unless there's a newer pack.
const PACK_EVERY = 10 * 60 * 1000;

/** A chart or color palette that offline Ari's answer comes with (drawn by the chat). */
export type OfflineVisual = import("@shared/offlineAi/visual").Visual;
export type OfflineReply = { reply: string; actions: Action[]; confident: boolean; kind: string; visual?: OfflineVisual };
type Taught = { id: string; k: string; a: string; at: string };

/** "Answer on this device first": Ari tries the offline AI before the cloud (this device's choice). */
export const offlineFirst = () => { try { return localStorage.getItem(FIRST_KEY) === "1"; } catch { return false; } };
export const setOfflineFirst = (on: boolean) => { try { if (on) localStorage.setItem(FIRST_KEY, "1"); else localStorage.removeItem(FIRST_KEY); } catch { /* not kept */ } };
/** No connection right now (the browser's own sense of it). */
export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;
/** A failed request that means "no internet", not "the server said no". */
export const isNetworkError = (e: unknown) => isOffline() || (e instanceof TypeError) || /failed to fetch|load failed|network ?error|networkerror|internet connection/i.test(String((e as any)?.message ?? e));
/** Where the answer came from, for "Answered on your iPhone · private". */
export const deviceWhere = (): "iphone" | "computer" => (isNativeApp() ? "iphone" : "computer");

export function taughtFacts(): { facts: Taught[]; at: number } {
  try { const s = JSON.parse(localStorage.getItem(FACTS_KEY) || "null"); if (s && Array.isArray(s.facts)) return { facts: s.facts, at: Number(s.at) || 0 }; } catch { /* none yet */ }
  return { facts: [], at: 0 };
}
/** Brings the taught facts up to date (once a day, or now with `force`). Quietly does nothing offline. */
export async function refreshFacts(force = false): Promise<number> {
  const had = taughtFacts();
  if (!force && Date.now() - had.at < DAY) return had.facts.length;
  if (isOffline()) return had.facts.length;
  try {
    const r = await fetch(`${API_BASE}/api/offline-ai/facts`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return had.facts.length;
    const b = await r.json();
    const facts: Taught[] = Array.isArray(b?.facts) ? b.facts : [];
    try { localStorage.setItem(FACTS_KEY, JSON.stringify({ facts, at: Date.now() })); } catch { /* full */ }
    return facts.length;
  } catch { return had.facts.length; }
}

type SavedPack = { pack: { version: string; qa: string; news: { y: number; m: number; what: string }[] } | null; at: number };
const noPack = (): SavedPack => ({ pack: null, at: 0 });
function oldPlace(): SavedPack {
  try { const s = JSON.parse(localStorage.getItem(PACK_KEY) || "null"); if (s && typeof s === "object") return { pack: s.pack ?? null, at: Number(s.at) || 0 }; } catch { /* none */ }
  return noPack();
}
const leaveOldPlace = () => { try { localStorage.removeItem(PACK_KEY); } catch { /* nothing to free */ } };
let mem: SavedPack | null = null;
let loading: Promise<SavedPack> | null = null;
/** The pack as last loaded (call loadSavedPack first to read it from the phone's storage). */
export function savedPack(): SavedPack { return mem ?? oldPlace(); }
/** Reads the pack from the phone's database storage once, moving it out of the old shared space if it's still there. */
export function loadSavedPack(): Promise<SavedPack> {
  if (mem) return Promise.resolve(mem);
  return (loading ??= (async () => {
    try {
      const kept = await getStoredPack();
      if (kept) { mem = kept as SavedPack; leaveOldPlace(); }
      else {
        const old = oldPlace();
        mem = old;
        if (old.pack && await putStoredPack(old)) leaveOldPlace();
      }
    } catch { mem = oldPlace(); }
    loading = null;
    return mem ?? noPack();
  })());
}
async function keepPack(s: SavedPack) {
  mem = s;
  if (await putStoredPack(s)) { leaveOldPlace(); return; }
  // No database storage on this device: the old shared space, but only for a small pack.
  if ((s.pack?.qa.length ?? 0) <= PACK_SMALL) { try { localStorage.setItem(PACK_KEY, JSON.stringify(s)); } catch { /* full: keep the old one */ } }
}
export type PackCheck = "new" | "same" | "offline" | "failed";
/** Asks the server for a newer knowledge pack now; says what happened (for the "Check for new knowledge" button). */
export async function checkPackNow(): Promise<PackCheck> {
  if (isOffline()) return "offline";
  const had = await loadSavedPack();
  try {
    const q = new URLSearchParams();
    if (await packDbAvailable()) q.set("store", "db"); // room for the whole pack; without it the server sends a small one
    if (had.pack?.version) q.set("have", had.pack.version);
    const r = await fetch(`${API_BASE}/api/offline-ai/pack${q.toString() ? `?${q.toString()}` : ""}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) return "failed";
    const b = await r.json();
    const pack = b?.same ? had.pack : (b?.pack ?? null);
    await keepPack({ pack, at: Date.now() });
    const newFoods = await refreshFoods(true);
    return b?.same && !newFoods ? "same" : "new";
  } catch (e) { return isNetworkError(e) ? "offline" : "failed"; }
}
/** Brings the knowledge pack up to date when Ari opens (at most every 10 minutes, or now with `force`). */
export async function refreshPack(force = false): Promise<boolean> {
  if (!force && Date.now() - (await loadSavedPack()).at < PACK_EVERY) return false;
  return (await checkPackNow()) === "new";
}

// The big food list (shared/offlineAi/foodList.ts, about 13,000 USDA foods with their servings, Jan 1, 2027): sent
// once by the server and kept in the phone's database storage (never the small shared space: it's about 1 MB), then
// checked once a day. Offline Ari logs and answers from it with no internet.
type SavedFoods = { version: string; foods: string };
const FOODS_KEY = "foods";
let foodsMem: { v: SavedFoods | null; at: number } | null = null;
async function loadFoods(): Promise<{ v: SavedFoods | null; at: number }> {
  if (foodsMem) return foodsMem;
  try {
    const kept = await getStoredPack(FOODS_KEY);
    const v = kept?.pack as SavedFoods | null;
    foodsMem = { v: v && typeof v.foods === "string" && typeof v.version === "string" ? v : null, at: kept?.at ?? 0 };
  } catch { foodsMem = { v: null, at: 0 }; }
  return foodsMem;
}
/** Brings the food list up to date (once a day, or now with `force`). Quietly does nothing offline or with no
 *  database storage. True when a new list came. */
export async function refreshFoods(force = false): Promise<boolean> {
  if (isOffline()) return false;
  const had = await loadFoods();
  if (!force && had.v && Date.now() - had.at < DAY) return false;
  if (!(await packDbAvailable())) return false;
  try {
    const r = await fetch(`${API_BASE}/api/offline-ai/foods${had.v ? `?have=${encodeURIComponent(had.v.version)}` : ""}`, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) return false;
    const b = await r.json();
    const v: SavedFoods | null = b?.same ? had.v : (typeof b?.foods === "string" && typeof b?.version === "string" ? { version: b.version, foods: b.foods } : null);
    if (!v) return false;
    foodsMem = { v, at: Date.now() };
    await putStoredPack({ pack: v, at: foodsMem.at }, FOODS_KEY);
    return !b?.same;
  } catch { return false; }
}

let brain: Promise<typeof import("@shared/offlineAi")> | null = null;
export type OfflineDoc = import("@shared/offlineAi").FileDoc;
export const loadOfflineAi = () => (brain ??= import("@shared/offlineAi"));

/** The offline AI's answer to a message, with what Ari sees (the picture) and the app (plugins, themes, apps). */
// The last few offline turns, so "really?", "what about Spain?" and "tell me more" know what was just said.
// Kept in memory only (never saved), and forgotten after 30 minutes of quiet.
type Turn = { q: string; a: string; kind: string; at: number };
let turns: Turn[] = [];
export async function askOffline(text: string, pic: Picture, app: AppInfo | undefined, now = new Date(), name?: string): Promise<OfflineReply | null> {
  try {
    const m = await loadOfflineAi();
    void refreshFacts();
    const saved = await loadSavedPack();
    void refreshPack();
    m.installPack(saved.pack as any);
    const foods = await loadFoods();
    if (foods.v) m.installFoodList(foods.v.foods);
    void refreshFoods();
    turns = turns.filter((t) => now.getTime() - t.at < 30 * 60_000).slice(-12);
    const r = m.offlineAnswer(text, { pic, app, now, facts: taughtFacts().facts, history: turns, name });
    turns.push({ q: text, a: r.reply, kind: r.actions.length ? "action" : r.kind, at: now.getTime() });
    return r;
  } catch { return null; }
}

/** Reads uploads on the device (Word, Excel, PowerPoint, CSV, web pages, text, most PDFs): nothing leaves it.
 *  `data` is the file's base64, as the chat keeps it. Gives what was read, and a line for each file it couldn't read. */
export async function readUploadsOffline(files: { name: string; type: string; data: string }[]): Promise<{ docs: OfflineDoc[]; problems: string[] }> {
  const m = await loadOfflineAi();
  const docs: OfflineDoc[] = [], problems: string[] = [];
  for (const f of files) {
    try {
      const bin = atob(f.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      // Words in pictures and scanned PDFs: Apple's text recognition in the iPhone app (native/arise-local-ai), on the phone.
      const native = hasNativePlugin(/AriseLocalAI/);
      const r = await m.readFileBytes(f.name, f.type, bytes, native ? {
        ocrImage: async () => String((await nativeCall(/AriseLocalAI/, "AriseLocalAI", "readText", { image: f.data }))?.text ?? ""),
        ocrPdf: async () => { const x = await nativeCall(/AriseLocalAI/, "AriseLocalAI", "readPdfText", { pdf: f.data, maxPages: 20 }); return { text: String(x?.text ?? ""), pages: Number(x?.pages) || 0 }; },
      } : {});
      if ("error" in r) problems.push(r.error); else docs.push(r);
    } catch { problems.push(`I couldn't read ${f.name} offline.`); }
  }
  return { docs, problems };
}
/** What the uploads are and what matters in them, or the answer to a question about them (null: not about them). */
export async function describeUploads(docs: OfflineDoc[]): Promise<string> { return (await loadOfflineAi()).describeDocs(docs); }
export async function askAboutUploads(docs: OfflineDoc[], q: string, now = new Date(), loose = false): Promise<OfflineReply | null> {
  if (!docs.length) return null;
  try { return (await loadOfflineAi()).docAnswer(docs, q, now, loose); } catch { return null; }
}

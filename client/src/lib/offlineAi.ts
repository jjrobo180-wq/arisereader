// Arise Offline AI on this device (shared/offlineAi): loaded only when it's used, so the app's startup stays small.
// Facts the admin teaches come from the server once a day when there's internet, and are kept here for offline.
// So does the knowledge pack (more Q&A and news, shared/offlineAi/pack.ts): data only, so it needs no app build.
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp } from "@/lib/nativeApp";
import type { Action, AppInfo, Picture } from "@shared/lifeAssistant";

const FIRST_KEY = "arise-offline-ai-first";
const FACTS_KEY = "arise-offline-ai-facts";
const PACK_KEY = "arise-offline-ai-pack";
const DAY = 24 * 60 * 60 * 1000;
// Ari checks for new knowledge every time it opens (at most once every 10 minutes, so a run of questions
// doesn't ask again and again). The check is tiny: the server answers "same" unless there's a newer pack.
const PACK_EVERY = 10 * 60 * 1000;

export type OfflineReply = { reply: string; actions: Action[]; confident: boolean; kind: string };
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
export function savedPack(): SavedPack {
  try { const s = JSON.parse(localStorage.getItem(PACK_KEY) || "null"); if (s && typeof s === "object") return { pack: s.pack ?? null, at: Number(s.at) || 0 }; } catch { /* none yet */ }
  return { pack: null, at: 0 };
}
export type PackCheck = "new" | "same" | "offline" | "failed";
/** Asks the server for a newer knowledge pack now; says what happened (for the "Check for new knowledge" button). */
export async function checkPackNow(): Promise<PackCheck> {
  if (isOffline()) return "offline";
  const had = savedPack();
  try {
    const have = had.pack?.version ? `?have=${encodeURIComponent(had.pack.version)}` : "";
    const r = await fetch(`${API_BASE}/api/offline-ai/pack${have}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return "failed";
    const b = await r.json();
    const pack = b?.same ? had.pack : (b?.pack ?? null);
    try { localStorage.setItem(PACK_KEY, JSON.stringify({ pack, at: Date.now() })); } catch { /* full: keep the old one */ }
    return b?.same ? "same" : "new";
  } catch (e) { return isNetworkError(e) ? "offline" : "failed"; }
}
/** Brings the knowledge pack up to date when Ari opens (at most every 10 minutes, or now with `force`). */
export async function refreshPack(force = false): Promise<boolean> {
  if (!force && Date.now() - savedPack().at < PACK_EVERY) return false;
  return (await checkPackNow()) === "new";
}

let brain: Promise<typeof import("@shared/offlineAi")> | null = null;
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
    void refreshPack();
    m.installPack(savedPack().pack as any);
    turns = turns.filter((t) => now.getTime() - t.at < 30 * 60_000).slice(-12);
    const r = m.offlineAnswer(text, { pic, app, now, facts: taughtFacts().facts, history: turns, name });
    turns.push({ q: text, a: r.reply, kind: r.actions.length ? "action" : r.kind, at: now.getTime() });
    return r;
  } catch { return null; }
}

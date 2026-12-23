// Arise Offline AI on this device (shared/offlineAi): loaded only when it's used, so the app's startup stays small.
// Facts the admin teaches come from the server once a day when there's internet, and are kept here for offline.
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp } from "@/lib/nativeApp";
import type { Action, AppInfo, Picture } from "@shared/lifeAssistant";

const FIRST_KEY = "arise-offline-ai-first";
const FACTS_KEY = "arise-offline-ai-facts";
const DAY = 24 * 60 * 60 * 1000;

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

let brain: Promise<typeof import("@shared/offlineAi")> | null = null;
export const loadOfflineAi = () => (brain ??= import("@shared/offlineAi"));

/** The offline AI's answer to a message, with what Ari sees (the picture) and the app (plugins, themes, apps). */
export async function askOffline(text: string, pic: Picture, app: AppInfo | undefined, now = new Date()): Promise<OfflineReply | null> {
  try {
    const m = await loadOfflineAi();
    void refreshFacts();
    return m.offlineAnswer(text, { pic, app, now, facts: taughtFacts().facts });
  } catch { return null; }
}

// To Do's setup and walkthrough show once per account, on any device (server: /api/arise-todo/seen).
// This device also remembers it (the components' own localStorage keys), so it never waits on the
// network once it knows.
import { API_BASE, apiAuthToken } from "@/lib/queryClient";

export type Seen = { setup: boolean; walkthrough: boolean; tips: string[]; tipsOff: boolean };
const auth = (): Record<string, string> => { const t = apiAuthToken(); return t ? { Authorization: `Bearer ${t}` } : {}; };

/** What this account has already been through, or null if it couldn't be checked (then nothing is hidden). */
export async function fetchSeen(): Promise<Seen | null> {
  try {
    const r = await fetch(`${API_BASE}/api/arise-todo/seen`, { cache: "no-store", headers: auth(), signal: AbortSignal.timeout(6000) });
    if (!r.ok) return null;
    const d = await r.json();
    return { setup: !!d?.setup, walkthrough: !!d?.walkthrough, tips: Array.isArray(d?.tips) ? d.tips.filter((x: unknown) => typeof x === "string") : [], tipsOff: d?.tipsOff === true };
  } catch { return null; }
}

/** Remembers on the account that this part has been seen. */
export function markSeen(part: "setup" | "walkthrough"): void {
  void fetch(`${API_BASE}/api/arise-todo/seen`, { method: "POST", headers: { "Content-Type": "application/json", ...auth() }, body: JSON.stringify({ [part]: true }), keepalive: true }).catch(() => {});
}

/** Remembers on the account which quick tips were shown (so each shows once on any device), or that tips are off. */
export function saveTips(change: { tips?: string[]; tipsOff?: boolean; tipsReset?: boolean }): void {
  void fetch(`${API_BASE}/api/arise-todo/seen`, { method: "POST", headers: { "Content-Type": "application/json", ...auth() }, body: JSON.stringify(change), keepalive: true }).catch(() => {});
}

let tipsOnce: Promise<Seen | null> | null = null;
let tipsAt = 0;
/** The account's quick tips: asked for once per app start, or again (`fresh`) when it's been over 20 seconds. */
export function accountTips(fresh = false): Promise<Seen | null> {
  if (!tipsOnce || (fresh && Date.now() - tipsAt > 20_000)) { tipsAt = Date.now(); tipsOnce = fetchSeen(); }
  return tipsOnce;
}
/** After ⋯ → How to use starts tips over, ask again next time. */
export function forgetAccountTips(): void { tipsOnce = null; }

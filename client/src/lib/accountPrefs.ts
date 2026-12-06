// Settings kept with the account instead of on one device (server/accountPrefs.ts, the owner, Dec 5, 2026): the Tasks
// design, views and lists, Ari's chats, plugin views and choices, folded sections, the Plugin Store's
// layout, and tips or cards put away. Each is still kept on the device (so every screen reads it as before, at once and
// offline); when one changes it is sent to the account, and the account's newer ones are brought in when the app
// opens or comes back to the front. Screens that are open take a brought-in choice straight away (PREFS_CHANGED).
import { API_BASE } from "@/lib/queryClient";

export const PREFS_CHANGED = "arise:prefs-changed";
/** Which device settings follow the account (the same list as server/accountPrefs.ts). */
export const SYNCED_PREF = /^(arise-choice:|arise-ai-chats-|arise-hub-parent-update-parts$|hub-retake-email-tone$|arise-hub-cal-view|arise-hub-day-look|arise-hub-minutes-look$|arise-hub-notes-view$|hub-schedule-look$|arise-money-month|arise-meal-eaters|arise-kitchen-layout|arise-feed-snoozed|arise-hub-collapsed|arise-lifehub-collapsed|hub-fold-|arise-store-layout|arise-store-quiet-nav|arise-get-todo-app-hidden$|arise-choice:arise-mail-hub-menu$|arise-guide-v1:|arise-walkthrough-v1:)/;
const AT = "arise-prefs-at"; // when each setting last changed on this device
const MAX_VALUE = 400_000;

type Pref = { v: string | null; at: number };
let token: string | null = null;
let userId = 0;
const OWNER = "arise-prefs-owner"; // whose settings these are on this device
let applying = false;
let pending: Record<string, Pref> = {};
let timer = 0;
let installed = false;

const readAt = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(AT) || "{}") || {}; } catch { return {}; } };
const writeAt = (m: Record<string, number>) => { try { origSet?.call(localStorage, AT, JSON.stringify(m)); } catch { /* not kept */ } };
let origSet: ((k: string, v: string) => void) | null = null;
let origRemove: ((k: string) => void) | null = null;

function changed(key: string, v: string | null) {
  if (applying || !SYNCED_PREF.test(key) || (v !== null && v.length > MAX_VALUE)) return;
  const at = Date.now();
  const m = readAt(); m[key] = at; writeAt(m);
  pending[key] = { v, at };
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void push(), 1200);
}

async function push(): Promise<void> {
  if (!token || !Object.keys(pending).length) return;
  const sending = pending; pending = {};
  try {
    const r = await fetch(`${API_BASE}/api/account/prefs`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ prefs: sending }) });
    if (!r.ok) throw new Error(String(r.status));
    take((await r.json().catch(() => null))?.prefs);
  } catch { pending = { ...sending, ...pending }; } // sent again with the next change, or when the app comes back
}

/** The account's settings: each one newer than this device's is put on the device. */
function take(prefs: Record<string, Pref> | undefined) {
  if (!prefs || typeof prefs !== "object") return;
  const at = readAt(), keys: string[] = [];
  applying = true;
  try {
    for (const [k, p] of Object.entries(prefs)) {
      if (!SYNCED_PREF.test(k) || !p || typeof p.at !== "number" || p.at <= (at[k] ?? 0)) continue;
      try { if (p.v === null) localStorage.removeItem(k); else localStorage.setItem(k, p.v); } catch { continue; }
      at[k] = p.at; keys.push(k);
    }
  } finally { applying = false; }
  if (keys.length) { writeAt(at); window.dispatchEvent(new CustomEvent(PREFS_CHANGED, { detail: { keys } })); }
}

/** This device's settings the account hasn't had yet (from before they followed the account) go along once. */
function firstSend(prefs: Record<string, Pref>) {
  const at = readAt();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !SYNCED_PREF.test(k) || prefs[k] || at[k]) continue;
    const v = localStorage.getItem(k);
    if (v !== null && v.length <= MAX_VALUE) pending[k] = { v, at: 1 }; // older than anything chosen since
  }
}

async function pull(): Promise<void> {
  if (!token) return;
  try {
    const r = await fetch(`${API_BASE}/api/account/prefs`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!r.ok) return;
    const prefs = (await r.json().catch(() => null))?.prefs ?? {};
    // Someone else signed in on this device before: their settings (and Ari chats) aren't sent to this account, and
    // go from the device, so this account starts from its own.
    let owner = "";
    try { owner = localStorage.getItem(OWNER) || ""; } catch { /* treated as new */ }
    if (owner && owner !== String(userId)) {
      applying = true;
      try { const mine = Object.keys(localStorage).filter((k) => SYNCED_PREF.test(k)); for (const k of mine) localStorage.removeItem(k); writeAt({}); } finally { applying = false; }
    }
    try { origSet?.call(localStorage, OWNER, String(userId)); } catch { /* not kept */ }
    take(prefs);
    if (!owner || owner === String(userId)) firstSend(prefs);
    void push();
  } catch { /* the device's own settings stand */ }
}

/** Starts following the account's settings (App.tsx, whenever the signed-in token changes). */
export function startAccountPrefs(next: string | null, user: number | undefined): void {
  token = next; userId = Number(user) || 0;
  if (!userId) token = null;
  if (!installed && typeof window !== "undefined" && typeof Storage !== "undefined") {
    installed = true;
    origSet = Storage.prototype.setItem; origRemove = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (this: Storage, k: string, v: string) { origSet!.call(this, k, v); if (this === window.localStorage) changed(String(k), String(v)); };
    Storage.prototype.removeItem = function (this: Storage, k: string) { origRemove!.call(this, k); if (this === window.localStorage) changed(String(k), null); };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void pull(); else void push(); });
  }
  if (token) void pull();
}

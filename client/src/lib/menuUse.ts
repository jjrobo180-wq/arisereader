// How often and when each plugin was opened from a hub's menu, for the menu's "Most recent" and "Most used" orders
// (shared/hubLayout.ts MenuSort, the owner, Dec 4, 2026). Kept per hub (WorkHub, LifeHub, FamilyHub, each hub of your
// own), by the plugin's name. Kept with the ACCOUNT (server/menuUse.ts, Dec 5, 2026): what you open on the computer and
// in the app counts together. This device keeps a copy so the menu is in order at once, and offline.
import { useEffect, useState } from "react";
import { noteUse, type MenuUse } from "@shared/hubLayout";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";

const KEY = (hub: string) => `arise-menu-use:${hub}`;
const SENT = (hub: string) => `arise-menu-use-sent:${hub}`;
const CHANGED = "arise:menu-use";
/** The signed-in token, handed over by useMenuUse (noteMenuOpen is called from clicks, outside React). */
let token: string | null = null;

export function readMenuUse(hub: string): MenuUse {
  try { const v = JSON.parse(localStorage.getItem(KEY(hub)) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
function keep(hub: string, use: MenuUse) {
  try { localStorage.setItem(KEY(hub), JSON.stringify(use)); } catch { /* not kept */ }
  window.dispatchEvent(new Event(CHANGED));
}
/** The account's counts, as the server sent them: they replace this device's copy. The first time, this device's own
 *  counts (from before they were kept with the account) go along so they aren't lost. */
async function sync(hub: string, name?: string): Promise<void> {
  if (!token) return;
  let first = false;
  try { first = localStorage.getItem(SENT(hub)) !== "1"; } catch { /* send along */ }
  const res = await fetch(`${API_BASE}/api/menu-use/${encodeURIComponent(hub)}`, name || first
    ? { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...(name ? { name } : {}), ...(first ? { local: readMenuUse(hub) } : {}) }) }
    : { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) return;
  const body = await res.json().catch(() => null);
  if (!body?.use || typeof body.use !== "object") return;
  if (first) try { localStorage.setItem(SENT(hub), "1"); } catch { /* sends again next time */ }
  keep(hub, body.use as MenuUse);
}

/** One more opening of a plugin (by its name) from this hub, on this device at once and on the account. */
/** Counted just after the click, not during it: counting re-sorts the menu (Most used), and doing that while the
 *  click was still on its way stopped it from opening the plugin (the owner, Dec 6, 2026: "Not switching plugins"). */
export function noteMenuOpen(hub: string, name: string) {
  if (!name) return;
  window.setTimeout(() => {
    keep(hub, noteUse(readMenuUse(hub), name, Date.now()));
    void sync(hub, name).catch(() => { /* this device's count stands until the next sync */ });
  }, 0);
}

/** This hub's use, kept up to date, the account's counts brought in when the hub opens and when you come back to it.
 *  Only read when the menu is ordered by use (`on`). */
export function useMenuUse(hub: string, on: boolean): MenuUse {
  const auth = useAuth();
  token = auth.token ?? token;
  const [use, setUse] = useState<MenuUse>(() => (on ? readMenuUse(hub) : {}));
  useEffect(() => {
    if (!on) { setUse({}); return; }
    const f = () => setUse(readMenuUse(hub));
    // A computer's side menu keeps its order while the pointer is on it, so the row just clicked doesn't jump
    // to the top under the pointer (Dec 13, 2026); the new order shows once the pointer leaves the menu.
    const later = () => { const side = document.querySelector("[data-quiet-menu]:hover"); if (side) side.addEventListener("pointerleave", f, { once: true }); else f(); };
    f();
    void sync(hub).catch(() => {});
    const back = () => { if (document.visibilityState === "visible") void sync(hub).catch(() => {}); };
    window.addEventListener(CHANGED, later);
    document.addEventListener("visibilitychange", back);
    return () => { window.removeEventListener(CHANGED, later); document.removeEventListener("visibilitychange", back); };
  }, [hub, on, auth.token]);
  return use;
}

/** A side menu's scroll: up and down only. Anything that nudges it sideways (a trackpad swipe, a focused row) is put
 *  straight back, so its words never slide off its left edge (the owner, Dec 12, 2026; quiet-menu.css stops the rest). */
export function keepMenuStill(event: { currentTarget: HTMLElement }) {
  if (event.currentTarget.scrollLeft !== 0) event.currentTarget.scrollLeft = 0;
}

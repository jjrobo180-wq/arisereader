// How often and when each plugin was opened from a hub's menu, kept on this device (localStorage), for the menu's
// "Most recent" and "Most used" orders (shared/hubLayout.ts MenuSort, the owner, Dec 4, 2026). Kept per hub (WorkHub,
// LifeHub, FamilyHub, each hub of your own), by the plugin's name, never sent anywhere.
import { useEffect, useState } from "react";
import { noteUse, type MenuUse } from "@shared/hubLayout";

const KEY = (hub: string) => `arise-menu-use:${hub}`;
const CHANGED = "arise:menu-use";

export function readMenuUse(hub: string): MenuUse {
  try { const v = JSON.parse(localStorage.getItem(KEY(hub)) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
/** One more opening of a plugin (by its name) from this hub. */
export function noteMenuOpen(hub: string, name: string) {
  if (!name) return;
  try { localStorage.setItem(KEY(hub), JSON.stringify(noteUse(readMenuUse(hub), name, Date.now()))); } catch { /* not kept */ }
  window.dispatchEvent(new Event(CHANGED));
}
/** This hub's use, kept up to date. Only read when the menu is ordered by use (`on`). */
export function useMenuUse(hub: string, on: boolean): MenuUse {
  const [use, setUse] = useState<MenuUse>(() => (on ? readMenuUse(hub) : {}));
  useEffect(() => {
    if (!on) { setUse({}); return; }
    const f = () => setUse(readMenuUse(hub));
    f();
    window.addEventListener(CHANGED, f);
    return () => window.removeEventListener(CHANGED, f);
  }, [hub, on]);
  return use;
}

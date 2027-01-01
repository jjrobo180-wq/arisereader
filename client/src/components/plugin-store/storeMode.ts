// The Plugin Store's two modes (the owner, Dec 31, 2026): Dark, the black look, and Day, white with black type. The
// colors are the --st-* variables in pluginStore.css, switched by data-store-mode on the store.
//
// Day or Dark picked in the store's menu holds only until the hub's own light/dark changes: switching the hub to Night
// (or Day) is the newer choice, so the store follows it again (the owner, Jan 1, 2027: "I tried switching to dark mode
// on some themes and it never switched"; a Day picked in the store once kept the store white in night mode for good).
export type StoreMode = "day" | "dark";
export const STORE_MODE_KEY = "arise.storeMode";
/** With nothing picked in the store's menu, it follows the hub: Dark in night mode, Day otherwise. */
export const storeModeFor = (picked: StoreMode | null | undefined, night: boolean): StoreMode => picked === "day" || picked === "dark" ? picked : night ? "dark" : "day";
/** Saved as the mode and the hub's light/dark when it was picked ("day:1" = Day picked while the hub was in night). */
export const storeModeValue = (m: StoreMode, night: boolean) => `${m}:${night ? 1 : 0}`;
/** What was picked on this device, if it still holds: a pick made before the hub last switched light/dark, or saved
 *  the old way with no hub mode beside it, no longer counts. */
export function parseStoreMode(v: string | null, night: boolean): StoreMode | null {
  const m = /^(day|dark):([01])$/.exec(v ?? "");
  if (!m) return null;
  return (m[2] === "1") === night ? (m[1] as StoreMode) : null;
}
export const readStoreMode = (night = false): StoreMode | null => { try { return parseStoreMode(localStorage.getItem(STORE_MODE_KEY), night); } catch { return null; } };

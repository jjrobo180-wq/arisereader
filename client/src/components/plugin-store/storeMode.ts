// The Plugin Store's two modes (the owner, Dec 31, 2026): Dark, the black look, and Day, white with black type. The
// colors are the --st-* variables in pluginStore.css, switched by data-store-mode on the store.
export type StoreMode = "day" | "dark";
export const STORE_MODE_KEY = "arise.storeMode";
/** With nothing picked in the store's menu, it follows the hub: Dark in night mode, Day otherwise. */
export const storeModeFor = (picked: StoreMode | null | undefined, night: boolean): StoreMode => picked === "day" || picked === "dark" ? picked : night ? "dark" : "day";
/** What was picked on this device, if anything. */
export const readStoreMode = (): StoreMode | null => { try { const v = localStorage.getItem(STORE_MODE_KEY); return v === "day" || v === "dark" ? v : null; } catch { return null; } };

// Opening a Plugin Maker plugin from its reminder (#/lifehub?go=pro&app=plugin-maker&maker=<id>), or the admin's
// "Plugins to check" from the note that something was sent (maker=check). The hub keeps it here and opens Plugin
// Maker, and Plugin Maker opens it (components/plugin-maker/MakerApp.tsx). Like lib/mailOpen.ts.
const KEY = "arise-maker-open";
const EVENT = "arise-maker-open";
export const cleanMakerTarget = (v: unknown) => (typeof v === "string" && (/^m-[a-z0-9]{6,16}$/.test(v) || v === "check") ? v : "");
let pending = "";
export function openMakerLater(id: string) {
  const clean = cleanMakerTarget(id);
  if (!clean) return;
  pending = clean;
  try { sessionStorage.setItem(KEY, `${clean}|${Date.now()}`); } catch { /* the event still carries it */ }
  try { window.dispatchEvent(new CustomEvent(EVENT)); } catch { /* read on open */ }
}
/** The plugin waiting to be opened (taken, so it opens once; one from over 5 minutes ago is dropped). */
export function takeMakerToOpen(now = Date.now()): string {
  let id = pending;
  try { const [saved, at] = (sessionStorage.getItem(KEY) || "").split("|"); if (!id && saved && now - Number(at) < 5 * 60_000) id = saved; sessionStorage.removeItem(KEY); } catch { /* fine */ }
  pending = "";
  return cleanMakerTarget(id);
}
export function onMakerToOpen(run: () => void): () => void { window.addEventListener(EVENT, run); return () => window.removeEventListener(EVENT, run); }

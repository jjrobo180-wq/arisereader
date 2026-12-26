// "Quick note" (Spotlight's Home, Dec 25, 2026): opens Notes on a new, empty note. The hub goes to Notes and this
// leaves word for the Notes screen, which may not be showing yet, to start one as soon as it is.
const KEY = "arise-quick-note";
export const QUICK_NOTE_EVENT = "arise:quick-note";

export function startQuickNote(): void {
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* the event still reaches an open Notes */ }
  window.dispatchEvent(new Event(QUICK_NOTE_EVENT));
}
/** True once for each startQuickNote (asked within the last half minute). */
export function takeQuickNote(): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY) || 0);
    sessionStorage.removeItem(KEY);
    return at > 0 && Date.now() - at < 30_000;
  } catch { return false; }
}

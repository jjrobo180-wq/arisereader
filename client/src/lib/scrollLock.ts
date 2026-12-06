// One page-scroll lock shared by every pop-up, sheet and full-screen view.
// Each one used to save the page's overflow, set it to hidden, and put the saved value back when it closed.
// When two overlapped (the apps grid open over the phone-style Home, then an app picked), the one closing last
// put back the "hidden" it had saved from the other, and the page could not scroll again until a reload.
// Now each holder takes a lock and gets a release; the page is put back exactly as it was only when the last
// holder lets go, whatever the order.

type Hold = { fixed: boolean };
const holds = new Set<Hold>();
let saved: null | { ho: string; hb: string; bo: string; bb: string; bp: string; bt: string; bw: string; pr: string; y: number } = null;
let fixedOn = false;

function apply() {
  if (typeof document === "undefined") return;
  const html = document.documentElement, body = document.body;
  if (!holds.size) {
    if (!saved) return;
    const s = saved; saved = null;
    html.style.overflow = s.ho; html.style.overscrollBehavior = s.hb;
    body.style.overflow = s.bo; body.style.overscrollBehavior = s.bb; body.style.position = s.bp; body.style.top = s.bt; body.style.width = s.bw; body.style.paddingRight = s.pr;
    if (fixedOn) window.scrollTo(0, s.y);
    fixedOn = false;
    return;
  }
  if (!saved) {
    const gap = window.innerWidth - html.clientWidth;
    saved = { ho: html.style.overflow, hb: html.style.overscrollBehavior, bo: body.style.overflow, bb: body.style.overscrollBehavior, bp: body.style.position, bt: body.style.top, bw: body.style.width, pr: body.style.paddingRight, y: window.scrollY };
    body.style.overflow = "hidden";
    if (gap > 0) body.style.paddingRight = `${gap}px`;
  }
  // A full-screen view also pins the page where it is (iPhone ignores overflow alone).
  const wantFixed = [...holds].some((h) => h.fixed);
  if (wantFixed && !fixedOn) {
    html.style.overflow = "hidden"; html.style.overscrollBehavior = "none"; body.style.overscrollBehavior = "none";
    body.style.position = "fixed"; body.style.top = `-${saved.y}px`; body.style.width = "100%";
    fixedOn = true;
  } else if (!wantFixed && fixedOn) {
    html.style.overflow = saved.ho; html.style.overscrollBehavior = saved.hb; body.style.overscrollBehavior = saved.bb;
    body.style.position = saved.bp; body.style.top = saved.bt; body.style.width = saved.bw;
    window.scrollTo(0, saved.y);
    fixedOn = false;
  }
}

/** Stops the page behind from scrolling. Call the returned function to let go (safe to call twice). */
export function lockPageScroll(opts: { fixed?: boolean } = {}): () => void {
  const hold: Hold = { fixed: !!opts.fixed };
  holds.add(hold);
  apply();
  watchHolds();
  return () => { if (holds.delete(hold)) { apply(); watchHolds(); } };
}

/** Whether something that would hold the lock is on screen: a pop-up, sheet, menu or full-screen view is drawn fixed
 *  over most of the screen. Exported for tests. */
export function overlayShown(): boolean {
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return true;
  const w = window.innerWidth, h = window.innerHeight;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
    const cs = getComputedStyle(el);
    if (cs.position !== "fixed" || cs.display === "none" || cs.visibility === "hidden" || cs.pointerEvents === "none" || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width >= w * 0.5 && r.height >= h * 0.5) return true;
  }
  return false;
}

// A safety net (the owner, Dec 6, 2026: "I can't scroll my app at all"): a lock is only ever held while a pop-up, sheet
// or menu is on screen. If the page is still locked with none showing (one that went away without letting go), it is
// let go, so the app can always scroll again: checked a moment after each lock, every few seconds while locked, and when
// the app comes back to the front.
function sweep() {
  if (!holds.size || overlayShown()) return;
  holds.clear();
  apply();
}
let sweeper = 0;
function watchHolds() {
  if (typeof window === "undefined" || typeof window.setInterval !== "function") return;
  window.clearInterval(sweeper);
  if (!holds.size) return;
  sweeper = window.setInterval(() => { if (!holds.size) window.clearInterval(sweeper); else sweep(); }, 3000);
}
if (typeof document !== "undefined" && typeof document.addEventListener === "function") document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") window.setTimeout(sweep, 600); });

/** How many holders there are now (for tests). */
export const pageScrollHolds = () => holds.size;

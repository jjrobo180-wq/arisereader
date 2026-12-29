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
  // Quick first: a pop-up says what it is, so most checks end here without reading every element's style (reading them
  // all every few seconds, on a big page, stalled the iPhone's scrolling).
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"],[aria-modal="true"],dialog[open]'))) {
    const r = el.getBoundingClientRect();
    if (r.width >= w * 0.5 && r.height >= h * 0.5 && getComputedStyle(el).visibility !== "hidden") return true;
  }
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
/** In the phone's idle time, so a check never lands in the middle of a scroll. */
const idle = (f: () => void) => { const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback; if (ric) ric(f, { timeout: 2000 }); else window.setTimeout(f, 0); };

/** The page looks locked (overflow hidden or pinned) though nothing holds the lock: something set it by hand and went
 *  away. If no pop-up, sheet or full-screen view is showing, it is put back so the page scrolls again, where it was. */
export function unstick(): boolean {
  if (typeof document === "undefined" || holds.size) return false;
  const html = document.documentElement, body = document.body;
  if (!body) return false;
  const locked = html.style.overflow === "hidden" || body.style.overflow === "hidden" || body.style.position === "fixed";
  if (!locked || overlayShown()) return false;
  const pinnedAt = body.style.position === "fixed" ? -parseFloat(body.style.top || "0") || 0 : null;
  html.style.overflow = ""; html.style.overscrollBehavior = "";
  body.style.overflow = ""; body.style.overscrollBehavior = ""; body.style.paddingRight = "";
  if (pinnedAt !== null) { body.style.position = ""; body.style.top = ""; body.style.width = ""; window.scrollTo(0, pinnedAt); }
  return true;
}
// Checked when someone tries to scroll (a touch, the wheel) or comes back to the app, at most every couple of seconds.
let lastTry = 0;
const tryUnstick = () => { const now = Date.now(); if (now - lastTry < 2000) return; lastTry = now; idle(() => { unstick(); }); };
let sweeper = 0;
function watchHolds() {
  if (typeof window === "undefined" || typeof window.setInterval !== "function") return;
  window.clearInterval(sweeper);
  if (!holds.size) return;
  sweeper = window.setInterval(() => { if (!holds.size) window.clearInterval(sweeper); else idle(sweep); }, 3000);
}
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") window.setTimeout(() => { sweep(); unstick(); }, 600); });
  for (const ev of ["touchend", "wheel"]) document.addEventListener(ev, tryUnstick, { passive: true });
}

/** How many holders there are now (for tests). */
export const pageScrollHolds = () => holds.size;

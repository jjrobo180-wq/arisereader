// Toasts never cover an open pop-up's buttons (Dec 13, 2026). A short message ("$0.91 ... added to Fees") sits at the
// bottom of the screen, which is exactly where a phone's bottom sheet keeps its buttons. While a pop-up is open, this
// marks the page so toasts (any fixed role="status" or aria-live element, styled in index.css) move:
//  - above the pop-up, when there's room between the top of the screen and the pop-up;
//  - otherwise to the top of the screen, and they let taps through to what's under them.
// One watcher for the whole app, so every toast in every hub follows it.
const ROOM = 76; // a toast (about 48px) and its gaps

/** Where toasts go for the pop-ups now open: null when none is open, else the px from the screen's bottom to just
 *  above the highest pop-up, or "top" when there's no room above it. Exported for tests. */
export function toastSpot(dialogTops: number[], screenHeight: number, safeTop = 0): null | "top" | number {
  if (!dialogTops.length) return null;
  const top = Math.min(...dialogTops);
  return top - safeTop >= ROOM ? Math.round(screenHeight - top + 10) : "top";
}

/** The phone's top safe area (under the notch), measured once. */
let probe: HTMLDivElement | null = null;
const safeTopNow = (): number => {
  if (!probe) {
    probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
  }
  return probe.offsetHeight || 0;
};

export function installToastSpot(): void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  const html = document.documentElement;
  let queued = false;
  const update = () => {
    queued = false;
    const tops: number[] = [];
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]').forEach((d) => {
      if (d.offsetParent === null && getComputedStyle(d).position !== "fixed") return;
      const r = d.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) tops.push(Math.max(0, r.top));
    });
    const spot = toastSpot(tops, window.innerHeight, safeTopNow());
    if (spot === null) { delete html.dataset.sheetOpen; html.style.removeProperty("--toast-bottom"); return; }
    html.dataset.sheetOpen = spot === "top" ? "top" : "above";
    if (typeof spot === "number") html.style.setProperty("--toast-bottom", `${spot}px`); else html.style.removeProperty("--toast-bottom");
  };
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  const start = () => {
    new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", soon);
    // A sheet that slides up settles a moment after it appears.
    document.addEventListener("transitionend", soon, true);
    document.addEventListener("animationend", soon, true);
    soon();
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
}

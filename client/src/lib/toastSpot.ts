// Toasts never cover an open pop-up, and never hide behind one (Dec 13, 2026). A short message ("Added $0.91 ... to
// Fees") sits at the bottom of the screen, which is exactly where a phone's bottom sheet keeps its buttons; and some
// older screens' messages sat under their pop-ups. One watcher for the whole app: while a pop-up is open, every
// toast moves
//  - just above the pop-up when there's room between the top of the screen and the pop-up,
//  - otherwise to the top of the screen,
// in front of the pop-up, and a toast with nothing to tap lets taps through to what's under it.
// A pop-up is anything marked as a dialog (role="dialog", aria-modal, <dialog open>), or a full-screen layer with a
// see-through dimmed background (the older pop-ups, which aren't marked). A toast is any fixed role="status",
// aria-live, "…-toast" or data-toast element (the stacks that hold several, like WorkHub's, carry data-toast).
const ROOM = 76; // a toast (about 48px) and its gaps

/** Where toasts go for the pop-ups now open: null when none is open, else the px from the screen's bottom to just
 *  above the highest pop-up, or "top" when there's no room above it. Exported for tests. */
export function toastSpot(dialogTops: number[], screenHeight: number, safeTop = 0): null | "top" | number {
  if (!dialogTops.length) return null;
  const top = Math.min(...dialogTops);
  return top - safeTop >= ROOM ? Math.round(screenHeight - top + 10) : "top";
}

/** A dimmed, see-through background (a pop-up's backdrop), not a solid full-screen page or an invisible click
 *  catcher. Exported for tests. */
export function isBackdrop(background: string, backdropFilter = "none"): boolean {
  if (backdropFilter && backdropFilter !== "none") return true;
  const m = /rgba?\(([^)]+)\)/.exec(background || "");
  if (!m) return false;
  const parts = m[1].split(/[\s,\/]+/).filter(Boolean);
  const alpha = parts.length >= 4 ? parseFloat(parts[3]) : 1;
  return alpha > 0.04 && alpha < 0.97;
}

const TOASTS = '[role="status"], [aria-live="polite"], [aria-live="assertive"], [class*="-toast"], [data-toast]';
const DIALOGS = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]';
const CONTROLS = "button, a[href], input, select, textarea";
const MOVED = "toastSpotMoved";

/** The phone's top safe area (under the notch), measured once. */
let probe: HTMLDivElement | null = null;
const safeTopNow = (): number => {
  if (!probe) {
    probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:var(--sat,env(safe-area-inset-top));visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
  }
  return probe.offsetHeight || 0;
};

const shown = (el: Element): boolean => {
  const s = getComputedStyle(el);
  if (s.display === "none" || s.visibility === "hidden" || parseFloat(s.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/** The box the person sees as the pop-up: for a full-screen layer, its biggest child that isn't full screen. */
function panelOf(el: HTMLElement, h: number): DOMRect {
  const r = el.getBoundingClientRect();
  if (r.height < h - 8) return r;
  let best: DOMRect | null = null;
  for (const c of Array.from(el.children)) {
    const cr = c.getBoundingClientRect();
    if (cr.height <= 0 || cr.width <= 0 || cr.height >= h - 8) continue;
    if (!best || cr.width * cr.height > best.width * best.height) best = cr;
  }
  return best ?? r;
}

export function installToastSpot(): void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  const html = document.documentElement;
  let queued = false;
  let applying = false;
  const restore = (el: HTMLElement) => {
    const was = el.dataset[MOVED];
    if (was === undefined) return;
    const old = JSON.parse(was) as Record<string, string>;
    for (const [k, v] of Object.entries(old)) { if (v) el.style.setProperty(k, v); else el.style.removeProperty(k); }
    delete el.dataset[MOVED];
  };
  const update = () => {
    queued = false;
    const h = window.innerHeight;
    const panels: { el: HTMLElement; top: number }[] = [];
    document.querySelectorAll<HTMLElement>(DIALOGS).forEach((d) => {
      if (!shown(d)) return;
      panels.push({ el: d, top: Math.max(0, panelOf(d, h).top) });
    });
    // The older pop-ups: a fixed full-screen layer with a dimmed see-through background.
    document.querySelectorAll<HTMLElement>(".fixed.inset-0").forEach((d) => {
      if (panels.some((p) => p.el === d || p.el.contains(d) || d.contains(p.el)) || !shown(d)) return;
      const s = getComputedStyle(d);
      if (s.position !== "fixed" || !isBackdrop(s.backgroundColor, s.backdropFilter || (s as any).webkitBackdropFilter)) return;
      panels.push({ el: d, top: Math.max(0, panelOf(d, h).top) });
    });
    const spot = toastSpot(panels.map((p) => p.top), h, safeTopNow());
    applying = true;
    const moved = new Set<HTMLElement>();
    if (spot === null) delete html.dataset.sheetOpen;
    else {
      html.dataset.sheetOpen = spot === "top" ? "top" : "above";
      document.querySelectorAll<HTMLElement>(TOASTS).forEach((t) => {
        // Not part of a pop-up itself, and small enough to be a message (not a full-screen loader).
        if (panels.some((p) => p.el.contains(t)) || !shown(t)) return;
        const s = getComputedStyle(t);
        if (s.position !== "fixed") return;
        const r = t.getBoundingClientRect();
        if (r.height > h * 0.4) return;
        if (t.dataset[MOVED] === undefined) {
          const keep: Record<string, string> = {};
          for (const k of ["top", "bottom", "z-index", "pointer-events"]) keep[k] = t.style.getPropertyValue(k);
          t.dataset[MOVED] = JSON.stringify(keep);
        }
        if (spot === "top") { t.style.setProperty("top", "max(.75rem, var(--sat,env(safe-area-inset-top)))"); t.style.setProperty("bottom", "auto"); }
        else { t.style.setProperty("top", "auto"); t.style.setProperty("bottom", `${spot}px`); }
        t.style.setProperty("z-index", "2147483000");
        // Nothing to tap: taps go through it. A toast with Undo or Close keeps its own setting, so it stays tappable.
        if (!t.querySelector(CONTROLS) && !t.matches(CONTROLS)) t.style.setProperty("pointer-events", "none");
        moved.add(t);
      });
    }
    document.querySelectorAll<HTMLElement>("[data-toast-spot-moved]").forEach((t) => { if (!moved.has(t)) restore(t); });
    applying = false;
  };
  const soon = () => { if (!queued && !applying) { queued = true; requestAnimationFrame(update); } };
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

// Positions on the screen inside zoomed parts of a page. On a phone every hub's page is drawn a touch smaller with CSS
// zoom (quiet-menu.css: main > .mx-auto { zoom: .88 }; Spotlight's band another .87). iPhone Safari reports where
// something inside such a part is in that part's own zoomed units, not the screen's: Spotlight's band, right under the
// clock, read as 19px lower and 22% narrower than it is (the iPhone screen check, Dec 26, 2026). These give the
// screen's own pixels in every browser.

let local: boolean | null = null;
/** True when this browser reports positions inside zoomed parts in their own units (WebKit's zoom). */
export function zoomReportsLocal(): boolean {
  if (local !== null) return local;
  if (typeof document === "undefined" || !document.body) return false;
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;left:-9999px;top:0;width:100px;height:10px;zoom:0.5;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  local = Math.abs(w - 100) < Math.abs(w - 50);
  return local;
}

/** The zoom `el` is drawn at: its own times that of every part around it. */
export function zoomOf(el: Element | null): number {
  let z = 1;
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const v = parseFloat(getComputedStyle(n).zoom);
    if (v > 0 && v !== 1) z *= v;
  }
  return z;
}

export type ScreenRect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
/** Where `el` is on the screen, in the screen's own pixels. `zoom` is zoomOf(el), when it's already known. */
export function screenRect(el: Element, zoom?: number): ScreenRect {
  const r = el.getBoundingClientRect();
  if (!zoomReportsLocal()) return r;
  const z = zoom ?? zoomOf(el);
  if (z === 1) return r;
  return { left: r.left * z, top: r.top * z, right: r.right * z, bottom: r.bottom * z, width: r.width * z, height: r.height * z };
}

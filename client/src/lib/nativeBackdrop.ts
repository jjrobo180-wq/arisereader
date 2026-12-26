// The iPhone app's strips above and below the page (behind the clock and the Home indicator) are drawn by
// the app itself, not the page (arise-widgets' setBackdrop). They must match whatever the hub looks like
// right now, in day, night and every theme, or the app shows a pale band on a dark hub. This reads the
// hub's real background color off the page and sends it, along with light or dark status bar text.
import { useLayoutEffect, type RefObject } from "react";
import { isNativeApp, nativeCall } from "@/lib/nativeApp";

export const BACKDROP_REFRESH = "arise-backdrop:refresh";

/** "rgb(20, 18, 31)" or "rgba(...)" → "#14121f", or null when it's see-through. */
export function cssColorToHex(css: string): string | null {
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(css || "");
  if (!m) return null;
  if (m[4] !== undefined && Number(m[4]) < 0.5) return null;
  return "#" + [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0")).join("");
}

/** True for a dark color (white status bar text reads on it). */
export function isDarkHex(hex: string): boolean {
  const v = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
}

let last = "";
// Back from the background the strips can be blank or old (Dec 11, 2026): the last color is sent again, and every
// screen that works out its own is asked to (BACKDROP_REFRESH).
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !last) return;
  const [hex, clock] = last.split("/"); last = "";
  sendBackdrop(hex, clock);
  window.dispatchEvent(new Event(BACKDROP_REFRESH));
});
/** Paints the strips to `hex`; the clock's text suits `clock` (Spotlight's band). Repeats are skipped. */
export function sendBackdrop(hex: string, clock = hex): void {
  const key = `${hex}/${clock}`;
  if (!isNativeApp() || !/^#[0-9a-f]{6}$/i.test(hex) || key === last) return;
  // A side of the split screen doesn't paint the strips: the split screen around it does (two sides fought over them).
  try { if (window.self !== window.top) return; } catch { return; }
  last = key;
  void nativeCall(/arisewidgets/i, "AriseWidgets", "setBackdrop", { color: hex }).catch(() => { last = ""; });
  // "DARK" is Capacitor's name for the style made for dark backgrounds (white text). In Todo Super App the clock's
  // text follows the strip behind it instead (lib/clockStrip.ts), which knows what is really drawn there.
  if (document.documentElement.classList.contains("clock-painted")) return;
  void nativeCall(/statusbar/i, "StatusBar", "setStyle", { style: isDarkHex(clock) ? "DARK" : "LIGHT" }).catch(() => {});
}

/** sendBackdrop, even if it's a repeat. */
export function resendBackdrop(hex: string): void { last = ""; sendBackdrop(hex); }

/** How tall the clock strip is (the same --sat the page leaves for it), in pixels. */
function clockHeight(): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;left:0;width:1px;visibility:hidden;pointer-events:none;height:var(--sat, env(safe-area-inset-top, 0px))";
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h;
}

/** The color the page really shows just below the clock (the owner, Dec 5, 2026: the strip and the side panel were
 *  white or grey over a page of another color). Of what's on screen there, the first solid, page-sized part of this
 *  hub (as tall as the screen nearly, so not a card that scrolled up), leaving out anything fixed over it (the side
 *  panel, sheets, the bar). Null when nothing there is solid. */
export function shownBackground(el: Element): string | null {
  if (typeof document.elementsFromPoint !== "function") return null;
  const x = window.innerWidth - 3, y = Math.min(window.innerHeight - 1, clockHeight() + 2);
  const fixed = (node: Element) => { for (let n: Element | null = node; n && n !== document.body; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === "fixed" || p === "sticky") return true; } return false; };
  for (const node of document.elementsFromPoint(x, y)) {
    if (node === document.body || node === document.documentElement) break;
    if (!(el.contains(node) || node.contains(el))) continue;
    const hex = cssColorToHex(getComputedStyle(node).backgroundColor);
    if (!hex || node.getBoundingClientRect().height < window.innerHeight * 0.9 || fixed(node)) continue;
    return hex;
  }
  return null;
}

/** The first solid background going up from `el`, falling back to the page's. */
function solidBackground(el: Element | null): string | null {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const hex = cssColorToHex(getComputedStyle(node).backgroundColor);
    if (hex) return hex;
  }
  return cssColorToHex(getComputedStyle(document.body).backgroundColor) || cssColorToHex(getComputedStyle(document.documentElement).backgroundColor);
}

/** Keeps the strips matched to the hub root `ref`: on mount, whenever `deps` change (night, theme),
 *  when the root's classes or style change, and when something asks (BACKDROP_REFRESH). The page's own
 *  html/body take the same color too, so a bounce past the top or bottom never flashes white. */
// Which hub last painted the strips. Switching hubs, the one leaving used to put the page's own color back (light)
// and the one arriving painted its color only after it had drawn, so a white bar showed at the top in between
// (Dec 2, 2026). Now the arriving hub paints before it draws, and the leaving one puts the old color back only if no
// hub took over.
let painter = 0;
export function useNativeBackdrop(ref: RefObject<HTMLElement | null>, deps: unknown[]): void {
  useLayoutEffect(() => {
    const me = ++painter;
    const html = document.documentElement, body = document.body;
    const before = [html.style.backgroundColor, body.style.backgroundColor, html.style.scrollbarColor];
    // No rubber-band past the page edge, so no strip of another colour shows when you scroll.
    const bounce = html.style.overscrollBehaviorY;
    // The viewport is never touched here. Todo Super App's "a touch smaller" scale is set once at start, locked
    // (main.tsx): changing it each time the hub opened, while main.tsx put it back to 100% whenever the screen
    // changed size (the keyboard coming up counts), made the page jump in every time a text box was tapped.
    html.style.overscrollBehaviorY = "none";
    let watched: HTMLElement | null = null;
    const watch = new MutationObserver(() => apply());
    function apply() {
      const el = ref.current;
      if (!el) return; // still loading: the next tick tries again
      // The phone look and menu style count too: leaving Lilac kept its purple at the top (Dec 5, 2026).
      if (el !== watched) { watch.disconnect(); watch.observe(el, { attributes: true, attributeFilter: ["class", "style", "data-phone-look", "data-quiet-look", "data-spot-top"] }); watched = el; }
      // A full-screen light page (the first-run setup) holds the strips itself.
      if (document.querySelector("[data-backdrop-hold]")) return;
      // Measured without the color this painted last time, or the page would only ever read that color back.
      const keep = [html.style.backgroundColor, body.style.backgroundColor];
      html.style.backgroundColor = before[0]; body.style.backgroundColor = before[1];
      const hex = shownBackground(el) || solidBackground(el);
      html.style.backgroundColor = keep[0]; body.style.backgroundColor = keep[1];
      if (!hex) return;
      // Spotlight's Home, Tasks and Store: the band's own dark color around the page (the strip behind the clock copies
      // the band by itself, lib/clockStrip.ts).
      if (el.hasAttribute("data-spot-top")) { paint("#18181b"); return; }
      paint(hex);
    }
    function paint(hex: string) {
      const clock = hex;
      if (hex + clock === shown) return;
      shown = hex + clock;
      html.style.backgroundColor = hex;
      body.style.backgroundColor = hex;
      // The side panel takes it too, so the clock strip, the side panel and the page are one color (quiet-menu.css).
      html.style.setProperty("--page-bg", hex);
      // Night mode on a computer: the page's scrollbars sat in a bright white strip down the right edge,
      // because only the hub was dark, not the page. A dark page gets a see-through track and a soft thumb.
      // The track is the page's own color, not see-through: inside a frame (the Duo viewer) a see-through track showed white.
      html.style.scrollbarColor = isDarkHex(hex) ? `rgba(255,255,255,.28) ${hex}` : before[2];
      sendBackdrop(hex, clock);
    }
    let shown = "";
    apply();
    const raf = requestAnimationFrame(apply);
    // Catches the hub appearing and its styles settling, for the first few seconds only (checking every
    // second forever stuttered scrolling); after that, a change on the hub and BACKDROP_REFRESH do it.
    let ticks = 0;
    const tick = window.setInterval(() => { apply(); if (++ticks >= 6 && ref.current) window.clearInterval(tick); }, 1000);
    // Something else painted the strips (a full-screen setup page, a look): paint them again.
    const refresh = () => { shown = ""; apply(); };
    window.addEventListener(BACKDROP_REFRESH, refresh);
    return () => {
      cancelAnimationFrame(raf); window.clearInterval(tick); watch.disconnect();
      window.removeEventListener(BACKDROP_REFRESH, refresh);
      html.style.overscrollBehaviorY = bounce;
      // Put the old color back a moment later, and only if no other hub has painted since (switching hubs).
      window.setTimeout(() => { if (painter === me) { html.style.backgroundColor = before[0]; body.style.backgroundColor = before[1]; html.style.scrollbarColor = before[2]; html.style.removeProperty("--page-bg"); } }, 400);
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

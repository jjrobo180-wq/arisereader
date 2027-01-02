// One color from the top of the screen down while a plugin is open (the owner, Jan 2, 2027, on Mobility & Stretching:
// "The plugin has a color difference and it shows the title twice just make it full screen I guess", and on Today in
// History: "Again another plugin with a gap color change just make full screen I guess").
//
// A plugin draws its own page (the iOS kit's white .ios, the Quiet kit, Recipes, Wikipedia…), but the hub around it
// keeps the hub's own color: the status bar, the "Life ⌄ …" line and the strip down each side stay light grey, and the
// plugin's page starts as a white box under them. Every plugin had it, in every hub, because the hub never knew the
// plugin's color. So while a plugin is open on a phone-size hub, this finds the plugin's page (the first full-width,
// opaque box, near the top and taller than a bar, in the hub's content) and paints the hub behind it, up to <body> and
// <html>, and the hub's own top bar, in that same color. The hub line, its menu and the menu bar stay where they are.
// Leaving the plugin (or going past phone size) puts every color back as it was.
import { useEffect, type RefObject } from "react";
import { looksLikePage, mayPaint } from "@shared/pluginPageColor";

/** The hub's own heading bars that sit over the page at the top (LifeHub's Original-look header, WorkHub's). */
export const HUB_TOP_BARS = 'header[data-duo-chrome], [data-hub-topbar]';
/** Never a plugin's page: the hub's menus and bars, pop-ups, and anything fixed (Water and other full-screen views). */
const NOT_A_PAGE = '[data-duo-chrome], [role="dialog"], nav, aside';

/** Phone-size hubs only: there the hub's menu bar is at the bottom and its page is edge to edge. */
export const PHONE_HUB_WIDTH = 1024;

function findPage(content: HTMLElement): HTMLElement | null {
  const cs = getComputedStyle(content), r = content.getBoundingClientRect();
  const room = { width: r.width - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0), top: r.top, screen: window.innerHeight };
  // Depth first, in page order, outermost first: the plugin's own page, not a card inside it.
  const walk = (el: Element, depth: number): HTMLElement | null => {
    for (const child of Array.from(el.children)) {
      if (!(child instanceof HTMLElement) || child.matches(NOT_A_PAGE) || child.hidden) continue;
      const s = getComputedStyle(child);
      if (s.display === "none" || s.visibility === "hidden" || s.position === "fixed") continue;
      const b = child.getBoundingClientRect();
      if (looksLikePage({ width: b.width, height: b.height, top: b.top, bg: s.backgroundColor }, room)) return child;
      if (depth < 9 && b.width >= room.width - 2) { const found = walk(child, depth + 1); if (found) return found; }
    }
    return null;
  };
  return walk(content, 0);
}

type Saved = { el: HTMLElement; color: string; colorPri: string; image: string; imagePri: string };

/** While `open` (a plugin is showing) on a phone-size hub, the hub behind the plugin takes the plugin's page color. */
export function usePluginPageColor(content: RefObject<HTMLElement | null>, open: boolean, maxWidth = PHONE_HUB_WIDTH) {
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    let saved: Saved[] = [];
    let painted = "";
    let frame = 0;
    const undo = () => {
      for (const s of saved) { s.el.style.setProperty("background-color", s.color, s.colorPri); s.el.style.setProperty("background-image", s.image, s.imagePri); if (!s.el.getAttribute("style")) s.el.removeAttribute("style"); }
      saved = []; painted = "";
      document.documentElement.removeAttribute("data-plugin-page");
      document.documentElement.style.removeProperty("--plugin-page-bg");
    };
    const paint = (el: HTMLElement, color: string) => {
      if (saved.some((s) => s.el === el)) return;
      saved.push({ el, color: el.style.getPropertyValue("background-color"), colorPri: el.style.getPropertyPriority("background-color"), image: el.style.getPropertyValue("background-image"), imagePri: el.style.getPropertyPriority("background-image") });
      el.style.setProperty("background-color", color, "important");
      el.style.setProperty("background-image", "none", "important");
    };
    const look = () => {
      frame = 0;
      const box = content.current;
      // Looked for with this hook's own paint taken off first (in the same moment, so nothing flickers): a box it had
      // painted looked like the plugin's page itself, so the first colour it ever saw stayed for good, even after the
      // plugin went dark with the hub's night (Money Hub stayed white at night, the owner, Jan 2, 2027).
      const had = saved.map((s) => ({ el: s.el, color: s.el.style.getPropertyValue("background-color"), image: s.el.style.getPropertyValue("background-image") }));
      for (const s of saved) { s.el.style.setProperty("background-color", s.color, s.colorPri); s.el.style.setProperty("background-image", s.image, s.imagePri); }
      const page = box && window.innerWidth < maxWidth ? findPage(box) : null;
      const color = page ? getComputedStyle(page).backgroundColor : "";
      if (color === painted && page && saved.length) { for (const h of had) { h.el.style.setProperty("background-color", h.color, "important"); h.el.style.setProperty("background-image", h.image, "important"); } return; }
      undo();
      const night = !!document.documentElement.closest("[data-night]") || document.documentElement.getAttribute("data-hub-night") === "1" || !!box?.closest("[data-phone-night], .todo-night, .hub-night");
      if (!page || !mayPaint(color, night)) return;
      painted = color;
      for (let el = page.parentElement; el; el = el.parentElement) paint(el, color);
      document.querySelectorAll<HTMLElement>(HUB_TOP_BARS).forEach((bar) => { const b = bar.getBoundingClientRect(); if (b.top <= 1 && b.width >= window.innerWidth * 0.9 && isSolid(getComputedStyle(bar).backgroundColor)) paint(bar, color); });
      document.documentElement.setAttribute("data-plugin-page", "");
      document.documentElement.style.setProperty("--plugin-page-bg", color);
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(look); };
    look();
    const later = window.setTimeout(soon, 500);
    // A plugin's page can come in late (lazy plugins), change page, or go dark with the hub's night.
    const watch = new MutationObserver(soon);
    if (content.current) watch.observe(content.current, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-night", "data-quiet-night", "data-phone-night"] });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-hub-theme", "data-hub-night", "data-ph-look"] });
    window.addEventListener("resize", soon);
    return () => { window.clearTimeout(later); if (frame) cancelAnimationFrame(frame); watch.disconnect(); window.removeEventListener("resize", soon); undo(); };
  }, [open, content, maxWidth]);
}

import { useLayoutEffect, type RefObject } from "react";
import { BACKDROP_REFRESH } from "@/lib/nativeBackdrop";
import { isOpaqueColor } from "@shared/cssColor";
import { HUB_RAIL_WIDTH, tuckHubMenu } from "@/components/HubMenuToggle";
import { phoneMargins } from "@shared/hubFillMath";

/** An app that fills the hub's whole page area (Arise Mail, Arise Messenger's looks), so it blends into the page
 *  instead of sitting in a box.
 *
 *  On a computer (`desktop` px wide or more) the app sits fixed from the hub's side menu (or the screen's left edge,
 *  with the menu hidden: components/HubMenuToggle.tsx) to the right edge, from under any top bar to the bottom:
 *  `--<prefix>-left` and `--<prefix>-top`.
 *
 *  On a phone the app stays in the page, so the hub's own line at the top (the hub name, ··· and the side strip of the
 *  side look) keeps its spacing, and the app runs from there out to the screen's edges (or the side strip) and down to
 *  the bottom of the screen, behind the floating tab bar: `--<prefix>-ml`, `--<prefix>-mr` (how far past the page's
 *  padding to reach the edges), `--<prefix>-h` (its height) and `--<prefix>-pb` (room for the tab bar).
 *
 *  `attr` marks <html> while the app is open, for the CSS of each app (mail.css, messengerLooks.css). */
export function useHubFill(root: RefObject<HTMLElement>, on: boolean, { attr, prefix, desktop, colorOf }: { attr: string; prefix: string; desktop: number; /** Where its top color is (the Messenger's chat list); itself when left out. */ colorOf?: string }) {
  // Before the first frame: the menu tucks away and the app is placed at once, so opening it doesn't jump about.
  useLayoutEffect(() => {
    const el = root.current;
    const html = document.documentElement;
    const main = el?.closest<HTMLElement>("main[data-tour]");
    if (!on || !el || !main) return;
    html.setAttribute(attr, "");
    tuckHubMenu(true); // the hub's menu tucks away each time the app opens (the owner, Dec 6, 2026)
    const names = ["left", "top", "ml", "mr", "h", "pb", "bg"].map((n) => `--${prefix}-${n}`);
    let painted = "";
    const put = (name: string, px: number) => html.style.setProperty(`--${prefix}-${name}`, `${Math.max(0, Math.round(px))}px`);
    const shown = (e: HTMLElement | null) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== "none" ? r : null; };
    const fit = () => {
      // A hub look can draw the page a little smaller (CSS zoom on the page): sizes are set in the page's own size.
      const zoom = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
      const z = zoom > 0.3 && zoom < 3 ? zoom : 1;
      if (window.innerWidth >= desktop) {
        // The menu, or the strip it collapses to (components/HubMenuToggle.tsx), whichever is on screen.
        const side = Array.from(document.querySelectorAll<HTMLElement>("[data-hub-side]")).map(shown).find(Boolean) ?? null;
        // A bar across the top of the page (a hub look with a top bar) stays above it.
        const bar = Array.from(document.querySelectorAll<HTMLElement>("header")).find((h) => { if (el.contains(h)) return false; const p = getComputedStyle(h).position; const b = h.getBoundingClientRect(); return (p === "fixed" || p === "sticky") && b.top <= 0 && b.height > 0 && b.width > window.innerWidth / 2; });
        // Corrects itself: where it really sits against where the menu ends, so a page drawn smaller (or a stale
        // measure) never leaves a gap between the menu and the app (the owner, Dec 6, 2026).
        // No menu on screen yet but it is being hidden: the strip it collapses to (64px) is coming, so leave its room.
        const want = side ? side.right : html.hasAttribute("data-hub-menu-hidden") ? HUB_RAIL_WIDTH * z : 0;
        const now = parseFloat(html.style.getPropertyValue(`--${prefix}-left`)) || 0;
        const at = getComputedStyle(el).position === "fixed" ? el.getBoundingClientRect().left : null;
        put("left", at === null ? want / z : now + (want - at) / z);
        put("top", (bar ? bar.getBoundingClientRect().bottom : 0) / z);
        return;
      }
      // The Lilac look's menu slides the whole page aside (quiet-menu.css, html.plm-lilac-lift): measured then, the app
      // was placed far off the left edge once the menu closed (the owner, Dec 19, 2026). Wait until it's back.
      if (html.classList.contains("plm-lilac-lift")) return;
      if (html.classList.contains("plm-spot-lift")) return; // Spotlight slides the page aside the same way
      // The space the page gives it: its parent's inside (past any padding); its own top (the hub's line can sit above it).
      const parent = el.parentElement ?? el;
      const box = parent.getBoundingClientRect();
      const pcs = getComputedStyle(parent);
      const inLeft = box.left + (parseFloat(pcs.paddingLeft) || 0) * z, inRight = box.right - (parseFloat(pcs.paddingRight) || 0) * z;
      const strip = shown(document.querySelector<HTMLElement>(".plm-side"));
      const tabs = shown(document.querySelector<HTMLElement>('nav[data-testid$="tab-bar"]'));
      const top = el.getBoundingClientRect().top + window.scrollY;
      // Corrects itself, like the computer's "left" above: from where the app really sits now, not only from where its
      // parent was. A parent measured mid-slide (a page opening), or a page drawn smaller, left the app far past the
      // screen's left edge, its list cut off (the owner, Dec 19, 2026). It always ends at the screen's edges (or the
      // strip), never wider than the screen.
      // The Lilac look keeps its white card on lilac with the app inside it, like every other page (the owner, Dec 19,
      // 2026: "lilac isn't showing"): the card's edges are the edges, not the screen's.
      const card = el.closest('[data-phone-look="lilac"]') ? main.getBoundingClientRect() : null;
      const m = phoneMargins({
        z, screenW: card ? card.right : window.innerWidth, edgeL: card ? card.left : strip ? strip.right : 0, inLeft, inRight,
        self: el.getBoundingClientRect(),
        curL: parseFloat(html.style.getPropertyValue(`--${prefix}-ml`)) || 0,
        curR: parseFloat(html.style.getPropertyValue(`--${prefix}-mr`)) || 0,
      });
      put("ml", m.ml);
      put("mr", m.mr);
      put("h", (window.innerHeight - top) / z);
      put("pb", (tabs ? window.innerHeight - tabs.top + 8 : 0) / z);
      paint();
    };
    // The page behind it (and so the strip under the iPhone's clock) takes the color of what the app shows at its top
    // right now: the chat list, or an open chat (the owner, Dec 6, 2026: "it should be one solid color"). On a phone.
    // Only a solid color counts: a see-through one (Mail's message bar is 92% white, to blur what scrolls under it) painted
    // the page and the strip under the clock see-through, gray over the black behind them (the owner, Dec 30, 2026:
    // "tf is there grey"). Skipped, so the color below it (the reader's white) is used.
    const solid = isOpaqueColor;
    const topColor = (): string => {
      const r = el.getBoundingClientRect();
      const y = Math.max(r.top, 0) + 6;
      let n: Element | null = r.width > 0 && y < window.innerHeight ? document.elementFromPoint(r.left + r.width / 2, y) : null;
      for (; n && el.contains(n); n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (solid(c)) return c; }
      const fall = (colorOf && el.querySelector<HTMLElement>(colorOf)) || el;
      const c = getComputedStyle(fall).backgroundColor;
      return solid(c) ? c : "";
    };
    function paint() {
      if (window.innerWidth >= desktop) return;
      const bg = topColor();
      if (!bg || bg === painted) return;
      painted = bg;
      html.style.setProperty(`--${prefix}-bg`, bg);
      window.dispatchEvent(new Event(BACKDROP_REFRESH));
    }
    // Opening or closing a chat changes what's at the top: looked at again (once a frame at most).
    let paintRaf = 0;
    const inside = new MutationObserver(() => { cancelAnimationFrame(paintRaf); paintRaf = requestAnimationFrame(paint); });
    inside.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "data-view"] });
    fit();
    const raf = requestAnimationFrame(fit);
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => fit()) : null;
    const side = document.querySelector("[data-hub-side]");
    if (watch && side) watch.observe(side);
    if (watch) watch.observe(main);
    const seen = new MutationObserver(() => fit());
    seen.observe(html, { attributes: true, attributeFilter: ["data-hub-menu-hidden", "class"] }); // class: the Lilac menu sliding the page back
    const later = [300, 600, 1200, 2500, 5000].map((ms) => window.setTimeout(fit, ms));
    window.addEventListener("resize", fit);
    // A page sliding in, or anything else that moves it without resizing it: placed again once it has stopped.
    const settled = () => fit();
    document.addEventListener("transitionend", settled, true);
    document.addEventListener("animationend", settled, true);
    window.addEventListener("pageshow", settled);
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(paintRaf); inside.disconnect(); later.forEach((t) => window.clearTimeout(t)); watch?.disconnect(); seen.disconnect(); window.removeEventListener("resize", fit);
      document.removeEventListener("transitionend", settled, true); document.removeEventListener("animationend", settled, true); window.removeEventListener("pageshow", settled);
      html.removeAttribute(attr);
      tuckHubMenu(false);
      for (const n of names) html.style.removeProperty(n);
      if (painted) window.dispatchEvent(new Event(BACKDROP_REFRESH));
    };
  }, [root, on, attr, prefix, desktop, colorOf]);
}


// The Lilac panel's background colour (the owner, Dec 13, 2026: "bring back lilac", let people change it, and while
// Arise Mail or Messages is open show the plain gray so the colour isn't mistaken for something in them).
// The hub sets the picked colours on <html> as CSS variables (quiet-menu.css reads them); Mail and Messages mark
// <html> with data-lilac-off while they're open, and quiet-menu.css swaps in the grays then. The strips the iPhone app
// draws above and below the page follow, through BACKDROP_REFRESH.
import { useEffect, useLayoutEffect } from "react";
import { lilacPalette } from "@shared/hubLayout";
import { BACKDROP_REFRESH } from "@/lib/nativeBackdrop";
import { instantTheme } from "@/lib/instantTheme";

const VARS: Record<string, keyof ReturnType<typeof lilacPalette>> = {
  "--lilac-bg": "bg", "--lilac-ink": "ink", "--lilac-muted": "muted", "--lilac-hover": "hover",
  "--lilac-night": "night", "--lilac-night-active": "nightActive", "--lilac-night-ink": "nightInk", "--lilac-night-muted": "nightMuted",
};
const refresh = () => requestAnimationFrame(() => window.dispatchEvent(new Event(BACKDROP_REFRESH)));

/** Puts the hub's Lilac colours (its layout's lilacBg) on the page. */
export function useLilacColor(pick: string | undefined | null): void {
  useLayoutEffect(() => {
    const p = lilacPalette(pick), html = document.documentElement;
    instantTheme(); // a new colour is painted at once, not faded in
    for (const [v, k] of Object.entries(VARS)) html.style.setProperty(v, p[k]);
    refresh();
  }, [pick]);
}

let off = 0;
/** While a screen using this is open (Arise Mail, Messages), the Lilac panel shows plain gray instead of its colour. */
export function useLilacOff(on = true): void {
  useEffect(() => {
    if (!on) return;
    off++;
    document.documentElement.setAttribute("data-lilac-off", "");
    refresh();
    return () => { if (--off <= 0) { off = 0; document.documentElement.removeAttribute("data-lilac-off"); } refresh(); };
  }, [on]);
}

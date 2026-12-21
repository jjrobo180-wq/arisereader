// The Lilac panel's background colour (the owner, Dec 13, 2026: "bring back lilac", and let people change it). The hub
// sets the picked colours on <html> as CSS variables (quiet-menu.css reads them); the strips the iPhone app draws above
// and below the page follow, through BACKDROP_REFRESH. It's the same colour everywhere, Email and Messages included
// (Dec 20, 2026: they used to turn it gray while open, which looked like the menu changing colour at random).
import { useLayoutEffect } from "react";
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

// Night mode around the page, and switching with no lag (the owner, Dec 31, 2026: "for all the themes make sure they
// work in dark mode, all the tasks, popups, notifications, words everything make sure it switches to dark with no lag").
// The hub's own colors change with React, but three things outside it did not: the page behind it (seen when a phone
// bounces past the top or bottom, and behind pop-ups drawn on <body>), the browser's own controls (date and time
// pickers, selects, scrollbars, text boxes), and the phone's status bar color. And every card with a color transition
// faded over a quarter of a second, one after another, so the switch looked slow. This sets all three at once and
// turns transitions off for the two frames the switch takes.
import { useLayoutEffect, useRef, type RefObject } from "react";

/** Turns every transition and animation off until the next two frames are drawn, so a theme switch is instant. */
export function switchInstantly() {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.setAttribute("data-theme-switching", "");
  const done = () => html.removeAttribute("data-theme-switching");
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(done)); else setTimeout(done, 32);
}

/** The color a hub's page is painted, or a fallback, as a solid CSS color. */
export function solidBackground(el: Element | null, night: boolean): string {
  const fallback = night ? "#0b0b0d" : "#ffffff";
  if (!el || typeof getComputedStyle !== "function") return fallback;
  const bg = getComputedStyle(el).backgroundColor;
  return !bg || bg === "transparent" || /rgba\([^)]*,\s*0\)$/.test(bg) ? fallback : bg;
}

/** Keeps <html>, <body>, the browser's controls and the status bar in step with the hub's night mode. */
export function useNightChrome(night: boolean, root: RefObject<HTMLElement | null>, look?: string | null) {
  const first = useRef(true);
  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    if (!first.current) switchInstantly();
    first.current = false;
    const html = document.documentElement;
    const bg = solidBackground(root.current, night);
    html.style.colorScheme = night ? "dark" : "light";
    html.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    html.toggleAttribute("data-night", night);
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "theme-color"); document.head.appendChild(meta); }
    meta.setAttribute("content", bg);
  }, [night, look, root]);
  // Leaving the hub puts the page back as it was.
  useLayoutEffect(() => () => {
    const html = document.documentElement;
    html.style.colorScheme = ""; html.style.backgroundColor = ""; document.body.style.backgroundColor = ""; html.removeAttribute("data-night");
  }, []);
}

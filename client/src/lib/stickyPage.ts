// Which screen a hub is on, for sticky notes (components/PageStickies.tsx). LifeHub, FamilyHub and WorkHub keep their
// screen (Tasks, Calendar, a plugin…) out of the address, so they say it here; every other page goes by its address.
import { useEffect } from "react";

let current: { path: string; screen: string } | null = null;
const listeners = new Set<() => void>();
const hashPath = () => (typeof window === "undefined" ? "" : window.location.hash.split("?")[0]);
const tell = () => listeners.forEach((f) => f());

/** The hub's screen, while the address is still the hub's. */
export function stickyScreen(): string | undefined {
  return current && current.path === hashPath() ? current.screen : undefined;
}
export function onStickyScreen(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
/** Called by a hub with the screen it's showing. */
export function useStickyScreen(screen: string | null | undefined) {
  useEffect(() => {
    if (!screen) return;
    const mine = { path: hashPath(), screen };
    current = mine; tell();
    return () => { if (current === mine) { current = null; tell(); } };
  }, [screen]);
}
/** Sent by an Add menu (or anything else) to put a sticky note on the page you're on. */
export const ADD_PAGE_STICKY = "arise:add-page-sticky";
export const addPageSticky = () => window.dispatchEvent(new Event(ADD_PAGE_STICKY));

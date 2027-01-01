// Where you were on each screen, kept until the app is closed (the owner, Dec 31, 2026: "save the spot especially on
// the Home Screen, when I go through and open plugins and go back it always scroll back to the very top … that needs
// to be true for every area of the app until a user force closes the app"). Kept in memory only, so closing the app
// starts every screen at the top again. The hubs pass the screen they show (pages/AriseTodo.tsx, pages/TeacherHub.tsx).
import { useLayoutEffect } from "react";

const spots = new Map<string, number>();
let current = "";
let y = 0;
let listening = false;
let stop: (() => void) | null = null;

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("scroll", () => { y = window.scrollY; }, { passive: true });
}

/** Scrolls to `want` once the page is tall enough, trying for about a second and a half while the screen fills in.
 *  A touch, the wheel or a key from the person stops it, so it never fights them. */
function restore(want: number) {
  stop?.();
  let live = true;
  const off = () => { live = false; };
  const evs = ["touchstart", "wheel", "keydown", "mousedown"] as const;
  evs.forEach((e) => window.addEventListener(e, off, { once: true, passive: true }));
  const until = Date.now() + 1500;
  const go = () => {
    if (!live) return;
    window.scrollTo({ top: want });
    y = window.scrollY;
    if (Math.abs(window.scrollY - want) > 2 && Date.now() < until) requestAnimationFrame(go);
    else done();
  };
  const done = () => { live = false; evs.forEach((e) => window.removeEventListener(e, off)); };
  stop = done;
  go();
}

/** Call with a name for the screen showing now. When it changes, the old screen's spot is kept and the new one goes
 *  back to where it was last left (or the top, the first time). */
export function useScrollSpot(key: string) {
  useLayoutEffect(() => {
    listen();
    if (current && current !== key) spots.set(current, y);
    const back = current === key ? y : spots.get(key) ?? 0;
    current = key;
    restore(back);
  }, [key]);
}

/** For tests. */
export function scrollSpotsNow(): { current: string; spots: Record<string, number> } { return { current, spots: Object.fromEntries(spots) }; }

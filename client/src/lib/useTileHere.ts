// Whether the hub around an element is in the Tile theme (its root carries .hub-theme-tile), following a change of
// theme while it's open. Tasks (TaskDesigns.tsx) and the Calendar (FamilyCalendar.tsx) draw themselves on Tile's
// own black, square, flat colors when it is (the owner, Jan 1, 2027: "it needs to be changed to match the theme").
import { useLayoutEffect, useState, type RefObject } from "react";

export function useTileHere(ref: RefObject<HTMLElement>) {
  const [on, setOn] = useState(false);
  useLayoutEffect(() => {
    const root = ref.current?.closest(".hub-theme-tile") ?? ref.current?.closest("[data-phone-look], [data-quiet-look], .min-h-screen");
    const read = () => setOn(!!ref.current?.closest(".hub-theme-tile"));
    read();
    if (!root) return;
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, [ref]);
  return on;
}

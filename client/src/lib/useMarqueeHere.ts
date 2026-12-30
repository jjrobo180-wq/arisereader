// Whether the hub around an element is in the Marquee look (its root's data-phone-look on a phone, data-quiet-look on a
// computer), following a change of look while it's open. Tasks (TaskDesigns.tsx) and the Calendar (FamilyCalendar.tsx)
// draw themselves the Marquee way when it is.
import { useLayoutEffect, useState, type RefObject } from "react";

export function useMarqueeHere(ref: RefObject<HTMLElement>) {
  const [on, setOn] = useState(false);
  useLayoutEffect(() => {
    const root = ref.current?.closest("[data-phone-look], [data-quiet-look]");
    const read = () => setOn(!!root && (root.getAttribute("data-phone-look") === "marquee" || root.getAttribute("data-quiet-look") === "marquee"));
    read();
    if (!root) return;
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-phone-look", "data-quiet-look"] });
    return () => mo.disconnect();
  }, [ref]);
  return on;
}

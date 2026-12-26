// The phone look the open hub is showing (data-phone-look on the hub root: shared/hubLayout.ts PhoneLook), for screens
// the hubs share that draw themselves differently in one (Spotlight's Tasks, Dec 25, 2026). Watched, not read once:
// the hub sets it after its layout loads.
import { useEffect, useState } from "react";

const read = () => (typeof document === "undefined" ? "" : document.querySelector<HTMLElement>("[data-phone-look]")?.dataset.phoneLook || "");

export function usePhoneLook(): string {
  const [look, setLook] = useState(read);
  useEffect(() => {
    const check = () => setLook(read());
    check();
    const watch = new MutationObserver(check);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-phone-look"] });
    return () => watch.disconnect();
  }, []);
  return look;
}

const readSpot = () => typeof document !== "undefined" && !!document.querySelector('[data-phone-look="spotlight"], [data-quiet-look="spotlight"]');
/** Whether the open hub is in Spotlight, on a phone (data-phone-look) or on a computer (data-quiet-look, the side menu
 *  style): Spotlight's Tasks is drawn on both (the owner, Dec 25, 2026). */
export function useSpotlightLook(): boolean {
  const [on, setOn] = useState(readSpot);
  useEffect(() => {
    const check = () => setOn(readSpot());
    check();
    const watch = new MutationObserver(check);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-phone-look", "data-quiet-look"] });
    return () => watch.disconnect();
  }, []);
  return on;
}

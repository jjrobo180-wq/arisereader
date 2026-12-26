// Hide or show the hub's side menu (the owner, Dec 5, 2026: "I want that button on the actual menu, that will
// collapse the menu, making the email app expand larger"). The button sits on the menu itself: the sidebar's top
// row on a computer or iPad, the bottom of the side strip on a phone. Hidden, the page (Arise Mail and every other)
// takes the whole width, and a small button at the top left brings the menu back. Kept with the account
// (lib/accountPrefs.ts), the same on every hub and page.
import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSavedChoice } from "@/lib/useSavedChoice";

export const HUB_MENU_KEY = "hub-menu";

// Arise Mail and the Messenger tuck the menu away every time they open (the owner, Dec 6, 2026), without changing the
// saved choice: while one is open the menu follows this instead ("hidden" at first; "shown" if the person brings it
// back), and once it closes the saved choice is back. Kept outside React, as the app's effects run before the hub's.
const AUTO_EVENT = "arise:hub-menu-auto";
let auto: null | "hidden" | "shown" = null;
/** An app that fills the page opening (true) or closing (false): the menu tucks away, then comes back as it was. */
export function tuckHubMenu(on: boolean) {
  auto = on ? "hidden" : null;
  // Opening: the page is marked straight away (before the hub draws again), so the menu is gone in the same frame
  // the app appears, not a moment later.
  if (on) document.documentElement.setAttribute("data-hub-menu-hidden", "");
  window.dispatchEvent(new Event(AUTO_EVENT));
}
/** The collapsed menu's width (quiet-menu.css .hub-menu-rail). */
export const HUB_RAIL_WIDTH = 64;

/** The hub's side menu, shown or hidden; the page is marked (html[data-hub-menu-hidden]) for the styles to follow. */
export function useHubMenu() {
  const [menu, setMenu] = useSavedChoice<"shown" | "hidden">(HUB_MENU_KEY, "shown", ["shown", "hidden"]);
  const [tucked, setTucked] = useState(auto);
  useEffect(() => { const on = () => setTucked(auto); on(); window.addEventListener(AUTO_EVENT, on); return () => window.removeEventListener(AUTO_EVENT, on); }, []);
  const hidden = (tucked ?? menu) === "hidden";
  useEffect(() => {
    const html = document.documentElement;
    if (hidden) html.setAttribute("data-hub-menu-hidden", ""); else html.removeAttribute("data-hub-menu-hidden");
    window.dispatchEvent(new Event("resize"));
    return () => html.removeAttribute("data-hub-menu-hidden");
  }, [hidden]);
  const set = (v: "hidden" | "shown") => { if (auto) { auto = v; setTucked(v); } else setMenu(v); };
  return { hidden, hide: () => set("hidden"), show: () => set("shown") };
}

/** On the menu: hides it. */
export function HubMenuHide({ onHide, className = "" }: { onHide: () => void; className?: string }) {
  return <button type="button" onClick={onHide} aria-label="Hide the menu" title="Hide the menu" data-testid="hub-menu-hide"
    className={`hub-menu-hide inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6b6a66] transition hover:bg-[#ebebea] ${className}`}><PanelLeftClose className="h-[18px] w-[18px]" /></button>;
}

/** With the menu hidden: a slim strip down the left edge, in the menu's own color, with a "Menu" button that brings
 *  it back (the owner, Dec 6, 2026: the little floating button covered the M of Messages and didn't say what it was).
 *  Arise Mail and the Messenger start right after it (lib/hubFill.ts measures it as the menu). */
export function HubMenuShow({ hidden, onShow }: { hidden: boolean; onShow: () => void }) {
  if (!hidden) return null;
  return <div className="hub-menu-rail" data-hub-side="" data-testid="hub-menu-rail">
    <button type="button" onClick={onShow} aria-label="Show the menu" title="Show the menu" data-testid="hub-menu-show" className="hub-menu-show">
      <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden /><span>Menu</span>
    </button>
  </div>;
}

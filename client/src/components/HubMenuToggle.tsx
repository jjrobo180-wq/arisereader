// Hide or show the hub's side menu (the owner, Dec 5, 2026: "I want that button on the actual menu, that will
// collapse the menu, making the email app expand larger"). The button sits on the menu itself: the sidebar's top
// row on a computer or iPad, the bottom of the side strip on a phone. Hidden, the page (Arise Mail and every other)
// takes the whole width, and a small button at the top left brings the menu back. Kept with the account
// (lib/accountPrefs.ts), the same on every hub and page.
import { useEffect } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useSavedChoice } from "@/lib/useSavedChoice";

export const HUB_MENU_KEY = "hub-menu";

/** The hub's side menu, shown or hidden; the page is marked (html[data-hub-menu-hidden]) for the styles to follow. */
export function useHubMenu() {
  const [menu, setMenu] = useSavedChoice<"shown" | "hidden">(HUB_MENU_KEY, "shown", ["shown", "hidden"]);
  const hidden = menu === "hidden";
  useEffect(() => {
    const html = document.documentElement;
    if (hidden) html.setAttribute("data-hub-menu-hidden", ""); else html.removeAttribute("data-hub-menu-hidden");
    window.dispatchEvent(new Event("resize"));
    return () => html.removeAttribute("data-hub-menu-hidden");
  }, [hidden]);
  return { hidden, hide: () => setMenu("hidden"), show: () => setMenu("shown") };
}

/** On the menu: hides it. */
export function HubMenuHide({ onHide, className = "" }: { onHide: () => void; className?: string }) {
  return <button type="button" onClick={onHide} aria-label="Hide the menu" title="Hide the menu" data-testid="hub-menu-hide"
    className={`hub-menu-hide inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6b6a66] transition hover:bg-[#ebebea] ${className}`}><PanelLeftClose className="h-[18px] w-[18px]" /></button>;
}

/** With the menu hidden: a small button at the top left brings it back. */
export function HubMenuShow({ hidden, onShow }: { hidden: boolean; onShow: () => void }) {
  if (!hidden) return null;
  return <button type="button" onClick={onShow} aria-label="Show the menu" title="Show the menu" data-testid="hub-menu-show" className="hub-menu-show"><PanelLeftOpen className="h-[18px] w-[18px]" /></button>;
}

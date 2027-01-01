// The hub's name at the top of the side menu on a computer or an iPad (the owner, Dec 31, 2026: "on mobile users can
// use this to switch between hubs, make it possible for users on desktop, iPad etc"). Like the phone menu's name
// (PhoneLookMenu.tsx, Dec 20, 2026), a click opens a drop-down with every hub: switch to one, add a hub or a sub-hub.
// It closes when you pick a hub, click outside it or press Escape. Used by LifeHub, FamilyHub and WorkHub.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import HubSwitch, { type HubSwitchCurrent } from "@/components/HubSwitch";

export default function QuietHubTitle({ mark, owner, name, current, canSwitch = true, onHome }: {
  /** The letter in the square. */ mark: string;
  /** "Jermaine’s ", before the name. */ owner: string;
  name: ReactNode; current: HubSwitchCurrent;
  /** Whether this person has other hubs to switch to; without any, the name just goes Home. */ canSwitch?: boolean;
  onHome: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // A rename or delete box the list opens over the page counts as inside.
    const away = (e: PointerEvent) => { const t = e.target as Element; if (box.current && !box.current.contains(t) && !t.closest?.('[role="dialog"], [role="menu"], [role="alertdialog"]')) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return <div ref={box} className="quiet-ws-box">
    <button type="button" onClick={() => (canSwitch ? setOpen((v) => !v) : onHome())} className="quiet-ws" aria-haspopup={canSwitch ? "true" : undefined} aria-expanded={canSwitch ? open : undefined} data-testid="quiet-workspace">
      <span className="quiet-ws-mark" aria-hidden>{mark}</span>
      <span className="truncate"><span className="quiet-ws-owner">{owner}</span>{name}</span>
      <ChevronDown className={`quiet-ws-chev h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
    </button>
    {open && <div className="quiet-ws-drop" role="group" aria-label="Switch hub" data-testid="quiet-workspace-drop" onClick={(e) => { if ((e.target as Element).closest("a[href]")) setOpen(false); }}>
      <HubSwitch current={current} list />
    </div>}
  </div>;
}

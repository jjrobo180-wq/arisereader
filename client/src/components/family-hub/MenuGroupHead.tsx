// Which Plugins menu groups are open (shared/menuGroups.ts), kept on this device and the same in every hub and look.
// Groups start folded, so the menu is a short list of group names; the group of the open plugin is always open.
import { useEffect, useState, type PointerEvent as RPointerEvent } from "react";

/** Props that run `fn` on a tap: as the finger lifts on a touch screen, or on click with a mouse or keyboard.
 *  On the owner's iPhone (Dec 8, 2026, a screen recording) tapping a Plugins menu group lit it up but never opened it:
 *  the tap's click didn't arrive. A finger lifting off the row (pointerup, not cancelled by a scroll) always does. */
let lastTouchTap = 0;
export function tapProps(fn: () => void) {
  return {
    onPointerUp: (e: RPointerEvent) => { if (e.pointerType !== "touch") return; lastTouchTap = Date.now(); fn(); },
    onClick: () => { if (Date.now() - lastTouchTap < 800) return; fn(); },
  };
}
import { MAX_PINS, togglePin } from "@shared/menuGroups";

const KEY = "arise-menu-groups-open";
const EVENT = "arise:menu-groups";
const read = (): Set<string> => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []); } catch { return new Set(); } };

export function useOpenMenuGroups(): [Set<string>, (group: string) => void] {
  const [open, setOpen] = useState(read);
  useEffect(() => { const f = () => setOpen(read()); window.addEventListener(EVENT, f); return () => window.removeEventListener(EVENT, f); }, []);
  const toggle = (group: string) => {
    const next = read();
    if (next.has(group)) next.delete(group); else next.add(group);
    try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* not kept */ }
    setOpen(next); window.dispatchEvent(new Event(EVENT));
  };
  return [open, toggle];
}

const PIN_KEY = "arise-menu-pins:";
const PIN_EVENT = "arise:menu-pins";
const readPins = (hub: string): string[] => { try { const v = JSON.parse(localStorage.getItem(PIN_KEY + hub) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX_PINS) : []; } catch { return []; } };

/** This hub's Pinned plugins (starred, in the order starred), kept on this device and the same on phone and computer. */
export function usePinnedPlugins(hub: string): [string[], (id: string) => void] {
  const [pins, setPins] = useState(() => readPins(hub));
  useEffect(() => { setPins(readPins(hub)); const f = () => setPins(readPins(hub)); window.addEventListener(PIN_EVENT, f); return () => window.removeEventListener(PIN_EVENT, f); }, [hub]);
  const toggle = (id: string) => {
    const next = togglePin(readPins(hub), id);
    if (!next) { window.alert(`Pinned is full: ${MAX_PINS} plugins at most. Unstar one first.`); return; }
    try { localStorage.setItem(PIN_KEY + hub, JSON.stringify(next)); } catch { /* not kept */ }
    setPins(next); window.dispatchEvent(new Event(PIN_EVENT));
  };
  return [pins, toggle];
}

/** The star beside a plugin in the menu: filled when it's in Pinned. */
export function PinStar({ on, label, onToggle, className = "menu-star" }: { on: boolean; label: string; onToggle: () => void; className?: string }) {
  return <button type="button" className={className} aria-pressed={on} aria-label={on ? `Unpin ${label}` : `Pin ${label}`} title={on ? "Unpin" : "Pin"}
    onClick={(e) => { e.stopPropagation(); onToggle(); }} data-testid="menu-pin-star">
    <svg width="15" height="15" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
  </button>;
}

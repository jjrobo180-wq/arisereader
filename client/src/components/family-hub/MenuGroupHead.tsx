// Which Plugins menu groups are open (shared/menuGroups.ts), kept on this device and the same in every hub and look.
// Groups start folded, so the menu is a short list of group names; the group of the open plugin is always open.
import { useEffect, useRef, useState } from "react";

import { MAX_PINS, togglePin } from "@shared/menuGroups";

const KEY = "arise-menu-groups-open";
const EVENT = "arise:menu-groups";
const fromDevice = (): Set<string> => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []); } catch { return new Set(); } };
// Kept in memory first, the device's storage after (Dec 8, 2026): a toggle read the groups back from storage, so when
// the iPhone's storage was full and the save failed, every tap on a group put it straight back to closed.
let openNow: Set<string> | null = null;
const current = () => (openNow ??= fromDevice());

export function useOpenMenuGroups(): [Set<string>, (group: string) => void] {
  const [open, setOpen] = useState(current);
  useEffect(() => { const f = () => setOpen(new Set(current())); window.addEventListener(EVENT, f); return () => window.removeEventListener(EVENT, f); }, []);
  const toggle = (group: string) => {
    const next = new Set(current());
    if (next.has(group)) next.delete(group); else next.add(group);
    openNow = next;
    try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* kept for this visit */ }
    setOpen(next); window.dispatchEvent(new Event(EVENT));
  };
  return [open, toggle];
}

/** Fold every group, after a plugin is opened (the owner, Jan 1, 2027: "auto collapse all the categories after a user
 *  opens a plugin"). */
export function closeAllMenuGroups() {
  openNow = new Set();
  try { localStorage.setItem(KEY, "[]"); } catch { /* kept for this visit */ }
  window.dispatchEvent(new Event(EVENT));
}

const PIN_KEY = "arise-menu-pins:";
const PIN_EVENT = "arise:menu-pins";
const pinsFromDevice = (hub: string): string[] => { try { const v = JSON.parse(localStorage.getItem(PIN_KEY + hub) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX_PINS) : []; } catch { return []; } };
/** Pins in memory first, like the open groups, so a star works even when the device's storage is full. */
const pinsNow = new Map<string, string[]>();
const readPins = (hub: string): string[] => { if (!pinsNow.has(hub)) pinsNow.set(hub, pinsFromDevice(hub)); return pinsNow.get(hub)!; };

/** This hub's Pinned plugins (starred, in the order starred). With `synced` (the hub's saved layout: its pins and a
 *  way to save them) they're kept with the hub on the account, the same on every device and in the iPhone app (Dec 13,
 *  2026: stars kept disappearing because they lived only in this browser's storage). Without it (the phone menu) the
 *  stars are shared with the hub page through memory, and the hub page saves them. */
export function usePinnedPlugins(hub: string, synced?: { pins?: string[]; save: (pins: string[]) => void }): [string[], (id: string) => void] {
  const [pins, setPins] = useState(() => readPins(hub));
  const sync = useRef(synced);
  sync.current = synced;
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  const keep = (next: string[]) => { pinsNow.set(hub, next); try { localStorage.setItem(PIN_KEY + hub, JSON.stringify(next)); } catch { /* kept for this visit */ } };
  useEffect(() => {
    setPins(readPins(hub));
    const f = () => {
      const now = readPins(hub); setPins(now);
      const s = sync.current; if (s && !same(now, s.pins ?? [])) s.save(now);
    };
    window.addEventListener(PIN_EVENT, f); return () => window.removeEventListener(PIN_EVENT, f);
  }, [hub]);
  // The saved stars win over this device's; a hub saved before stars were kept with it takes this device's once.
  const saved = synced?.pins;
  const savedKey = saved ? saved.join("\n") : null;
  useEffect(() => {
    const s = sync.current; if (!s) return;
    const device = readPins(hub);
    if (saved) { if (!same(device, saved)) { keep(saved.slice(0, MAX_PINS)); setPins(saved.slice(0, MAX_PINS)); window.dispatchEvent(new Event(PIN_EVENT)); } }
    else if (device.length) s.save(device);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub, savedKey, !!synced]);
  const toggle = (id: string) => {
    const next = togglePin(readPins(hub), id);
    if (!next) { window.alert(`Pinned is full: ${MAX_PINS} plugins at most. Unstar one first.`); return; }
    keep(next);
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

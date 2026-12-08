// Which Plugins menu groups are open (shared/menuGroups.ts), kept on this device and the same in every hub and look.
// Groups start folded, so the menu is a short list of group names; the group of the open plugin is always open.
import { useEffect, useState } from "react";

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

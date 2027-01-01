// The Shopping list when someone shared their Kitchen with you and you're using theirs (the owner, Jan 1, 2027: "Is
// there a reason why my wife's list isn't showing on mine?"). The Kitchen screen has always shown the owner's copy
// (components/family-hub/SharedApp.tsx), but Tasks › Shopping, Home's Shopping card and the iPhone widget read your
// own LifeHub's list, so after "Use theirs" or "Merge mine into it" they still showed your old one. This gives them
// the shared list instead: theirs, looked at again every 20 seconds while the app is open, and with Edit, what you
// change saved into theirs (only what you changed, so what they add meanwhile stays: server/profileLinks.ts merge3).
import { useCallback, useEffect, useRef, useState } from "react";
import { linksApi, sharedChoice } from "@/lib/profileLinks";
import { cleanFamily, emptyFamily, type GroceryItem } from "@shared/familyHub";

/** The Kitchen's share is kept under this section (shared/sharedApps.ts, "life:meals"). */
const SECTION = "kitchen";

export type SharedShopping = {
  /** Whose list it is, when it's someone else's. */
  owner: string | null;
  groceries: GroceryItem[];
  setGroceries: (update: (g: GroceryItem[]) => GroceryItem[]) => void;
};

/** The owner's id when this device uses someone's shared Kitchen ("mine", or nothing picked: null). */
const chosenOwner = (): number | null => { const v = Number(sharedChoice(SECTION)); return Number.isInteger(v) && v > 0 ? v : null; };

export function useSharedShopping(token: string | null | undefined, own: GroceryItem[], setOwn: (update: (g: GroceryItem[]) => GroceryItem[]) => void, on = true, say?: (m: string) => void): SharedShopping {
  const [ownerId, setOwnerId] = useState<number | null>(() => (on ? chosenOwner() : null));
  useEffect(() => {
    const f = () => setOwnerId(on ? chosenOwner() : null);
    f();
    window.addEventListener("arise-shared-choice", f);
    return () => window.removeEventListener("arise-shared-choice", f);
  }, [on]);
  const [host, setHost] = useState<{ owner: string; edit: boolean; slice: Record<string, unknown>; groceries: GroceryItem[] } | null>(null);
  const waiting = useRef(false);
  const load = useCallback(async () => {
    if (!ownerId || !token || waiting.current) return;
    try {
      const r = await linksApi(token).appGet(ownerId, SECTION);
      if (waiting.current) return;
      setHost({ owner: r.owner, edit: r.access === "edit", slice: r.slice, groceries: cleanFamily({ ...emptyFamily(), ...r.slice }).groceries });
    } catch { setHost(null); } // not shared any more, or offline: your own list
  }, [ownerId, token]);
  useEffect(() => {
    setHost(null);
    if (!ownerId || !token) return;
    void load();
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 20_000);
    const vis = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [ownerId, token, load]);

  const setShared = useCallback((update: (g: GroceryItem[]) => GroceryItem[]) => {
    if (!host || !ownerId || !token) return;
    if (!host.edit) { say?.(`${host.owner} shared their Kitchen to look at. Ask them for Edit to change the list.`); return; }
    const next = update(host.groceries);
    if (next === host.groceries) return;
    setHost({ ...host, groceries: next });
    waiting.current = true;
    linksApi(token).appPut(ownerId, SECTION, { ...host.slice, groceries: next }, host.slice)
      .then((r) => setHost((h) => (h ? { ...h, slice: r.slice, groceries: cleanFamily({ ...emptyFamily(), ...r.slice }).groceries } : h)))
      .catch((e: Error) => { say?.(e.message || "Couldn't save the shopping list. Try again."); void load(); })
      .finally(() => { waiting.current = false; });
  }, [host, ownerId, token, say, load]);

  return host ? { owner: host.owner, groceries: host.groceries, setGroceries: setShared } : { owner: null, groceries: own, setGroceries: setOwn };
}

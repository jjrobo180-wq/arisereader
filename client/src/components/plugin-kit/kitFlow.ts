// Arise Link inside a hub (Dec 2, 2026): the hub tells the mini plugins who its people are (WorkHub: students and
// class rosters; LifeHub and FamilyHub: the family) and which list plugins it has, so a plugin can fill a Student
// box from that list and send a row to another plugin. A tiny shared store, since plugins open from many places.
import { useEffect, useSyncExternalStore } from "react";

type Flow = { people: string[]; lists: string[] };
let flow: Flow = { people: [], lists: [] };
const subs = new Set<() => void>();
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** A hub says who its people are and which plugins it has (call while the hub is open). */
export function useKitFlowSource(people: string[], lists: string[]) {
  const key = people.join("\u0001") + "\u0002" + lists.join("\u0001");
  useEffect(() => {
    if (same(flow.people, people) && same(flow.lists, lists)) return;
    flow = { people, lists };
    subs.forEach((f) => f());
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
export function useKitFlow(): Flow {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => flow, () => flow);
}

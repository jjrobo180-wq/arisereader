// Arise LifeHub: how a family arranges the hub, chosen in Customize or on Home itself. The same choices as
// WorkHub's (shared/hubLayout.ts): where the phone menu sits, how it closes, and Home's parts in order and size.
import { cleanAnyLayout, splitStats, type AnyLayout } from "./hubLayout";

/** The parts of LifeHub's Home, in the order they start in. Every card on Home is one of them, so each one can be
 *  held and dragged to a new place (the owner, Dec 13, 2026: "Make all these movable widgets"). The bulletin board,
 *  the recap and Health & Fitness used to sit above the parts, fixed; the quick counts were one part of four tiles. */
export const LIFE_PARTS = [
  { id: "bulletins", label: "Family bulletin board" },
  { id: "recap", label: "Recap" },
  { id: "fitness", label: "Health & Fitness" },
  { id: "greeting", label: "Today's greeting" },
  { id: "widgets", label: "Widgets" },
  { id: "stat-tasks", label: "Tasks due" },
  { id: "stat-chores", label: "Chores left today" },
  { id: "stat-events", label: "Events today" },
  { id: "stat-bills", label: "Bills due this week" },
  { id: "agenda", label: "Today's agenda" },
  // The shopping list, on everyone's Home from the start (the owner, Jan 1, 2027; components/family-hub/ShoppingCard.tsx).
  { id: "shopping", label: "Shopping list" },
  { id: "chores", label: "Chores" },
  { id: "polls", label: "Open polls" },
  { id: "trip", label: "Next trip" },
  { id: "mood", label: "Mood" },
  { id: "goals", label: "Goals" },
  { id: "health", label: "Food & fitness" },
  { id: "stars", label: "Kids' stars" },
  { id: "bills", label: "Bills due" },
  { id: "notes", label: "Pinned notes" },
  { id: "links", label: "My link page" },
] as const;
export type LifePart = (typeof LIFE_PARTS)[number]["id"];
/** The four quick counts, each its own card now (they were the one "stats" part). */
export const LIFE_STATS = ["stat-tasks", "stat-chores", "stat-events", "stat-bills"] as const;

export type LifeLayout = AnyLayout & { home: LifePart[]; homeHidden: LifePart[] };

/** LifeHub starts with the floating tab bar on a phone, same as WorkHub (see cleanAnyLayout for the one-time move).
 *  `pinnable`: installed Kit-plugin/Notes-app ids (see pinId in hubLayout.ts) that may be pinned to Home. */
export const cleanLifeLayout = (raw: unknown, pinnable: readonly string[] = []): LifeLayout =>
  cleanAnyLayout(splitStats(raw, LIFE_STATS), LIFE_PARTS.map((p) => p.id), { menuSide: "tabs", menuClose: "button", homeHidden: ["widgets"] }, pinnable) as LifeLayout;

/** LifeHub has no family bulletin board (it's FamilyHub's), so its Home leaves that part out of view and out
 *  of Edit Home, where it showed as an empty "Nothing here right now" card. Saving puts the part back where it
 *  was, so the saved order keeps its spot. */
export function hidePart<L extends { home: string[]; homeHidden: string[] }>(layout: L, id: string): L {
  return { ...layout, home: layout.home.filter((x) => x !== id), homeHidden: layout.homeHidden.filter((x) => x !== id) } as L;
}
export function keepPart<L extends { home: string[]; homeHidden: string[] }>(before: L, next: L, id: string): L {
  const put = (list: string[], was: string[]) => {
    const at = was.indexOf(id);
    if (at < 0 || list.includes(id)) return list;
    const out = [...list];
    out.splice(Math.min(at, out.length), 0, id);
    return out;
  };
  return { ...next, home: put(next.home, before.home), homeHidden: put(next.homeHidden, before.homeHidden) } as L;
}

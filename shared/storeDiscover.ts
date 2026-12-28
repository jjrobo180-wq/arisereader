// The phone store's Discover page (the owner picked design 1 of 5, Dec 19, 2026): a magazine-style home with the
// Plugin of the day, a "sell on Arise" card, a seasonal collection or two, a Premium spotlight and the Arcade.
// This file picks the collections; client/src/components/plugin-store/PluginStore.tsx draws them.
//
// A collection names Plugin Kit plugins by their kit id ("winter-prep") or other plugins without the hub ("fit-water"); in the store they are "<hub>-kit-<id>" in
// whichever hub is open, so the same collection works in LifeHub, FamilyHub and WorkHub. A collection shows only
// when at least two of its plugins are in the open hub's store, and a seasonal one only in its months.

export type DiscoverCollection = {
  id: string;
  /** The small line above the title. */
  eyebrow: string;
  title: string;
  /** One line under the title, or "". */
  blurb: string;
  /** Plugin Kit ids, or whole store ids, in the order they show. */
  ids: readonly string[];
  /** Months it shows in, 0 = January. None: all year. */
  months?: readonly number[];
};

export const DISCOVER_COLLECTIONS: readonly DiscoverCollection[] = [
  { id: "new-year", eyebrow: "New year, new habits", title: "Start a streak you'll keep", blurb: "One tap a day, and a chart that shows you're doing it.", ids: ["fit-water", "fit-steps", "no-spend"], months: [0, 1] },
  { id: "spring", eyebrow: "Collection", title: "Spring reset", blurb: "Clean out, plant something, sell what you don't need.", ids: ["spring-cleaning", "garden", "donate-sell"], months: [2, 3, 4] },
  { id: "summer", eyebrow: "Collection", title: "Summer trips", blurb: "Packed and ready before you leave the driveway.", ids: ["road-trip", "camping", "beach-day", "travel-ideas"], months: [5, 6, 7] },
  { id: "school", eyebrow: "Collection", title: "Back to school", blurb: "Supplies, rides and every practice in one place.", ids: ["back-to-school", "carpool", "kid-activities", "library-books"], months: [7, 8] },
  // The owner, Dec 20, 2026: the first collection is the Premium work plugins, the second the Premium fitness ones
  // (in place of "Ready for winter" and "Quick wins for class", which follow when a hub lacks them).
  { id: "office", eyebrow: "Premium", title: "Get work done", blurb: "Docs, slides, spreadsheets and designs, made for your phone.", ids: ["office-doc", "office-slides", "office-sheet", "office-design"] },
  { id: "fitness", eyebrow: "Premium", title: "Health & fitness", blurb: "Water, sleep, medicine and your cycle, tracked in one place.", ids: ["fit-water", "fit-sleep", "fit-meds", "fit-period"] },
  { id: "teachers", eyebrow: "For teachers", title: "Quick wins for class", blurb: "Keep the room calm and moving.", ids: ["brain-breaks", "group-maker", "student-picker", "management-tips"] },
  { id: "home", eyebrow: "Collection", title: "Run the house", blurb: "What you own, who's driving and what to clear out.", ids: ["home-inventory", "carpool", "no-spend", "donate-sell"] },
];

/** The store plugin a collection id means in this list: the whole id, else the kit plugin "<hub>-kit-<id>", else
 *  "<hub>-<id>" (a Health & Fitness tracker is "fit-water", "life-fit-water" in the store). */
export function findInStore<T extends { id: string }>(list: readonly T[], id: string): T | undefined {
  return list.find((p) => p.id === id) ?? list.find((p) => p.id.endsWith(`-kit-${id}`)) ?? list.find((p) => p.id.replace(/^(life|work)-/, "") === id);
}

/** The collections to show this month, each with its plugins found in the open hub's store (at least two each),
 *  seasonal ones first, at most `max`. */
export function discoverCollections<T extends { id: string }>(list: readonly T[], month: number, max = 2, from: readonly DiscoverCollection[] = DISCOVER_COLLECTIONS): { c: DiscoverCollection; items: T[] }[] {
  // `from`: the admin's rows from the server (shared/storeLayout.ts), else the built-in ones.
  const ready = from
    .filter((c) => !c.months || c.months.includes(month))
    .map((c) => ({ c, items: c.ids.map((id) => findInStore(list, id)).filter((p): p is T => !!p) }))
    .filter((x) => x.items.length >= 2);
  return [...ready.filter((x) => x.c.months), ...ready.filter((x) => !x.c.months)].slice(0, max);
}

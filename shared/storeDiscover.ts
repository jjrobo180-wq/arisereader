// The Plugin Store's Home (client/src/components/plugin-store/PluginStore.tsx draws it as movie posters): the big
// poster and the rows under it. The admin can change them on the server with no app build (shared/storeLayout.ts).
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

/** The big poster at the top. */
export const DISCOVER_TOP = "sports";
/** The rows on the store's Home (the owner picked design 22, "Movie posters", Dec 29, 2026). A season's row comes third. */
export const DISCOVER_COLLECTIONS: readonly DiscoverCollection[] = [
  { id: "new-year", eyebrow: "New year, new habits", title: "Start a streak you'll keep", blurb: "One tap a day, and a chart that shows you're doing it.", ids: ["fit-water", "fit-workouts", "no-spend"], months: [0, 1] },
  { id: "spring", eyebrow: "Collection", title: "Spring reset", blurb: "Clean out, plant something, sell what you don't need.", ids: ["spring-cleaning", "garden", "donate-sell"], months: [2, 3, 4] },
  { id: "summer", eyebrow: "Collection", title: "Summer trips", blurb: "Packed and ready before you leave the driveway.", ids: ["road-trip", "camping", "beach-day", "travel-ideas"], months: [5, 6, 7] },
  { id: "school", eyebrow: "Collection", title: "Back to school", blurb: "Supplies, rides and every practice in one place.", ids: ["back-to-school", "carpool", "kid-activities", "library-books"], months: [7, 8] },
  { id: "picks", eyebrow: "Picked by Arise", title: "Picked by Arise", blurb: "", ids: ["game-haven-city", "weather", "kitchen", "fit-workouts", "chores", "jokes", "moneyhub", "brain-breaks", "student-picker", "group-maker"] },
  { id: "games", eyebrow: "Arise Arcade", title: "Games", blurb: "", ids: ["game-four", "game-aurora-racers", "game-word-tiles", "game-memory", "game-checkers", "game-gofish", "game-seabattle"] },
  { id: "home", eyebrow: "Home", title: "At home", blurb: "", ids: ["trips", "pets", "homehub", "home-inventory", "carpool", "donate-sell", "garden"] },
  { id: "good", eyebrow: "Health", title: "Feel good", blurb: "", ids: ["fit-sleep", "fit-water", "fit-breathe", "goals", "inspire", "pro-calm-corner", "pro-sounds"] },
  { id: "work", eyebrow: "Work", title: "Get work done", blurb: "", ids: ["office-doc", "office-sheet", "office-slides", "office-design", "pdf", "notetaker", "scan"] },
  { id: "teachers", eyebrow: "For teachers", title: "For class", blurb: "", ids: ["management-tips", "field-trips", "class-jobs", "ai-rubric"] },
];

/** The store plugin a collection id means in this list: the whole id, else the kit plugin "<hub>-kit-<id>", else
 *  "<hub>-<id>" (a Health & Fitness tracker is "fit-water", "life-fit-water" in the store). */
export function findInStore<T extends { id: string }>(list: readonly T[], id: string): T | undefined {
  return list.find((p) => p.id === id) ?? list.find((p) => p.id.endsWith(`-kit-${id}`)) ?? list.find((p) => p.id.replace(/^(life|work)-/, "") === id);
}

/** The collections to show this month, each with its plugins found in the open hub's store (at least two each),
 *  seasonal ones first, at most `max`. */
export function discoverCollections<T extends { id: string }>(list: readonly T[], month: number, max = 2, from: readonly DiscoverCollection[] = DISCOVER_COLLECTIONS, keepOrder = false): { c: DiscoverCollection; items: T[] }[] {
  // `from`: the admin's rows from the server (shared/storeLayout.ts), else the built-in ones.
  const ready = from
    .filter((c) => !c.months || c.months.includes(month))
    .map((c) => ({ c, items: c.ids.map((id) => findInStore(list, id)).filter((p): p is T => !!p) }))
    .filter((x) => x.items.length >= 2);
  if (keepOrder) return ready.slice(0, max);
  return [...ready.filter((x) => x.c.months), ...ready.filter((x) => !x.c.months)].slice(0, max);
}

/** The admin's layouts saved before the posters were drawn for the old Discover page, so Home starts from its own. */
const POSTERS_SINCE = Date.UTC(2026, 11, 30, 2, 50);
/** The saved layout the store really uses: one saved before the posters is ignored. "Edit the store" opens on this
 *  too, so the editor and the store always match (the owner, Dec 30, 2026: "make sure the edit plugin works and is in
 *  sync"). */
export function liveLayout<L extends { at?: number }>(layout: L | null | undefined): L | Record<string, never> { return layout && (layout.at ?? 0) > POSTERS_SINCE ? layout : {}; }

/** Why a row is or isn't on Home in this hub this month, for "Edit the store". */
export function rowStatus<T extends { id: string }>(list: readonly T[], c: Pick<DiscoverCollection, "ids" | "months">, month: number): { on: boolean; text: string } {
  const found = c.ids.filter((id) => findInStore(list, id)).length;
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (found < 2) return { on: false, text: `Hidden here: needs at least 2 plugins this hub has (${found} now)` };
  if (c.months?.length && !c.months.includes(month)) return { on: false, text: `Shows only in ${c.months.map((m) => names[m]).join(", ")}` };
  return { on: true, text: c.months?.length ? `Showing now (${c.months.map((m) => names[m]).join(", ")})` : "Showing now, all year" };
}

/** Home: the big poster and the rows, from the admin's saved layout (shared/storeLayout.ts) or the built-in one.
 *  When the admin saved their own rows, keep their exact order. For the built-in rows, a season's row goes after
 *  the first two, so Home always opens on the same things. "For class" shows in WorkHub. */
export function storeFront<T extends { id: string; hub?: string }>(list: readonly T[], month: number, layout: { top?: string; rows?: number; collections?: readonly DiscoverCollection[]; at?: number } = {}): { hero: T | undefined; rows: { id: string; title: string; items: T[] }[] } {
  const l = liveLayout(layout);
  const own = !!l.collections?.length;
  const all = discoverCollections(list, month, 99, own ? l.collections! : DISCOVER_COLLECTIONS.filter((c) => c.id !== "teachers" || list.some((p) => p.id.startsWith("work-"))), own);
  const steady = all.filter((x) => !x.c.months), season = all.filter((x) => x.c.months);
  const rows = (own ? all : [...steady.slice(0, 2), ...season, ...steady.slice(2)]).slice(0, l.rows ?? 12);
  return { hero: (l.top ? findInStore(list, l.top) : undefined) ?? findInStore(list, DISCOVER_TOP) ?? rows[0]?.items[0], rows: rows.map((x) => ({ id: x.c.id, title: x.c.title, items: x.items })) };
}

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

/** Each collection's own color, mixed softly into the store's card color, so it works in light and dark
 *  ("Picked collections", design 15 of 20, the owner, Dec 29, 2026). Rows the admin adds take the next color. */
const TONES = ["#7c5cfc", "#f97316", "#0d9488", "#0284c7", "#ca8a04", "#db2777"] as const;
const TONE: Readonly<Record<string, string>> = { "game-night": TONES[0], "game-day": TONES[1], office: TONES[2], fitness: TONES[3], house: TONES[4], "new-year": TONES[5] };
export const collectionTone = (id: string, i: number): string => TONE[id] ?? TONES[i % TONES.length];

export const DISCOVER_COLLECTIONS: readonly DiscoverCollection[] = [
  { id: "new-year", eyebrow: "New year, new habits", title: "Start a streak you'll keep", blurb: "One tap a day, and a chart that shows you're doing it.", ids: ["fit-water", "fit-steps", "no-spend"], months: [0, 1] },
  { id: "spring", eyebrow: "Collection", title: "Spring reset", blurb: "Clean out, plant something, sell what you don't need.", ids: ["spring-cleaning", "garden", "donate-sell"], months: [2, 3, 4] },
  { id: "summer", eyebrow: "Collection", title: "Summer trips", blurb: "Packed and ready before you leave the driveway.", ids: ["road-trip", "camping", "beach-day", "travel-ideas"], months: [5, 6, 7] },
  { id: "school", eyebrow: "Collection", title: "Back to school", blurb: "Supplies, rides and every practice in one place.", ids: ["back-to-school", "carpool", "kid-activities", "library-books"], months: [7, 8] },
  // "Picked collections" (the owner picked design 15 of 20, Dec 29, 2026): fun first, then work, health and the house.
  { id: "game-night", eyebrow: "Arise Arcade", title: "Game night", blurb: "Everybody plays, no board needed.", ids: ["game-four", "game-gofish", "game-word-tiles", "game-memory"] },
  { id: "game-day", eyebrow: "Sports", title: "Game day", blurb: "Scores, snacks and who is coming over.", ids: ["sports", "ai-party-plan", "party-guests"] },
  // The owner, Dec 20, 2026: the first collection is the Premium work plugins, the second the Premium fitness ones
  // (in place of "Ready for winter" and "Quick wins for class", which follow when a hub lacks them).
  { id: "office", eyebrow: "Premium", title: "Get work done", blurb: "Docs, slides, spreadsheets and designs, made for your phone.", ids: ["office-doc", "office-slides", "office-sheet", "office-design"] },
  { id: "fitness", eyebrow: "Health", title: "Health & fitness", blurb: "Water, sleep, medicine and workouts.", ids: ["fit-water", "fit-sleep", "fit-meds", "fit-workouts"] },
  { id: "house", eyebrow: "Home", title: "Run the house", blurb: "Dinner, chores, money and upkeep.", ids: ["kitchen", "chores", "moneyhub", "homehub"] },
  { id: "teachers", eyebrow: "For teachers", title: "Quick wins for class", blurb: "Keep the room calm and moving.", ids: ["brain-breaks", "group-maker", "student-picker", "management-tips"] },
  { id: "home", eyebrow: "Collection", title: "Clear the clutter", blurb: "What you own, who's driving and what to clear out.", ids: ["home-inventory", "carpool", "no-spend", "donate-sell"] },
];

/** How many collections Discover shows when the admin hasn't set a number (shared/storeLayout.ts): the five picked
 *  ones, plus the season's. */
export const discoverRows = (month: number): number => 5 + DISCOVER_COLLECTIONS.filter((c) => c.months?.includes(month)).length;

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

// ── "Movie posters" (design 22 of 35, the owner, Dec 29, 2026) ──
// The store's other front page, to try beside the collections: one big poster, then rows of posters.
export const POSTER_HERO = "sports";
export const POSTER_ROWS: readonly { id: string; title: string; ids: readonly string[] }[] = [
  { id: "picks", title: "Picked by Arise", ids: ["game-haven-city", "weather", "kitchen", "fit-workouts", "chores", "jokes", "moneyhub"] },
  { id: "games", title: "Games", ids: ["game-four", "game-aurora-racers", "game-word-tiles", "game-memory", "game-checkers", "game-gofish", "game-seabattle"] },
  { id: "home", title: "At home", ids: ["trips", "pets", "homehub", "home-inventory", "carpool", "donate-sell", "garden"] },
  { id: "good", title: "Feel good", ids: ["fit-sleep", "fit-water", "fit-breathe", "goals", "inspire", "pro-calm-corner", "pro-sounds"] },
  { id: "work", title: "Get work done", ids: ["office-doc", "office-sheet", "office-slides", "office-design", "pdf", "notetaker", "scan"] },
];
export function posterFront<T extends { id: string }>(list: readonly T[]): { hero: T | undefined; rows: { id: string; title: string; items: T[] }[] } {
  const rows = POSTER_ROWS.map((r) => ({ id: r.id, title: r.title, items: r.ids.map((id) => findInStore(list, id)).filter((p): p is T => !!p) })).filter((r) => r.items.length >= 2);
  return { hero: findInStore(list, POSTER_HERO) ?? rows[0]?.items[0], rows };
}

/** The plugins every front page leads with, most fun first. Picked by Arise, not a ranking. */
export const FRONT_TOP: readonly string[] = ["sports", "game-haven-city", "weather", "kitchen", "game-four", "fit-workouts", "chores", "jokes", "moneyhub", "game-word-tiles"];
/** Which plugin leads each front page, so no two open on the same picture. */
export const FRONT_LEAD: Readonly<Record<string, string>> = { covers: "game-aurora-racers", daylight: "game-checkers", mosaic: "game-aurora-racers", deck: "fit-sleep", thumbs: "game-seabattle", blue: "weather" };
export function frontTop<T extends { id: string }>(list: readonly T[], front: string): T[] {
  const lead = FRONT_LEAD[front];
  return Array.from(new Set([...(lead ? [lead] : []), ...FRONT_TOP])).map((id) => findInStore(list, id)).filter((p): p is T => !!p);
}

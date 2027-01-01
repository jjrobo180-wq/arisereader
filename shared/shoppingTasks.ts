// Shopping in Tasks (the owner, Jan 1, 2027: "the kindle shopping list to family hub is extremely difficult- right now
// it's under the kitchen plugin … add a category in tasks for shopping/groceries that syncs to kindle and shows up as a
// preinstalled widget"). The hub's grocery list (family.groceries, the one Kitchen and the Kindle fridge screen already
// use) shows in Tasks as a Shopping list, in LifeHub and FamilyHub, with no plugin to add. Picking Shopping shows the
// groceries as to-dos: add one, tick it off when it's bought, rename it, delete it. It's the same list, so the Kindle
// (server/kindle.ts), Kitchen and Home's Shopping card (components/family-hub/ShoppingCard.tsx) all show the change.
import type { GroceryItem } from "./familyHub";
import { guessAisle } from "./lifePlugins";
import type { Task } from "./teacherHub";

export const SHOPPING_LIST_ID = "shopping";
export const SHOPPING_LIST = { id: SHOPPING_LIST_ID, name: "Shopping", color: "#36b6a5" } as const;
const PREFIX = "g:";

/** The groceries as to-dos of the Shopping list: never due, done once bought, the amount in the note. */
export function groceryTasks(groceries: readonly GroceryItem[]): Task[] {
  return groceries.map((g): Task => ({ id: PREFIX + g.id, title: g.name, dueDate: "", recurring: "", done: g.checked, listId: SHOPPING_LIST_ID, ...(g.qty ? { notes: g.qty } : {}) }));
}

/** The grocery list after the Tasks screen changed the Shopping list's to-dos from `was` to `next`. With `full` (the
 *  Shopping list was open, so every grocery was there), one missing from `next` was deleted; otherwise only new ones
 *  put on the Shopping list (from the add box with Shopping picked) are added, and the rest stay as they are. */
export function applyShoppingTasks(groceries: readonly GroceryItem[], was: readonly Task[], next: readonly Task[], makeId: () => string, full: boolean): GroceryItem[] {
  if (was === next) return groceries as GroceryItem[];
  const mine = next.filter((t) => t.listId === SHOPPING_LIST_ID && !t.archived);
  const byId = new Map(groceries.map((g) => [PREFIX + g.id, g]));
  const out: GroceryItem[] = [];
  const seen = new Set<string>();
  for (const t of mine) {
    const name = t.title.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!name) continue;
    const had = byId.get(t.id);
    if (had) {
      seen.add(had.id);
      const qty = (t.notes ?? "").trim().slice(0, 20);
      out.push(had.name === name && had.checked === t.done && had.qty === qty ? had : { ...had, name, qty, checked: t.done, ...(had.name !== name ? { aisle: guessAisle(name) } : {}) });
    } else {
      out.push({ id: t.id.startsWith(PREFIX) ? t.id.slice(PREFIX.length) : makeId(), name, qty: (t.notes ?? "").trim().slice(0, 20), aisle: guessAisle(name), checked: t.done });
    }
  }
  if (!full) return [...groceries.map((g) => out.find((o) => o.id === g.id) ?? g), ...out.filter((o) => !byId.has(PREFIX + o.id))];
  // Keep the list's own order: the ones still there where they were, new ones at the end.
  const kept = groceries.filter((g) => seen.has(g.id)).map((g) => out.find((o) => o.id === g.id)!);
  return [...kept, ...out.filter((o) => !byId.has(PREFIX + o.id))];
}

/** Adds one grocery (Home's Shopping card, the Kindle's add box): a repeat that's still to buy is left alone, and one
 *  already bought goes back on the list. */
export function addGrocery(groceries: readonly GroceryItem[], name: string, makeId: () => string): GroceryItem[] {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!clean) return groceries as GroceryItem[];
  const same = groceries.find((g) => g.name.toLowerCase() === clean.toLowerCase());
  if (same) return same.checked ? groceries.map((g) => (g === same ? { ...g, checked: false } : g)) : (groceries as GroceryItem[]);
  return [...groceries, { id: makeId(), name: clean, qty: "", aisle: guessAisle(clean), checked: false }];
}

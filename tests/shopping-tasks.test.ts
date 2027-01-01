// Shopping in Tasks and on Home, the same list as the Kindle's and Kitchen's (the owner, Jan 1, 2027).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHOPPING_LIST_ID, addGrocery, applyShoppingTasks, groceryTasks } from "../shared/shoppingTasks";
import { LIFE_PARTS, cleanLifeLayout } from "../shared/lifeLayout";
import type { GroceryItem } from "../shared/familyHub";
import { BUILT_IN_WIDGETS, premiumCard, premiumWidget } from "../shared/premiumWidgets";
import { emptyFamily } from "../shared/familyHub";

const read = (f: string) => readFileSync(f, "utf8");
const G = (id: string, name: string, checked = false, qty = ""): GroceryItem => ({ id, name, qty, aisle: "", checked });
let n = 0; const makeId = () => `new${++n}`;

test("the groceries are the Shopping list's to-dos: never due, done once bought, the amount in the note", () => {
  const t = groceryTasks([G("a", "Milk", false, "2"), G("b", "Eggs", true)]);
  assert.deepEqual(t.map((x) => [x.id, x.title, x.done, x.listId, x.dueDate, x.notes ?? ""]), [["g:a", "Milk", false, SHOPPING_LIST_ID, "", "2"], ["g:b", "Eggs", true, SHOPPING_LIST_ID, "", ""]]);
});

test("with the Shopping list open: tick one off, rename one, delete one, add one", () => {
  const list = [G("a", "Milk"), G("b", "Eggs"), G("c", "Bread")];
  const was = groceryTasks(list);
  const next = [{ ...was[0], done: true }, { ...was[1], title: "Brown eggs" }, { id: "t9", title: "Apples", dueDate: "", recurring: "", done: false, listId: SHOPPING_LIST_ID }];
  const out = applyShoppingTasks(list, was, next, makeId, true);
  assert.deepEqual(out.map((g) => [g.name, g.checked]), [["Milk", true], ["Brown eggs", false], ["Apples", false]]);
  assert.equal(out[0].id, "a"); assert.ok(out[2].aisle, "its aisle is guessed");
  assert.equal(applyShoppingTasks(list, was, was, makeId, true), list, "nothing changed, nothing new");
});

test("with another list open, groceries are never touched, and one added with Shopping picked still goes on the list", () => {
  const list = [G("a", "Milk")];
  const out = applyShoppingTasks(list, [], [{ id: "t1", title: "Rice", dueDate: "", recurring: "", done: false, listId: SHOPPING_LIST_ID }], makeId, false);
  assert.deepEqual(out.map((g) => g.name), ["Milk", "Rice"]);
  assert.deepEqual(applyShoppingTasks(list, [], [{ id: "t2", title: "Call mom", dueDate: "", recurring: "", done: false }], makeId, false), list);
});

test("adding from Home: a repeat still to buy is left alone, one already bought goes back on", () => {
  const list = [G("a", "Milk"), G("b", "Eggs", true)];
  assert.equal(addGrocery(list, " milk ", makeId), list);
  assert.deepEqual(addGrocery(list, "eggs", makeId).map((g) => g.checked), [false, false]);
  assert.deepEqual(addGrocery(list, "Butter", makeId).map((g) => g.name), ["Milk", "Eggs", "Butter"]);
});

test("Tasks shows it as a Shopping list in LifeHub and FamilyHub, with no plugin to add", () => {
  const s = read("client/src/components/family-hub/LifeTasksScreen.tsx");
  assert.match(s, /taskLists: \[\.\.\.\(w\.taskLists \?\? \[\]\), \{ \.\.\.SHOPPING_LIST \}\]/);
  assert.match(s, /tasks: open \? \[\.\.\.w\.tasks, \.\.\.groceryTasks\(shared \? shared\.groceries : d\.family\.groceries\)\] : w\.tasks/);
  assert.match(s, /applyShoppingTasks\(previous\.family\.groceries, was\.tasks, next\.tasks, makeId, open\)/);
});

test("Home has the Shopping card from the start, and it opens the Shopping list", () => {
  assert.ok(LIFE_PARTS.some((p) => p.id === "shopping"));
  const old = cleanLifeLayout({ home: ["greeting", "agenda", "chores"], homeHidden: [] });
  assert.ok(old.home.includes("shopping") && !old.homeHidden.includes("shopping"), "added to a layout saved before it existed, and shown");
  assert.equal(old.home.indexOf("shopping"), old.home.indexOf("agenda") + 1);
  assert.match(read("client/src/components/family-hub/FamilyHome.tsx"), /shopping: <ShoppingCard groceries=\{shopping\?\.owner \? shopping\.groceries : family\.groceries\}/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /openShopping=\{\(\) => \{ setSelectedList\(SHOPPING_LIST_ID\); goSection\("tasks"\); \}\}/);
});

test("the Kindle calls it Shopping too", () => {
  const k = read("server/kindle.ts");
  assert.match(k, /tab\("grocery", "\/kindle\/grocery", "Shopping"\)/);
  assert.match(k, /addForm\(c, "grocery", "Add to shopping"\)/);
});

test("an iPhone Home Screen widget for the Shopping list, built in to LifeHub and FamilyHub, that opens the list", () => {
  const w = premiumWidget("shopping")!;
  assert.ok(w && BUILT_IN_WIDGETS.includes("shopping"));
  assert.equal(w.sizes, "smlk");
  const x = { hub: "family" as const, today: "2027-01-01", now: Date.parse("2027-01-01T17:00:00Z"), feeds: {}, family: { ...emptyFamily(), groceries: [G("a", "Milk", false, "2"), G("b", "Eggs"), G("c", "Bread", true)] } };
  const c = premiumCard("shopping", x as any);
  assert.deepEqual([c.value, c.unit, c.title, c.rows?.map((r) => r.t)], ["2", "to buy", "Milk", ["Milk", "Eggs"]]);
  assert.ok(premiumCard("shopping", { ...x, family: { ...emptyFamily(), groceries: [] } } as any).empty, "says how to start when there's nothing to buy");
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /map\(\(p\) => premiumKeyOf\(p\.id\)\), "shopping"\],/);
  assert.match(life, /openPluginNow\.current = \(key\) => \{ if \(key === "shopping"\) \{ closeApps\(\); setStore\(false\); setSelectedList\(SHOPPING_LIST_ID\); goSection\("tasks"\); return; \}/);
});

test("using someone's shared Kitchen, the Shopping list everywhere is theirs (the owner, Jan 1, 2027)", () => {
  const lib = read("client/src/lib/sharedShopping.ts");
  assert.match(lib, /linksApi\(token\)\.appGet\(ownerId, SECTION\)/);
  assert.match(lib, /linksApi\(token\)\.appPut\(ownerId, SECTION, \{ \.\.\.host\.slice, groceries: next \}, host\.slice\)/); // only what changed, against their copy
  assert.match(lib, /window\.setInterval\(\(\) => \{ if \(document\.visibilityState === "visible"\) void load\(\); \}, 20_000\)/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /const sharedShopping = useSharedShopping\(token, family\.groceries, [^\n]*!familySpace && !custom, setMessage\);/);
  assert.match(life, /family: sharedShopping\.owner \? \{ \.\.\.family, groceries: sharedShopping\.groceries \} : family/); // the widget
  assert.match(life, /<LifeTasksScreen onBack=\{\(\) => goSection\("home"\)\} shared=\{sharedShopping\.owner \? sharedShopping : null\}/);
  assert.match(life, /shopping=\{sharedShopping\} /);
  assert.ok(life.indexOf("useSharedShopping(token") < life.indexOf('if (!user) return <Redirect to="/signin" replace />;'), "above the early returns");
  assert.match(read("client/src/components/family-hub/LifeTasksScreen.tsx"), /if \(shared\) \{ const g = shared\.groceries; const out = applyShoppingTasks\(g, was\.tasks, next\.tasks, makeId, open\); if \(out !== g\) shared\.setGroceries\(\(\) => out\); return after; \}/);
});

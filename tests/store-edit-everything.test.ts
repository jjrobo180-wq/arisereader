// "Edit the store" changes everything in the store, right in the store (the owner, Jan 1, 2027), and the Super apps
// shelf is called "Premium Plugins by Arise".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanStoreLayout, editedPlugins, editedSections, nudge, shelfName } from "../shared/storeLayout";

const plugins = [
  { id: "a", name: "A", tagline: "a", color: "#111111", shelf: "Family", tier: "mini" },
  { id: "b", name: "B", tagline: "b", color: "#222222", shelf: "Kitchen", tier: "mini" },
  { id: "c", name: "C", tagline: "c", color: "#333333", shelf: "Family", tier: "mini" },
  { id: "d", name: "D", tagline: "d", color: "#444444", shelf: "Super apps", tier: "premium" },
  { id: "e", name: "E", tagline: "e", color: "#555555", shelf: "Family", tier: "mini" },
];
const shelvesOf = (p: { tier: string }) => (p.tier === "premium" ? ["Super apps", "Goals"] : ["Family", "Kitchen"]);

test("Super apps is shown as Premium Plugins by Arise, and the admin can rename any shelf or category", () => {
  assert.equal(shelfName("Super apps", {}), "Premium Plugins by Arise");
  assert.equal(shelfName("Super apps", { names: { "Super apps": "Big ones" } }), "Big ones");
  assert.equal(shelfName("Family", { names: { "shelf:Family": "Home & family" } }), "Home & family");
  assert.equal(shelfName("shelf:Kitchen", null), "Kitchen");
});

test("posters take new names, lines and colors; plugins move only to shelves of their own kind; hidden ones go", () => {
  const l = cleanStoreLayout({ plugins: { a: { name: "Alpha", color: "#ABCDEF" }, d: { tagline: "new line" } }, shelfOf: { b: "Family", d: "Family" }, hidden: ["e"] });
  const out = editedPlugins(plugins, l, { shelvesOf });
  assert.deepEqual(out.map((p) => p.id), ["a", "b", "c", "d"]);
  assert.equal(out[0].name, "Alpha"); assert.equal(out[0].color, "#abcdef");
  assert.equal(out[1].shelf, "Family");
  assert.equal(out[3].shelf, "Super apps", "a premium plugin can't move onto a mini shelf");
  assert.equal(out[3].tagline, "new line");
  const editing = editedPlugins(plugins, l, { shelvesOf, keepHidden: true });
  assert.equal(editing.find((p) => p.id === "e")?.storeHidden, true);
});

test("a shelf's order is kept, in the places its plugins already had", () => {
  const out = editedPlugins(plugins, { order: { Family: ["e", "a"] } }, { shelvesOf });
  assert.deepEqual(out.map((p) => p.id), ["e", "b", "a", "d", "c"]);
  assert.deepEqual(nudge(["a", "b", "c"], "c", -1), ["a", "c", "b"]);
  assert.deepEqual(nudge(["a", "b", "c"], "a", -1), ["a", "b", "c"]);
});

test("categories take the admin's order, names and hiding", () => {
  const list = [{ page: "premium", name: "Premium plugins" }, { page: "games", name: "Arise Arcade" }, { page: "shelf:Family", name: "Family" }];
  const l = cleanStoreLayout({ sections: ["shelf:Family", "premium"], hiddenSections: ["games"], names: { premium: "Premium", Family: "Home" } });
  assert.deepEqual(editedSections(list, l).map((s) => `${s.page}=${s.name}`), ["shelf:Family=Home", "premium=Premium"]);
  assert.equal(editedSections(list, l, true).find((s) => s.page === "games")?.hidden, true);
});

test("the saved edits are cleaned: bad keys, bad colors and prototype keys are dropped", () => {
  const l = cleanStoreLayout(JSON.parse('{"names":{"__proto__":"x","<b>":"y","Kitchen":"  Cook  "},"plugins":{"a":{"color":"red"},"b c":{"name":"x"}},"shelfOf":{"a":"Fam<ily"},"hidden":["a","a"]}'));
  assert.deepEqual(l.names, { Kitchen: "Cook" });
  assert.equal(l.plugins, undefined);
  assert.equal(l.shelfOf, undefined);
  assert.deepEqual(l.hidden, ["a"]);
});

test("the store is edited in the store itself, and every shelf name goes through shelfName", () => {
  const store = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(store, /editedPlugins\(/);
  assert.match(store, /editedSections\(/);
  assert.match(store, /data-testid="store-edit-bar"|<EditBar/);
  assert.doesNotMatch(store, /`More in \$\{open\.shelf\}`/);
});

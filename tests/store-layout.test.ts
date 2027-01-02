// The Plugin Store's layout from the server (Dec 28, 2026): the admin changes the top card, the Discover rows and the
// pinned Plugin Maker plugins for everyone, with no app update; the admin's own Plugin Maker plugins go live at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanStoreLayout, layoutCollections, pinnedFirst } from "../shared/storeLayout";
import { DISCOVER_COLLECTIONS, discoverCollections } from "../shared/storeDiscover";
import { registerHubTemplateRoutes } from "../server/hubTemplates";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a layout is cleaned: junk dropped, text trimmed, rows need a title and plugins", () => {
  const l = cleanStoreLayout({ top: "life-fit-water", rows: 3, evil: "<script>", pinned: ["a1", "a1", "bad id!", "b2"],
    collections: [{ title: "  New  year  ", eyebrow: "Start fresh", blurb: "x", ids: ["fit-water", "no-spend", "fit-water"], months: [0, 12, -1, 0] }, { title: "", ids: ["x"] }, { title: "Empty", ids: [] }] });
  assert.deepEqual(l, { top: "life-fit-water", rows: 3, pinned: ["a1", "b2"], collections: [{ id: "row-1", eyebrow: "Start fresh", title: "New year", blurb: "x", ids: ["fit-water", "no-spend"], months: [0] }] });
  assert.deepEqual(cleanStoreLayout("nope"), {});
  assert.equal(cleanStoreLayout({ rows: 25 }).rows, undefined, "up to 24 rows since Jan 1, 2027");
  assert.equal(layoutCollections({}), DISCOVER_COLLECTIONS);
  assert.deepEqual(pinnedFirst([{ id: "a" }, { id: "b" }, { id: "c" }], ["c", "a"]).map((x) => x.id), ["c", "a", "b"]);
});

test("Discover uses the admin's rows in order, as many as the admin picks", async () => {
  const { storeFront } = await import("../shared/storeDiscover");
  const store = ["life-fit-water", "life-no-spend", "life-garden", "life-carpool", "life-camping"].map((id) => ({ id }));
  const rows = [
    { id: "picks", eyebrow: "A", title: "Picked", blurb: "", ids: ["garden", "carpool"] },
    { id: "new-year", eyebrow: "B", title: "New Year", blurb: "", ids: ["fit-water", "no-spend"], months: [0, 1] },
    { id: "r3", eyebrow: "C", title: "Third", blurb: "", ids: ["camping", "garden"] },
  ];
  assert.deepEqual(discoverCollections(store, 0, 3, rows, true).map((x) => x.c.title), ["Picked", "New Year", "Third"]);
  assert.deepEqual(discoverCollections(store, 0, 1, rows, true).map((x) => x.c.title), ["Picked"]);
  assert.deepEqual(storeFront(store, 0, { at: Date.UTC(2027, 0, 2), rows: 24, collections: rows }).rows.map((r) => r.title), ["Picked", "New Year", "Third"]);
  assert.match(read("client/src/quiet-menu.css"), /\[data-phone-store\] \[data-testid="store-edit-bar"\][\s\S]*display:\s*none !important/);
  assert.match(read("server/hubTemplates.ts"), /Cache-Control", "no-store"/);
});

test("the server keeps the layout: everyone reads it, only the admin saves it", async () => {
  const settings = new Map<string, string>();
  const routes: Record<string, any[]> = {};
  const app: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h), put: (p: string, ...h: any[]) => (routes[`PUT ${p}`] = h), post: () => {}, delete: () => {} };
  registerHubTemplateRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, isAdmin: (u) => u?.admin === true });
  const call = async (key: string, req: any) => { let out: any, code = 200; const res = { set() {}, status(c: number) { code = c; return res; }, json(b: any) { out = b; return res; } }; await routes[key].at(-1)(req, res); return { code, out }; };
  assert.deepEqual((await call("GET /api/store/layout", {})).out, { layout: {} });
  assert.equal((await call("PUT /api/store/layout", { user: { admin: false }, body: { layout: { top: "x" } } })).code, 403);
  const saved = await call("PUT /api/store/layout", { user: { admin: true }, body: { layout: { top: "life-fit-water", rows: 2, collections: [{ title: "Hi", ids: ["a", "b"] }] } } });
  assert.equal(saved.code, 200); assert.ok(saved.out.layout.at > 0);
  const got = (await call("GET /api/store/layout", {})).out.layout;
  assert.equal(got.top, "life-fit-water"); assert.equal(got.collections[0].title, "Hi");
});

test("the store reads the layout, the admin edits it there, and the admin's own Plugin Maker plugins go live at once", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(s, /const shop = useStoreLayout\(\);/);
  // The store draws from `view`: the saved layout, or the admin's draft while editing it in the store (Jan 1, 2027).
  assert.match(s, /editing \? draft : liveLayout\(shop\)/);
  assert.match(s, /storeFront\(live\.filter\(\(p\) => isAddable\(p\)\), new Date\(\)\.getMonth\(\), view\)/);
  assert.match(s, /\{user\?\.isAdmin && token && !editing && <button [^\n]*data-testid="store-edit-layout"/);
  assert.match(s, /pinned=\{shop\.pinned\}/);
  const ed = read("client/src/components/plugin-store/StoreLayoutEditor.tsx");
  assert.match(ed, /Save for everyone/); assert.match(ed, /Use the built-in layout/);
  const cs = read("server/creatorStore.ts");
  assert.match(cs, /if \(isAdmin\(req\)\) \{\n\s+const live: CreatorPlugin = \{[^\n]*status: "live"/);
});

test("Edit the store opens on the layout the store really uses, and says why each row is or isn't showing (Dec 30, 2026)", async () => {
  const { liveLayout, rowStatus } = await import("../shared/storeDiscover");
  const { cleanStoreLayout } = await import("../shared/storeLayout");
  assert.deepEqual(liveLayout({ at: 1, rows: 3 }), {}, "a layout from before the posters is ignored by the store, so by the editor too");
  assert.equal(liveLayout({ at: Date.UTC(2026, 11, 31), rows: 3 }).rows, 3);
  const list = [{ id: "life-fit-water" }, { id: "life-fit-steps" }];
  assert.deepEqual(rowStatus(list, { ids: ["fit-water", "fit-steps"], months: [0, 1] }, 11), { on: false, text: "Shows only in Jan, Feb" });
  assert.equal(rowStatus(list, { ids: ["fit-water", "fit-steps"], months: [0, 1] }, 0).on, true);
  assert.match(rowStatus(list, { ids: ["fit-water"] }, 0).text, /needs at least 2/);
  assert.equal(cleanStoreLayout({ rows: 12 }).rows, 12, "All rows can be saved");
  const { readFileSync } = await import("node:fs");
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(store, /const l = liveLayout\(shop\) as StoreLayout;/, "editing starts from the layout the store really uses");
  assert.match(store, /<StoreLayoutEditor token=\{token\} layout=\{view\}/);
});

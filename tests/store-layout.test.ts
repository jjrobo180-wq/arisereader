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
  assert.equal(cleanStoreLayout({ rows: 9 }).rows, undefined);
  assert.equal(layoutCollections({}), DISCOVER_COLLECTIONS);
  assert.deepEqual(pinnedFirst([{ id: "a" }, { id: "b" }, { id: "c" }], ["c", "a"]).map((x) => x.id), ["c", "a", "b"]);
});

test("Discover uses the admin's rows in order, as many as the admin picks", () => {
  const store = ["life-fit-water", "life-no-spend", "life-garden", "life-carpool", "life-camping"].map((id) => ({ id }));
  const rows = [{ id: "r1", eyebrow: "A", title: "First", blurb: "", ids: ["garden", "carpool"] }, { id: "r2", eyebrow: "B", title: "Second", blurb: "", ids: ["fit-water", "no-spend"] }, { id: "r3", eyebrow: "C", title: "Third", blurb: "", ids: ["camping", "garden"] }];
  assert.deepEqual(discoverCollections(store, 5, 3, rows).map((x) => x.c.title), ["First", "Second", "Third"]);
  assert.deepEqual(discoverCollections(store, 5, 1, rows).map((x) => x.c.title), ["First"]);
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
  assert.match(s, /discoverMonth, shop\.rows \?\? discoverRows\(discoverMonth\), layoutCollections\(shop\)\)/);
  assert.match(s, /\{user\?\.isAdmin && token && browsing && tier === "all" && view === "discover" && <div className="flex justify-end">/);
  assert.match(s, /pinned=\{shop\.pinned\}/);
  assert.match(s, /collections\.map\(\(x, i\) => <section key=\{x\.c\.id\}/, "every row the admin set shows");
  assert.match(s, /\{shop\.top && topPick && <div onClick/, "the phone's top card shows when the admin picks one");
  const ed = read("client/src/components/plugin-store/StoreLayoutEditor.tsx");
  assert.match(ed, /Save for everyone/); assert.match(ed, /Use the built-in layout/);
  const cs = read("server/creatorStore.ts");
  assert.match(cs, /if \(isAdmin\(req\)\) \{\n\s+const live: CreatorPlugin = \{[^\n]*status: "live"/);
});

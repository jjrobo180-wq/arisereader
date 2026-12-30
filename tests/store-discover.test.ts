import test from "node:test";
import assert from "node:assert/strict";
import { DISCOVER_COLLECTIONS, discoverCollections, findInStore, storeFront } from "../shared/storeDiscover";
import { pluginsFor } from "../shared/pluginStore";

const life = pluginsFor("life", { teacher: false });
const work = pluginsFor("work", { teacher: true });

test("every plugin a collection names is in a hub's store", () => {
  for (const c of DISCOVER_COLLECTIONS) for (const id of c.ids) {
    assert.ok(findInStore(life, id) || findInStore(work, id), `${c.id}: ${id} is in no store`);
  }
});

test("a collection finds the open hub's own copy of a kit plugin", () => {
  assert.equal(findInStore(life, "winter-prep")?.hub, "life");
  assert.equal(findInStore([{ id: "work-kit-winter-prep" }], "winter-prep")?.id, "work-kit-winter-prep");
  assert.equal(findInStore([{ id: "work-kit-winter-prep-2" }], "winter-prep"), undefined);
});

test("Movie posters (design 22): every hub's Home gets a big poster and rows, a season's row third", () => {
  assert.equal(storeFront(life, 11).hero?.id, "life-sports");
  assert.deepEqual(storeFront(life, 11).rows.map((r) => r.id), ["picks", "games", "home", "good", "work"]);
  assert.deepEqual(storeFront(life, 0).rows.map((r) => r.id).slice(0, 3), ["picks", "games", "new-year"]);
  assert.ok(storeFront(work, 11).rows.some((r) => r.id === "teachers"), "For class, in WorkHub");
  for (const list of [life, work]) { const f = storeFront(list, 11); assert.ok(f.hero); assert.ok(f.rows.length >= 3); for (const r of f.rows) assert.ok(r.items.length >= 2, r.id); }
});

test("the admin's saved layout is Home's, once it's saved for the posters", () => {
  const mine = { top: "weather", rows: 1, collections: [{ id: "row-1", eyebrow: "", title: "Mine", blurb: "", ids: ["sports", "weather"] }] };
  const now = storeFront(life, 11, { ...mine, at: Date.UTC(2027, 0, 5) });
  assert.equal(now.hero?.id, findInStore(life, "weather")!.id); assert.deepEqual(now.rows.map((r) => r.title), ["Mine"]);
  assert.equal(storeFront(life, 11, { ...mine, at: Date.UTC(2026, 11, 20) }).hero?.id, "life-sports", "an old one was drawn for the old page");
});

test("every hub gets at least one collection, each with two or more plugins", () => {
  for (const list of [life, work]) for (let m = 0; m < 12; m++) {
    const got = discoverCollections(list, m);
    assert.ok(got.length >= 1, `month ${m}`);
    for (const x of got) assert.ok(x.items.length >= 2);
  }
});

test("on a computer the store is drawn smaller, so it isn't huge (Dec 20, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(s, /const DESK_ZOOM = 0\.\d+;/);
  assert.ok(Number(/const DESK_ZOOM = (0\.\d+);/.exec(s)![1]) < 0.9);
  assert.ok(s.includes("style={{ zoom: wide ? DESK_ZOOM : PHONE_ZOOM }}"), "the page");
  assert.ok(s.includes('style={{ zoom: DESK_ZOOM }} data-testid="plugin-store-bar"'), "the header");
});

test("on a phone the store is drawn a bit smaller too (the owner, Dec 30, 2026: \"zoom out a bit on the plugin store\")", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  const z = Number(/const PHONE_ZOOM = (0\.\d+);/.exec(s)![1]);
  assert.ok(z >= 0.8 && z < 1);
  assert.ok(s.includes("<div style={wide ? undefined : { zoom: PHONE_ZOOM }}>{header}</div>"), "the phone header");
});

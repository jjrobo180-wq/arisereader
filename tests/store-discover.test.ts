import test from "node:test";
import assert from "node:assert/strict";
import { DISCOVER_COLLECTIONS, discoverCollections, findInStore } from "../shared/storeDiscover";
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

test("seasonal collections show only in their months, first, and at most two", () => {
  const dec = discoverCollections(life, 11).map((x) => x.c.id);
  assert.equal(dec[0], "winter");
  assert.ok(dec.length <= 2);
  assert.ok(!discoverCollections(life, 6).some((x) => x.c.id === "winter"));
  assert.equal(discoverCollections(life, 0)[0].c.id, "new-year");
});

test("every hub gets at least one collection, each with two or more plugins", () => {
  for (const list of [life, work]) for (let m = 0; m < 12; m++) {
    const got = discoverCollections(list, m);
    assert.ok(got.length >= 1, `month ${m}`);
    for (const x of got) assert.ok(x.items.length >= 2);
  }
});

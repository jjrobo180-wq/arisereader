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

test("on a computer the store opens on design 1 (Dec 20, 2026): Discover wide, Categories, and the hub picked on the spot", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.ok(s.includes('{phoneStore ? phoneHeader() : wide ? deskHeader() :'), "the computer's own header");
  assert.ok(s.includes('{wide ? <div className="mx-auto max-w-[1504px]" data-testid="desk-store-body">{!query.trim() && sideSel === "discover" ? discoverDesktop(spotlight) : sidebarView("main")}'));
  for (const id of ["plugin-discover-desktop", "discover-categories", "desk-store-hub-btn", "discover-sell-desk", "discover-premium-desk", "discover-arcade-desk", "plugin-spotlight-desk"]) assert.ok(s.includes(`data-testid="${id}"`), id);
  assert.ok(s.includes('{shelvesOf("mini").map(categoryTile)}</div>\n    </section>'), "every shelf in Categories");
  assert.ok(s.includes('{hubMenu(() => setDeskHubs(false), "absolute right-0 top-12")}'), "Adding to opens the hubs");
  assert.ok(s.includes('{hubMenu(() => setPhoneHubs(false), "absolute right-0 top-11")}'), "the phone keeps the same list");
});

test("on a computer the store is drawn smaller, so it isn't huge (Dec 20, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(s, /const DESK_ZOOM = 0\.\d+;/);
  assert.ok(Number(/const DESK_ZOOM = (0\.\d+);/.exec(s)![1]) < 0.9);
  assert.ok(s.includes("style={wide ? { zoom: DESK_ZOOM } : undefined}"), "the page");
  assert.ok(s.includes('style={{ zoom: DESK_ZOOM }} data-testid="plugin-store-bar"'), "the header");
  assert.ok(s.includes("lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"), "more cards on a row");
});

test("on a computer the store has its own Full screen, which leaves the hub's menu alone (Dec 20, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.ok(s.includes('data-testid="desk-store-full"'));
  assert.ok(s.includes("hubMenuRight && !(wide && deskFull) ? { left: hubMenuRight } : {}"), "full screen covers the menu");
  assert.ok(s.includes('localStorage.setItem("arise-store-full"'), "remembered");
});

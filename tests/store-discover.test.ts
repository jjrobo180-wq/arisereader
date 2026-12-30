import test from "node:test";
import assert from "node:assert/strict";
import { collectionTone, DISCOVER_COLLECTIONS, discoverCollections, discoverRows, findInStore, FRONT_LEAD, FRONT_TOP, frontTop, POSTER_ROWS, posterFront } from "../shared/storeDiscover";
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

test("the five picked collections come first (design 15 of 20, Dec 29, 2026), with the season's before them", () => {
  const picked = ["game-night", "game-day", "office", "fitness", "house"];
  assert.equal(discoverRows(11), 5);
  assert.deepEqual(discoverCollections(life, 11, discoverRows(11)).map((x) => x.c.id), picked);
  const got = discoverCollections(life, 11, 5);
  assert.deepEqual(got[0].items.map((p) => p.id), ["life-game-four", "life-game-gofish", "life-game-word-tiles", "life-game-memory"]);
  assert.ok(got[1].items.some((p) => p.id === "life-sports"), "live scores are on the front page");
  assert.deepEqual(got[2].items.map((p) => p.id), ["life-office-doc", "life-office-slides", "life-office-sheet", "life-office-design"]);
  assert.deepEqual(got[3].items.map((p) => p.id), ["life-fit-water", "life-fit-sleep", "life-fit-meds", "life-fit-workouts"]);
  // January: the season's collection, then all five.
  assert.deepEqual(discoverCollections(life, 0, discoverRows(0)).map((x) => x.c.id), ["new-year", ...picked]);
  // WorkHub starts with the same three.
  assert.deepEqual(discoverCollections(work, 11, 5).map((x) => x.c.id).slice(0, 3), picked.slice(0, 3));
});

test("each picked collection has its own color, and a row the admin adds gets one too", () => {
  assert.equal(new Set(["game-night", "game-day", "office", "fitness", "house"].map((id, i) => collectionTone(id, i))).size, 5);
  assert.match(collectionTone("row-9", 9), /^#[0-9a-f]{6}$/);
});

test("Movie posters (design 22): every plugin is real, and every hub gets a big poster and rows", () => {
  for (const r of POSTER_ROWS) for (const id of r.ids) assert.ok(findInStore(life, id) || findInStore(work, id), `${r.id}: ${id} is in no store`);
  assert.equal(posterFront(life).hero?.id, "life-sports");
  assert.deepEqual(posterFront(life).rows.map((r) => r.id), POSTER_ROWS.map((r) => r.id));
  for (const list of [life, work]) { const f = posterFront(list); assert.ok(f.hero); assert.ok(f.rows.length >= 3); for (const r of f.rows) assert.ok(r.items.length >= 2); }
});

test("the store has a switch between Cards and Posters on phone and computer, kept on the device (Dec 29, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.equal(s.split("{frontSwitch()}").length - 1, 4, "both phone fronts, the computer and the older layout");
  assert.match(s, /localStorage\.setItem\(FRONT_KEY, f\)/);
  assert.match(s, /const night = theme \? theme\.dark : hubNight;/, "a dark look is dark all the way through the store");
});

test("the front pages being tried (Dec 29, 2026): real plugins, readable colors, and their own drawing", async () => {
  const { readFileSync } = await import("node:fs");
  const { FRONT_LOOKS, frontTheme, shades } = await import("../client/src/components/plugin-store/frontLooks");
  for (const id of [...FRONT_TOP, ...Object.values(FRONT_LEAD)]) assert.ok(findInStore(life, id), id);
  for (const l of FRONT_LOOKS) for (const list of [life, work]) assert.ok(frontTop(list, l.id).length >= 5, l.id);
  assert.equal(frontTop(life, "deck")[0].id, "life-fit-sleep");
  assert.deepEqual(FRONT_LOOKS.map((l) => l.no), [15, 22, 36, 39, 40, 41, 42, 43, 45, 51, 54]);
  const fronts = readFileSync(new URL("../client/src/components/plugin-store/StoreFronts.tsx", import.meta.url), "utf8");
  for (const l of FRONT_LOOKS) if (l.id !== "cards" && l.id !== "posters") assert.match(fronts, new RegExp(`\\n    ${l.id}: \\(\\) =>`), l.id);
  const lum = (hex: string) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const l of FRONT_LOOKS) for (const hubNight of [false, true]) { const t = frontTheme(l.id, hubNight); if (!t) continue; for (const ground of [t.bg, t.surface, t.raised]) { assert.ok(contrast(t.text, ground) >= 7, l.id); assert.ok(contrast(t.sub, ground) >= 4.5, `${l.id} ${ground}`); } if (hubNight) assert.ok(t.dark, `${l.id} is dark at night`); }
  // Words on a plugin's own color: big white ones on the solid ground, its ink on the soft one, day and night.
  for (const c of new Set(life.map((p) => p.color))) { const d = shades(c), n = shades(c, true); assert.ok(contrast("#ffffff", d.solid) >= 3, c); assert.ok(contrast(d.ink, d.tint) >= 4.5, `ink ${c}`); assert.ok(contrast(n.ink, n.tint) >= 4.5, `night ink ${c}`); }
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
  assert.ok(s.includes('{spotStore ? spotHeader() : phoneStore ? phoneHeader() : wide ? deskHeader() :'), "the computer's own header");
  assert.ok(s.includes('{wide ? <div className="mx-auto max-w-[1504px]" data-testid="desk-store-body">{!query.trim() && sideSel === "discover" ? <div className="space-y-6">{frontSwitch()}{frontPage() ?? discoverDesktop(spotlight)}</div> : sidebarView("main")}'));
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

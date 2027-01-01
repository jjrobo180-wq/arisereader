// The Tile look, Jan 1, 2027 (the owner: "In tile I can't move some of the tiles … There is a black gap on the top … the
// notification screen- make it smaller and better"), and the Original look's gap at the top of Home.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appKey, isTileKey, leadKey, orderTiles, partsIn } from "../shared/tileOrder";
import { cleanLayout } from "../shared/hubLayout";

const read = (f: string) => readFileSync(f, "utf8");

test("every tile has one place in one order: the clock and weather up front, Home's parts, the plugins", () => {
  const natural = [leadKey("clock"), leadKey("weather"), "tasks", "calendar", appKey("notes"), appKey("money")];
  assert.deepEqual(orderTiles(natural, null), natural);
  // The weather dragged after a plugin, the clock after Home's parts.
  const saved = [leadKey("weather"), "tasks", appKey("notes"), leadKey("clock"), "calendar", appKey("money")];
  assert.deepEqual(orderTiles(natural, saved), saved);
  // A plugin added since goes after the tile before it in the usual order; one that's gone is dropped.
  const more = [...natural, appKey("photos")];
  assert.deepEqual(orderTiles(more, [...saved, appKey("gone")]), [...saved, appKey("photos")]);
  assert.deepEqual(orderTiles([appKey("first"), ...natural], saved), [appKey("first"), ...saved]);
  assert.ok(isTileKey(leadKey("x")) && isTileKey(appKey("x")) && !isTileKey("tasks"));
  assert.deepEqual(partsIn(saved), ["tasks", "calendar"]);
});

test("the order is saved with the layout, and cleaned", () => {
  assert.deepEqual(cleanLayout({ tileOrder: ["lead:clock", "tasks", 4, "tasks", "app:notes"] }).tileOrder, ["lead:clock", "tasks", "app:notes"]);
  assert.equal(cleanLayout({}).tileOrder, undefined);
});

test("while editing the Tile look, the lead and plugin tiles are held and dragged like Home's parts", () => {
  const s = read("client/src/components/teacher-hub/HubHomeEdit.tsx");
  assert.match(s, /\{\(isTiles && seq\.length \? seq : order\)\.map\(\(id, i\) => \{/);
  assert.match(s, /if \(isTiles && isTileKey\(id\)\) return !lead \? null : \(\n[^\n]*\n\s*<motion\.div key=\{id\} ref=\{ref\(id\)\}[^\n]*\n\s*\{\.\.\.partHandlers\(id\)\}/);
  assert.match(s, /const list = isTiles \? seqRef : orderRef;/);
  assert.match(s, /onChange\(\{ \.\.\.layout, home: full\(partIds\), tileOrder: keys \} as L\);/);
  assert.match(s, /isTiles \? orderTiles\(naturalKeys\(shown\), layout\.tileOrder\)\.map/); // and Home shows them in that order
});

test("no empty rows at the top of Home: Edit sits in the Tile bar, or at the end of the Original look's hub line", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /\{tilePhone && shown === "home" && <span data-home-title-slot className="flex items-center" \/>\}\n\s*<HubSearchButton/);
  assert.match(life, /\{!quiet && !phoneLook && shown === "home" && <span data-home-title-slot className="flex shrink-0 items-center pt-0\.5" \/>\}<\/div>\}/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<PhoneRailStrip className="min-w-0 flex-1" current=\{space \? `space:\$\{space\.id\}` : "hub"\} \/><span data-home-title-slot/);
  assert.match(read("client/src/index.css"), /html:has\(header\[data-header-hidden="true"\]\) \[data-testid="home-edit-bar"\] \{ top: calc\(var\(--sat, 0px\) \+ 8px\); \}/);
});

test("the Tile look's notifications: a small popover with a cyan bar on top", () => {
  const css = read("client/src/components/notifSkins.css");
  assert.match(css, /\.hub-notif\[data-skin="tile"\] \{ width: min\(330px, calc\(100vw - 24px\)\) !important; max-height: min\(58vh, 480px\) !important;[^}]*border-top: 3px solid #00a2e8; \}/);
  assert.match(css, /\.hub-notif\[data-skin="tile"\] \.nf-open \{ display: none; \}/);
});

test("the strip behind the clock looks again right before the next frame after a change, so a page switch never leaves it light over a dark band", () => {
  const s = read("client/src/lib/clockStrip.ts");
  assert.match(s, /if \(!confirmRaf && now - confirmFrom < 400\) confirmRaf = requestAnimationFrame\(confirm\);/);
  assert.match(s, /const pending = timer; \/\/ a look already booked stays booked\n\s*run\(\);\n\s*if \(pending\) timer = pending;/);
  assert.match(s, /if \(now - lastChange > 120\) confirmFrom = now;/);
});

// Jan 1, 2027, the owner: grey tiles with words that can barely be seen, two icons in one tile, two tones of black at
// the top, and "get rid of that edit button and just allow users to hold down to edit".
test("Tile fixes: colored tiles at night, one icon per tile, one black page, hold to edit", () => {
  const home = readFileSync("client/src/components/teacher-hub/HubHomeEdit.tsx", "utf8");
  assert.doesNotMatch(home, /from-white\/15 via-transparent to-black\/10/, "the sheen isn't a Tailwind from-white gradient (night mode turns those grey)");
  assert.match(home, /backgroundImage: "linear-gradient\(to bottom right, rgba\(255,255,255,\.15\), transparent, rgba\(0,0,0,\.1\)\)"/);
  assert.match(home, /\[&_\*\]:!bg-transparent \[&_\*\]:!bg-none/, "a plugin's mark shows as one plain picture");
  assert.match(home, /\{isTiles \? null : titleSlot \? createPortal\(editTop, titleSlot\)/, "no Edit button on Tile; hold a tile");
  const css = readFileSync("client/src/pages/hubThemes.css", "utf8");
  assert.match(css, /html body \.hub-theme-tile:where\(\.todo-night, \.hub-night\) \{ background-color: #0a0a0a; \}/);
});

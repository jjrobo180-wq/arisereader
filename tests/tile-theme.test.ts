// The Tile theme and Spotlight fixes (the owner, Jan 1, 2027): one black from the clock down, a clear search in the
// plugin drawer, Tasks and the Calendar on Tile's own colors, and no app icon and name at the top of Spotlight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

test("Tile: the top bar is the page's own black, not a second shade", () => {
  const css = read("client/src/pages/hubThemes.css");
  assert.match(css, /\.hub-theme-tile \.bg-\\\[\\#f6f7fc\\\], \.hub-theme-tile header\.bg-\\\[\\#f6f7fc\\\] \{ background-color: #0a0a0a; \}/);
  const grayList = css.split("\n").find((l) => l.startsWith(".hub-theme-tile .bg-\\[\\#f7f9fa\\]"))!;
  assert.ok(!grayList.includes("#f6f7fc"), "the page color isn't in the card-gray list");
});

test("Tile: the plugin drawer's search is a clear, filled field with no box inside it", () => {
  const css = read("client/src/pages/hubThemes.css");
  assert.match(css, /\.hub-theme-tile input\.bg-transparent, \.hub-theme-tile textarea\.bg-transparent \{ background-color: transparent; \}/);
  assert.match(css, /\.hub-theme-tile div\[role="dialog"\]\[data-testid\$="-apps"\] label\.bg-slate-100 \{ background-color: #262626;/);
  assert.match(css, /\.hub-theme-tile input::placeholder/);
});

test("Tile: Tasks draw on Tile's colors, and the Calendar uses Tile's orange and blue", () => {
  const views = read("client/src/components/teacher-hub/TaskDesigns.tsx"), parts = read("client/src/components/teacher-hub/TaskDesignParts.tsx");
  assert.match(views, /const tile = useTileHere\(box\);/);
  assert.match(views, /useNight\(given\.hubKey === "work" \? "work" : "life"\) \|\| tile/, "never a white island on Tile's black");
  assert.match(parts, /export const TILE_TOKENS: Tokens = \{ bg: "#0a0a0a"/);
  assert.match(read("client/src/components/teacher-hub/TaskDesignsA.tsx"), /const k = p\.tile \? TILE_TOKENS : tok\("quiet", p\.night\);/);
  const css = read("client/src/pages/hubThemes.css");
  assert.match(css, /\.hub-theme-tile \.bg-\\\[\\#6e5ae0\\\].*\{ background-color: #f2600c; \}/);
  assert.match(css, /\.hub-theme-tile \.bg-violet-600, \.hub-theme-tile \.bg-violet-500 \{ background-color: #00a2e8; \}/);
});

test("Spotlight: no app icon and 'Todo Super App' at the top; the hub pill and bell stay", () => {
  const s = read("client/src/components/spotlight/SpotlightHome.tsx");
  assert.doesNotMatch(s, /spot-appname|spot-appicon/);
  assert.match(s, /<SpotHubPill/);
  assert.match(s, /spot-bell spot-bell-top/);
  assert.match(read("client/src/spotlight.css"), /\.spot-band \.spot-bell-top \{ flex-shrink: 0; margin-left: auto; \}/);
});

// The Tile theme and Spotlight fixes (the owner, Jan 1, 2027): one black from the clock down, a clear search in the
// plugin drawer, Tasks and the Calendar on Tile's own colors, and no app icon and name at the top of Spotlight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

// Tile follows day and night since Jan 1, 2027 (tests/tile-crt-day-night.test.ts): its black is its night, written
// under `.hub-theme-tile:where(.todo-night, .hub-night)`, and its day is white, under `:not(:where(...))`.
const NIGHT = "\\.hub-theme-tile:where\\(\\.todo-night, \\.hub-night\\)", DAY = "\\.hub-theme-tile:not\\(:where\\(\\.todo-night, \\.hub-night\\)\\)";
const re = (s: string) => new RegExp(s);

test("Tile: the top bar is the page's own color, not a second shade (black at night, white by day)", () => {
  const css = read("client/src/pages/hubThemes.css");
  assert.match(css, re(`${NIGHT} \\.bg-\\\\\\[\\\\#f6f7fc\\\\\\], ${NIGHT} header\\.bg-\\\\\\[\\\\#f6f7fc\\\\\\] \\{ background-color: #0a0a0a; \\}`));
  assert.match(css, re(`${DAY} \\.bg-\\\\\\[\\\\#f6f7fc\\\\\\], ${DAY} header\\.bg-\\\\\\[\\\\#f6f7fc\\\\\\] \\{ background-color: #ffffff; \\}`));
  for (const mode of [".hub-theme-tile:where(.todo-night, .hub-night)", ".hub-theme-tile:not(:where(.todo-night, .hub-night))"]) {
    const grayList = css.split("\n").find((l) => l.startsWith(`${mode} .bg-\\[\\#f7f9fa\\]`))!;
    assert.ok(grayList && !grayList.includes("#f6f7fc"), "the page color isn't in the card-gray list");
  }
});

test("Tile: the plugin drawer's search is a clear, filled field with no box inside it", () => {
  const css = read("client/src/pages/hubThemes.css");
  assert.match(css, /\.hub-theme-tile input\.bg-transparent, \.hub-theme-tile textarea\.bg-transparent \{ background-color: transparent; \}/);
  assert.match(css, re(`${NIGHT} div\\[role="dialog"\\]\\[data-testid\\$="-apps"\\] label\\.bg-slate-100 \\{ background-color: #262626;`));
  assert.match(css, re(`${DAY} div\\[role="dialog"\\]\\[data-testid\\$="-apps"\\] label\\.bg-slate-100 \\{ background-color: #ebebeb;`));
  assert.match(css, re(`${NIGHT} input::placeholder`));
  assert.match(css, re(`${DAY} input::placeholder`));
});

test("Tile: Tasks draw on Tile's colors, and the Calendar uses Tile's orange and blue", () => {
  const views = read("client/src/components/teacher-hub/TaskDesigns.tsx"), parts = read("client/src/components/teacher-hub/TaskDesignParts.tsx");
  assert.match(views, /const tile = useTileHere\(box\);/);
  // Tile follows the app's night mode, no longer dark by itself: black Tasks at night, white ones by day.
  assert.match(views, /const night = useNight\(given\.hubKey === "work" \? "work" : "life"\);/);
  assert.doesNotMatch(views, /\|\| tile/);
  assert.match(views, /const k = tile \? tileTok\(night\) : tok\(theme, night\);/);
  assert.match(parts, /export const TILE_TOKENS: Tokens = \{ bg: "#0a0a0a"/);
  assert.match(parts, /export const TILE_DAY_TOKENS: Tokens = \{ bg: "#ffffff"/);
  assert.match(parts, /export const tileTok = \(night: boolean\): Tokens => \(night \? TILE_TOKENS : TILE_DAY_TOKENS\);/);
  assert.match(read("client/src/components/teacher-hub/TaskDesignsA.tsx"), /const k = p\.tile \? tileTok\(p\.night\) : tok\("quiet", p\.night\);/);
  const css = read("client/src/pages/hubThemes.css");
  assert.match(css, re(`${NIGHT} \\.bg-\\\\\\[\\\\#6e5ae0\\\\\\].*\\{ background-color: #f2600c; \\}`));
  assert.match(css, re(`${NIGHT} \\.bg-violet-600, ${NIGHT} \\.bg-violet-500 \\{ background-color: #00a2e8; \\}`));
  assert.match(css, re(`${DAY} \\.bg-\\\\\\[\\\\#6e5ae0\\\\\\].*\\{ background-color: #c84f0a; \\}`));
  assert.match(css, re(`${DAY} \\.bg-violet-600, ${DAY} \\.bg-violet-500 \\{ background-color: #0072ac; \\}`));
});

test("Spotlight: no app icon and 'Todo Super App' at the top; the hub pill and bell stay", () => {
  const s = read("client/src/components/spotlight/SpotlightHome.tsx");
  assert.doesNotMatch(s, /spot-appname|spot-appicon/);
  assert.match(s, /<SpotHubPill/);
  assert.match(s, /spot-bell spot-bell-top/);
  assert.match(read("client/src/spotlight.css"), /\.spot-band \.spot-bell-top \{ flex-shrink: 0; margin-left: auto; \}/);
});

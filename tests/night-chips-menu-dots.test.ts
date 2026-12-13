import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
const gaps = readFileSync("client/src/nightGaps.css", "utf8");

test("a plugin's dot in the phone menu keeps its colour when the list reorders by use (Dec 13, 2026)", () => {
  assert.match(menu, /const dot = \(item: PhoneMenuItem, _i\?: number\) => item\.color \|\| DOTS\[\[\.\.\.item\.id\]\.reduce/);
  assert.doesNotMatch(menu, /DOTS\[i % DOTS\.length\]/);
});

test("at night the chosen chip (dark fill, white words) turns light so the choice stands out", () => {
  assert.match(gaps, /:is\(\.todo-night, \.hub-night\) button\.rounded-full\.bg-slate-900\.text-white:not\(:has\(\.text-white\)\):not\(\[data-light-island\] \*\) \{ background-color: #ececec !important; color: #191919 !important; \}/);
});

test("a plugin's screenshot row snaps with its side room, so the first picture is never cut at the edge", () => {
  const shots = readFileSync("client/src/components/plugin-store/PluginShots.tsx", "utf8");
  assert.equal((shots.match(/snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 \[scrollbar-width:none\] sm:scroll-px-6 sm:px-6/g) || []).length, 2);
});

test("the hub switch pill is charcoal at night, not navy", () => {
  const src = readFileSync("client/src/components/HubSwitch.tsx", "utf8");
  assert.match(src, /night && !list \? \(\{ background: "#262626", "--tw-ring-color": "#333333" \}/);
  assert.doesNotMatch(src, /background: "#1e293b"/);
});

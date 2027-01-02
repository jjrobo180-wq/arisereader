// The Water screen after the owner's Jan 2, 2027 notes: "I can't see what's on the bottom [sheets cut off by the menu
// bar] ... add percentage and a easy way to switch [bottles] ... the font is horrible ... get rid of the scroll line on
// the right of the screen half and full bottle button is touching the menu at the bottom ... take it swimming".
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
const pet = readFileSync("client/src/pages/fit/WaterPet.tsx", "utf8");

test("the phone's own letters; Outfit is gone", () => {
  assert.match(pet, /export const WATER_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", Inter, system-ui, sans-serif';/);
  assert.match(tide, /fontFamily: WATER_FONT/);
  assert.doesNotMatch(tide + pet, /Outfit/);
  assert.ok(!existsSync("client/src/assets/fonts/outfit-variable.ttf"));
});

test("every sheet floats above the hub's menu bar; the buttons keep at least 14 points from it", () => {
  // Jan 2, 2027 (the owner: the Settings sheet was "TOUCHING THE MENU"): sheets and buttons both keep BAR_GAP (16).
  assert.match(tide, /const barGap = room\.bar \? room\.bar \+ BAR_GAP : 0;/);
  assert.match(tide, /const sheetBottom = room\.bar \? `\$\{barGap\}px`/);
  assert.match(tide, /style=\{\{ bottom, maxHeight: `calc\(100% - \$\{bottom\} - \$\{safeTop \+ 56\}px\)`/);
  // the bar is measured properly: every match, the one really on screen, again every moment, and room kept on a phone
  assert.match(pet, /document\.querySelectorAll<HTMLElement>\(BAR\)\.forEach/);
  assert.match(pet, /window\.setInterval\(measure, 600\)/);
  assert.match(pet, /assumedBarRoom\(safeBottom\(\)\)/);
  assert.match(tide, /style=\{\{ bottom: ctrlBottom,/);
  assert.doesNotMatch(tide, /fixed inset-x-0 bottom-0/, "no sheet pinned to the screen's bottom, behind the bar");
});

test("no scroll line: no page scroll, no scroll bars, nothing to drag the page with", () => {
  assert.match(tide, /lockPageScroll\(\{ fixed: true \}\)/);
  assert.match(pet, /html,body\{scrollbar-width:none!important/);
  assert.match(pet, /html::-webkit-scrollbar,body::-webkit-scrollbar/);
  assert.match(tide, /touchAction: "none", overscrollBehavior: "none"/);
});

test("the percentage, and bottles switched in one tap", () => {
  assert.match(tide, /data-testid="water-percent"/);
  assert.match(tide, /\{pct\}%<\/b>/);
  assert.match(tide, /data-testid="water-bottle-row"/);
  assert.match(tide, /setBottles\(mine, x\.id\); setTray\(null\)/);
  assert.match(tide, /Add a bottle/);
  assert.match(tide, /Half bottle<span/);
  assert.match(tide, /Full bottle<span/);
  assert.match(tide, /data-testid="water-undo"/);
});

test("play: toys, swimming, petting and the number in the water", () => {
  assert.match(tide, /data-testid="water-toys"/);
  assert.match(tide, /data-testid="water-swim"/);
  assert.match(tide, /data-testid="water-swim-done"/);
  assert.match(tide, /const level = swim \? 1 :/);
  assert.match(tide, /onPet=\{\(\) => pet\.pet\(\)\}/);
  assert.match(tide, /clipPath: `inset\(\$\{wetLine\.toFixed\(1\)\}px 0 0 0\)`/, "white letters where the water reaches the number");
  assert.match(tide, /if \(!pet\.state\) pet\.adopt\(PETS\[0\]\.id\)/, "a fish from the first visit");
});

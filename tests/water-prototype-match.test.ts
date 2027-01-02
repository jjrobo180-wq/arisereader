// Jan 1, 2027 (the owner, angry with good reason): the Water screen must be the approved "Soft and clear" prototype,
// not the old tray: full screen, light sky, Outfit shipped in the app, four square buttons, the number in the sky,
// plain drink chips and Half / Full bottle in the water above the menu bar, a goldfish from the first visit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const s = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");

test("the Water screen is the prototype, full screen, with nothing from the old tray", () => {
  assert.match(s, /if \(isOcean\) return oceanScreen\(\);/);
  assert.match(s, /className="fixed inset-0 z-\[44\] overflow-hidden"/, "always full screen, under the hub's menu bar");
  assert.match(s, /linear-gradient\(180deg, #f2f8fb 0%, #e4f1f7 100%\)/, "the prototype's light sky by day");
  assert.match(s, /#8fd4ea", "#4fb0d8", "#2a87bb", "#1a6a9c"/, "the prototype's water");
  assert.match(s, /text-\[100px\] font-semibold/);
  assert.match(s, /Half bottle<span className/);
  assert.match(s, /Full bottle<span className/);
  const ocean = s.slice(s.indexOf("const oceanScreen"), s.indexOf("const sheets = ("));
  assert.doesNotMatch(ocean, /quickSizes|backdrop-blur-2xl|\+½/, "no quick-size row, no frosted tray, no old labels");
  assert.match(s, /useEffect\(\(\) => \(isOcean \? lockPageScroll\(\) : undefined\), \[isOcean\]\);/, "the page behind never scrolls");
});

test("Outfit ships in the app, and the sky follows the hub's night, not just the phone's", () => {
  assert.ok(existsSync("client/src/assets/fonts/outfit-variable.ttf"));
  assert.match(s, /import outfitUrl from "@\/assets\/fonts\/outfit-variable\.ttf\?url";/);
  assert.match(s, /font-family:'Water Outfit'/);
  assert.doesNotMatch(s.slice(s.indexOf("function useIsDark"), s.indexOf("type DropletParticle")), /prefers-color-scheme: dark\)"\)\.matches \|\|\s*false/);
});

test("a goldfish swims from the first visit, in open water above the buttons", () => {
  assert.match(s, /if \(!pet\.state\) pet\.adopt\("goldfish"\);/);
  assert.match(s, /<SwimmingPet id=\{pet\.state\.petId\} health=\{pet\.health\} top=\{/);
});

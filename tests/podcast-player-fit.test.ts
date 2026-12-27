// The owner, Dec 27, 2026: "Podcast plugin on full screen is horrible I can't see or do the top buttons too big and
// the non full screen version is ugly and fat".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("client/src/components/family-hub/earshot/EarshotPlayer.tsx", "utf8");

test("full screen keeps clear of the iPhone's clock and battery, like the home-screen app", () => {
  assert.match(src, /const edge = !!standalone \|\| full;/);
  assert.match(src, /const pad = \(n: ReactNode\) => edge \?/);
  assert.match(src, /\$\{edge \? "pt-\[calc\(var\(--sat,env\(safe-area-inset-top,0px\)\)\+0\.5rem\)\]" : "pt-3"\}/);
});

test("the top buttons are smaller: 32-point circles with 16-point icons", () => {
  assert.doesNotMatch(src, /grid h-9 w-9 place-items-center rounded-full \$\{chip\} backdrop-blur/);
  assert.match(src, /grid h-8 w-8 place-items-center rounded-full \$\{chip\} backdrop-blur`\}><Car size=\{16\}/);
});

test("in a hub the card is slimmer: icon-only side buttons, a smaller title and play button", () => {
  assert.match(src, /<Card key=\{it\.key\} slim=\{!edge\}/);
  assert.match(src, /\[&_\.act-name\]:hidden/);
  assert.match(src, /p\.slim \? "text-\[16px\]" : "text-\[19px\]"/);
  assert.match(src, /p\.slim \? "h-12 w-12" : "h-16 w-16"/);
});

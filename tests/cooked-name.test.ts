import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

// The Cooked name is gone from the app (the owner, Jan 1, 2027: "It's not called cooked anymore").
const FULL = "Arise Health & Fitness: Premium All in one Health & Fitness App";
const read = (p: string) => readFileSync(p, "utf8");

test("Cooked's own subscription page shows the full Cooked Fitness by Arise name; Todo Super App Unlimited doesn't list Cooked", () => {
  assert.ok(read("client/src/pages/fit/FitPlus.tsx").includes(FULL), "FitPlus shows the full name");
  // Todo Super App Unlimited (Nov 30, 2026): Cooked isn't an app in the App Store, so the plan lists premium plugins
  // (fitness, health) instead of naming it.
  for (const f of ["shared/allAccess.ts", "client/src/components/hub-pieces/TodoPlan.tsx"]) assert.ok(!read(f).includes('"Cooked Fitness by Arise", detail'), f);
  assert.match(read("shared/allAccess.ts"), /app: "Premium plugins", detail: "Fitness, health and food/);
  assert.match(read("client/src/pages/AllAccess.tsx"), /ALL_ACCESS\.perks\.map/);
  assert.ok(!read("client/src/components/arise-notes/SettingsScreen.tsx").includes('"Cooked Fitness by Arise", "Premium'), "Notes' list of Todo Super App Unlimited doesn't name Cooked");
  assert.ok(read("shared/cookedName.ts").includes(FULL));
});

test("no website page still says Cooked+", () => {
  const pages = readdirSync("client/public").filter((f) => f.endsWith(".html")).map((f) => `client/public/${f}`)
    .concat(readdirSync("client/public", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `client/public/${d.name}/index.html`).filter((p) => existsSync(p)));
  for (const p of pages) assert.ok(!/Cooked\+/.test(read(p)), `${p} has no Cooked+`);
  for (const p of ["client/public/iphone-duo/index.html", "client/public/notes-landing.html"]) {
    assert.ok(read(p).includes('<li><strong>Cooked Fitness by Arise</strong><small class="perk-detail">Premium All in one Health &amp; Fitness App'), `${p} splits name and description`);
  }
});

test("the in-app upgrade sheet and popup use the new name", () => {
  const plus = read("client/src/pages/fit/FitPlus.tsx");
  assert.ok(!/<Sheet title="Cooked\+"/.test(plus));
  assert.match(plus, /part of \(Arise\|Cooked\)\(\\\+\| Fitness\| Health\)/);
  assert.ok(read("client/src/pages/fit/FitApp.tsx").includes('intro={isNativeApp() ? "Arise Health & Fitness is free to use.'));
});

test("All Access perks are the app name, then a smaller description", () => {
  const offer = read("client/src/components/AllAccessOffer.tsx");
  assert.match(offer, /\{p\.app\}<\/span>\{!compact && <span className=\{`block text-\[12px\]/, "the description, except in the compact pop-up");
  assert.match(read("shared/allAccess.ts"), /\{ app: "Arise Podcasts", detail: "Ad-free listening" \}/);
});

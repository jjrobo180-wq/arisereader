// Offline Ari and food (the owner, Jan 1, 2027: "I tried to ask Ari offline to track food, it didn't understand it,
// fix it and make the entire food database available offline for Ari offline to use"). "Track McDonald's double
// cheeseburger" used to get a page about hamburgers. Now track, record, count and "add … to my food log" log food,
// and USDA's lists (about 13,000 foods with household servings, chain restaurant items too) are on the phone.
// Run with: npx tsx --test tests/offline-foods.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { offlineAnswer, installFoodList, foodListCount, findFood } from "../shared/offlineAi/index";
import data from "../server/data/offlineFoods.json";

const now = new Date(2027, 0, 1, 12, 50);
const ask = (q: string) => offlineAnswer(q, { pic: { refs: {}, more: {}, text: "Name: Sam" }, now } as any);
const logged = (q: string) => { const a: any = ask(q).actions[0]; return a?.type === "log_food" ? a : null; };

test("track, record, count and add log food offline (even before the big list is on the phone)", () => {
  assert.equal(logged("Track McDonalds double cheeseburger")?.items[0].name, "Double cheeseburger");
  assert.equal(logged("track a big mac")?.items[0].name, "Big Mac");
  assert.equal(logged("add 2 eggs to my food log")?.items[0].servings, 2);
  assert.equal(logged("record a banana for breakfast")?.meal, "breakfast");
  assert.equal(logged("track my spending"), null, "not a meal");
  assert.equal(ask("track my water").actions[0]?.type, "log_water");
});

test("USDA's lists ship with the server: about 13,000 foods, one a line, sensible servings", () => {
  const foods: string = (data as any).foods;
  const lines = foods.trim().split("\n");
  assert.ok(lines.length > 12000, String(lines.length));
  for (const l of lines) {
    const [name, serving, kcal] = l.split("|");
    assert.ok(name && serving && Number.isFinite(Number(kcal)), l);
    assert.doesNotMatch(serving, /^[\d.]+( \d{4,})?$/, `no USDA codes for servings: ${l}`);
  }
  assert.equal(installFoodList(foods), lines.length); assert.equal(foodListCount(), lines.length);
});

test("with the list, Ari logs the chain's own item, and answers calories from it", () => {
  installFoodList((data as any).foods);
  const mc = logged("Track McDonald's double cheeseburger")!.items[0];
  assert.match(mc.name, /mcdonald/i); assert.match(mc.name, /double cheeseburger/i); assert.ok(mc.kcal > 350 && mc.kcal < 550, String(mc.kcal));
  assert.match(logged("track a whopper from burger king")!.items[0].name, /burger king.*whopper|whopper/i);
  assert.match(logged("I had a mcdonalds big mac for lunch")!.items[0].name, /big mac/i);
  // Everyday words still find the everyday food (built in first).
  assert.equal(findFood("toast")?.name, "Toast, white");
  assert.match(ask("how many calories in a mcdonalds double cheeseburger").reply, /McDonald/i);
});

test("the phone gets the list from the server, keeps it in its database storage and checks it once a day", () => {
  const server = readFileSync("server/offlineFoods.ts", "utf8");
  assert.match(server, /app\.get\("\/api\/offline-ai\/foods"/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerOfflineFoodRoutes\(app\);/);
  const client = readFileSync("client/src/lib/offlineAi.ts", "utf8");
  assert.match(client, /await putStoredPack\(\{ pack: v, at: foodsMem\.at \}, FOODS_KEY\);/);
  assert.match(client, /if \(foods\.v\) m\.installFoodList\(foods\.v\.foods\);/);
  assert.match(client, /const newFoods = await refreshFoods\(true\);/, "Check for new knowledge gets a new list too");
  assert.match(readFileSync("client/src/components/LifeAssistant.tsx", "utf8"), /useEffect\(\(\) => \{ if \(!noService\) void refreshFoods\(\); \}, \[noService\]\);/);
});

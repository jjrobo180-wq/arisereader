// Water bottles and premium health trackers (Dec 13, 2026, the owner: "Make water tracker, period tracker, sleep
// tracker, pill reminder are all premium plugins - in water tracker allow user to select bottle size/type/brand
// database to use as a tracker and track, then update that on the widgets if needed").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOTTLES, BOTTLE_BY_ID, bottleName, bottleSize, bottlesOf, bottlesToGo, cleanBottles, customBottle, mainBottle, searchBottles } from "../shared/waterBottles";
import { cleanFit, dayKey } from "../shared/fit";
import { pluginsFor } from "../shared/pluginStore";
import { fitWidgetData, waterBottle } from "../client/src/lib/fitWidgets";

test("Water, Period Tracker, Sleep Score and Medicine are premium plugins, on their own shelf", () => {
  const life = pluginsFor("life", { teacher: false, arise: true });
  for (const id of ["life-fit-water", "life-fit-period", "life-fit-sleep", "life-fit-meds"]) {
    const p = life.find((x) => x.id === id)!;
    assert.ok(p, id);
    assert.equal(p.tier, "premium", id);
    assert.equal(p.shelf, "Health trackers", id);
  }
  assert.equal(life.find((x) => x.id === "life-fit-food")!.tier, "mini", "only those four");
});

test("a list of bottles by brand, size and kind, searchable, with your own too", () => {
  assert.ok(BOTTLES.length > 60);
  assert.equal(new Set(BOTTLES.map((b) => b.id)).size, BOTTLES.length, "ids don't repeat");
  const stanley = BOTTLE_BY_ID.get("stanley-40")!;
  assert.equal(bottleName(stanley), "Stanley Quencher 40 oz");
  assert.equal(bottleSize(stanley.ml, "oz"), "40 oz");
  assert.equal(bottleSize(1000, "ml"), "1000 ml");
  assert.ok(searchBottles("stanley 40").some((b) => b.id === "stanley-40"));
  assert.ok(searchBottles("owala").every((b) => b.brand === "Owala"));
  assert.ok(searchBottles("tumbler").every((b) => b.kind === "tumbler"));
  assert.ok(searchBottles("gallon").some((b) => b.id === "jug-gallon"));
  const mine = customBottle("My blue bottle", 24, "oz", "bottle", 1)!;
  assert.equal(mine.ml, 710);
  assert.equal(customBottle("", 24, "oz"), null);
  assert.equal(customBottle("Huge", 900, "oz"), null, "no bigger than 5 liters");
});

test("how many bottles today and how many to go", () => {
  assert.equal(bottlesOf(1774, 1183), 1.5);
  assert.equal(bottlesToGo(1774, 2500, 1183), 1);
  assert.equal(bottlesToGo(3000, 2500, 1183), 0);
  const prefs = cleanBottles({ list: [BOTTLE_BY_ID.get("owala-24"), BOTTLE_BY_ID.get("stanley-40"), { id: "bad id!", name: "x", ml: 500 }, { id: "tiny", name: "Tiny", ml: 5 }], main: "stanley-40" })!;
  assert.deepEqual(prefs.list.map((b) => b.id), ["owala-24", "stanley-40"]);
  assert.equal(mainBottle(prefs)!.id, "stanley-40");
  assert.equal(mainBottle({ list: prefs.list })!.id, "owala-24", "the first one when none is chosen");
  assert.equal(cleanBottles({ list: [] }), undefined);
  // Saved with the rest of Health & Fitness.
  const d = cleanFit({ bottles: prefs });
  assert.equal(d.bottles?.main, "stanley-40");
});

test("the widgets show the main bottle, and their buttons log half or all of it", () => {
  const today = dayKey(new Date());
  const data = cleanFit({ water: { [today]: 1774 }, profile: { units: "lb", waterGoalMl: 2500 }, bottles: { list: [BOTTLE_BY_ID.get("stanley-40")], main: "stanley-40" } });
  assert.deepEqual(waterBottle(data, today), { bottle: "Stanley Quencher 40 oz", size: 40, bottles: 1.5, toGo: 1 });
  const w = fitWidgetData(data, undefined).water;
  assert.equal(w.bottle, "Stanley Quencher 40 oz");
  assert.equal(w.bottles, 1.5);
  assert.deepEqual(waterBottle(cleanFit({}), today), {}, "no bottle picked: as before");
  const src = readFileSync("client/src/lib/fitWidgets.ts", "utf8");
  assert.match(src, /label: "\+½ bottle", action: "water-ml", amount: Math\.round\(main\.ml \/ 2\)/);
  const swift = readFileSync("native/widget-extension/DuoFit.swift", "utf8");
  assert.match(swift, /var bottle: String = ""; var size: Int = 0; var bottles: Double = 0; var toGo: Double = 0/);
  assert.match(swift, /bottle = \(try\? c\.decodeIfPresent\(String\.self, forKey: \.bottle\)\) \?\? ""/, "older data without a bottle still reads");
  assert.match(swift, /Text\("\\\(fitCount\(w\.bottles\)\) × \\\(w\.bottle\)"\)/);
});

test("the Water screen: my bottles, a main one, half or whole, and a picker with search and your own", () => {
  const src = readFileSync("client/src/pages/fit/FitApps.tsx", "utf8");
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  assert.match(src, /function BottlePicker/);
  assert.match(src, /placeholder="Stanley, Owala, 32 oz, tumbler…"/);
  assert.match(tide, /logDrink\(halfMl,/);
  assert.match(tide, /Make main/);
  assert.match(src, /Add my bottle/);
});

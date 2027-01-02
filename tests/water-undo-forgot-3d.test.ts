// Water, Jan 2, 2027 (the owner: "I can't SEE THE WORDS ... it's TOUCHING THE MENU ... the graphics and animations of
// the FISH AND WATER IS HORRIBLE - WHERE IS THE DELETE AND OR UNDO BUTTON IF SOMEONE FORGOT TO TRACK!!!").
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  BAR_GAP, STATUS_PILL, addDays, assumedBarRoom, dayOf, forgotAt, forgotDefaultTime, forgotEntry, lastEntry, recentDays, unloggedMl,
  withEntry, withoutEntry, type WaterLogEntry,
} from "../shared/waterTide";
import { PETS } from "../shared/waterPet";

const e = (id: string, at: number, ml: number): WaterLogEntry => ({ id, at, ml, drinkId: "water", label: "Bottle" });

test("days: today first, moved by whole days across months and years", () => {
  assert.deepEqual(recentDays("2027-01-02", 3), ["2027-01-02", "2027-01-01", "2026-12-31"]);
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(addDays("2024-03-01", -1), "2024-02-29");
  assert.equal(dayOf(new Date(2027, 0, 2, 23, 59).getTime()), "2027-01-02");
});

test("undo takes back the newest pour; delete takes out any one; pours stay newest first", () => {
  let list: WaterLogEntry[] = [];
  list = withEntry(list, e("a", 1000, 500));
  list = withEntry(list, e("b", 3000, 250));
  list = withEntry(list, e("c", 2000, 300)); // a forgotten one, put in its place by time
  assert.deepEqual(list.map((x) => x.id), ["b", "c", "a"]);
  assert.equal(lastEntry(list)?.id, "b");
  assert.equal(lastEntry([]), null);
  assert.deepEqual(withoutEntry(list, "c").map((x) => x.id), ["b", "a"]);
  assert.deepEqual(withEntry(list, e("b", 3000, 250)).map((x) => x.id), ["b", "c", "a"], "the same pour isn't added twice");
});

test("water in a day's total that no pour explains can be deleted as its own line (not mere rounding)", () => {
  assert.equal(unloggedMl(1000, [e("a", 1, 600)]), 400);
  assert.equal(unloggedMl(1000, [e("a", 1, 990)]), 0, "rounding");
  assert.equal(unloggedMl(500, [e("a", 1, 600)]), 0);
});

test("a drink someone forgot: at its time, today (never later than now) or yesterday", () => {
  const now = new Date(2027, 0, 2, 14, 30).getTime();
  assert.equal(forgotAt("2027-01-02", "09:15", now), new Date(2027, 0, 2, 9, 15).getTime());
  assert.equal(forgotAt("2027-01-02", "18:00", now), now, "a later time today is moved back to now");
  assert.equal(forgotAt("2027-01-01", "22:40", now), new Date(2027, 0, 1, 22, 40).getTime());
  assert.equal(forgotAt("2027-01-03", "08:00", now), null, "not tomorrow");
  assert.equal(forgotAt("2027-01-02", "25:00", now), null);
  assert.equal(forgotAt("nope", "08:00", now), null);
  const x = forgotEntry(591.5, new Date(2027, 0, 1, 22, 40).getTime(), "Hydro Flask");
  assert.ok(x && x.ml === 592 && x.label === "Hydro Flask" && x.drinkId === "water");
  assert.equal(forgotEntry(0, now), null);
  assert.equal(forgotEntry(99999, now), null);
  assert.equal(forgotDefaultTime("yesterday", now), "18:00");
  assert.equal(forgotDefaultTime("today", now), "13:30");
  assert.equal(forgotDefaultTime("today", new Date(2027, 0, 2, 0, 20).getTime()), "00:00", "not before midnight");
});

test("the Water screen: a solid readable pill, Undo beside the bottles, Delete and 'Add a drink I forgot' in History", () => {
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  assert.equal(STATUS_PILL.ink, "#0f2a3d");
  assert.match(tide, /background: STATUS_PILL\.bg, color: STATUS_PILL\.ink/);
  assert.doesNotMatch(tide, /rgba\(255,255,255,\.2\)" : dark \? "rgba\(255,255,255,\.1\)" : "rgba\(255,255,255,\.8\)" \}\}>/, "no see-through pill with white words");
  assert.match(tide, /onClick=\{undoLast\} disabled=\{!log\.length\}/);
  assert.match(tide, /data-testid="water-delete"/);
  assert.match(tide, /data-testid="water-forgot"/);
  assert.match(tide, /data-testid="water-forgot-add"/);
  assert.match(tide, /addMl\(entry\.ml, entry\.label, "water", day\)/, "a forgotten drink counts for its own day");
  assert.equal(BAR_GAP, 16);
  assert.equal(assumedBarRoom(34), 98);
  assert.equal(assumedBarRoom(0), 76);
  const fit = readFileSync("client/src/pages/fit/FitApps.tsx", "utf8");
  assert.match(fit, /const add = \(x: number, day = today\)/);
  assert.match(fit, /const remove = \(x: number, day = today\)/);
});

test("the water is drawn in 3D (lazy-loaded), with the flat water kept for phones without WebGL", () => {
  const pet = readFileSync("client/src/pages/fit/WaterPet.tsx", "utf8");
  const scene = readFileSync("client/src/pages/fit/WaterScene.ts", "utf8");
  assert.match(pet, /import\("\.\/WaterScene"\)/, "three.js loads only when Water opens");
  assert.doesNotMatch(pet, /^import \{ WaterScene \}/m);
  assert.match(pet, /getContext\("webgl2"\)/);
  assert.match(pet, /webglcontextlost/);
  assert.match(scene, /Math\.min\(2, window\.devicePixelRatio/);
  assert.match(scene, /float caustic\(/);
  assert.match(scene, /AnimationMixer/);
  for (const p of PETS) assert.ok(existsSync(`client/src/assets/water-pets/models/${p.model}.glb`), p.model);
  assert.match(readFileSync("client/src/assets/water-pets/LICENSE", "utf8"), /CC0/);
});

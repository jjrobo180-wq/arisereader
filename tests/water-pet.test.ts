// Water's pet: it lives on the water you drink (the owner, Jan 1, 2027). Dies on the 3rd missed day in a row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PETS, adoptPet, cleanPetState, deathDay, missedInRow, nextUnlock, petHealth, settlePet, shiftDay, swapPet, unlockedPets, waterStreak,
} from "../shared/waterPet";

const goal = 2000;
const days = (from: string, n: number, ml: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [shiftDay(from, i), ml]));

test("days move across months and years", () => {
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("2027-03-01", -1), "2027-02-28");
});

test("streaks count goal days in a row; today counts once met", () => {
  const water = days("2026-12-25", 7, 2100); // Dec 25–31
  assert.equal(waterStreak(water, goal, "2027-01-01"), 7, "today not met yet: up to yesterday");
  assert.equal(waterStreak({ ...water, "2027-01-01": 2000 }, goal, "2027-01-01"), 8);
  assert.equal(waterStreak({ ...water, "2026-12-28": 100 }, goal, "2027-01-01"), 3);
});

test("the animal weakens each missed day and dies on the third in a row", () => {
  const s = adoptPet(null, "goldfish", "2026-12-20");
  const water = days("2026-12-20", 10, 2500); // met through Dec 29
  assert.equal(missedInRow(water, goal, "2026-12-30", s.adopted), 0);
  assert.equal(petHealth(s, water, goal, "2026-12-31").status, "thirsty", "missed Dec 30");
  assert.equal(petHealth(s, water, goal, "2027-01-01").status, "weak", "missed Dec 30 and 31");
  assert.equal(deathDay(water, goal, "2027-01-01", s.adopted), "", "alive: the 3rd day isn't over");
  assert.equal(deathDay(water, goal, "2027-01-02", s.adopted), "2027-01-01");
  const settled = settlePet(s, water, goal, "2027-01-02");
  assert.equal(settled.died, "2027-01-01");
  assert.equal(petHealth(settled, water, goal, "2027-01-02").status, "rest");
  // Meeting the goal on the 3rd day saves it.
  assert.equal(settlePet(s, { ...water, "2027-01-01": 2000 }, goal, "2027-01-02").died, undefined);
  assert.equal(petHealth(s, { ...water, "2027-01-01": 2000 }, goal, "2027-01-01").status, "thriving");
});

test("days before it was adopted never count against it", () => {
  const s = adoptPet(null, "reef", "2027-01-01");
  assert.equal(missedInRow({}, goal, "2027-01-01", s.adopted), 0);
  assert.equal(settlePet(s, {}, goal, "2027-01-01").died, undefined);
});

test("streaks open cuter and weirder animals; a new one can be adopted after a death", () => {
  assert.deepEqual(unlockedPets(0), ["goldfish", "reef"]);
  assert.ok(unlockedPets(7).includes("axolotl"));
  assert.ok(!unlockedPets(7).includes("narwhal"));
  assert.equal(nextUnlock(7)?.id, "jelly");
  assert.equal(nextUnlock(999), null);
  assert.ok(PETS.some((p) => p.kind === "weird") && PETS.some((p) => p.kind === "cute") && PETS[0].kind === "real");
  const dead = { ...adoptPet(null, "goldfish", "2026-12-01"), died: "2026-12-10", best: 8 };
  const next = adoptPet(dead, "axolotl", "2027-01-01", "  Bubbles ");
  assert.equal(next.petId, "axolotl");
  assert.equal(next.name, "Bubbles");
  assert.equal(next.died, undefined);
  assert.deepEqual(next.rested, [{ petId: "goldfish", name: "Goldie", died: "2026-12-10" }]);
  assert.equal(adoptPet(dead, "octopus", "2027-01-01").petId, "goldfish", "not opened yet");
  assert.equal(swapPet({ ...next }, "octopus").petId, "axolotl");
});

test("kept state is checked", () => {
  assert.equal(cleanPetState({ petId: "dragon", adopted: "2027-01-01" }), null);
  assert.deepEqual(cleanPetState({ petId: "koi", adopted: "2027-01-01", best: "9", died: "nope" }), { petId: "koi", name: "Sora", adopted: "2027-01-01", best: 9 });
});

test("the Water screen is full-screen water with the pet, haptics, and room kept for the hub's menu bar", () => {
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  const pet = readFileSync("client/src/pages/fit/WaterPet.tsx", "utf8");
  assert.match(tide, /<WaterScene\b/);
  assert.match(tide, /useBarRoom\(/);
  assert.match(tide, /Outfit/);
  assert.match(pet, /export function PetAnimal/);
  for (const p of PETS) assert.match(pet, new RegExp(`${p.id}: `), `${p.id} is drawn`);
  assert.match(pet, /prefers-reduced-motion/);
  assert.doesNotMatch(pet, /[\u{1F300}-\u{1FAFF}]/u, "no emoji");
});

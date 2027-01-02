// Water's pet: it lives on the water you drink (the owner, Jan 1, 2027). Dies on the 3rd missed day in a row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import {
  PETS, TOYS, adoptPet, cleanPetState, clampPoint, deathDay, loveLine, missedInRow, nextUnlock, petHealth, petRoom, petThePet, petsToday,
  renamePet, settlePet, shiftDay, swapPet, swimStep, unlockedPets, unlockedToys, waterStreak, wanderTarget,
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
  const s = adoptPet(null, "fish", "2026-12-20");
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
  const s = adoptPet(null, "tropical", "2027-01-01");
  assert.equal(missedInRow({}, goal, "2027-01-01", s.adopted), 0);
  assert.equal(settlePet(s, {}, goal, "2027-01-01").died, undefined);
});

test("streaks open bigger and stranger animals; a new one can be adopted after a death", () => {
  assert.deepEqual(unlockedPets(0), ["fish", "tropical"]);
  assert.ok(unlockedPets(7).includes("dolphin"));
  assert.ok(!unlockedPets(7).includes("whale"));
  assert.equal(nextUnlock(7)?.id, "manta");
  assert.equal(nextUnlock(999), null);
  assert.ok(PETS.some((p) => p.kind === "weird") && PETS.some((p) => p.kind === "cute") && PETS.some((p) => p.kind === "real"));
  for (let i = 1; i < PETS.length; i++) assert.ok(PETS[i].unlock >= PETS[i - 1].unlock, "in unlock order");
  const dead = { ...adoptPet(null, "fish", "2026-12-01"), died: "2026-12-10", best: 8 };
  const next = adoptPet(dead, "dolphin", "2027-01-01", "  Bubbles ");
  assert.equal(next.petId, "dolphin");
  assert.equal(next.name, "Bubbles");
  assert.equal(next.died, undefined);
  assert.deepEqual(next.rested, [{ petId: "fish", name: "Finn", died: "2026-12-10" }]);
  assert.equal(adoptPet(dead, "whale", "2027-01-01").petId, "fish", "not opened yet");
  assert.equal(swapPet({ ...next }, "whale").petId, "dolphin");
  assert.equal(swapPet({ ...next }, "snapper").name, "Bubbles", "a name they gave stays");
  assert.equal(swapPet(adoptPet(null, "fish", "2027-01-01"), "tropical").name, "Coral", "a default name follows the animal");
});

test("animals kept from before become the nearest 3D animal, with a name they gave kept", () => {
  assert.equal(cleanPetState({ petId: "turtle", name: "Shelly", adopted: "2027-01-01", best: 5 })?.petId, "manta");
  assert.equal(cleanPetState({ petId: "turtle", name: "Shelly", adopted: "2027-01-01", best: 5 })?.name, "Glide", "an old default name changes");
  assert.equal(cleanPetState({ petId: "crab", name: "Mr Claws", adopted: "2027-01-01", best: 9 })?.name, "Mr Claws");
  assert.equal(cleanPetState({ petId: "goldfish", name: "Goldie", adopted: "2026-12-01", best: 2 })?.petId, "fish");
  for (const old of ["blowfish", "jellyfish", "otter", "seal", "octopus"]) assert.ok(cleanPetState({ petId: old, adopted: "2027-01-01", best: 0 }), old);
});

test("naming: blank puts the animal's own name back; names are trimmed to 20", () => {
  const s = adoptPet(null, "fish", "2027-01-01");
  assert.equal(renamePet(s, "  Sir   Swims-a-lot the Third  ").name, "Sir Swims-a-lot the");
  assert.equal(renamePet(s, "   ").name, "Finn");
});

test("petting counts today's pets and says so", () => {
  const s = adoptPet(null, "fish", "2027-01-01");
  assert.equal(petsToday(s, "2027-01-01"), 0);
  assert.match(loveLine(s, "2027-01-01"), /Tap Finn to pet/);
  let t = petThePet(s, "2027-01-01");
  t = petThePet(t, "2027-01-01");
  assert.equal(petsToday(t, "2027-01-01"), 2);
  assert.equal(loveLine(t, "2027-01-01"), "Finn loves that.");
  assert.equal(petsToday(petThePet(t, "2027-01-02"), "2027-01-02"), 1, "a new day starts again");
  assert.equal(petsToday(t, "2027-01-02"), 0);
  assert.equal(petThePet({ ...s, died: "2027-01-01" }, "2027-01-02").love, undefined, "a resting pet isn't petted");
});

test("toys: ball and bubbles from the start, the rest by streak", () => {
  assert.deepEqual(unlockedToys(0), ["ball", "bubbles"]);
  assert.deepEqual(unlockedToys(7), ["ball", "bubbles", "ring", "duck"]);
  for (const t of TOYS) assert.ok(existsSync(`client/src/assets/water-pets/${t.art}.png`), `${t.id} has its picture`);
});

test("it swims all over the water but never out of it or under the buttons", () => {
  const water = { left: 6, top: 300, right: 384, bottom: 600 };
  const room = petRoom(water, 100, 80);
  assert.deepEqual(room, { left: 56, top: 340, right: 334, bottom: 560 });
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let at = { x: 200, y: 450 }, minX = 999, maxX = 0, minY = 999, maxY = 0;
  for (let i = 0; i < 300; i++) {
    const to = wanderTarget(room, "swim", at, rand);
    assert.ok(to.x >= room.left && to.x <= room.right && to.y >= room.top && to.y <= room.bottom);
    minX = Math.min(minX, to.x); maxX = Math.max(maxX, to.x); minY = Math.min(minY, to.y); maxY = Math.max(maxY, to.y);
    at = to;
  }
  assert.ok(maxX - minX > (room.right - room.left) * 0.8 && maxY - minY > (room.bottom - room.top) * 0.8, "it uses the whole ocean");
  assert.equal(wanderTarget(room, "walk", at, rand).y, room.bottom, "a crab walks on the bottom");
  assert.deepEqual(petRoom({ left: 0, top: 0, right: 50, bottom: 40 }, 100, 80), { left: 25, right: 25, top: 20, bottom: 20 }, "too small: stays in the middle");
  assert.deepEqual(clampPoint({ x: -5, y: 900 }, room), { x: 56, y: 560 });
  const step = swimStep({ x: 0, y: 0 }, { x: 100, y: 0 }, 60, 0.5);
  assert.ok(step.x > 0 && step.x <= 30 && step.dir === 1 && !step.arrived);
  assert.deepEqual(swimStep({ x: 99, y: 0 }, { x: 100, y: 0 }, 60, 0.5), { x: 100, y: 0, arrived: true, dir: 1 });
});

test("kept state is checked, and the old hand-drawn animals become their new pictures", () => {
  assert.equal(cleanPetState({ petId: "dragon", adopted: "2027-01-01" }), null);
  assert.deepEqual(cleanPetState({ petId: "fish", adopted: "2027-01-01", best: "9", died: "nope" }), { petId: "fish", name: "Finn", adopted: "2027-01-01", best: 9 });
  assert.deepEqual(cleanPetState({ petId: "goldfish", name: "Goldie", adopted: "2027-01-01", best: 2 }), { petId: "fish", name: "Finn", adopted: "2027-01-01", best: 2 });
  assert.equal(cleanPetState({ petId: "koi", name: "Mr Fins", adopted: "2027-01-01" })?.name, "Mr Fins", "a name they gave stays");
  assert.equal(cleanPetState({ petId: "axolotl", adopted: "2027-01-01", rested: [{ petId: "narwhal", name: "Nova", died: "2026-12-01" }] })?.rested?.[0].petId, "whale");
  assert.deepEqual(cleanPetState({ petId: "crab", adopted: "2027-01-01", love: { day: "2027-01-01", n: 4 } })?.love, { day: "2027-01-01", n: 4 });
});

test("the Water screen is the ocean with the pet, played with by touch, and room kept for the hub's menu bar", () => {
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  const pet = readFileSync("client/src/pages/fit/WaterPet.tsx", "utf8");
  assert.match(tide, /<Ocean\b/);
  assert.match(tide, /useBarRoom\(/);
  assert.match(pet, /export function Ocean/);
  for (const p of PETS) assert.ok(existsSync(`client/src/assets/water-pets/${p.art}.png`), `${p.id} has its picture`);
  assert.ok(existsSync("client/src/assets/water-pets/LICENSE"));
  assert.match(readFileSync("client/src/assets/water-pets/LICENSE", "utf8"), /Quaternius[\s\S]*CC0/);
  for (const p of PETS) assert.ok(existsSync(`client/src/assets/water-pets/models/${p.model}.glb`), `${p.id} has its 3D model`);
  assert.match(pet, /prefers-reduced-motion/);
  assert.match(pet, /onPointerDown=\{down\}/);
  assert.match(pet, /setPointerCapture/);
  assert.doesNotMatch(pet + tide, /[\u{1F300}-\u{1FAFF}]/u, "no emoji");
});

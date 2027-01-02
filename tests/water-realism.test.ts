// Water looks and moves like real water (the owner, Jan 2, 2027: "fish looks fake, water looks fake, movement of the
// fish looks fake, toys look fake"). The swimming model (fishSwim.ts), the fish made in code (fishModel.ts), the
// WebGL water (WaterScene.ts), and the words over the water staying readable (TideWater.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { followSwimmer, newSwimmer, shimmy, spineEnvelope, spineOffset, startle, stepSwimmer, type SwimGoal } from "../client/src/pages/fit/fishSwim";
import { PROCEDURAL_FISH, __test as fishShape } from "../client/src/pages/fit/fishModel";
import { PETS, TOYS } from "../shared/waterPet";

const room = { left: 40, top: 300, right: 360, bottom: 700 };
const LEN = 145, CRUISE = 80, DT = 1 / 60;
/** A repeatable "random". */
const seeded = (n = 7) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

test("the body bends in a wave from head to tail: the head moves little, the tail most", () => {
  assert.ok(spineEnvelope(0.1) < 0.1, "head nearly still");
  assert.ok(spineEnvelope(1) > 0.95, "tail swings fully");
  for (let s = 0.2; s < 1; s += 0.1) assert.ok(spineEnvelope(s + 0.1) > spineEnvelope(s), "more motion toward the tail");
  // the wave travels tailward: a crest further back arrives later (a larger phase)
  const crest = (phase: number) => { let best = 0, at = 0; for (let s = 0.3; s <= 1; s += 0.005) { const v = spineOffset(s, 0.1, phase, 0); if (v > best) { best = v; at = s; } } return at; };
  assert.ok(crest(1.0) > crest(0.6), "the bend moves from head to tail");
  // a turn curves the body toward the tail, not the head
  assert.ok(Math.abs(spineOffset(1, 0, 0, 1)) > 10 * Math.abs(spineOffset(0.05, 0, 0, 1)));
});

test("it swims in bursts and glides, with the tail beating faster the faster it goes", () => {
  const s = newSwimmer(60, 500, 1), rand = seeded();
  const goal: SwimGoal = { x: 340, y: 480, urgency: 0, hover: true };
  let maxV = 0, glides = 0, beating = 0, freqFast = 0;
  for (let i = 0; i < 60 * 5; i++) {
    stepSwimmer(s, goal, CRUISE, LEN, DT, room, rand);
    maxV = Math.max(maxV, s.speed);
    if (s.burst > 0) { beating++; if (s.speed > CRUISE * 0.7) freqFast = Math.max(freqFast, s.freq); }
    else if (s.amp < 0.04 && s.speed > 15) glides++;
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.yaw));
    assert.ok(s.x >= room.left && s.x <= room.right && s.y >= room.top && s.y <= room.bottom);
  }
  assert.ok(maxV > CRUISE * 0.7 && maxV < CRUISE * 1.6, `cruises near its speed (${maxV})`);
  assert.ok(beating > 20, "beats its tail");
  assert.ok(glides > 5, "glides between bursts, tail held still");
  assert.ok(Math.abs(s.x - 340) < LEN * 0.5, "gets there");
  // hovering: hardly moving, tail quiet, the pectoral fins sculling
  for (let i = 0; i < 120; i++) stepSwimmer(s, goal, CRUISE, LEN, DT, room, rand);
  assert.ok(s.speed < 12, `hovers (${s.speed})`);
  assert.ok(s.freq < freqFast, "slower tail when still than when swimming fast");
  assert.ok(s.amp < 0.04 && s.scull > 0.8);
});

test("turning: it turns with its body (through facing you), never flipping in one frame, and banks into the turn", () => {
  const s = newSwimmer(200, 500, 1), rand = seeded(3);
  const goal: SwimGoal = { x: 50, y: 500, urgency: 0, hover: false };
  let prev = s.yaw, maxStep = 0, sawFront = false, frontSpeedX = Infinity, maxRoll = 0;
  for (let i = 0; i < 60 * 2; i++) {
    stepSwimmer(s, goal, CRUISE, LEN, DT, room, rand);
    maxStep = Math.max(maxStep, Math.abs(s.yaw - prev)); prev = s.yaw;
    if (Math.abs(s.yaw) < 0.2) { sawFront = true; frontSpeedX = Math.min(frontSpeedX, Math.abs(s.vx)); }
    maxRoll = Math.max(maxRoll, Math.abs(s.roll));
  }
  assert.ok(maxStep < 0.2, `no snapping (${maxStep} rad in one frame)`);
  assert.ok(sawFront, "passes through facing you");
  assert.ok(frontSpeedX < 25, "hardly moves sideways mid-turn");
  assert.ok(s.yaw < -1.4, "ends up facing the other way");
  assert.ok(maxRoll > 0.02, "banks");
});

test("startled, it darts; held, it struggles; petted, it shimmies", () => {
  const a = newSwimmer(200, 500, 1), b = newSwimmer(200, 500, 1), rand = seeded(5);
  startle(a);
  let va = 0, vb = 0;
  for (let i = 0; i < 40; i++) {
    stepSwimmer(a, { x: 360, y: 450, urgency: 1, hover: false }, CRUISE, LEN, DT, room, rand); va = Math.max(va, a.speed);
    stepSwimmer(b, { x: 360, y: 450, urgency: 0, hover: false }, CRUISE, LEN, DT, room, rand); vb = Math.max(vb, b.speed);
  }
  assert.ok(va > vb * 1.3, `the dart is faster (${va} vs ${vb})`);
  const h = newSwimmer(200, 500, 1);
  for (let i = 0; i < 30; i++) followSwimmer(h, 200 + i * 3, 500, LEN, DT, true);
  assert.ok(h.freq > 3 && h.amp > 0.1, "beats hard while held");
  const p = newSwimmer(200, 500, 1); shimmy(p);
  const before = p.phase; stepSwimmer(p, { x: 200, y: 500, urgency: 0, hover: true }, CRUISE, LEN, DT, room, rand);
  assert.ok(p.phase - before > 2 * Math.PI * 4 * DT, "a quick shimmy");
});

test("the fish are made in code, shaped like the real species", () => {
  for (const p of PETS) if (!["dolphin", "manta", "whale"].includes(p.model)) assert.ok(PROCEDURAL_FISH.includes(p.model), `${p.model} is drawn as a real fish`);
  for (const sp of ["clownfish", "bluetang", "snapper", "shark"] as const) {
    assert.ok(fishShape.profile(sp, 0).h < 0.01, `${sp}: a closed nose`);
    const mid = fishShape.profile(sp, 0.35), ped = fishShape.profile(sp, 0.98);
    assert.ok(ped.h < mid.h * 0.6 && ped.w < mid.w * 0.6, `${sp}: tapers to the tail`);
  }
  assert.ok(fishShape.profile("bluetang", 0.4).h > fishShape.profile("shark", 0.4).h * 2, "the tang is deep, the shark slender");
  const src = readFileSync("client/src/pages/fit/fishModel.ts", "utf8");
  for (const part of ["BODY_FS", "FIN_FS", "EYE_FS", "causticF", "throughWater", "deform("]) assert.ok(src.includes(part), part);
});

test("the water: real depth, light shafts, a surface seen from below, drifting specks, refractive bubbles; easy on the battery", () => {
  const scene = readFileSync("client/src/pages/fit/WaterScene.ts", "utf8");
  assert.match(scene, /exp\(-d \* vec3\(1\.0 \/ 250\.0, 1\.0 \/ 470\.0, 1\.0 \/ 880\.0\)\)/, "red absorbed first, then green");
  assert.match(scene, /light shafts fanning down/);
  assert.match(scene, /wavy silver mirror/);
  assert.match(scene, /specks drifting at three depths/);
  assert.match(scene, /BUBBLE_FS[\s\S]*rim[\s\S]*lens[\s\S]*hi2/);
  assert.match(scene, /const top = 38 \+ b\.r \* 24;/, "bigger bubbles rise faster, and they speed up");
  assert.match(scene, /Math\.min\(2, window\.devicePixelRatio/);
  assert.match(scene, /this\.rt\.setSize\(Math\.max\(4, Math\.round\(W \* pr \* 0\.5\)\)/, "the soft water at half size");
  // nothing is made per frame
  const perFrame = scene.slice(scene.indexOf("  frame(f: SceneFrame"), scene.indexOf("  async renderStill("));
  assert.ok(perFrame.length > 1000);
  assert.doesNotMatch(perFrame.replace(/private spawnBubble[\s\S]*?\n  }\n/, ""), /new THREE\.|new Array|\.clone\(\)/);
  // no downloads: no http(s) anywhere in the water
  assert.doesNotMatch(scene + readFileSync("client/src/pages/fit/fishModel.ts", "utf8"), /https?:\/\//);
  const pet = readFileSync("client/src/pages/fit/WaterPet.tsx", "utf8");
  assert.match(pet, /addEventListener\("visibilitychange", vis\)/, "stops when hidden");
  assert.match(pet, /if \(now - lastDraw < 15\.5\) return;/, "at most 60 frames a second");
  assert.match(pet, /stepSwimmer\(sw, goal, cruise, length, dt, room\)/);
  assert.doesNotMatch(pet, /const f: SceneFrame = \{/, "one frame object, filled in place");
});

test("toys float and roll on the waves; their pictures are the 3D toys and fish", () => {
  const pet = readFileSync("client/src/pages/fit/WaterPet.tsx", "utf8");
  assert.match(pet, /const rideY = here - \(t\.id === "ball" \? 11 : 9\);/, "a beach ball rides high on the surface");
  assert.match(pet, /t\.rot \+= t\.spin \* dt;/, "it rolls");
  for (const p of PETS) if (!["dolphin", "manta", "whale"].includes(p.model)) assert.ok(existsSync(`client/src/pages/fit/waterArt/${p.art}.png`), p.art);
  for (const t of TOYS) assert.ok(existsSync(`client/src/pages/fit/waterArt/${t.art}.png`), t.art);
  assert.match(pet, /import ballPng from "\.\/waterArt\/toy-ball\.png";/);
  const scene = readFileSync("client/src/pages/fit/WaterScene.ts", "utf8");
  assert.match(scene, /seen through the water: bluer at once/);
  assert.match(scene, /floating toys shade the water under them/);
});

test("words and buttons over the water stay readable, day and night", () => {
  const tide = readFileSync("client/src/pages/fit/TideWater.tsx", "utf8");
  // the contrast guard can't see the WebGL water behind the words, so it must leave this screen alone
  assert.match(tide, /data-testid="fit-water" data-cg-skip/);
  // frosted dark glass with white words over the water; the white buttons set their own colors (night themes darken .bg-white)
  assert.match(tide, /const glass = \{ background: "rgba\(4,26,44,\.5\)", backdropFilter:/);
  assert.match(tide, /const solid = \{ background: "#ffffff", color: "#123247" \};/);
  assert.doesNotMatch(tide, /\bbg-white\b/);
  assert.match(tide, /data-testid="water-pet-hint">/);
  assert.match(tide, /style=\{\{ \.\.\.solid, boxShadow/);
});

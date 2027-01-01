// Running A, Food Diary A and Mobility A (the owner, Jan 1, 2027: "Each of these need to look exactly like the
// prototype, they need to have the same theme and style on every page in the plugin"): the Recipes look, from
// components/ios/PhotoKit.tsx and photo.css, on each plugin's page and on every page and sheet it opens.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sessionMins, sessionsIn } from "../shared/fitSessions";
import { areasOf, rightNow, shelves } from "../shared/fitMobility";

const read = (f: string) => readFileSync(f, "utf8");
const css = read("client/src/components/ios/photo.css"), kit = read("client/src/components/ios/PhotoKit.tsx");

test("the look is the Recipes plugin's: white, near-black, Inter, one black main button", () => {
  for (const v of ["--bg: #ffffff", "--label: #191919", "--sec: #787774", "--sep: #ebebea", "--a: #191919"]) assert.ok(css.includes(v), v);
  assert.match(css, /font-family: Inter/);
  assert.match(css, /\.ph-btn\.is-main/);
  assert.match(kit, /import "\.\/photo\.css"/);
  assert.match(kit, /dataset\.phLook/, "while a plugin is open, its sheets and pages take the look");
  assert.match(css, /html\[data-ph-look\]\[data-fit-duo="dark"\]/, "Health & Fitness sheets at night too");
});

test("each of the three plugins is on the look, with its prototype's parts", () => {
  const run = read("client/src/pages/fit/RunningIos.tsx"), food = read("client/src/pages/fit/FoodDiaryIos.tsx"), mob = read("client/src/pages/fit/MobilityIos.tsx");
  for (const src of [run, food, mob]) { assert.match(src, /usePhotoLook\(\)/); assert.match(src, /className="ph"/); }
  assert.match(run, /label: "Discover"/); assert.match(run, /kicker="Trail of the day"/); assert.match(run, /Couch to 5K · today/); assert.match(run, /title="Your bests"/);
  assert.match(run, /ph-intervals/); assert.match(run, /className: "ph"/, "the session player in the look");
  assert.match(food, /ph-macros/); assert.match(food, /Add to \{m\.label\}/); assert.match(food, /Recipes that fit what's left/); assert.match(food, /Log food/);
  assert.match(mob, /title="Mobility & Stretching"/); assert.match(mob, /Search \$\{list\.length\} routines or a body part/);
  assert.match(read("client/src/pages/fit/FitApps.tsx"), /title === "Mobility & Stretching"\) return <MobilityIos/);
});

test("Mobility A: right now, the body parts and the shelves", () => {
  const list = sessionsIn("mobility");
  assert.equal(rightNow(list, false, 14).s?.id, "mob-desk");
  assert.match(rightNow(list, false, 14).why, /after a day of sitting/);
  assert.equal(rightNow(list, true, 14).s?.id, "mob-postlift");
  assert.equal(rightNow(list, false, 21).s?.id, "mob-full");
  assert.deepEqual(areasOf(list.find((s) => s.id === "mob-back")!), ["back"]);
  assert.ok(areasOf({ ...list[0], id: "mine", phases: [{ name: "Pigeon, left", secs: 30, kind: "pose" }] }).includes("hips"), "read from the stretches for any other");
  const sh = shelves(list);
  assert.deepEqual(sh.map((x) => x.title).slice(0, 3), ["Under 10 minutes", "For runners", "Low back relief"]);
  assert.ok(sh[0].items.every((s) => sessionMins(s) < 10));
  assert.equal(sh[sh.length - 1].items.length, list.length);
});

// Nov 30, 2026: the old all-in-one Arise Health & Fitness app is gone on every account, and nothing opens it any more.
// Its trackers (Water, Food Diary, Workouts…) are each their own app, and whatever used to open it opens the right one.
// Also: AI Apps is out of LifeHub's menu, and pages opened from LifeHub (AI tools, Office, premium plugins) go back to
// LifeHub, not WorkHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFamily, emptyFamily, isOn } from "../shared/familyHub";
import { fitTrackersOn, homeFitTracker, partForAction, trackerForPart } from "../shared/fitGroups";

test("the old app is off on every account, even ones that had it", () => {
  const f = cleanFamily({ ...emptyFamily(), sections: { cooked: true } } as any);
  assert.equal(isOn("cooked", f), false);
});

test("each thing opens its tracker", () => {
  assert.equal(trackerForPart("food"), "life-fit-food");
  assert.equal(trackerForPart("train"), "life-fit-workouts");
  assert.equal(trackerForPart("water"), "life-fit-water");
  assert.equal(trackerForPart("sleep"), "life-fit-sleep");
  assert.equal(trackerForPart("meds"), "life-fit-meds");
  assert.equal(trackerForPart("progress"), "life-fit-workouts"); // Fitness Stats is inside Workouts (Dec 31, 2026)
  assert.equal(trackerForPart(null), "life-fit-food");
  assert.equal(homeFitTracker(["life-fit-water", "life-fit-food"]), "life-fit-food");
  assert.equal(homeFitTracker(["life-fit-water"]), "life-fit-water");
  assert.equal(trackerForPart(partForAction("sleep-start")), "life-fit-sleep");
  assert.equal(trackerForPart(partForAction("breathe")), "life-fit-breathe");
  assert.equal(trackerForPart(partForAction("train")), "life-fit-workouts");
  assert.equal(trackerForPart(partForAction("weigh-in")), "life-fit-food");
  assert.equal(fitTrackersOn({ fitInstalled: [] }), false);
  assert.equal(fitTrackersOn({ fitInstalled: ["life-fit-workouts"] }), true);
});

test("nothing in LifeHub opens the old app", () => {
  const app = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.doesNotMatch(app, /CookedInDuo key=|shown === "cooked"|setSection\("cooked"/);
  assert.match(app, /if \(next === "cooked"\) \{ openFitRef\.current\(null\); return; \}/);
  assert.match(app, /if \(go === "cooked"\) \{ dismissOverlays\(\); openFitRef\.current\(/);
  assert.match(app, /if \(c\.open\.section === "cooked"\) \{ openFit\(c\.open\.app \|\| null\); return; \}/);
  assert.doesNotMatch(readFileSync("shared/lifeAssistant.ts", "utf8"), /FOOD_OPEN = \[[^\]]*"cooked"/);
});

test("AI Apps is out of the menu, and pages go back to the hub they came from", () => {
  const app = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.doesNotMatch(app, /id: "arise-ai-apps"/);
  assert.match(app, /rememberHub\(familySpace \? "family" : "life"\)/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /rememberHub\("work"\)/);
  for (const page of ["PremiumStudio", "AriseOffice", "ProApps", "ParaTeam"]) {
    const src = readFileSync(`client/src/pages/${page}.tsx`, "utf8");
    assert.match(src, /backToHub\(user\)/, page);
  }
  assert.doesNotMatch(readFileSync("client/src/pages/PremiumStudio.tsx", "utf8"), /user\?\.role === "parent" \? "#\/lifehub" : "#\/workhub"/);
});

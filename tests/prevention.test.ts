// Prevention & Health Screenings (shared/prevention.ts; Dec 30, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEMENTIA_FACTORS, cleanPrevention, doctorSummary, emptyPrevention, latestBp, markDone, planPreventionNotifications, risksFor, screeningsFor, stepsFor, summarizeHealth, toggleStep,
} from "../shared/prevention";
import { GUIDES, PREVENTION_TIPS, STUDIES } from "../shared/preventionStudies";
import { PLUGINS, familyShareable, pluginsFor, searchPlugins } from "../shared/pluginStore";

const T = "2026-12-30";
const sample = () => cleanPrevention({
  setupDone: true, profile: { birthYear: 1980, sex: "female", nicotine: "never" },
  family: [{ id: "m", relation: "mother", conditions: [{ condition: "breast", age: 52 }] }, { id: "d", relation: "father", conditions: [{ condition: "diabetes", age: 50 }] }],
  health: { at: "2026-12-29T10:00:00Z", days: 30, steps: 5240, exMinWeek: 95, sleepHours: 6.2, sys: 128, dia: 82 },
});

test("screenings follow age and sex, and family history changes the advice", () => {
  const s = screeningsFor(sample(), T);
  assert.ok(s.some((x) => x.id === "breast" && x.due && /genetic counseling/.test(x.why)));
  assert.ok(s.some((x) => x.id === "colorectal"));
  assert.ok(!s.some((x) => x.id === "prostate" || x.id === "lung"));
  const man30 = cleanPrevention({ setupDone: true, profile: { birthYear: 1996, sex: "male" }, family: [{ id: "x", relation: "father", conditions: [{ condition: "colorectal", age: 48 }] }] });
  const c = screeningsFor(man30, T).find((x) => x.id === "colorectal");
  assert.ok(c && /before 45/.test(c.earlier ?? ""), "a parent with colon cancer brings the talk early");
  const done = markDone(sample(), "breast", "2026-06-01", 2);
  const b = screeningsFor(done, T).find((x) => x.id === "breast")!;
  assert.equal(b.due, false); assert.equal(b.next, "2028-06-01");
});

test("risks are words from family, Health and smoking, never numbers", () => {
  const r = risksFor(sample(), T);
  assert.equal(r.find((x) => x.id === "breast")?.level, "higher");
  assert.equal(r.find((x) => x.id === "diabetes")?.level, "higher");
  assert.equal(r.find((x) => x.id === "heart")?.level, "raised");
  assert.ok(!r.some((x) => x.id === "prostate"));
  for (const x of r) assert.doesNotMatch(x.line, /%/);
  const dem = r.find((x) => x.id === "dementia")!;
  assert.match(dem.line, /^2 of the 14/);
  assert.equal(DEMENTIA_FACTORS.length, 14);
  const smoker = risksFor(cleanPrevention({ setupDone: true, profile: { birthYear: 1970, sex: "male", nicotine: "current", heavySmoker: true } }), T);
  assert.equal(smoker.find((x) => x.id === "lung")?.level, "higher");
});

test("today's four steps come from the plan and can be checked off", () => {
  const s = stepsFor(sample(), T);
  assert.equal(s.length, 4);
  assert.equal(s[0].id, "book-breast");
  assert.ok(s.some((x) => x.id === "walk" && /3,000/.test(x.title)));
  assert.deepEqual(stepsFor(sample(), T), s, "the same all day");
  const d = toggleStep(sample(), T, "walk");
  assert.deepEqual(d.done[T], ["walk"]);
  assert.deepEqual(toggleStep(d, T, "walk").done[T], []);
});

test("Apple Health is averaged, and typed blood pressure wins when newer", () => {
  const h = summarizeHealth({ "2026-12-28": { steps: 4000, exMin: 10, sleep: 6, sys: 120, dia: 80 }, "2026-12-29": { steps: 6000, exMin: 20, sleep: 7, sys: 135, dia: 85 } }, "2026-12-29T00:00:00Z");
  assert.equal(h.steps, 5000); assert.equal(h.exMinWeek, 105); assert.equal(h.sleepHours, 6.5); assert.equal(h.sys, 135);
  const d = { ...sample(), bp: [{ date: "2026-12-30", sys: 118, dia: 76 }] };
  assert.deepEqual(latestBp(d), { date: "2026-12-30", sys: 118, dia: 76, from: "typed" });
});

test("a week of notifications: what's due on Mondays, a tip on other days, at the chosen hour", () => {
  const plan = planPreventionNotifications(sample(), new Date(2026, 11, 30, 10, 0));
  assert.equal(plan.length, 7);
  for (const p of plan) assert.equal(p.at.getHours(), 9);
  assert.ok(plan.some((p) => p.kind === "due" && p.at.getDay() === 1));
  assert.ok(plan.filter((p) => p.kind === "tip").length >= 5);
  assert.equal(planPreventionNotifications({ ...sample(), notify: { tip: false, due: false, hour: 9 } }, new Date()).length, 0);
});

test("saved data is cleaned, and the doctor summary lists the family", () => {
  const d = cleanPrevention({ profile: { birthYear: 3000, sex: "x" }, family: [{ relation: "nobody" }, { relation: "sister", conditions: [{ condition: "fake" }, { condition: "melanoma", age: 400 }] }], factors: ["hearing", "nope"], notify: { hour: 3 } });
  assert.equal(d.profile.birthYear, undefined); assert.equal(d.profile.sex, undefined);
  assert.equal(d.family.length, 1); assert.deepEqual(d.family[0].conditions, [{ condition: "melanoma", age: null }]);
  assert.deepEqual(d.factors, ["hearing"]); assert.equal(d.notify.hour, 9); assert.equal(d.setupDone, false);
  assert.deepEqual(cleanPrevention(null), emptyPrevention());
  assert.match(doctorSummary(sample(), T), /Mom: Breast cancer at 52/);
});

test("studies, guides and tips are real and complete", () => {
  assert.ok(STUDIES.length >= 12);
  for (const s of STUDIES) { assert.ok(s.title && s.found && s.means && s.search && s.where, s.id); assert.ok(s.year >= 2000 && s.year <= 2026, s.id); }
  for (const g of GUIDES) assert.match(g.url, /^https:\/\/medlineplus\.gov\/[a-z0-9]+\.html$/);
  assert.ok(PREVENTION_TIPS.length >= 10);
});

test("in every hub's store, opened full screen, with notifications and taps wired", () => {
  for (const hub of ["life", "work"] as const) {
    const p = PLUGINS.find((x) => x.id === `${hub}-prevention`);
    assert.equal(p?.name, "Prevention & Health Screenings", hub);
    assert.match(p!.description, /not a diagnosis/);
    for (const q of ["prevention", "mammogram", "dementia", "family history"]) assert.ok(searchPlugins(PLUGINS.filter((x) => x.hub === hub), q).some((x) => x.id === p!.id), `${hub}: ${q}`);
  }
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /id === "prevention"\) return .*<PreventionApp onClose=\{onClose\} \/>/);
  const app = readFileSync("client/src/components/prevention/PreventionApp.tsx", "utf8");
  assert.match(app, /useAppData<PreventionData>\("prevention", cleanPrevention\)/);
  assert.match(app, /schedulePrevention\(data\)/);
  assert.match(readFileSync("client/src/components/prevention/prevention.css", "utf8"), /\.pv-root \{[^}]*position: fixed; inset: 0; z-index: 700/);
  assert.match(readFileSync("client/src/lib/nativeReminders.ts", "utf8"), /arise-prevention-count/);
  assert.match(readFileSync("client/src/lib/legendsTaps.ts", "utf8"), /go=pro&app=prevention/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /installLegendsTaps\(\); installPreventionTaps\(\);/, f);
});

test("it's really offered: not in a hidden category, in LifeHub, FamilyHub and WorkHub (the owner, Dec 31, 2026: \"no its not\")", () => {
  for (const hub of ["life", "work"] as const) assert.ok(pluginsFor(hub, { teacher: true }).some((p) => p.id === `${hub}-prevention`), hub);
  assert.ok(familyShareable(PLUGINS.find((p) => p.id === "life-prevention")!), "FamilyHub");
});

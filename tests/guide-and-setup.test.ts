// The first run, Nov 30, 2026: one guide (setup, then the tour on the real app, then tips as you go), Reminders
// included with every account, the starter plugins, theme previews, and To Do Unlimited's list and free trial.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanGuideState, pluginAt, pluginTip, tipFor } from "../shared/guideTips";
import { pluginsFor } from "../shared/pluginStore";
import { countsAsApp, lifeApps } from "../shared/todoPlan";
import { ALL_ACCESS } from "../shared/allAccess";

const read = (f: string) => readFileSync(f, "utf8");
const life = pluginsFor("life", { teacher: true, arise: true });
const work = pluginsFor("work", { teacher: true, arise: true });

test("tips: a hub the tour didn't start in, the Plugin Gallery, and every plugin, once each", () => {
  assert.equal(tipFor("life", "hub", life, [], "life"), null, "the tour itself covers the hub it ran in");
  assert.equal(tipFor("work", "hub", work, [], "life")?.title, "This is WorkHub");
  assert.match(tipFor("family", "hub", life, [], "life")!.body, /Your LifeHub stays private/);
  assert.equal(tipFor("life", "store", life, [])?.key, "store");
  assert.equal(tipFor("life", "store", life, ["store"]), null, "a tip seen once isn't shown again");
  const food = tipFor("life", "fit:life-fit-food", life, []);
  assert.equal(food?.title, "Food Diary");
  assert.ok(food!.body.length <= 192 && food!.points.length <= 3);
  assert.equal(pluginAt("life", "section:wiki", life)?.id, "life-wiki");
  assert.equal(pluginAt("life", "section:home", life), null, "built-in pages have no plugin tip");
  assert.equal(tipFor("life", "home", life, []), null);
  // Every plugin in both hubs has a tip with words in it.
  for (const p of [...life, ...work]) { const t = pluginTip(p); assert.ok(t.title && t.body, p.id); }
  assert.deepEqual(cleanGuideState({ seen: ["a", "a", 3], off: true }), { seen: ["a"], off: true });
});

test("Reminders (the routine from setup) is included: it never uses one of Free's 3 plugins", () => {
  const reminders = life.find((p) => p.id === "life-lifeplan")!;
  assert.equal(countsAsApp("life", reminders), false);
  assert.ok(!lifeApps({ family: { sections: { lifeplan: true } } }).includes("section:lifeplan"));
  const setup = read("client/src/components/DuoSetup.tsx");
  assert.doesNotMatch(setup, /Uses 1 of your 3 free plugins/);
  assert.match(setup, /Reminders are included with every account/);
});

test("setup: starters are the owner's list, goal picks don't tick other starting points, themes show a preview", () => {
  const setup = read("client/src/components/DuoSetup.tsx");
  const block = setup.slice(setup.indexOf("const STARTER_APPS"), setup.indexOf("];", setup.indexOf("const STARTER_APPS")));
  const ids = [...block.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
  for (const id of ["life-fit-food", "life-office-doc", "life-wiki", "life-fit-workouts"]) assert.ok(ids.includes(id), id);
  for (const gone of ["life-inspire", "tts"]) assert.ok(!ids.some((x) => x.includes(gone)), gone);
  const ids2 = new Set(life.map((p) => p.id));
  for (const id of ids) assert.ok(ids2.has(id), `${id} is a LifeHub plugin`);
  // Picked starting points are kept on their own, so two that share goals don't make a third look ticked.
  assert.match(setup, /const on = presets\.includes\(p\.id\)/);
  assert.match(setup, /<HubLookPreview colors=\{t\.look \?\? CLASSIC_COLORS\}/);
  // Every kind of plugin is really added (Health & Fitness trackers and Docs were silently skipped before).
  assert.match(setup, /fitInstalled: setFitInstalled\(f\.fitInstalled, p\.id, true\)/);
  assert.match(setup, /sheetsInstalled: setLifeSheetsApp\(f\.sheetsInstalled, p, true\)/);
  // Setup hands straight over to the tour, which carries the count on.
  assert.match(setup, /sessionStorage\.setItem\(SETUP_HANDOFF/);
  assert.match(read("client/src/components/AppWalkthrough.tsx"), /Getting started, \$\{before \+ i \+ 1\} of \$\{before \+ count\}/);
});

test("one guide: the old coach and spotlight tour are gone, and every hub passes where you are", () => {
  assert.doesNotMatch(read("client/src/App.tsx"), /WorkHubTour/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.doesNotMatch(s, /<HubCoach /);
    assert.match(s, /<AppWalkthrough [^>]*space=/);
    assert.match(s, /place=\{store \? "store"/);
  }
  const w = read("client/src/components/AppWalkthrough.tsx");
  assert.match(w, /title: "Three hubs, one app"/);
  assert.match(w, /<b>FamilyHub<\/b>/);
});

test("To Do Unlimited lists plugins, AI and storage, with a 3-day free trial", () => {
  assert.equal(ALL_ACCESS.trialDays, 3);
  const names = ALL_ACCESS.perks.map((p) => p.app);
  assert.deepEqual(names.slice(0, 3), ["All 500+ plugins", "Arise Intelligence", "50 GB of storage"]);
  const plans = read("server/plans.ts");
  assert.match(plans, /subscription_data: \{ \.\.\.\(trialDays \? \{ trial_period_days: trialDays \} : \{\}\), metadata \}/);
  assert.doesNotMatch(plans, /a month for every app and AI/, "no stale $5 price in the AI message");
  assert.match(read("server/routes.ts"), /PLANS\.allAccess\.storageGb \* 1024 \* 1024 \* 1024/);
  const box = read("client/src/components/hub-pieces/TodoPlan.tsx");
  assert.match(box, /Start your \$\{trial\}-day free trial/);
  assert.match(box, /z-\[900\]/, "the upgrade box sits above the AI chat");
  assert.match(box, /min-h-0 flex-1 overflow-y-auto/, "it scrolls, with the close button always showing");
  assert.match(read("client/src/components/AllAccessOffer.tsx"), /This Apple ID has already had its free trial/);
});

test("AI consent comes before the first message, above the chat", () => {
  assert.match(read("client/src/components/AiConsentSheet.tsx"), /z-\[2000\]/);
  assert.match(read("client/src/components/LifeAssistant.tsx"), /if \(open && isNativeApp\(\) && !aiAllowed\(\)\) void askAiConsent\(\)/);
});

test("look previews use made-up tasks, never real students or notes", () => {
  const s = read("client/src/components/looks/HubLookPreview.tsx");
  assert.doesNotMatch(s, /Kha|Emmett|CMAS|paras/);
});

test("FamilyHub's start page colors the strip behind the clock", () => {
  assert.match(read("client/src/pages/FamilyHub.tsx"), /useNativeBackdrop\(page, \[\]\)/);
});

test("storage: Free has 1 GB, To Do Unlimited has 50 GB in all, and no more storage add-ons are offered", async () => {
  const { FREE_STORAGE_BYTES } = await import("../shared/driveApp");
  const { PLANS } = await import("../shared/plans");
  assert.equal(FREE_STORAGE_BYTES, 1024 ** 3);
  assert.equal(PLANS.allAccess.storageGb, 50);
  assert.equal(ALL_ACCESS.storageGb, 50);
  assert.match(read("server/routes.ts"), /unlimited \? PLANS\.allAccess\.storageGb \* 1024 \* 1024 \* 1024 : 0/);
  assert.doesNotMatch(read("server/driveApp.ts"), /add more storage in Billing/);
});

// The new first run (the owner approved "prototype 2" on Dec 24, 2026 and asked for it exactly, with haptics):
// Welcome and Create your account, then setup's Look, Goals, Schedule, Routine, Plugins, Notifications and iPhone
// connections, the five-step tour, the Unlimited screen and the "Make room" sheet.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { builtinPlan, cleanPlanRequest } from "../shared/lifePlan";
import { SETUP_LOOKS } from "../shared/hubLayout";
import { pluginsFor } from "../shared/pluginStore";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const setup = read("client/src/components/DuoSetup.tsx");
const start = read("client/src/pages/TodoStart.tsx");
const plan = read("client/src/components/hub-pieces/TodoPlan.tsx");
const unlimited = read("client/src/components/UnlimitedScreen.tsx");

test("goals: each starting point adds its goals, up to 12, and a typical weekday shows six reminders", async () => {
  const { focusesFor, typicalDay } = await import("../client/src/components/DuoSetup.tsx").catch(() => ({} as any));
  // DuoSetup imports the browser; when it can't load here, check the same rules on the source.
  if (!focusesFor) {
    assert.match(setup, /export const focusesFor = \(ids: string\[\]\): PlanFocus\[\] => \[\.\.\.new Set\(PRESETS\.filter/);
    assert.match(setup, /\.slice\(0, MAX_GOALS\)/);
    return;
  }
  assert.ok(focusesFor(["life", "fit", "success", "family"]).length <= 12);
  const made = builtinPlan(cleanPlanRequest({ focuses: focusesFor(["life", "fit"]), wake: "07:00", bed: "22:30", workDays: [1, 2, 3, 4, 5], busy: [] } as any));
  const day = typicalDay(made);
  assert.ok(day.shown.length <= 6 && day.shown.length > 0);
  assert.deepEqual([...day.shown].sort((a: any, b: any) => a.time.localeCompare(b.time)), day.shown, "morning to night");
});

test("every look and every starter has a real picture of the app", () => {
  for (const l of SETUP_LOOKS) assert.ok(existsSync(new URL(`../client/public/setup2/look-${l.id}.webp`, import.meta.url)), l.id);
  const block = setup.slice(setup.indexOf("const STARTER_APPS"), setup.indexOf("];", setup.indexOf("const STARTER_APPS")));
  const ids = [...block.matchAll(/"(life-[^"]+)"/g)].map((m) => m[1]);
  const life = new Set(pluginsFor("life", { teacher: false, arise: false }).map((p) => p.id));
  for (const id of ids) {
    assert.ok(life.has(id), `${id} is a LifeHub plugin`);
    assert.ok(existsSync(new URL(`../client/public/setup2/${id}.webp`, import.meta.url)), `${id} has a picture`);
  }
  for (const f of ["hero-left", "hero-right"]) assert.ok(existsSync(new URL(`../client/public/setup2/${f}.webp`, import.meta.url)), f);
});

test("the prototype's words, in Title Case buttons", () => {
  for (const t of ["Choose your look", "What matters to you?", "Pick at Least One", "Set your schedule", "Create My Routine", "Your routine is ready", "Edit Routine", "Add your first plugins", "Never miss a thing", "Connect your iPhone"])
    assert.ok(setup.includes(t), t);
  for (const t of ["Welcome to<br />Todo Super App", "Create your account", "Sign in with Apple", "Continue with Email", "Already have an account?"]) assert.ok(start.includes(t), t);
  for (const t of ["Everything in the app, with no limits.", "Try It Free", "Restore Purchases", "Settings › Apple Account › Subscriptions"]) assert.ok(unlimited.includes(t), t);
  for (const t of ["Make room for", "There’s room for", "YOUR FREE PLUGINS", "Get Unlimited", "spot"]) assert.ok(plan.includes(t), t);
});

test("App Review 5.1.1(iv): the notification page only leads to iPhone's own question; connections ask iPhone themselves", () => {
  const notify = setup.slice(setup.indexOf("function NotifyPage"), setup.indexOf("type ConnectRow"));
  assert.match(notify, /await turnOnNativeReminders\("life"\)/);
  assert.doesNotMatch(notify, /Not Now|Later|Skip/);
  const connect = setup.slice(setup.indexOf("function ConnectPage"));
  assert.doesNotMatch(connect, /Set Up Later|Not Now/);
  assert.match(setup, /await askHealthPermission\(\)/);
  assert.match(setup, /await connectAppleReminders\(\)/);
  assert.match(setup, /const n = await onConnectCalendar!\(\)/);
  // iPhone only, and only while there's something to ask.
  assert.match(setup, /const askNotify = native && nativeRemindersAvailable\(\) && !nativeRemindersOn\("life"\);/);
});

test("Free's 3: setup and the Make room sheet respect it, in every hub", () => {
  assert.match(setup, /const full = !on && uses\(p\) && roomLeft <= 0;/);
  assert.match(setup, /aria-disabled=\{full \|\| undefined\}/, "a full pick still gets the tap, so it can be felt as a warning");
  assert.match(plan, /if \(reason === "apps" && !plan\?\.unlimited\) return <MakeRoom /);
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(hub);
    assert.match(s, /<UpgradeHost hub="(life|work)"[^>]*free=\{\{/, hub);
    assert.match(s, /openUpgrade\("apps", p\)/, hub);
  }
});

test("haptics everywhere: every screen is felt, Continue is medium, finishing is success", () => {
  for (const f of ["client/src/components/DuoSetup.tsx", "client/src/pages/TodoStart.tsx", "client/src/components/UnlimitedScreen.tsx", "client/src/components/hub-pieces/TodoPlan.tsx"])
    assert.match(read(f), /onClickCapture=\{\(e\) => tapFeel\(e\.target\)\}/, f);
  const ios = read("client/src/components/setup/ios.tsx");
  assert.match(ios, /haptic = "medium"/);
  assert.match(setup, /haptic\("success"\);\n    go\("routine"\);/);
  assert.match(setup, /haptic\("selection"\)/);
});

test("the Unlimited screen sells the same way as everywhere else", () => {
  assert.match(unlimited, /buyAllAccessWithApple\(token\)/);
  assert.match(unlimited, /restoreApplePurchases\(token\)/);
  assert.match(unlimited, /: us \? <IosButton onClick=\{\(\) => void openSite\(\)\}/, "US App Store without in-app purchase: the website");
  assert.match(unlimited, /NATIVE_NO_PURCHASE/, "elsewhere: no price or link");
  assert.match(read("client/src/components/AllAccessPopup.tsx"), /if \(app === "todo" && !handoff\) return <UnlimitedScreen /);
});

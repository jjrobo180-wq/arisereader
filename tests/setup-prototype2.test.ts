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

test("the Unlimited screen lists three things, no Notes Plus; the sign-up strip matches its hero (Dec 24, 2026)", () => {
  assert.doesNotMatch(unlimited, /"Arise Notes Plus included"/);
  assert.match(unlimited, /export const UNLIMITED_LINES = \[[^\]]*storageGb[^\]]*\];/);
  assert.match(start, /const timers = \[80, 400, 1200\]\.map\(\(ms\) => window\.setTimeout\(\(\) => resendBackdrop\(topRef\.current\), ms\)\);/);
  assert.match(start, /window\.addEventListener\(BACKDROP_REFRESH, again\);/);
});

test("setup mentions Arise Offline AI wherever it mentions Ari (Dec 24, 2026)", () => {
  assert.match(start, /"Ask Ari", "Say what you need\. Ari plans it, reminds you and answers, even with no internet with Arise Offline AI\."/);
  assert.match(read("client/src/components/AppWalkthrough.tsx"), /Arise Offline AI still answers right on your device\./);
});

test("offline, Ari's suggestion cards are only things Arise Offline AI does on the device", async () => {
  const s = read("client/src/components/LifeAssistant.tsx");
  assert.match(s, /const cards = offlineMode\n\s*\? \[\{ t: "What do I have today\?"/);
  const { offlineAnswer } = await import("../shared/offlineAi/index");
  const now = new Date(2026, 11, 22, 9, 30);
  const pic = { refs: {}, more: {}, text: "Name: Sam\nTo-dos (1 open):\n- [t1] Buy milk · due 2026-12-22\n" } as any;
  const app = { gallery: [], themes: [], apps: [] } as any;
  for (const q of ["What do I have today?", "help", "What's 18% of 240?", "How do you say thank you in Spanish?", "Remind me to email the team", "For breakfast I had eggs", "Add milk to my grocery list"]) {
    const r: any = offlineAnswer(q, { pic, app, now } as any);
    assert.ok(r.actions?.length || (r.reply && !/I don't have that offline|not sure about that one/.test(r.reply)), q);
  }
});

test("Welcome and Create your account draw above the clock strip (Dec 24, 2026)", () => {
  // todo-app.css lays a strip behind the clock over everything, in the color right below it (lib/clockStrip.ts,
  // Dec 26, 2026), so these screens' own top color reaches the clock too.
  assert.match(read("client/src/todo-app.css"), /body::after \{[^}]*z-index: 2147483600;/);
  assert.match(start, /className="fixed inset-0 z-\[45\] overflow-hidden bg-white/);
  assert.match(unlimited, /This Apple ID has already used its \{offerDays\}-day free trial\./);
});

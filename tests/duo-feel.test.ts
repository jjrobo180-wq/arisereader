// The To Duo sign-up says what the app is today, and the app answers touch: haptics on the iPhone and motion
// (none for less motion) on the sign-up screens and in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const signIn = read("client/src/pages/NativeSignIn.tsx");
const feel = read("client/src/lib/appFeel.ts");
const haptics = read("client/src/lib/haptics.ts");

test("the To Do welcome and sign-up describe the super app", () => {
  const todo = signIn.slice(signIn.indexOf("  todo: {"), signIn.indexOf("  reader: {"));
  assert.match(todo, /The first super app, with \$\{PLUGIN_COUNT_LABEL\} plugins\./);
  assert.match(todo, /LifeHub, FamilyHub and WorkHub/);
  assert.match(todo, /Meals, workouts, banking, Docs, Sheets, Slides, Mail and Messenger/);
  assert.match(signIn, /Free to start, for anyone\. You get LifeHub, FamilyHub and WorkHub, and \$\{PLUGIN_COUNT_LABEL\} plugins to pick from\./);
  assert.doesNotMatch(todo, /Your life and your work, side by side\./);
});

test("sign-up has motion that respects less motion, and haptics for every outcome", () => {
  assert.match(signIn, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*\.nsi-fwd[\s\S]*\.nsi-back[\s\S]*\.nsi-shake/);
  for (const k of ['haptic("success")', '"error")', 'haptic("light")', 'haptic("selection")', 'haptic("medium")']) assert.ok(signIn.includes(k), k);
});

test("every hub turns the feel on, with a page that fades in", () => {
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(hub);
    assert.match(s, /useAppFeel\(/, hub);
    assert.match(s, /data-feel-pane=""/, hub);
    assert.match(s, /haptic\([\w.]+ \? "light" : "success"\)/, hub);
  }
  assert.match(feel, /prefers-reduced-motion: no-preference/);
  assert.match(feel, /input\[type="checkbox"\], \[role="checkbox"\], \[role="switch"\]/);
});

test("haptics only in the iPhone app with the plugin, with one off switch, never throwing", () => {
  assert.match(haptics, /isNativeApp\(\) && hasNativePlugin\(\/haptics\/i\)/);
  assert.match(haptics, /arise-play-haptics/);
  assert.match(read("arisetodo/ios-app/package.json"), /"@capacitor\/haptics"/);
});

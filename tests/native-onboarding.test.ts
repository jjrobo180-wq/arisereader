// The Todo Super App iPhone app's own sign-in screens and first run (pages/NativeSignIn.tsx and the
// app version of components/AppWalkthrough.tsx). The website keeps pages/SignIn.tsx.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the iPhone app signs in on its own screen; the website keeps its page", () => {
  const app = read("client/src/App.tsx");
  assert.match(app, /isNativeApp\(\) \? <NativeSignIn \/> : <SignIn \/>/);
  const s = read("client/src/pages/NativeSignIn.tsx");
  assert.match(s, /askApple\(nativeAppInfo\(\)\.bundle\)/, "Sign in with Apple, for whichever app this is");
  assert.match(s, /\/api\/arise-todo\/register/, "free account");
  assert.match(s, /\/api\/arise-todo\/confirm-email/, "email code");
  assert.match(s, /<ForgotSignIn \/>/, "forgot username or password");
  assert.match(s, /LEGAL\.terms/); assert.match(s, /LEGAL\.privacy/);
  assert.doesNotMatch(s, /sample1234|trySample/, "no sample accounts in the app");
  // iPhone zooms the page when a field's text is under 16px.
  for (const m of s.matchAll(/<input[^>]*className="([^"]*)"/g)) assert.match(m[1], /text-\[(1[6-9]|[2-9]\d)px\]/, m[1]);
});

test("the app's first run shows the full-screen tour; iPhone connections open only when asked for", () => {
  const w = read("client/src/components/AppWalkthrough.tsx");
  // One tour everywhere (Nov 30, 2026): the website gets the same tour on the live app.
  assert.match(w, /return <NativeTour steps=\{pages\}/);
  assert.match(w, /data-testid=\{`setup-\$\{r\.id\}-go`\}/, "each row has its own button");
  assert.match(w, /await turnOnNativeReminders\(hub\)/, "the notifications button raises iOS's permission prompt");
  assert.match(w, /data-testid="native-notify-later"/);
  // App Review 5.1.1(iv): no "Not now" before a permission prompt, and the setup page isn't shown unasked.
  assert.doesNotMatch(w, /"Not now"/);
  assert.match(w, /const \[asking, setAsking\] = useState\(setupOnly\);/);
  const fit = read("client/src/pages/fit/FitOnboard.tsx");
  assert.doesNotMatch(fit, />Not now</);
  assert.doesNotMatch(fit.match(/const ORDER: StepId\[\] = \[[^\]]*\]/)![0], /"access"/);
  assert.match(w, /native \? st\.id !== "notify"/, "no second reminders page on the iPhone");
});

test("the Apple Health write explanation matches what Health & Fitness saves (App Review 5.1.1)", () => {
  const cfg = read("arisetodo/ios-app/configure-ios.py");
  assert.doesNotMatch(cfg, /does not write to Apple Health/);
  const writes = read("client/src/pages/fit/fitNative.ts").match(/const WRITE = \[([^\]]*)\]/)![1];
  assert.match(writes, /"weight"/);
  assert.match(cfg, /"NSHealthUpdateUsageDescription": f"\{NAME\} saves your weigh-ins/);
});

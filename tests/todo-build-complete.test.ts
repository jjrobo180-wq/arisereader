// "Incompatible With Apple Watch" (Dec 13, 2026): build 575 went to TestFlight without its widgets, Apple Watch app
// and Share, because Apple's API timed out on the widget profile and the build carried on without them. Installing it
// would have removed the watch app. Slow answers are tried again, and a TestFlight build stops rather than ship stripped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("a To Do TestFlight build never goes out without its widgets, watch app and Share", () => {
  const wf = readFileSync(".github/workflows/arisetodo-signed-release.yml", "utf8");
  const guard = wf.indexOf("Stop if the widgets, watch app or Share would be missing from a TestFlight build");
  assert.ok(guard > 0 && guard < wf.indexOf("name: Add the widget extension (signed)"));
  assert.match(wf.slice(guard, guard + 600), /if: env\.WIDGETS != '1' && \(\(github\.event_name == 'push'[^\n]*inputs\.upload\)\)\n\s+run: \|\n[^\n]*\n\s+exit 1/);
  const signing = readFileSync(".github/scripts/apple_signing.py", "utf8");
  assert.match(signing, /except \(TimeoutError, urllib\.error\.URLError, ConnectionError\)/);
  assert.match(signing, /e\.code in \(429, 500, 502, 503, 504\)/);
});

test("every app change on master goes to TestFlight by itself, one build at a time (the owner, Dec 20, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const wf = readFileSync(".github/workflows/arisetodo-signed-release.yml", "utf8");
  assert.match(wf, /branches: \[master, /);
  for (const p of ["'client/src/**'", "'shared/**'", "'native/**'", "'arisetodo/ios-app/**'"]) assert.ok(wf.includes(`- ${p}`), p);
  assert.equal(wf.split("github.ref == 'refs/heads/master' || contains(github.event.head_commit.message, '[approved-testflight]')").length - 1, 4, "the iPhone, widget check, Apple TV and Vision Pro uploads");
  assert.match(wf, /concurrency:\n  group: arisetodo-testflight-\$\{\{ github\.ref \}\}\n  cancel-in-progress: false/);
});

test("the To Do app's name under the icon is Super App, on iPhone, Share, Watch, TV and Vision Pro", () => {
  const cfg = readFileSync("arisetodo/ios-app/configure-ios.py", "utf8");
  assert.match(cfg, /^DISPLAY = "Super App"$/m);
  assert.ok(cfg.includes('"CFBundleDisplayName": DISPLAY,'));
  assert.ok(readFileSync(".github/scripts/add_share_extension.rb", "utf8").includes("<key>CFBundleDisplayName</key><string>Super App</string>"));
  const yml = readFileSync(".github/workflows/arisetodo-signed-release.yml", "utf8");
  assert.equal((yml.match(/--display "Super App"/g) || []).length, 3);
  assert.ok(!yml.includes('--display "Todo Super App"'));
});

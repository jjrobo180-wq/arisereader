// Todo Super App's iPhone app opens on its own loading screen, not Capacitor's gray placeholder "X" and a black screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the To Do build adds the loading screen; the websites don't", () => {
  const cfg = readFileSync("vite.todo.config.ts", "utf8");
  assert.match(cfg, /todoLoadingScreen\(\)/);
  assert.match(cfg, /todo-loading\.html/);
  assert.doesNotMatch(readFileSync("vite.config.ts", "utf8"), /todo-loading/);
  assert.doesNotMatch(readFileSync("client/index.html", "utf8"), /todo-boot/);
});

test("the loading screen: navy with the icon, then it opens onto the app's page, then it leaves", () => {
  const html = readFileSync("client/todo-loading.html", "utf8");
  assert.match(html, /id="todo-boot"/);
  assert.match(html, /#211c55/, "the navy of the iPhone's launch screen");
  assert.match(html, /class="tb-half tb-top"/);
  assert.match(html, /class="tb-half tb-bot"/);
  assert.match(html, /#f4f4f7/, "it opens onto the light page");
  assert.match(html, /#191919/, "or the dark page in night mode");
  assert.match(html, /arise-night-auto/);
  assert.match(html, /Your hubs are ready\./);
  assert.match(html, /data:image\/png;base64,/);
  assert.match(html, /> 12000\) hide\(\)/, "never stays more than 12 seconds");
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, "nothing downloaded (no live updates)");
});

test("the iPhone launch screen is navy with the icon, not the placeholder", () => {
  const cap = JSON.parse(readFileSync("arisetodo/ios-app/capacitor.config.json", "utf8"));
  assert.equal(cap.plugins.SplashScreen.backgroundColor, "#211c55");
  assert.equal(cap.ios.backgroundColor, "#211c55");
  assert.match(readFileSync("arisetodo/ios-app/configure-ios.py", "utf8"), /splash-2732\.png/);
  assert.ok(readFileSync("arisetodo/ios-app/splash-2732.png").length > 1000);
});

test("a change to the opening screen goes to TestFlight by itself", () => {
  const wf = readFileSync(".github/workflows/arisetodo-signed-release.yml", "utf8");
  assert.match(wf, /- 'client\/todo-loading\.html'/);
  assert.match(wf, /- 'vite\.todo\.config\.ts'/);
});

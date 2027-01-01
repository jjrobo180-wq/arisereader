// Todo Super App's iPhone app opens on its own loading screen (01 · Hub Split Mark), not Capacitor's gray placeholder "X".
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

test("the loading screen: Hub Split Mark with dual cards, 3-hub dots, and night mode", () => {
  const html = readFileSync("client/todo-loading.html", "utf8");
  assert.match(html, /id="todo-boot"/);
  assert.match(html, /#f8f8fa/, "alabaster light canvas matching the native launch screen");
  assert.match(html, /#0c0c10/, "dark canvas in night mode");
  assert.match(html, /#5b3df5/, "Arise violet squircle");
  assert.match(html, /class="tb-icon"/);
  assert.match(html, /class="tb-card-l"/);
  assert.match(html, /class="tb-card-r"/);
  assert.match(html, /#0284c7/, "Work hub dot");
  assert.match(html, /#0e8a6e/, "Life hub dot");
  assert.match(html, /#d97706/, "Family hub dot");
  assert.match(html, /arise-night-auto/);
  assert.match(html, /> 12000\) hide\(\)/, "never stays more than 12 seconds");
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, "nothing downloaded (no live updates)");
});

test("the iPhone launch screen is #f8f8fa with the icon, not the placeholder", () => {
  const cap = JSON.parse(readFileSync("arisetodo/ios-app/capacitor.config.json", "utf8"));
  assert.equal(cap.plugins.SplashScreen.backgroundColor, "#f8f8fa");
  assert.equal(cap.ios.backgroundColor, "#f8f8fa");
  assert.match(readFileSync("arisetodo/ios-app/configure-ios.py", "utf8"), /splash-2732\.png/);
  assert.ok(readFileSync("arisetodo/ios-app/splash-2732.png").length > 1000);
});

test("a change to the opening screen goes to TestFlight by itself", () => {
  const wf = readFileSync(".github/workflows/arisetodo-signed-release.yml", "utf8");
  assert.match(wf, /- 'client\/todo-loading\.html'/);
  assert.match(wf, /- 'vite\.todo\.config\.ts'/);
});

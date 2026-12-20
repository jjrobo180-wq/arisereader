// The To Do app is called Todo Super App (Dec 20, 2026, the owner), with a small "by Arise" where the name stands on
// its own (website logo, sign-in, loading screen), so people who knew it as Arise To Do aren't lost.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const read = (f: string) => readFileSync(f, "utf8");

test("no 'Arise To Do' is left in the app, the website or the native apps", () => {
  const left = execSync("grep -rIl 'Arise To Do' client shared server native desktop mac || true").toString().trim();
  assert.equal(left, "", left);
  assert.ok(!execSync("grep -rIl 'class=\"todo\">To Do\\|Arise <span>To Do' client script || true").toString().trim());
});

test("the name with its small 'by Arise' line", () => {
  assert.ok(read("client/todo-loading.html").includes('<div class="tb-name">Todo <span>Super App</span><small class="tb-by">by Arise</small></div>'));
  assert.ok(read("client/src/pages/SignIn.tsx").includes(">by Arise</small>"));
  assert.ok(read("client/public/educator.html").includes('Todo <span class="todo">Super App</span> <span class="sa"'));
  assert.ok(read("client/public/educator.html").includes(">by Arise</span>"));
  assert.ok(read("client/src/pages/FamilyPhotosShare.tsx").includes('Todo <span>Super App</span><small className="fps-by">by Arise</small>'));
});

test("the plan is Todo Super App Unlimited, and the iPhone asks for permissions as Todo Super App", () => {
  assert.ok(!execSync("grep -rIP '(?<!Super App )To Do Unlimited' client/src shared server || true").toString().trim());
  assert.match(read("arisetodo/ios-app/configure-ios.py"), /^NAME = "Todo Super App"$/m);
});

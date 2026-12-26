// The Mac app (mac/): named Todo Super App like the iPhone app, with every hub in its Go menu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the Mac app is called Todo Super App", () => {
  const yml = read("mac/project.yml");
  assert.match(yml, /PRODUCT_NAME: Todo Super App\n/);
  assert.match(yml, /CFBundleDisplayName: Todo Super App\n/);
  assert.doesNotMatch(read("mac/AriseToDuo/AriseToDuoApp.swift"), /"Arise To Duo/);
});

test("every hub has a shortcut on the Mac: LifeHub, FamilyHub, WorkHub", () => {
  const app = read("mac/AriseToDuo/AriseToDuoApp.swift");
  assert.match(app, /"LifeHub"\) \{ browser\.go\("\/app#\/lifehub"\) \}\.keyboardShortcut\("1"\)/);
  assert.match(app, /"FamilyHub"\) \{ browser\.go\("\/app#\/familyhub"\) \}\.keyboardShortcut\("2"\)/);
  assert.match(app, /"WorkHub"\) \{ browser\.go\("\/app#\/workhub"\) \}\.keyboardShortcut\("3"\)/);
});

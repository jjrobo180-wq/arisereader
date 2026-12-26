import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner (Dec 6, 2026): "Take Arise Reader off arisetodo plugins and delete any plugins Arise Reader on all accounts".
// It was never a stored plugin: each hub drew it in its menu, so it comes out of the menus themselves, for everyone.
test("Arise Reader is in no hub's menu, on a computer or a phone, for anyone", () => {
  assert.match(readFileSync("shared/hubTabGroups.ts", "utf8"), /g\.id !== "arise" && groupTabs\(/);
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.ok(!life.includes('data-testid="life-section-reader"'), "LifeHub's Arise Learning row");
  assert.ok(!/\{ id: "reader", label: "Reader"/.test(life), "LifeHub's phone menu");
  assert.match(life, /&& id !== "reader"\); \/\/ Arise Reader is off every hub/);
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.ok(!/\n\s*\{readerBlock\}\n/.test(work), "WorkHub's classic menu");
  assert.ok(!/id: "reader", title: "Arise Reader/.test(readFileSync("shared/gettingStarted.ts", "utf8")), "Getting started");
});

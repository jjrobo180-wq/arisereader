// The owner picked prototype 2 (Dec 6, 2026): the hub you're in is a quiet "[L] LifeHub ⌄" line that opens a menu of
// hubs, and "Move to FamilyHub" is in a ··· menu, not a violet pill. The Messenger's Look menu stays on the screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");

test("the phone's hub row is one hub line with a menu of hubs", () => {
  const s = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(s, /data-testid="phone-hub-line"/);
  assert.match(s, /data-testid="phone-hub-menu"/);
  assert.match(s, /phone-rail-\$\{h\.id\}/);
  assert.match(s, /data-testid="phone-hub-new"/);
  assert.match(read("client/src/quiet-menu.css"), /\.plm-hubmenu \{/);
});

test("Move to FamilyHub is in a ··· menu, not a violet pill", () => {
  const s = read("client/src/components/family-hub/MoveBetweenHubs.tsx");
  const fn = s.slice(s.indexOf("export function MoveAppButton"));
  assert.match(fn, /MoreHorizontal/);
  assert.match(fn, /role="menu"/);
  assert.match(fn, /data-testid="move-app-go"/);
  assert.ok(!/border-violet-200/.test(fn));
});

test("the Messenger's Look menu opens to the left of its button so it fits on a phone", () => {
  const s = read("client/src/components/TeamChat.tsx");
  const line = s.split("\n").find((l) => l.includes('data-testid="tc-look-menu"'))!;
  assert.match(line, /absolute right-0/);
  assert.match(line, /max-w-\[calc\(100vw-2rem\)\]/);
  assert.ok(!/ left-0/.test(line));
});

test("Home and Tasks in the bottom bar close the Plugins menu", () => {
  const s = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(s, /const shut = \(\) => \{ if \(pluginsOpen && onPlugins\) onPlugins\(\);/);
  assert.match(s, /closeStore\(\); shut\(\); onHome\(\);/);
  assert.match(s, /closeStore\(\); shut\(\); onTasks\(\);/);
});

test("every look has the hub line, and no hub has the All / sub-hub tabs or the You're-in banner (Dec 7, 2026)", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.ok(!s.includes("<HubBanner "), f);
    assert.ok(!/phoneLook === "rail" && (<div[^>]*>)?<PhoneRailStrip/.test(s), f);
  }
  assert.match(read("client/src/pages/AriseTodo.tsx"), /\{!osCore && <div className="flex items-start gap-2"><PhoneRailStrip/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /\{!osOn && <PhoneRailStrip current=/);
});

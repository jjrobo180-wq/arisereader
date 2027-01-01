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
  assert.match(fn, /"move-app-go"\)/);
  assert.ok(!/border-violet-200/.test(fn));
});

test("the Messenger has no Look menu any more: Quiet is its only look (Dec 19, 2026)", () => {
  const s = read("client/src/components/TeamChat.tsx");
  assert.ok(!s.includes('data-testid="tc-look-menu"'));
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
  assert.match(read("client/src/pages/AriseTodo.tsx"), /\{!osCore && !spotHome && !spotTasks && (!mqHome && )?(!tilePhone && )?<div className="flex items-start gap-2"><PhoneRailStrip/);
  // Tile on a phone has the same hub line, in its header (Dec 31, 2026).
  assert.match(read("client/src/pages/AriseTodo.tsx"), /\{tilePhone \? <PhoneRailStrip className="tile-hubline min-w-0 flex-1"/);
  // With Home's Edit button at the end of the line in the Original look (Jan 1, 2027).
  assert.match(read("client/src/pages/TeacherHub.tsx"), /\{!osOn && !spotHome && !spotTasks && (!mqHome && )?(\(!quiet && !phoneLook && tab === "overview"\n\s*\? <div className="flex items-start gap-2"><PhoneRailStrip className="min-w-0 flex-1" current=|<PhoneRailStrip current=)/);
});

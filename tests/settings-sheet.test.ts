import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHEET_SECTIONS, settingsSheetGroups, sheetSwitch } from "../client/src/components/family-hub/settingsSheet";

// The owner, Dec 31, 2026, of five settings pop-up prototypes: "I like 2" (grouped cards). The phone's settings
// sheet in every hub and look: white rounded groups on gray, Settings and Done at the top, switches for on/off.
const read = (p: string) => readFileSync(p, "utf8");
const item = (id: string, extra: Record<string, unknown> = {}) => ({ id, label: id, ...extra });

test("Notifications and Settings split into smaller groups; other groups stay where they were", () => {
  const groups = [
    { title: "", items: [item("plugins"), item("ai")] },
    { title: "Notifications", items: [item("notification-settings"), item("iphone-setup")] },
    { title: "Settings", items: [item("fullscreen"), item("customize"), item("automations"), item("ai-switch"), item("arise-link"), item("night"), item("lock"), item("connections"), item("sharing"), item("family"), item("admin")] },
    { title: "Help & account", items: [item("walkthrough"), item("signout")] },
  ];
  const out = settingsSheetGroups(groups);
  assert.deepEqual(out.map((g) => g.title), ["", "Notifications", "Display", "Features", "Privacy & accounts", "Help & account"]);
  assert.deepEqual(out[2].items.map((i) => i.id), ["fullscreen", "customize", "night"]);
  assert.deepEqual(out[3].items.map((i) => i.id), ["ai-switch", "automations", "arise-link"]);
  assert.deepEqual(out[4].items.map((i) => i.id), ["lock", "connections", "sharing", "family", "admin"], "an item no group names goes last, never lost");
  const before = groups.flatMap((g) => g.items.map((i) => i.id)).sort();
  assert.deepEqual(out.flatMap((g) => g.items.map((i) => i.id)).sort(), before, "every item once");
  // No empty groups (WorkHub has no Sharing; the web has no iPhone connections).
  assert.deepEqual(settingsSheetGroups([{ title: "Settings", items: [item("night")] }]).map((g) => g.title), ["Display"]);
  assert.ok(SHEET_SECTIONS.every((s) => s.ids.length));
});

test("Night mode, Arise Intelligence and Full screen are switches that show what's on", () => {
  assert.deepEqual(sheetSwitch(item("night", { on: true })), { label: "Night mode", stay: true, on: true });
  assert.deepEqual(sheetSwitch(item("ai-switch", { on: false })), { label: "Arise Intelligence", stay: false, on: false });
  assert.equal(sheetSwitch(item("customize")), null);
  assert.equal(sheetSwitch(item("night")), null, "no switch without a known state");
  const more = read("client/src/components/HubMoreMenu.tsx");
  assert.match(more, /id: "night", on: o\.night,/);
  assert.match(more, /id: "ai-switch", on: !aiOffNow\(\),/);
  assert.match(more, /id: "fullscreen", [^}]*on: false,/);
});

test("the sheet is drawn as grouped cards, in every hub, dark at night", () => {
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.match(bar, /import "\.\/settingsSheet\.css";/);
  assert.match(bar, /data-night=\{night \? "" : undefined\} className="set-sheet"/);
  assert.match(bar, /<h2 className="set-title">\{simple \? "More" : "Settings"\}<\/h2>/);
  assert.match(bar, /className="set-done" data-testid=\{id\("you-done"\)\}>Done<\/button>/);
  assert.match(bar, /settingsSheetGroups\(sheetGroups \?\? \[\{ title: "", items: you \}\]\)/);
  assert.match(bar, /role=\{sw \? "switch" : undefined\} aria-checked=\{sw \? sw\.on : undefined\}/);
  const css = read("client/src/components/family-hub/settingsSheet.css");
  assert.match(css, /\.set-sheet \{ --set-bg: #f2f2f5; --set-card: #ffffff; --set-ink: #111111;/);
  assert.match(css, /\.set-sheet\[data-night\] \{ --set-bg: #000000; --set-card: #1c1c1e; --set-ink: #ffffff;/);
  assert.match(css, /\.set-row \{[^}]*min-height: 50px;/, "rows are big enough to tap");
  // Marquee no longer paints the sheet its own white, which hid the gray between the cards.
  assert.doesNotMatch(read("client/src/marquee.css"), /\[data-testid\$="you-sheet"\] \[role="dialog"\]/);
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(read(page), /<PhoneTabBar[\s\S]{0,4000}night=\{night\}/, page);
});

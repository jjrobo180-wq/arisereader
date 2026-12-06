// The Daily Check-in card is a plugin people add (Nov 30, 2026): off for every account until it's added from the
// Plugin Store, in every hub; once added it has its own page and shows at the top of Today in Tasks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FAMILY_SECTIONS, TOGGLEABLE, emptyFamily, isOn } from "../shared/familyHub";
import { HUB_TABS, WORK_ADD_ON_TABS } from "../shared/teacherHub";
import { PLUGINS } from "../shared/pluginStore";

test("off until it's added, in every hub", () => {
  assert.ok((FAMILY_SECTIONS as readonly string[]).includes("checkin") && TOGGLEABLE.includes("checkin" as any));
  assert.equal(isOn("checkin" as any, emptyFamily() as any), false, "LifeHub and FamilyHub: off");
  assert.ok(HUB_TABS.includes("checkin" as any) && WORK_ADD_ON_TABS.includes("checkin" as any), "WorkHub: an add-on tab");
  assert.ok(PLUGINS.some((p) => p.id === "life-checkin") && PLUGINS.some((p) => p.id === "work-checkin"));
});

test("the card shows in Tasks only once the plugin is added, and the plugin has its own page", () => {
  const tasks = readFileSync("client/src/components/teacher-hub/HubTasks.tsx", "utf8");
  assert.equal((tasks.match(/daily && riseCard && /g) || []).length, 1); // above the design (the older looks are gone)
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /riseCard=\{isOn\("checkin" as FamilySection, family\)\}/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /shown === "checkin" \? <DailyCheckinPage input=\{lifeDaily\} \/>/);
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(work, /riseCard=\{workspace\.visibleTabs\?\.checkin === true\}/);
  assert.match(work, /tab === "checkin" && <DailyCheckinPage input=\{workDaily\} \/>/);
});

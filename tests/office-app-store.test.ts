import test from "node:test";
import assert from "node:assert/strict";
import { liveProApps, AI_TOOL_TO_PRO, PRO_GROUPS } from "../shared/pro/apps";
import { GALLERY_MERGES, pluginsFor, workInstalled, lifeInstalled, officeAppPlugin, setWorkSheetsApp, setLifeSheetsApp, isAddable, isHealthPlugin } from "../shared/pluginStore";
import { countsAsApp, workApps, lifeApps } from "../shared/todoPlan";
import { emptyWorkspace } from "../shared/teacherHub";
import { emptyFamily } from "../shared/familyHub";

const wanted = ["office-sheet", "office-doc", "office-slides", "ai-meeting-agenda", "ai-rubric", "ai-meal-plan"];

for (const hub of ["work", "life"] as const) {
  test(`${hub} App Store lists working, individually installable Office & AI tools`, () => {
    const catalog = pluginsFor(hub, { teacher: hub === "work" });
    // Arise Arcade's games open the same way but are their own kind of plugin (tests/arcade-hub.test.ts).
    const office = catalog.filter((p) => p.target.kind === "officeApp" && p.tier !== "game");
    const replaced = Object.values(AI_TOOL_TO_PRO).filter((id) => liveProApps().some((a) => a.id === id)).length;
    // Premium plugins that do the same job as another app were combined into it (GALLERY_MERGES, Oct 2026).
    const merged = new Set(GALLERY_MERGES.flatMap((m) => m.drop));
    // Health & fitness plugins aren't offered any more (shared/pluginStore.ts isHealthPlugin).
    const kept = liveProApps().filter((a) => !merged.has(a.name) && !isHealthPlugin({ id: "", category: PRO_GROUPS[a.group].category }));
    assert.ok(office.length >= 20 && office.length <= 23 + liveProApps().length - replaced + 3, `${office.length} office apps`);
    for (const id of [`${hub}-atmosphere`, `${hub}-sleep-studio`]) {
      if (hub === "life" && id.endsWith("sleep-studio")) continue; // a LifeHub health plugin, not offered
      const app = officeAppPlugin(hub, id);
      assert.ok(app, `${id} is discoverable and installable`);
      assert.ok(isAddable(app) && countsAsApp(hub, app));
      // Night Clock & Sleep Sounds (the owner's pick "D and C", Dec 31, 2026) opens inside the hub; the scenic Standby is a tap from it.
      assert.ok(app.target.kind === "officeApp" && app.target.href.startsWith(id.endsWith("atmosphere") ? "#/pro?app=nightclock" : "#/ambient"), `${id} opens the real app`);
    }
    assert.equal(new Set(office.map((p) => p.name)).size, office.length, "No two listings with the same name");
    for (const a of kept) assert.ok(office.some((p) => p.target.kind === "officeApp" && p.target.href === `#/pro?app=${a.id}&hub=${hub}`), a.id);
    assert.equal(new Set(office.map((p) => p.id)).size, office.length);
    for (const slug of wanted.filter((x) => x !== "ai-meal-plan")) {
      const p = officeAppPlugin(hub, `${hub}-${slug}`);
      assert.ok(p, slug);
      assert.ok(isAddable(p));
      assert.ok(countsAsApp(hub, p));
      assert.ok(p.category.startsWith("Premium"));
      assert.ok(p.target.kind === "officeApp" && p.target.href.startsWith("#/"));
    }
  });
}

test("WorkHub install/remove uses existing synced list and free slot counter", () => {
  const p = officeAppPlugin("work", "work-office-doc")!;
  const list = setWorkSheetsApp([], p, true);
  assert.deepEqual(list, ["work-office-doc"]);
  assert.equal(workInstalled(p, emptyWorkspace().visibleTabs, [], false, false, [], false, list), true);
  assert.deepEqual(workApps({ ...emptyWorkspace(), sheetsInstalled: list }).filter((v) => v.startsWith("sheets:")), ["sheets:work-office-doc"], "each of Docs, Slides, Sheets and Designs is one of Free's 3 (Dec 22, 2026)");
  assert.deepEqual(setWorkSheetsApp(list, p, false), []);
});
test("LifeHub install/remove uses existing synced list and free slot counter", () => {
  const p = officeAppPlugin("life", "life-ai-rubric")!;
  const list = setLifeSheetsApp([], p, true);
  assert.deepEqual(list, ["life-ai-rubric"]);
  assert.equal(lifeInstalled(p, { ...emptyFamily(), sheetsInstalled: list }, [], list), true);
  assert.deepEqual(lifeApps({ family: { ...emptyFamily(), sheetsInstalled: list } }).filter((v) => v.startsWith("sheets:")), ["sheets:life-ai-rubric"]);
  assert.deepEqual(setLifeSheetsApp(list, p, false), []);
});

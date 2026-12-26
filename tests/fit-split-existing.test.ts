// Someone who had the old all-in-one Health & Fitness app gets every tracker as its own app, once (Nov 29, 2026: "I
// want the Health and Fitness plugins separate"). The combined app leaves the menu; its section stays on, so links
// into it and the daily check-ins it feeds still work.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIT_PLUGINS, allFitPlugins, combinedFitInMenu, splitCombinedFit } from "../shared/fitGroups";
import { cleanFamily, emptyFamily } from "../shared/familyHub";

test("the old combined Health & Fitness app becomes all 22 trackers, once, keeping any they had", () => {
  const f = { ...emptyFamily(), fitInstalled: ["life-fit-water"] };
  const next = splitCombinedFit(f, true)!;
  assert.ok(next, "split when the combined app is on");
  assert.equal(next.fitSplit, true);
  assert.deepEqual([...next.fitInstalled!].sort(), allFitPlugins().sort());
  assert.equal(next.fitInstalled!.length, FIT_PLUGINS.length);
  assert.equal(splitCombinedFit(next, true), null, "only once: removing trackers later doesn't bring them back");
  assert.equal(splitCombinedFit({ ...emptyFamily() }, false), null, "nothing for someone who never had it");
  assert.equal(cleanFamily({ ...next } as any).fitSplit, true, "kept when saved");
});

test("the combined app is out of the menu once the trackers are there, in every hub's menu list", () => {
  assert.equal(combinedFitInMenu({}), true);
  assert.equal(combinedFitInMenu({ fitInstalled: ["life-fit-water"] }), false);
  assert.equal(combinedFitInMenu({ fitSplit: true, fitInstalled: [] }), false, "removing every tracker doesn't bring the combined app back");
  const page = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(page, /const installedSections = sections\.filter\(\(id\) => ADD_ON_SECTIONS\.includes\(id\) && \(id !== "cooked" \|\| familySpace \|\| combinedFitInMenu\(family\)\)\);/);
  // The old app is retired (Nov 30, 2026), so whether they'd had it is read from what was saved.
  assert.match(page, /setFamily\(\(f\) => splitCombinedFit\(f, f\.sections\.cooked === true\) \?\? f\);/);
  assert.match(page, /const cookedOn = family\.sections\.cooked === true;/);
  assert.match(page, /if \(familySpace \|\| !sync\.loaded \|\| sync\.recovery \|\| !splitCombinedFit\(family, cookedOn\)\) return;/);
});

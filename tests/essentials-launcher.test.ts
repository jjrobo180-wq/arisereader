import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launcherFiles, editedLabel, LAUNCHER_APPS } from "../client/src/components/office/EssentialsLauncher";
import { officeAppPlugin } from "../shared/pluginStore";

// The owner picked prototype 1 ("Launcher") for WorkHub Essentials on Dec 6, 2026.
const doc = (id: string, kind: any, name: string, updatedAt: string, trashedAt?: string) => ({ id, kind, name, createdAt: updatedAt, updatedAt, size: 1, ...(trashedAt ? { trashedAt } : {}) });

test("the four apps, in order, and recent files from all of them, newest first, without the trash", () => {
  assert.deepEqual(LAUNCHER_APPS.map((a) => a.kind), ["doc", "slides", "sheet", "design"]);
  const docs = [doc("a", "sheet", "Gradebook", "2026-12-01T00:00:00Z"), doc("b", "doc", "Letter", "2026-12-05T00:00:00Z"), doc("c", "slides", "Old", "2026-12-06T00:00:00Z", "2026-12-06T01:00:00Z")];
  assert.deepEqual(launcherFiles(docs as any, "").map((d) => d.id), ["b", "a"]);
  assert.deepEqual(launcherFiles(docs as any, "grade").map((d) => d.id), ["a"], "one search over every app's files");
  assert.equal(editedLabel("2026-12-06T09:00:00", new Date("2026-12-06T18:00:00")), "Today");
  assert.equal(editedLabel("2026-12-05T09:00:00", new Date("2026-12-06T18:00:00")), "Yesterday");
});

test("Essentials opens on the Launcher, and every hub has it in the Plugin Store", () => {
  const page = readFileSync("client/src/pages/AriseOffice.tsx", "utf8");
  assert.match(page, /\? k : "home"; \};/, "no app named: the Launcher");
  assert.match(page, /<EssentialsLauncher openApp=/);
  for (const hub of ["work", "life"]) {
    const p = officeAppPlugin(hub as any, `${hub}-office-home`);
    assert.ok(p, hub);
    assert.equal(p!.name, "WorkHub Essentials");
    assert.deepEqual(p!.target, { kind: "officeApp", id: `${hub}-office-home`, href: "#/office" });
  }
});

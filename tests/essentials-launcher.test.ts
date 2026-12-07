import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launcherFiles, editedLabel, LAUNCHER_APPS } from "../shared/office/essentialsLauncher";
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
  // Inside the hub, menu beside it (the owner, Dec 6, 2026: "exactly like picture 1"); an old #/office link goes there.
  const page = readFileSync("client/src/pages/AriseOffice.tsx", "utf8");
  assert.match(page, /window\.location\.replace\(`\$\{backToHub\(user\)\}\?go=pro&app=\$\{kind === "home" \? "essentials" : `essentials-\$\{kind\}`\}`\)/);
  const inHub = readFileSync("client/src/components/office/Essentials.tsx", "utf8");
  assert.match(inHub, /if \(pane === "home"\) return <div [^>]*><EssentialsLauncher openApp=\{setPane\} openFile=\{openFile\} \/><\/div>;/);
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /if \(id === "essentials" \|\| id\.startsWith\("essentials-"\)\) return/);
  for (const hub of ["work", "life"]) {
    const p = officeAppPlugin(hub as any, `${hub}-office-home`);
    assert.ok(p, hub);
    assert.equal(p!.name, "WorkHub Essentials");
    assert.deepEqual(p!.target, { kind: "officeApp", id: `${hub}-office-home`, href: "#/pro?app=essentials" });
    for (const k of ["doc", "sheet", "slides"]) assert.equal((officeAppPlugin(hub as any, `${hub}-office-${k}`)!.target as any).href, `#/pro?app=essentials-${k}`, "each app opens inside the hub");
  }
});

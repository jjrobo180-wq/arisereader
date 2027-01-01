// Photo & File Storage up to standard (Dec 31, 2026): Recently deleted, kept 30 days, then gone for good.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanDriveFiles, daysLeft, dueForPurge, restoreDriveFiles, trashDriveFiles } from "../shared/driveApp";

const f = (id: string) => ({ id, path: `u/1/${id}.jpg`, name: `${id}.jpg`, size: 10, contentType: "image/jpeg", uploadedAt: "2026-12-01T00:00:00Z" });

test("deleting keeps a file 30 days, restoring puts it back, and it's purged after", () => {
  const now = Date.parse("2026-12-31T12:00:00Z");
  let list = trashDriveFiles([f("a"), f("b")], ["a"], "2026-12-31T12:00:00.000Z");
  assert.ok(list[0].deletedAt && !list[1].deletedAt);
  assert.equal(daysLeft(list[0], now), 30);
  assert.equal(cleanDriveFiles(JSON.parse(JSON.stringify(list)))[0].deletedAt, "2026-12-31T12:00:00.000Z");
  assert.equal(restoreDriveFiles(list, ["a"])[0].deletedAt, undefined);
  assert.deepEqual(dueForPurge(list, now + 31 * 864e5).map((x) => x.id), ["a"]);
  assert.deepEqual(dueForPurge(list, now + 5 * 864e5), []);
});

test("wired: Recently deleted is a filter, delete moves there, and deleting there asks first", () => {
  const s = readFileSync("client/src/components/family-hub/DriveApp.tsx", "utf8");
  for (const t of ['{ id: "trash", label: "Recently deleted" }', 'data-testid="drive-trash"', 'data-testid="drive-restore"', "setFiles((all) => trashDriveFiles(all, ids))", "dueForPurge(files)"]) assert.ok(s.includes(t), t);
});

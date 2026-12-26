import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchHub, groupResults } from "../shared/hubSearch";

// "I clearly have Arise Docs but for some reason when I search for it, it doesn't exist in search" (Dec 13, 2026).
test("WorkHub's search has every app in its menu: office apps, Sheets apps, tables, Drive and Drop", () => {
  const src = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  const build = src.slice(src.indexOf("const searchEntries = ((): HubSearchEntry[] =>"), src.indexOf("const group = groupOf(tab);"));
  for (const bit of ["for (const a of myOfficeApps)", "for (const a of mySheetsApps)", "for (const t of myTables)", "if (drivePlugin)", "if (dropPlugin)"]) assert.ok(build.includes(bit), bit);
});

test("an added app you search for by name is the top hit", () => {
  const entries = [
    { id: "office-docs", kind: "App", title: "Arise Docs", sub: "Write, edit and save documents" },
    { id: "store-notetaker", kind: "In the Plugin Store", title: "Arise Notetaker", sub: "AI notes for calls, meetings and conversations" },
    { id: "t1", kind: "To-dos", title: "cancel arise" },
  ] as any[];
  const { top } = groupResults(searchHub(entries, "arise docs", 80));
  assert.equal(top?.id, "office-docs");
});

// Home's tiles arranged by hand like an iPhone's (the owner, Jan 1, 2027): hold to move, folders, remove.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrangeHome, cleanHomeGrid, dropIntoFolder, moveHomeTile, takeOutOfFolder, renameFolder, folderName } from "../shared/homeGrid";
import { cleanLayout } from "../shared/hubLayout";
import { cleanLifeLayout } from "../shared/lifeLayout";

const keys = (s: ReturnType<typeof arrangeHome>) => s.map((x) => (x.kind === "app" ? x.id : `[${x.folder.name}: ${x.folder.items.join(",")}]`));
const names = (id: string) => ({ tasks: "Tasks", calendar: "Calendar", yoga: "Yoga", food: "Food Diary", notes: "Notes" } as Record<string, string>)[id] ?? id;

test("moving, making a folder, adding to it, taking out, renaming", () => {
  const nat = ["tasks", "calendar", "notes", "yoga", "food"];
  let spots = arrangeHome(nat, null);
  let g = moveHomeTile(spots, "food", "tasks");
  spots = arrangeHome(nat, g); assert.deepEqual(keys(spots), ["food", "tasks", "calendar", "notes", "yoga"]);
  g = dropIntoFolder(spots, "yoga", "food", names, () => "f1");
  spots = arrangeHome(nat, g); assert.deepEqual(keys(spots), ["[Health & Fitness: food,yoga]", "tasks", "calendar", "notes"]);
  g = dropIntoFolder(spots, "notes", "f:f1", names, () => "x");
  spots = arrangeHome(nat, g); assert.deepEqual(keys(spots), ["[Health & Fitness: food,yoga,notes]", "tasks", "calendar"]);
  g = takeOutOfFolder(spots, "notes"); spots = arrangeHome(nat, g);
  assert.deepEqual(keys(spots), ["[Health & Fitness: food,yoga]", "notes", "tasks", "calendar"]);
  g = renameFolder(spots, "f1", "Body"); spots = arrangeHome(nat, g);
  assert.equal((spots[0] as any).folder.name, "Body");
});

test("plugins added later land where they'd go; removed ones drop out; a folder of one becomes the plugin", () => {
  const g = { order: ["calendar", "f:f1", "tasks"], folders: [{ id: "f1", name: "Fit", items: ["yoga", "food"] }] };
  assert.ok(keys(arrangeHome(["tasks", "calendar", "yoga", "food", "news"], g)).includes("news"), "a new plugin shows");
  assert.deepEqual(keys(arrangeHome(["tasks", "calendar", "yoga"], g)), ["calendar", "yoga", "tasks"], "food removed: the folder of one is yoga again");
  assert.equal(folderName(["Tasks", "Calendar"]), "Productivity");
});

test("saved with the layout in every hub, and cleaned", () => {
  const raw = { homeGrid: { order: ["a", "f:x", 5], folders: [{ id: "x", name: "  Mine  ", items: ["b", "c", "b"] }, { id: "x", name: "dupe", items: [] }] } };
  assert.deepEqual(cleanHomeGrid(raw.homeGrid), { order: ["a", "f:x"], folders: [{ id: "x", name: "Mine", items: ["b", "c"] }] });
  assert.deepEqual(cleanLayout(raw).homeGrid, cleanHomeGrid(raw.homeGrid), "WorkHub");
  assert.deepEqual(cleanLifeLayout(raw).homeGrid, cleanHomeGrid(raw.homeGrid), "LifeHub and FamilyHub");
});

test("Marquee's Home: hold to arrange, Edit/Done, minus to remove, folders; wired in every hub", () => {
  const s = readFileSync("client/src/components/marquee/MarqueeHome.tsx", "utf8");
  for (const id of ["marquee-edit", "marquee-remove-", "marquee-folder-", "marquee-remove-yes", "marquee-out-"]) assert.ok(s.includes(id), id);
  assert.match(s, /window\.setTimeout\(\(\) => \{ if \(press\.current === p/, "holding starts arranging");
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /grid=\{layout\.homeGrid \?\? null\} onGrid=\{\(g\) => setLayout\(\{ \.\.\.layout, homeGrid: g \}\)\}/, f);
});

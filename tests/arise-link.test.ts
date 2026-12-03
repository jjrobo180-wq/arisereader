// Arise Link (Dec 2, 2026): keep Notes, Journal, mini plugins and Templates the same in the hubs they're linked with.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLinkIndex, isLinkKey, itemsHash, joinItems, linkAppId, linkables, linkedHere, lifeItems, setLifeItems, setLinked, setWorkItems, workItems } from "../shared/ariseLink";
import { emptyFamily } from "../shared/familyHub";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a link needs two hubs; turning the other hub off ends it, and each hub keeps what it has", () => {
  let idx = cleanLinkIndex(null);
  idx = setLinked(idx, "notes", "Notes", "work", "life", true, "2026-12-02T00:00:00Z");
  assert.deepEqual(idx.links.notes.hubs, ["work", "life"]);
  assert.deepEqual(linkedHere(idx, "life"), ["notes"]);
  idx = setLinked(idx, "notes", "Notes", "work", "family", true, "t");
  assert.deepEqual(idx.links.notes.hubs, ["work", "life", "family"]);
  idx = setLinked(idx, "notes", "Notes", "work", "life", false, "t");
  idx = setLinked(idx, "notes", "Notes", "work", "family", false, "t");
  assert.equal(idx.links.notes, undefined);
  assert.deepEqual(cleanLinkIndex({ links: { notes: { hubs: ["work"] }, "bad key": { hubs: ["work", "life"] }, "kit:abc-data": { hubs: ["work", "life", "mars"] } } }).links, { "kit:abc-data": { hubs: ["work", "life"], name: "", at: "" } });
});

test("the first time a hub joins, both copies are put together and nothing is lost", () => {
  const j = joinItems([{ id: "a", v: 1 }, { id: "b", v: 1, updatedAt: "2026-12-02" }], [{ id: "b", v: 2, updatedAt: "2026-12-01" }, { id: "c", v: 1 }]);
  assert.deepEqual(j.map((x) => x.id).sort(), ["a", "b", "c"]);
  assert.equal(j.find((x) => x.id === "b")!.v, 1, "the one changed last wins");
  assert.equal(itemsHash([{ id: "a" }]), itemsHash([{ id: "a" }]));
  assert.notEqual(itemsHash([{ id: "a" }]), itemsHash([{ id: "b" }]));
});

test("WorkHub notes go to LifeHub and back, keeping the student on the WorkHub copy", () => {
  const ws: any = { notes: [{ id: "n1", student: "Ava", type: "Check-in", body: "Read 20 min", date: "2026-12-02" }] };
  const shared = workItems(ws, "notes");
  assert.equal((shared[0] as any).body, "Read 20 min");
  const life = setLifeItems(emptyFamily(), "notes", shared);
  assert.equal(lifeItems(life, "notes").length, 1);
  // Changed in LifeHub, taken back by WorkHub: the student stays.
  const edited = [{ ...(lifeItems(life, "notes")[0] as any), body: "Read 30 min" }];
  const back: any = setWorkItems(ws, "notes", edited, "2026-12-03");
  assert.equal(back.notes[0].body, "Read 30 min");
  assert.equal(back.notes[0].student, "Ava");
});

test("a mini plugin's records move with it, and the plugin is added to the other hub", () => {
  const ws: any = { kitRecords: [{ id: "r1", plugin: "abc-data", date: "", data: { student: "Ava" } }, { id: "r2", plugin: "class-jobs", date: "", data: { job: "Line leader" } }], kitInstalled: ["abc-data", "class-jobs"] };
  const recs = workItems(ws, "kit:abc-data");
  assert.deepEqual(recs.map((r) => r.id), ["r1"]);
  const life = setLifeItems(emptyFamily(), "kit:abc-data", recs);
  assert.deepEqual(life.kit.map((r) => r.id), ["r1"]);
  assert.ok(life.kitInstalled!.includes("abc-data"));
  // Only that plugin's records are replaced.
  const ws2: any = setWorkItems(ws, "kit:abc-data", [], "2026-12-02");
  assert.deepEqual(ws2.kitRecords.map((r: any) => r.id), ["r2"]);
});

test("Templates link one table at a time; keys and account ids are safe", () => {
  const t = { id: "tbl_1", name: "Budget", columns: [], rows: [] };
  const life = setLifeItems(emptyFamily(), "table:tbl_1", [t]);
  assert.equal((life.tables as any)[0].id, "tbl_1");
  assert.deepEqual(linkables(["abc-data", "nope"], [t]).map((x) => x.key), ["notes", "journal", "kit:abc-data", "table:tbl_1"]);
  for (const k of ["notes", "journal", "kit:abc-data", "table:tbl_1", "table:Some_ID-9"]) { assert.ok(isLinkKey(k), k); assert.match(linkAppId(k), /^[a-z0-9-]{2,60}$/); }
  assert.ok(!isLinkKey("kit:../x") && !isLinkKey("settings"));
});

test("every hub has Arise Link: the ⋯ menu opens it, and it only runs once the hub has loaded", () => {
  assert.match(read("client/src/components/HubMoreMenu.tsx"), /id: "arise-link", label: "Arise Link"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<AriseLink hub="work" ready=\{loaded && !loadError\}/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<AriseLink hub=\{familySpace \? "family" : "life"\} ready=\{sync\.loaded && !sync\.recovery\}/);
});

test("Send to…: a row's boxes land in the right boxes of another plugin", async () => {
  const { sendRow, isPersonField, hubPeople } = await import("../shared/ariseLink");
  const { kitDef } = await import("../shared/pluginKit");
  const abc = kitDef("abc-data") as any, jobs = kitDef("class-jobs") as any;
  const row = { student: "Ava", date: "2026-12-02", behavior: "Left seat" };
  assert.deepEqual(sendRow(abc, jobs, row), { student: "Ava", job: "Left seat" }, "the student stays the student; the first box gets something");
  assert.deepEqual(sendRow({ id: "a", fields: [{ key: "child", label: "Child" }] }, { id: "b", fields: [{ key: "title", label: "Title" }, { key: "name", label: "Name" }] }, { child: "Mia" }), { name: "Mia" });
  assert.ok(isPersonField({ key: "student", label: "Student" }) && isPersonField({ key: "who", label: "Who" }) && !isPersonField({ key: "job", label: "Job" }));
  assert.deepEqual(hubPeople([{ name: "Ava" }, { name: " Ava " }], ["Ben", ""]), ["Ava", "Ben"]);
});

test("every list plugin offers the hub's people and Send to…, in WorkHub, LifeHub and FamilyHub", () => {
  const kit = read("client/src/components/plugin-kit/KitPlugin.tsx");
  assert.match(kit, /people\.length > 0 && isPersonField\(fl\) && picker\(`Pick a \$\{fl\.label\.toLowerCase\(\)\}`/);
  assert.match(kit, /picker\("Send to…"/);
  assert.match(kit, /picker\(`Send all \$\{shown\.length\} to…`/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /useKitFlowSource\(useMemo\(\(\) => hubPeople\(workspace\.students,/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /useKitFlowSource\(useMemo\(\(\) => hubPeople\(family\.members\)/);
});

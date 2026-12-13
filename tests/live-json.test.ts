// Live Sheets, Slides and Designs (client/src/lib/liveJson.ts): a file's JSON mirrored into Yjs so two people's
// changes to different cells, slides or elements both survive, and moving or adding one keeps the others.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Y from "yjs";
import { readShared, syncMap } from "../client/src/lib/liveJson";

const pair = () => {
  const a = new Y.Doc(), b = new Y.Doc();
  a.on("update", (u: Uint8Array, o: unknown) => { if (o !== "b") Y.applyUpdate(b, u, "a"); });
  b.on("update", (u: Uint8Array, o: unknown) => { if (o !== "a") Y.applyUpdate(a, u, "b"); });
  return { a, b, ma: a.getMap("data") as Y.Map<unknown>, mb: b.getMap("data") as Y.Map<unknown> };
};

test("two people change different cells at once: both changes stay, and Sheets' open tab isn't shared", () => {
  const { a, ma, mb } = pair();
  const start = { v: 1, active: 0, sheets: [{ id: "s1", name: "Sheet1", cells: { "0:0": { v: "a" } } }] };
  a.transact(() => syncMap(ma, start, ["active"]));
  assert.equal(ma.has("active"), false);
  // Offline from each other, then joined: a different cell each.
  const c = new Y.Doc(), d = new Y.Doc();
  Y.applyUpdate(c, Y.encodeStateAsUpdate(a)); Y.applyUpdate(d, Y.encodeStateAsUpdate(a));
  syncMap(c.getMap("data") as Y.Map<unknown>, { ...start, sheets: [{ ...start.sheets[0], cells: { "0:0": { v: "a" }, "1:0": { v: "Ann" } } }] }, ["active"]);
  syncMap(d.getMap("data") as Y.Map<unknown>, { ...start, sheets: [{ ...start.sheets[0], cells: { "0:0": { v: "a" }, "2:1": { v: "Ben" } } }] }, ["active"]);
  Y.applyUpdate(c, Y.encodeStateAsUpdate(d)); Y.applyUpdate(d, Y.encodeStateAsUpdate(c));
  const out = readShared(c.getMap("data") as Y.Map<unknown>, { active: 3 }, ["active"]) as any;
  assert.deepEqual(out.sheets[0].cells, { "0:0": { v: "a" }, "1:0": { v: "Ann" }, "2:1": { v: "Ben" } });
  assert.equal(out.active, 3, "my own open tab");
  assert.deepEqual(mb.toJSON().sheets[0].cells, { "0:0": { v: "a" } });
});

test("slides are matched by id: adding, moving and deleting one keeps the others (and their edits)", () => {
  const { a, ma, mb } = pair();
  const s = (id: string, t: string) => ({ id, title: t });
  a.transact(() => syncMap(ma, { slides: [s("x", "1"), s("y", "2"), s("z", "3")] }));
  syncMap(ma, { slides: [s("z", "3"), s("x", "1"), s("new", "4"), s("y", "2 changed")] });
  assert.deepEqual((mb.toJSON() as any).slides.map((x: any) => `${x.id}:${x.title}`), ["z:3", "x:1", "new:4", "y:2 changed"]);
  syncMap(ma, { slides: [s("z", "3"), s("y", "2 changed")] });
  assert.deepEqual((mb.toJSON() as any).slides.map((x: any) => x.id), ["z", "y"]);
});

test("Sheets, Slides and Designs go live once shared, with who's where", () => {
  const read = (f: string) => readFileSync(`client/src/components/office/${f}`, "utf8");
  assert.match(read("SheetsEditor.tsx"), /useCloudDoc<Workbook>\(id, cleanWorkbook, \{ live: \{ skip: \["active"\] \} \}\)/);
  assert.match(read("SheetsEditor.tsx"), /data-testid="sheets-live-cell"/);
  assert.match(read("SlidesEditor.tsx"), /useCloudDoc<Deck>\(id, cleanDeck, \{ live: \{\} \}\)/);
  assert.match(read("DesignEditor.tsx"), /useCloudDoc<Design>\(id, cleanDesign, \{ live: \{\} \}\)/);
  for (const f of ["SheetsEditor.tsx", "SlidesEditor.tsx", "DesignEditor.tsx", "DocsEditor.tsx"]) assert.match(read(f), /<LiveBadge people=/, f);
  const lib = readFileSync("client/src/lib/cloudDocs.ts", "utf8");
  assert.match(lib, /r\.doc\.transact\(\(\) => syncMap\(r\.doc\.getMap\("data"\), next as any, liveSkip\.current\), opts2\?\.quiet \? QUIET : "local"\)/);
});

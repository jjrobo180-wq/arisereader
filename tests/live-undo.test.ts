// Live Sheets, Slides and Designs (Dec 13, 2026): Undo takes back only MY changes, never someone else's, and a
// view-only person can't change anything, even on their own screen.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Y from "yjs";
import { syncMap, readShared } from "../client/src/lib/liveJson";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

/** Two people in one live file: every change on one copy reaches the other, like the live server does. */
function room() {
  const a = new Y.Doc(), b = new Y.Doc();
  a.on("update", (u: Uint8Array, origin: unknown) => { if (origin !== "net") Y.applyUpdate(b, u, "net"); });
  b.on("update", (u: Uint8Array, origin: unknown) => { if (origin !== "net") Y.applyUpdate(a, u, "net"); });
  const ma = a.getMap("data"), mb = b.getMap("data");
  // Each person's undo, set up the way lib/cloudDocs.ts sets it up.
  const ua = new Y.UndoManager(ma, { trackedOrigins: new Set(["local"]), captureTimeout: 0 });
  const ub = new Y.UndoManager(mb, { trackedOrigins: new Set(["local"]), captureTimeout: 0 });
  return { a, b, ma, mb, ua, ub };
}
const set = (doc: Y.Doc, map: Y.Map<unknown>, obj: Record<string, unknown>, origin = "local") => doc.transact(() => syncMap(map, obj), origin);

test("Undo takes back my change and keeps the change someone else made after it", () => {
  const { a, b, ma, mb, ua } = room();
  set(a, ma, { cells: { A1: "start", B1: "start" } }, "seed"); // the first fill isn't anyone's undo step
  assert.equal(ua.undoStack.length, 0);
  set(a, ma, { cells: { A1: "mine", B1: "start" } }); // I change A1
  set(b, mb, { cells: { A1: "mine", B1: "theirs" } }); // then they change B1
  ua.undo(); // I press Undo
  for (const m of [ma, mb]) assert.deepEqual(m.toJSON(), { cells: { A1: "start", B1: "theirs" } }, "my A1 is back, their B1 stays, on both screens");
  ua.redo();
  assert.deepEqual(mb.toJSON(), { cells: { A1: "mine", B1: "theirs" } });
});

test("the old way (putting back a whole earlier copy) would have wiped their change: the bug this fixes", () => {
  const { a, b, ma, mb } = room();
  set(a, ma, { cells: { A1: "start", B1: "start" } }, "seed");
  const before = ma.toJSON() as Record<string, unknown>;
  set(a, ma, { cells: { A1: "mine", B1: "start" } });
  set(b, mb, { cells: { A1: "mine", B1: "theirs" } });
  set(a, ma, before); // the editor's own history: the whole earlier copy
  assert.equal((mb.toJSON() as any).cells.B1, "start", "their B1 was lost");
});

test("slides added by two people: undoing mine leaves theirs", () => {
  const { a, b, ma, mb, ua } = room();
  set(a, ma, { slides: [{ id: "s1", title: "One" }] }, "seed");
  set(a, ma, { slides: [{ id: "s1", title: "One" }, { id: "mine", title: "Mine" }] });
  set(b, mb, { slides: [{ id: "s1", title: "One" }, { id: "mine", title: "Mine" }, { id: "theirs", title: "Theirs" }] });
  ua.undo();
  assert.deepEqual((mb.toJSON() as any).slides.map((s: any) => s.id), ["s1", "theirs"]);
});

test("quiet changes (a text box growing to fit) and other people's changes are never my undo steps", () => {
  const { a, b, ma, mb, ua } = room();
  set(a, ma, { h: 10 }, "seed");
  set(a, ma, { h: 12 }, "local-quiet");
  set(b, mb, { h: 12, name: "theirs" });
  assert.equal(ua.undoStack.length, 0);
});

test("Sheets keeps each person's open tab out of the shared copy", () => {
  const { a, ma } = room();
  a.transact(() => syncMap(ma, { active: 2, sheets: [] }, ["active"]), "local");
  assert.equal(ma.has("active"), false);
  assert.equal(readShared(ma, { active: 5 }, ["active"]).active, 5);
});

test("the file hook: live Undo follows only my changes, and view-only changes nothing", () => {
  const s = read("client/src/lib/cloudDocs.ts");
  assert.match(s, /new Y\.UndoManager\(map, \{ trackedOrigins: new Set\(\["local"\]\), captureTimeout: 500 \}\)/);
  assert.match(s, /syncMap\(map, c as any, skip\), SEED\); um\.clear\(\);/, "filling an empty live copy isn't an undo step");
  assert.match(s, /opts2\?\.quiet \? QUIET : "local"/);
  assert.match(s, /if \(tr\.origin === um\) touch\(\);/, "my undo is saved like any change of mine");
  assert.match(s, /if \(accessRef\.current === "view" \|\| liveRoomRef\.current\?\.readOnly\) \{ try \{ window\.dispatchEvent\(new Event\(READ_ONLY_EVENT\)\);/);
  assert.match(s, /viewOnly: access === "view"/);
});

test("Sheets, Slides and Designs use the live Undo and stop editing when view-only", () => {
  for (const f of ["SheetsEditor", "SlidesEditor", "DesignEditor"]) {
    const s = read(`client/src/components/office/${f}.tsx`);
    assert.match(s, /const lu = doc\.liveUndo;/, f);
    assert.match(s, /if \(lu\) \{ lu\.undo\(\);/, f);
    assert.match(s, /const canUndo = !viewOnly && \(lu \? lu\.canUndo : past\.current\.length > 0\);/, f);
    assert.doesNotMatch(s, /disabled=\{!past\.current\.length\}|disabled: !past\.current\.length/, `${f}: Undo's button follows canUndo`);
    assert.match(s, /const viewOnly = doc\.viewOnly;/, f);
    assert.match(s, /if \(viewOnly && v !== null\)/, `${f}: editing text never starts when view-only`);
  }
  assert.match(read("client/src/components/office/DesignEditor.tsx"), /doc\.setContent\(next, \{ quiet: true \}\)/);
  assert.match(read("client/src/components/office/ShareFile.tsx"), /View only: you can look, not change/);
});

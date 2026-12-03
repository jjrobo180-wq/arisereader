// FamilyHub's bulletin board at the top of Home (Dec 2, 2026): saved with the family, cleaned, sorted, shown only
// in FamilyHub. Run with: npx tsx --test tests/family-bulletins.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bulletinsUp, cleanFamily, emptyFamily, isCurrentFamily } from "../shared/familyHub";

test("bulletins are kept with the family, cleaned, and an old family gets an empty board", () => {
  const f = cleanFamily({ ...emptyFamily(), bulletins: [
    { id: "a", title: "Soccer at 5", body: "Bring water", color: "blue", important: true, until: "", by: "Mom", createdAt: "2026-12-01T10:00:00Z" },
    { id: "b", title: "", body: "", color: "blue" },
    { id: "c", title: "Hi", color: "neon", until: "not-a-date" },
  ] });
  assert.deepEqual(f.bulletins.map((b) => b.id), ["a", "c"], "an empty note is dropped");
  assert.equal(f.bulletins[1].color, "yellow");
  assert.equal(f.bulletins[1].until, "");
  const old = { ...emptyFamily() } as any; delete old.bulletins;
  assert.equal(isCurrentFamily(old), false, "saved before the board: cleaned first");
  assert.deepEqual(cleanFamily(old).bulletins, []);
});

test("the board shows notes still up, important first, then newest", () => {
  const f = { bulletins: [
    { id: "old", title: "Old", body: "", color: "yellow", important: false, until: "2026-12-01", by: "", createdAt: "2026-11-30" },
    { id: "new", title: "New", body: "", color: "yellow", important: false, until: "", by: "", createdAt: "2026-12-02" },
    { id: "imp", title: "Imp", body: "", color: "pink", important: true, until: "2026-12-05", by: "", createdAt: "2026-11-01" },
    { id: "older", title: "Older", body: "", color: "green", important: false, until: "2026-12-02", by: "", createdAt: "2026-11-20" },
  ] } as any;
  assert.deepEqual(bulletinsUp(f, "2026-12-02").map((b) => b.id), ["imp", "new", "older"]);
});

test("the board sits at the very top of FamilyHub's Home only, and a note opens in full", () => {
  const home = readFileSync("client/src/components/family-hub/FamilyHome.tsx", "utf8");
  const top = home.indexOf('<div className="space-y-4 sm:space-y-6">');
  const board = home.indexOf("<FamilyBulletins ");
  assert.ok(top > 0 && board > top && board < home.indexOf("{setupFamily && !family.members.length && !tileMode"), "first thing on Home");
  assert.match(home, /\{setupFamily && !tileMode && <FamilyBulletins /, "FamilyHub only (setupFamily is FamilyHub's)");
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /<FamilyHome \{\.\.\.common\} setupFamily=\{familySpace\}/);
  const src = readFileSync("client/src/components/family-hub/FamilyBulletins.tsx", "utf8");
  assert.match(src, /onClick=\{\(\) => setReading\(b\.id\)\} aria-label=\{`Read: /);
  assert.match(src, /whitespace-pre-wrap break-words text-base leading-relaxed/, "the full message in the reader");
  assert.match(src, /Take down/);
});

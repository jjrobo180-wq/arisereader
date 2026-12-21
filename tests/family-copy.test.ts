// Copy to FamilyHub (the owner, Dec 20, 2026): an app switched to FamilyHub can be copied, kept in both hubs and
// mirrored, with its reminders coming once; earlier moves become copies (shared/familyCopy.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFamily, emptyFamily, type Family } from "../shared/familyHub";
import type { HubWorkspace } from "../shared/hubMove";
import { COPY_VERSION, copiesOf, copyIntoLife, copyToFamily, earlierMovesToCopies, syncCopies, withoutCopies } from "../shared/familyCopy";
import { outOfLife } from "../shared/familyTransfer";
import { prepareTodoReminders } from "../shared/todoReminders";

const ws = (f: Partial<Family> = {}): HubWorkspace => ({ version: 2, lists: [], tasks: [], family: { ...emptyFamily(), ...f } as Family });
const goal = (id: string, title = id) => ({ id, title } as any);
const on = (s: string) => ({ ...emptyFamily().sections, [s]: true });

test("Copy to FamilyHub keeps the app on in both, with the same data, remembered in LifeHub", () => {
  const life = ws({ sections: on("goals"), goals: [goal("a")] });
  const fam = ws({ goals: [goal("b")] });
  const r = copyToFamily(life, fam, { kind: "section", section: "goals" });
  assert.equal(r.fam.family.sections.goals, true);
  assert.equal(r.life.family.sections.goals, true);
  assert.deepEqual(r.life.family.goals.map((g: any) => g.id).sort(), ["a", "b"]);
  assert.deepEqual(r.fam.family.goals, r.life.family.goals);
  assert.deepEqual(copiesOf(r.life.family), ["goals"]);
  assert.deepEqual(copiesOf(cleanFamily(r.life.family)), ["goals"], "the copy is saved");
});

test("a copy mirrors: one side changed wins, both changed merge, a turned-off app ends the copy", () => {
  const start = copyToFamily(ws({ sections: on("goals"), goals: [goal("a")] }), ws(), { kind: "section", section: "goals" });
  const first = syncCopies(start.life, start.fam, {});
  assert.deepEqual([first.lifeChanged, first.famChanged], [[], []]);
  // Changed in LifeHub only: FamilyHub takes it (a deletion too).
  const lifeEdit = { ...start.life, family: { ...start.life.family, goals: [goal("a", "renamed")] } };
  const a = syncCopies(lifeEdit, start.fam, first.base);
  assert.deepEqual(a.famChanged, ["goals"]);
  assert.equal((a.fam.family.goals[0] as any).title, "renamed");
  // Changed in FamilyHub only (someone in the family): LifeHub follows.
  const famEdit = { ...start.fam, family: { ...start.fam.family, goals: [] } };
  const b = syncCopies(start.life, famEdit, first.base);
  assert.deepEqual(b.lifeChanged, ["goals"]);
  assert.deepEqual(b.life.family.goals, []);
  // Both changed: merged, nothing lost.
  const c = syncCopies({ ...start.life, family: { ...start.life.family, goals: [goal("a"), goal("x")] } }, { ...start.fam, family: { ...start.fam.family, goals: [goal("a"), goal("y")] } }, first.base);
  assert.deepEqual(c.life.family.goals.map((g: any) => g.id).sort(), ["a", "x", "y"]);
  assert.deepEqual(c.fam.family.goals, c.life.family.goals);
  // Turned off in FamilyHub: the copy is over.
  const d = syncCopies(start.life, { ...start.fam, family: { ...start.fam.family, sections: { ...start.fam.family.sections, goals: false } } }, first.base);
  assert.deepEqual(copiesOf(d.life.family), []);
});

test("a copied app reminds from FamilyHub only, so nothing comes twice", () => {
  const life = ws({ sections: { ...on("chores"), habits: true }, familyCopies: ["chores"] });
  const seen = prepareTodoReminders(life).family as Family;
  assert.equal(seen.sections.chores, false);
  assert.equal(seen.sections.habits, true);
  assert.equal(withoutCopies(ws({ sections: on("chores") }).family).sections.chores, true, "not copied: LifeHub still reminds");
});

test("everything moved to FamilyHub before comes back to LifeHub as a copy, once, with FamilyHub's data", () => {
  const life = ws({ goals: [goal("old")], movedToFamily: ["life:goals"], familyMoveV: 2 });
  const fam = ws({ sections: on("goals"), goals: [goal("fam")] });
  const next = earlierMovesToCopies(life, fam)!;
  assert.equal(next.family.sections.goals, true);
  assert.deepEqual(next.family.goals.map((g: any) => g.id), ["fam"], "FamilyHub's data wins; LifeHub's old copy isn't pushed in");
  assert.deepEqual(copiesOf(next.family), ["goals"]);
  assert.equal(next.family.familyCopyV, COPY_VERSION);
  assert.equal(earlierMovesToCopies(next, fam), null, "only once");
  // Nothing of it in LifeHub and not shared: an app that was only ever in FamilyHub stays there.
  assert.deepEqual(copiesOf(earlierMovesToCopies(ws(), fam)!.family), []);
  assert.deepEqual(copyIntoLife(ws(), fam, { kind: "app", app: "life-pro-sign" }).family.sheetsInstalled, ["life-pro-sign"]);
});

test("sharing with the family copies now: the app stays on in LifeHub", () => {
  const life = ws({ sections: on("goals") });
  const out = outOfLife(life, { ids: ["life:goals"], items: [{ kind: "section", section: "goals" }] });
  assert.equal(out.family.sections.goals, true);
  assert.deepEqual(out.family.familyCopies, ["goals"]);
});

test("the app's menu and Move between hubs offer Copy and Move, and LifeHub keeps its copies in sync", () => {
  const ui = readFileSync("client/src/components/family-hub/MoveBetweenHubs.tsx", "utf8");
  assert.match(ui, /"move-app-copy"\)/);
  assert.match(ui, /"move-app-go"\)/);
  assert.match(ui, /data-testid=\{`copy-\$\{key\}`\}/);
  assert.match(ui, /In LifeHub and FamilyHub, kept in sync/);
  const page = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(page, /useFamilyCopies\(\{ on: sync\.loaded && !sync\.recovery && !custom && !familySpace,/);
});

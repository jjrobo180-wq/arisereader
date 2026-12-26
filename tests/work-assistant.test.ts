// Arise Intelligence in WorkHub (shared/workAssistant.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { emptyWorkspace } from "../shared/teacherHub";
import { applyWorkData, lifeToWork, workPicture, workToLife } from "../shared/workAssistant";
import { applyAll, cleanActions, picture } from "../shared/lifeAssistant";

const ws = () => {
  const w: any = emptyWorkspace();
  w.tasks = [{ id: "t1", title: "Grade essays", dueDate: "2026-11-30", recurring: "Weekly", done: false, links: [{ kind: "student", id: "s1" }] }];
  w.notes = [{ id: "n1", student: "", type: "Note", body: "Staff meeting notes", date: "2026-11-27", title: "Staff" }, { id: "n2", student: "", type: "Note", body: "secret", date: "2026-11-27", locked: true }];
  w.meetings = [{ id: "m1", student: "Ava B", type: "IEP", date: "2026-12-01", time: "09:00", notes: "", done: false }];
  w.goals = [{ id: "g1", student: "Ava B", area: "Reading", text: "Read 90 wpm", baseline: 60, target: 90, unit: "wpm", up: true, points: [] }];
  return w;
};
const now = new Date(2026, 10, 28, 9);

test("WorkHub's to-dos and notes go through Arise Intelligence and come back with WorkHub's own fields", () => {
  const w = ws();
  const life = workToLife(w);
  assert.equal(life.tasks[0].due, "2026-11-30");
  assert.equal(life.tasks[0].repeat, "weekly");
  assert.deepEqual(life.family.notes.map((n) => n.id), ["n1"]); // locked notes stay out
  const p = picture({ ...life, fit: null }, { name: "Ms. K", now }, undefined);
  const r = applyAll(cleanActions([{ type: "complete_task", ref: "t1" }, { type: "add_task", title: "Email parents", due: "2026-12-02", time: "15:00" }, { type: "add_note", title: "Idea", body: "Field trip" }]), { ...life, fit: null }, life.family.assistant ?? { memory: [], share: {} }, p.refs, now, () => "new1");
  const back = lifeToWork(w, { tasks: r.world.tasks, family: r.world.family });
  const t1 = back.tasks.find((t) => t.id === "t1")!;
  assert.equal(t1.done, true);
  assert.equal(t1.recurring, "Weekly");
  assert.deepEqual(t1.links, [{ kind: "student", id: "s1" }]); // WorkHub-only fields kept
  const added = back.tasks.find((t) => t.title === "Email parents")!;
  assert.equal(added.dueDate, "2026-12-02"); assert.equal(added.dueTime, "15:00");
  assert.ok(back.notes.some((n) => n.title === "Idea" && n.body === "Field trip"));
  assert.ok(back.notes.some((n) => n.id === "n2" && n.locked)); // the locked note is untouched
});

test("students' records stay out unless turned on; meetings show without names", () => {
  const off = workPicture(ws(), "2026-11-28", undefined);
  assert.match(off.text, /2026-12-01 09:00 IEP/);
  assert.doesNotMatch(off.text + JSON.stringify(off.more), /Ava B/);
  assert.equal(applyWorkData(ws(), { type: "data_add", key: "work.goals", item: { student: "X" } }, off.refs, undefined, () => "x"), null);
  const on = workPicture(ws(), "2026-11-28", { memory: [], share: { students: true } });
  assert.match(on.text, /IEP for Ava B/);
  assert.match(on.more["work.goals"], /Read 90 wpm/);
});

test("work lists can be added to and changed, kept to WorkHub's shape, with undo", () => {
  const w = ws();
  const pic = workPicture(w, "2026-11-28", undefined);
  const ref = Object.entries(pic.refs).find(([, r]) => r.id === "m1")![0];
  const up = applyWorkData(w, { type: "data_update", ref, changes: { time: "10:30" } }, pic.refs, undefined, () => "z")!;
  assert.equal(up.ws.meetings[0].time, "10:30");
  assert.equal(up.undo(up.ws).meetings[0].time, "09:00");
  const add = applyWorkData(w, { type: "data_add", key: "work.lessons", item: { title: "Fractions", subject: "Math", group: "", date: "2026-12-03", objective: "", materials: "" } }, pic.refs, undefined, () => "l1")!;
  assert.equal(add.ws.lessons.at(-1)!.title, "Fractions");
});

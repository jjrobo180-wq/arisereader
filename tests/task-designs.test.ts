// The 15 Tasks designs in the new themes (Dec 5, 2026): what they work out.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TASK_DESIGNS, TASK_DESIGN_INFO, bellGroups, cardColor, cleanSteps, dayParts, focusQueue, moveToQuad, nextStep, parseQuickTask,
  periodsFrom, quadGroups, quadOf, ringOf, schoolWeek, shortId, statusOf, studentGroups, timeline, toPeriod, weekDots, weekPlan,
} from "../shared/taskDesigns";
import { lifeTasksFromWork, lifeTasksToWork } from "../shared/hubSwap";
import { validateWorkspace } from "../shared/todoWorkspace";
import { parseBells } from "../shared/widgets";
import type { Task } from "../shared/teacherHub";

const today = "2026-12-04"; // a Friday
const t = (id: string, x: Partial<Task> = {}): Task => ({ id, title: id, dueDate: "", recurring: "", done: false, ...x });

test("fifteen designs, numbered as the prototypes, each with a theme", () => {
  assert.equal(TASK_DESIGNS.length, 15);
  assert.deepEqual(TASK_DESIGNS.map((d) => TASK_DESIGN_INFO[d].n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual(TASK_DESIGNS.map((d) => TASK_DESIGN_INFO[d].theme), ["quiet", "quiet", "finder", "lilac", "night", "quiet", "finder", "quiet", "ipad", "lilac", "finder", "night", "quiet", "night", "lilac"]);
});

test("the add row reads a day, a time and important, and shows where they are", () => {
  const q = parseQuickTask("Call Isaiah's mom tomorrow 3pm !high", today);
  assert.equal(q.title, "Call Isaiah's mom");
  assert.equal(q.dueDate, "2026-12-05");
  assert.equal(q.dueTime, "15:00");
  assert.equal(q.priority, true);
  assert.deepEqual(q.parts.map((p) => p.kind), ["date", "time", "priority"]);
  assert.equal("Call Isaiah's mom tomorrow 3pm !high".slice(q.parts[0].start, q.parts[0].end), "tomorrow");
  assert.equal(parseQuickTask("IEP draft monday", today).dueDate, "2026-12-07");
  assert.equal(parseQuickTask("IEP draft on friday", today).dueDate, "2026-12-11"); // the next Friday, not today
  assert.equal(parseQuickTask("IEP draft next monday", today).dueDate, "2026-12-14");
  assert.equal(parseQuickTask("Report dec 18", today).dueDate, "2026-12-18");
  assert.equal(parseQuickTask("Report 1/8", today).dueDate, "2027-01-08");
  assert.deepEqual([parseQuickTask("Meet at 3", today).dueTime, parseQuickTask("Meet at 3", today).dueDate], ["15:00", today]);
  assert.equal(parseQuickTask("Call 9:30am", today).dueTime, "09:30");
  assert.equal(parseQuickTask("Grade tonight", today).dueTime, "18:00");
  const l = parseQuickTask("Copies #caseload", today, [{ id: "c", name: "Caseload" }]);
  assert.deepEqual([l.title, l.listId], ["Copies", "c"]);
  assert.deepEqual(parseQuickTask("Read chapter 3", today), { title: "Read chapter 3", dueDate: "", dueTime: "", priority: false, listId: "", parts: [] });
});

test("the day in parts: late, morning, afternoon, evening, any time", () => {
  const g = dayParts([t("a", { dueDate: today, dueTime: "08:50" }), t("b", { dueDate: today, dueTime: "13:15" }), t("c", { dueDate: today, dueTime: "18:00" }), t("d", { dueDate: today }), t("e", { dueDate: "2026-12-01" }), t("f", { dueDate: today, done: true })], today);
  assert.deepEqual([g.late, g.morning, g.afternoon, g.evening, g.anytime].map((x) => x.map((y) => y.id)), [["e"], ["a"], ["b"], ["c"], ["d"]]);
});

test("the four boxes: worked out from High and the due date, or where it was put", () => {
  assert.equal(quadOf(t("a", { priority: "high", dueDate: today }), today), "now");
  assert.equal(quadOf(t("b", { priority: "high", dueDate: "2026-12-20" }), today), "plan");
  assert.equal(quadOf(t("c", { dueDate: "2026-12-05" }), today), "hand");
  assert.equal(quadOf(t("d"), today), "later");
  assert.equal(quadOf(t("e", { quad: "hand", priority: "high" }), today), "hand");
  assert.deepEqual(moveToQuad("plan"), { quad: "plan", priority: "high" });
  assert.deepEqual(moveToQuad("later"), { quad: "later", priority: undefined });
  const g = quadGroups([t("a", { priority: "high", dueDate: today }), t("z", { done: true })], today);
  assert.deepEqual([g.now.length, g.plan.length, g.hand.length, g.later.length], [1, 0, 0, 0]);
});

test("To do, Doing, Done", () => {
  assert.deepEqual([statusOf(t("a")), statusOf(t("b", { status: "doing" })), statusOf(t("c", { status: "doing", done: true }))], ["todo", "doing", "done"]);
});

test("the school week: Monday to Friday; on a weekend it's next week", () => {
  assert.deepEqual(schoolWeek(today), ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
  assert.deepEqual(schoolWeek(today, 1)[0], "2026-12-07");
  assert.deepEqual(schoolWeek("2026-12-05")[0], "2026-12-07");
  assert.deepEqual(schoolWeek("2026-12-06")[0], "2026-12-07");
  const days = schoolWeek(today, 1);
  const p = weekPlan([...[1, 2, 3, 4, 5].map((i) => t(`x${i}`, { dueDate: "2026-12-08" })), t("m", { dueDate: "2026-12-07" }), t("n")], days);
  assert.deepEqual(p.days.map((d) => [d.tasks.length, d.busy]), [[1, false], [5, true], [0, false], [0, false], [0, false]]);
  assert.deepEqual(p.noDate.map((x) => x.id), ["n"]);
  assert.deepEqual(weekDots([t("l", { dueDate: "2026-12-01" }), t("s", { dueDate: today })], schoolWeek(today), today), ["none", "late", "none", "none", "some"]);
  const tl = timeline([t("a", { dueDate: today, dueTime: "09:35" }), t("b", { dueDate: today, dueTime: "08:50", done: true }), t("c", { dueDate: today })], today);
  assert.deepEqual([tl.timed.map((x) => x.id), tl.untimed.map((x) => x.id)], [["b", "a"], ["c"]]);
});

test("to-dos by student, A–Z, then the ones about no one student", () => {
  const g = studentGroups([t("a", { student: "Keith" }), t("b", { student: "Isaiah" }), t("c", { student: "Isaiah" }), t("d")]);
  assert.deepEqual(g.students.map((s) => [s.name, s.tasks.length]), [["Isaiah", 2], ["Keith", 1]]);
  assert.deepEqual(g.none.map((x) => x.id), ["d"]);
});

test("class periods from bell times, and to-dos by period", () => {
  const periods = periodsFrom(parseBells("8:00, 8:50, 9:35"), ["Advisory"]);
  assert.deepEqual(periods, [{ start: 480, end: 530, name: "Advisory" }, { start: 530, end: 575, name: "Period 2" }]);
  const g = bellGroups([t("a", { dueDate: today, dueTime: "08:10" }), t("b", { dueDate: today, dueTime: "09:00" }), t("c", { dueDate: today }), t("d", { dueDate: "2026-12-01" })], periods, today);
  assert.deepEqual([g.by.map((x) => x.map((y) => y.id)), g.none.map((x) => x.id), g.late.map((x) => x.id)], [[["a"], ["b"]], ["c"], ["d"]]);
  assert.deepEqual(toPeriod(periods[1], today), { dueDate: today, dueTime: "08:50" });
});

test("steps: kept clean, counted, and the next one found", () => {
  const s = cleanSteps([{ id: "1", title: "Export", done: true }, { id: "2", title: "Check", done: false }, { nope: 1 }, "x"]);
  assert.equal(s.length, 2);
  assert.equal(nextStep({ steps: s })?.title, "Check");
});

test("focus goes late first, then today's, High first", () => {
  const q = focusQueue([t("a", { dueDate: today, dueTime: "09:00" }), t("b", { dueDate: today, priority: "high", dueTime: "14:00" }), t("c", { dueDate: "2026-12-01" }), t("d", { dueDate: "2026-12-09" })], today);
  assert.deepEqual(q.map((x) => x.id), ["c", "b", "a"]);
});

test("the ring, short handles and card colors", () => {
  const r = ringOf([t("a", { dueDate: today }), t("b", { dueDate: "2026-12-01" }), t("c", { done: true, doneAt: `${today}T10:00:00Z` })], today);
  assert.deepEqual(r, { left: 2, late: 1, done: 1, total: 3, pct: 33 });
  assert.equal(shortId("abc"), shortId("abc"));
  assert.match(shortId("abc"), /^T-\d{3}$/);
  assert.equal(cardColor({ color: "#123456" }, [], today), "#123456");
  assert.equal(cardColor({ dueDate: "2026-12-01" }, [], today), "#ffe1df");
});

test("LifeHub keeps the designs' fields both ways, and checks them", () => {
  const work: Task[] = [t("a", { title: "A", steps: [{ id: "s", title: "S", done: false }], status: "doing", quad: "plan", color: "#e3ecff", listId: "l" })];
  const life = lifeTasksFromWork([], work, "l", "2026-12-04T10:00:00Z");
  assert.deepEqual([life[0].steps, life[0].status, life[0].quad, life[0].color], [[{ id: "s", title: "S", done: false }], "doing", "plan", "#e3ecff"]);
  const back = lifeTasksToWork(life);
  assert.deepEqual([back[0].steps?.length, back[0].status, back[0].quad, back[0].color], [1, "doing", "plan", "#e3ecff"]);
  const ws = (row: object) => ({ version: 1, lists: [{ id: "l", name: "L", color: "#7566e8" }], tasks: [{ ...life[0], ...row }] });
  assert.equal(validateWorkspace(ws({})), true);
  assert.equal(validateWorkspace(ws({ status: "nope" })), false);
  assert.equal(validateWorkspace(ws({ quad: "x" })), false);
  assert.equal(validateWorkspace(ws({ color: "red" })), false);
  assert.equal(validateWorkspace(ws({ steps: [{ id: "s", title: "S" }] })), false);
});

test("LifeHub's family member is the designs' person, both ways", () => {
  const life = lifeTasksFromWork([], [t("a", { student: "Mom" }), t("b")], "l", "2026-12-04T10:00:00Z");
  assert.deepEqual(life.map((x) => x.assignee), ["Mom", ""]);
  const back = lifeTasksToWork(life);
  assert.deepEqual(back.map((x) => x.student), ["Mom", undefined]);
});

test("every design is a choice in Customize, in every hub, and each has its view", async () => {
  const { readFileSync } = await import("node:fs");
  const menu = readFileSync(new URL("../client/src/components/teacher-hub/TaskLooks.tsx", import.meta.url), "utf8");
  assert.match(menu, /TASK_DESIGNS\.map/);
  const view = readFileSync(new URL("../client/src/components/teacher-hub/TaskDesigns.tsx", import.meta.url), "utf8");
  for (const d of TASK_DESIGNS) assert.match(view, new RegExp(`\\b${d}:`), d);
  // One Tasks screen serves WorkHub, LifeHub and FamilyHub (LifeTasksScreen), so the designs reach all three.
  const hub = readFileSync(new URL("../client/src/components/teacher-hub/HubTasks.tsx", import.meta.url), "utf8");
  assert.match(hub, /ALL_LOOKS: readonly AnyLook\[\] = \[\.\.\.TASK_LOOKS, \.\.\.TASK_DESIGNS\]/);
  assert.match(hub, /<TaskDesignView /);
  // The default stays the Today look until the owner picks one.
  assert.match(hub, /"today", ALL_LOOKS\)/);
});

// On a phone every design runs edge to edge on one surface, a bit smaller, with no second "Life / Tasks" (Dec 5, 2026).
test("on a phone the designs fill the screen and the sections below match", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("client/src/components/teacher-hub/taskDesigns.css", "utf8");
  assert.match(css, /\[data-task-design\] \{ margin-left: calc\(50% - 50vw\)/);
  assert.match(css, /zoom: 0\.86/);
  assert.match(css, /html\[data-td-page\] main \{ background: var\(--td-page\)|html\[data-td-page\] main[^{]*\{ background: var\(--td-page\)/);
  assert.match(css, /html\[data-td-dark\] main \[data-plugin-anchor\] \{ background-color: #202020/);
  for (const f of ["A", "B", "C"]) assert.doesNotMatch(readFileSync(`client/src/components/teacher-hub/TaskDesigns${f}.tsx`, "utf8"), /\/ Tasks<\/p>/);
});

// The day's check-ins are rows of the same list in every design, not a box of their own (Dec 5, 2026).
test("check-ins join the to-dos of today in the designs", async () => {
  const { checkinTasks, isCheckinTask, checkinIdOf } = await import("../shared/checkinTasks");
  const rows = checkinTasks([{ id: "sleep", kind: "sleep", source: "cooked", title: "Log last night's sleep", detail: "Not logged yet", time: "07:00", done: false } as any,
    { id: "water", kind: "water", source: "cooked", title: "Water", detail: "0 of 2,500 ml", time: "", done: true } as any], "2026-12-05");
  assert.deepEqual(rows.map((t) => [t.id, t.dueDate, t.dueTime, t.done]), [["checkin:sleep", "2026-12-05", "07:00", false], ["checkin:water", "2026-12-05", undefined, true]]);
  assert.equal(rows[0].notes, "Not logged yet");
  assert.ok(isCheckinTask(rows[1].id) && !isCheckinTask("t1"));
  assert.equal(checkinIdOf(rows[0].id), "sleep");
  const { readFileSync } = await import("node:fs");
  const hub = readFileSync("client/src/components/teacher-hub/HubTasks.tsx", "utf8");
  assert.match(hub, /checkinTasks\(daily\.items, today\)/);
  assert.doesNotMatch(hub.slice(hub.indexOf("<DesignTail"), hub.indexOf("</DesignTail>")), /DailySection/);
});

// Compact follows the app: light in day mode, dark in night mode (Dec 5, 2026); the others keep their own surface.
test("Compact is light in day mode and dark in night mode", async () => {
  const { designTheme } = await import("../shared/taskDesigns");
  assert.equal(designTheme("compact", false), "quiet");
  assert.equal(designTheme("compact", true), "night");
  assert.equal(designTheme("nightAgenda", false), "night");
  assert.equal(designTheme("lilacBoard", true), "lilac");
});

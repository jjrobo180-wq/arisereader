// The Tasks designs (Dec 5, 2026), the only ways Tasks looks: what they work out.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_TASK_DESIGN, TASK_DESIGNS, TASK_DESIGN_INFO, cardColor, cleanSteps, dayGroups, dayParts, focusQueue, listGroups, moveToQuad, nextStep, parseQuickTask,
  quadGroups, quadOf, ringOf, schoolWeek, shortId, statusOf, timeline, weekDots, weekPlan,
} from "../shared/taskDesigns";
import { lifeTasksFromWork, lifeTasksToWork } from "../shared/hubSwap";
import { validateWorkspace } from "../shared/todoWorkspace";
import type { Task } from "../shared/teacherHub";

const today = "2026-12-04"; // a Friday
const t = (id: string, x: Partial<Task> = {}): Task => ({ id, title: id, dueDate: "", recurring: "", done: false, ...x });

// The owner's pick (Dec 5, 2026): these fourteen, Simple list the default, the older looks and Quiet bells gone, each
// named for what it shows, and Day timeline and Focus timer white like the rest.
test("fourteen designs, Simple list first and the default, named for what they show", () => {
  assert.deepEqual([...TASK_DESIGNS], ["quietList", "ring", "finderLists", "lilacBoard", "nightAgenda", "quietDay", "matrix", "table", "week", "caseload", "split", "focus", "compact", "cards"]);
  assert.equal(DEFAULT_TASK_DESIGN, "quietList");
  assert.deepEqual(TASK_DESIGNS.map((d) => TASK_DESIGN_INFO[d].n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(TASK_DESIGNS.map((d) => TASK_DESIGN_INFO[d].name), ["Simple list", "Today's progress", "Lists overview", "To do, Doing, Done", "Day timeline", "Morning, afternoon, evening", "Priority boxes", "Table", "Week planner", "By list", "List and details", "Focus timer", "Compact", "Sticky notes"]);
  assert.deepEqual(TASK_DESIGNS.map((d) => TASK_DESIGN_INFO[d].theme), ["quiet", "quiet", "finder", "lilac", "quiet", "quiet", "finder", "quiet", "ipad", "lilac", "finder", "quiet", "night", "lilac"]);
  for (const d of TASK_DESIGNS) assert.ok(!/\b(Quiet|Finder|Lilac|Night|iPad|Mac)\b/.test(TASK_DESIGN_INFO[d].name), `${d}: no theme word in the name`);
});

test("Simple list's groups: late, today, this week, no date and done today; archived never shows", () => {
  const xs = [t("1", { dueDate: "2026-12-02" }), t("2", { dueDate: today, listId: "f" }), t("3", { dueDate: "2026-12-06" }), t("4"), t("5", { dueDate: today, done: true, doneAt: `${today}T15:00:00Z` }), t("6", { dueDate: "2026-11-01", archived: true }), t("7", { dueDate: "2026-12-30" })];
  const g = dayGroups(xs, today);
  assert.deepEqual([g.overdue, g.today, g.soon, g.someday, g.doneToday].map((a) => a.map((x) => x.id)), [["1"], ["2"], ["3"], ["4"], ["5"]]);
  assert.deepEqual(dayGroups(xs, today, "f").today.map((x) => x.id), ["2"]);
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

// By list took the place of by student (the owner, Dec 5, 2026: "get rid of the student thing").
test("to-dos by list, in the lists' order, then the ones on no list; a picked list shows alone", () => {
  const lists = [{ id: "p", name: "Personal", color: "#7566e8" }, { id: "w", name: "Work", color: "#f59e72" }];
  const xs = [t("a", { listId: "w" }), t("b", { listId: "p" }), t("c", { listId: "w", done: true }), t("d"), t("e", { listId: "gone" })];
  const g = listGroups(xs, lists);
  assert.deepEqual(g.lists.map((l) => [l.name, l.tasks.map((x) => x.id)]), [["Personal", ["b"]], ["Work", ["a"]]]);
  assert.deepEqual(g.none.map((x) => x.id), ["d", "e"]);
  const one = listGroups(xs, lists, "w");
  assert.deepEqual([one.lists.map((l) => l.id), one.none], [["w"], []]);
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
  assert.match(hub, /<TaskDesignView /);
  // Only the designs (no older looks), Simple list for everyone: the "-v3" keys start every account on it once.
  assert.match(hub, /useSavedChoice<TaskDesign>\(plain \? "life-tasks-look-v3" : "hub-tasks-look-v3", DEFAULT_TASK_DESIGN, TASK_DESIGNS\)/);
  assert.ok(!/TaskLookView|TASK_LOOKS|"classic"/.test(hub), "no older looks");
  assert.ok(!/TASK_LOOKS|Quiet bells/.test(menu));
  // Day timeline and Focus timer are white like the others now.
  const a = readFileSync(new URL("../client/src/components/teacher-hub/TaskDesignsA.tsx", import.meta.url), "utf8");
  const c = readFileSync(new URL("../client/src/components/teacher-hub/TaskDesignsC.tsx", import.meta.url), "utf8");
  const agenda = a.slice(a.indexOf("export function NightAgenda("), a.indexOf("const shortDay"));
  const focus = c.slice(c.indexOf("export function Focus("), c.indexOf("// ─── 13 · Compact"));
  for (const part of [agenda, focus]) { assert.match(part, /const k = tok\("quiet", p\.night\);/); assert.ok(!/colorScheme: "dark"|#191919|#202020|#2a2a2a/.test(part)); }
  assert.ok(!/export function Bells/.test(c), "Quiet bells is gone");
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
  assert.equal(designTheme("nightAgenda", false), "quiet", "Day timeline is white now");
  assert.equal(designTheme("focus", true), "quiet", "and so is Focus timer");
  assert.equal(designTheme("lilacBoard", true), "lilac");
});

// "I turned on dark mode and it's still showing it in light" (the owner, Dec 5, 2026): every design follows night mode.
test("every design takes night colors in night mode", async () => {
  const { readFileSync } = await import("node:fs");
  const parts = readFileSync("client/src/components/teacher-hub/TaskDesignParts.tsx", "utf8");
  assert.match(parts, /export const NIGHT_TOKENS: Record<DesignTheme, Tokens> = \{/);
  assert.match(parts, /export const tok = \(theme: DesignTheme, night: boolean\): Tokens => \(night \? NIGHT_TOKENS\[theme\] : TOKENS\[theme\]\);/);
  for (const f of ["A", "B", "C"]) {
    const src = readFileSync(`client/src/components/teacher-hub/TaskDesigns${f}.tsx`, "utf8");
    assert.ok(!/const k = TOKENS\.(quiet|finder|ipad|lilac);/.test(src), `TaskDesigns${f}: every design uses tok(…, p.night)`);
  }
  const view = readFileSync("client/src/components/teacher-hub/TaskDesigns.tsx", "utf8");
  assert.match(view, /if \(night\) html\.setAttribute\("data-td-night", ""\)/);
  assert.match(view, /data-td-theme=\{night \? "night" : theme\}/);
  const css = readFileSync("client/src/components/teacher-hub/taskDesigns.css", "utf8");
  assert.match(css, /html\[data-td-night\] \{ --tdc-[0-9a-f]{6}: #/);
  assert.match(css, /--tdc-ffffff: #1a1a1a;/);
});

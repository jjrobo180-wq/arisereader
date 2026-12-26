// Spotlight's phone screens (shared/spotlight.ts): the words and numbers Home, Overview and Tasks show, worked out
// the same way in LifeHub, FamilyHub and WorkHub. Built to the canvas "Spotlight theme" (Dec 25, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  changeChip, clock12, clockWords, doneByWeek, familyCards, initialsOf, listWords, spotGroups, spotHello, spotSummary,
  spotTasksHead, spotWhen, tasksLeft, weekProgress, weekStart, workCards, type SpotTaskLike,
} from "../shared/spotlight";

const TODAY = "2026-12-25"; // a Friday
const t = (id: string, over: Partial<SpotTaskLike> = {}): SpotTaskLike => ({ id, title: id, dueDate: TODAY, done: false, ...over });

test("the hello and the line under it, as the canvas says them", () => {
  assert.equal(spotHello(14, "Jermaine"), "Good afternoon, Jermaine.");
  assert.equal(spotHello(9, ""), "Good morning.");
  assert.equal(spotHello(20, "Ana"), "Good evening, Ana.");
  assert.equal(spotSummary(4, { title: "Maya's piano recital", time: "18:00" }), "Four tasks left today, and Maya's piano recital is at 6.");
  assert.equal(spotSummary(1, null), "One task left today.");
  assert.equal(spotSummary(0, { title: "Dinner.", time: "18:30" }), "Nothing left to do today, and Dinner is at 6:30.");
  assert.equal(spotSummary(14, null), "14 tasks left today.");
  assert.equal(clockWords("18:00"), "6");
  assert.equal(clock12("14:00"), "2:00 PM");
  assert.equal(clock12("00:15"), "12:15 AM");
});

test("left today is what's due today or before and not done, earliest first", () => {
  const list = [t("later", { dueDate: "2026-12-26" }), t("b", { dueTime: "15:15" }), t("a", { dueTime: "14:00" }), t("late", { dueDate: "2026-12-20" }), t("done", { done: true }), t("gone", { archived: true }), t("no date", { dueDate: "" })];
  assert.deepEqual(tasksLeft(list, TODAY).map((x) => x.id), ["late", "a", "b"]);
});

test("the week runs Monday on; done this week and last week come from when each was checked off", () => {
  assert.equal(weekStart(TODAY), "2026-12-21");
  const list = [
    t("1", { done: true, doneAt: "2026-12-21T09:00:00" }), t("2", { done: true, doneAt: "2026-12-25" }), t("3", { done: true, doneAt: "2026-12-24T23:00:00" }),
    t("old", { done: true, doneAt: "2026-12-16" }), t("open"), t("sunday", { dueDate: "2026-12-27" }), t("next week", { dueDate: "2026-12-29" }),
  ];
  assert.deepEqual(doneByWeek(list, TODAY), { thisWeek: 3, lastWeek: 1 });
  assert.deepEqual(weekProgress(list, TODAY), { done: 3, total: 5, change: 2 });
  assert.equal(changeChip(3), "↑ 3");
  assert.equal(changeChip(-2), "↓ 2");
  assert.equal(changeChip(0), "Same");
});

test("Tasks' dark header", () => {
  const list = [t("a"), t("b"), t("c"), t("d"), ...Array.from({ length: 12 }, (_, i) => t(`d${i}`, { done: true, doneAt: "2026-12-23" }))];
  assert.deepEqual(spotTasksHead(list, TODAY), { title: "4 left today.", line: "12 done this week. Nice pace." });
  assert.deepEqual(spotTasksHead([], TODAY), { title: "All done for today.", line: "Nothing checked off yet this week." });
});

test("Tasks' cards: one per list in the lists' order, Today keeping what was done today ('2 of 4')", () => {
  const lists = [{ id: "home", name: "Home", color: "#f59e0b" }, { id: "fam", name: "Family" }];
  const list = [
    t("wrap", { listId: "home", dueTime: "14:00", priority: "high" }), t("pie", { listId: "home", dueTime: "15:15" }),
    t("table", { listId: "home", done: true, doneAt: "2026-12-25T10:00:00" }), t("grandma", { listId: "home", done: true, doneAt: "2026-12-25T11:00:00" }),
    t("yesterday", { listId: "home", done: true, doneAt: "2026-12-24T11:00:00", dueDate: "2026-12-24" }),
    t("sam", { listId: "fam" }), t("loose", { listId: "gone-list" }), t("soon", { listId: "fam", dueDate: "2026-12-28" }),
  ];
  const today = spotGroups(list, lists, "today", TODAY);
  assert.deepEqual(today.map((g) => [g.name, g.done, g.total]), [["Home", 2, 4], ["Family", 0, 1], ["No list", 0, 1]]);
  assert.deepEqual(today[0].tasks.map((x) => x.id), ["wrap", "pie", "table", "grandma"], "open ones first, by time");
  assert.deepEqual(spotGroups(list, lists, "upcoming", TODAY).map((g) => g.tasks.map((x) => x.id)), [["soon"]]);
  assert.deepEqual(spotGroups(list, lists, "done", TODAY).flatMap((g) => g.tasks.map((x) => x.id)), ["grandma", "table", "yesterday"]);
  assert.deepEqual(spotGroups(list, lists, "today", TODAY, "fam").map((g) => g.name), ["Family"]);
  assert.deepEqual(spotGroups(list, lists, "today", TODAY, "all", "PIE").flatMap((g) => g.tasks.map((x) => x.id)), ["pie"]);
  assert.deepEqual(spotGroups(list, lists, "shared", TODAY), []);
});

test("under a to-do's name", () => {
  assert.equal(spotWhen(t("a", { dueTime: "14:00" }), TODAY), "2:00 PM");
  assert.equal(spotWhen(t("a"), TODAY, "Errands"), "Today · Errands");
  assert.equal(spotWhen(t("a", { dueDate: "2026-12-26" }), TODAY), "Tomorrow");
  assert.equal(spotWhen(t("a", { dueDate: "2026-12-20" }), TODAY), "Overdue · Dec 20");
  assert.equal(spotWhen(t("a", { dueDate: "" }), TODAY), "");
  assert.equal(initialsOf("Jermaine Robinson"), "JR");
  assert.equal(initialsOf("jermaine"), "J");
  assert.equal(initialsOf(""), "Y");
  assert.equal(initialsOf("Jermaine (Admin)"), "J", "no brackets or signs as letters");
  assert.equal(initialsOf("Jermaine Robinson (Owner)"), "JR");
  assert.equal(listWords(["Eggs", "Milk", "Cranberries", "Bread"]), "Eggs, milk, cranberries…");
});

test("LifeHub's four cards come from the hub's own data, and stand in for what isn't on", () => {
  const on = (list: string[]) => (s: string) => list.includes(s);
  const base = { expenses: [{ amount: 500, date: "2026-12-02" }, { amount: 342.4, date: "2026-12-20" }, { amount: 99, date: "2026-11-30" }], budget: [{ limit: 600 }, { limit: 400 }],
    steps: { today: 6240, goal: 10000 }, groceries: [{ name: "Eggs", checked: false }, { name: "Milk", checked: false }, { name: "Cranberries", checked: false }, { name: "Done", checked: true }],
    choresLeft: 2, eventsToday: 3, billsThisWeek: 1 };
  const all = familyCards({ ...base, on: on(["money", "health", "grocery", "chores", "calendar"]) }, [], TODAY);
  assert.deepEqual(all.map((c) => c.id), ["tasks", "money", "steps", "grocery"]);
  assert.equal(all[1].label, "Spent in December");
  assert.equal(all[1].value, "$842");
  assert.deepEqual(all[1].chip, { text: "On budget", tone: "good" });
  assert.equal(all[2].value, "6,240");
  assert.equal(all[2].bar, 0.624);
  assert.deepEqual([all[3].value, all[3].unit, all[3].note], ["3", "items", "Eggs, milk, cranberries"]);
  const over = familyCards({ ...base, budget: [{ limit: 100 }], on: on(["money"]) }, [], TODAY);
  assert.deepEqual(over[1].chip, { text: "Over budget", tone: "bad" });
  assert.deepEqual(over.map((c) => c.id), ["tasks", "money", "bills", "week"]);
  const few = familyCards({ ...base, on: on(["chores", "calendar"]) }, [], TODAY);
  assert.deepEqual(few.map((c) => c.id), ["tasks", "chores", "events", "week"]);
  const none = familyCards({ ...base, steps: null, on: on(["health"]) }, [], TODAY);
  assert.deepEqual(none.map((c) => c.id), ["tasks", "week"], "no steps logged: no steps card");
});

test("WorkHub's four cards", () => {
  const cards = workCards({ meetingsThisWeek: 2, nextMeeting: "Next: Mon 9:00 AM", eventsToday: 1, students: 14, notes: 3, unread: 0 }, [], TODAY);
  assert.deepEqual(cards.map((c) => [c.id, c.value]), [["tasks", "0"], ["meetings", "2"], ["events", "1"], ["students", "14"]]);
  assert.equal(workCards({ meetingsThisWeek: 0, nextMeeting: "", eventsToday: 0, students: null, notes: 3, unread: 2 }, [], TODAY)[3].note, "2 unread emails");
});

test("every hub draws Spotlight's screens: Home in LifeHub, FamilyHub and WorkHub, and the shared Tasks and Store", () => {
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  const home = readFileSync("client/src/components/family-hub/FamilyHome.tsx", "utf8");
  const tasks = readFileSync("client/src/components/teacher-hub/HubTasks.tsx", "utf8");
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
  const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.match(life, /spot=\{familySpot\}/);
  assert.match(home, /<SpotlightHome /);
  assert.match(work, /<SpotlightHome /);
  for (const src of [life, work]) assert.match(src, /data-spot-top=/, "the clock strip follows the dark band");
  assert.match(tasks, /<SpotlightTasks /);
  assert.match(store, /spotStore \? spotHeader\(\)/);
  assert.match(bar, /data-phone-bar="spotlight"/);
  assert.match(menu, /plm-spot-seg/);
  const css = readFileSync("client/src/spotlight.css", "utf8");
  // Behind the clock: the band's color. The strip copies whatever is right below it (lib/clockStrip.ts, Dec 26, 2026),
  // so it needs no rule of Spotlight's own any more, and none forcing it.
  assert.doesNotMatch(css, /body::after/, "the strip is never forced to a color here");
  assert.match(css, /html:has\(\[data-phone-look="spotlight"\]\[data-spot-top\]\) body \{ background-color: var\(--spot-dark\) !important; \}/, "around the page: the band's color");
  assert.match(css, /html:has\(\[data-phone-look="spotlight"\]:not\(\[data-phone-night\]\):not\(\[data-spot-top\]\)\)/, "the gray page color never wins over the band");
  assert.match(readFileSync("client/src/lib/nativeBackdrop.ts", "utf8"), /hasAttribute\("data-spot-top"\)\) \{ paint\("#18181b"\); return; \}/, "the iPhone's own strips take the band's color too");
  assert.match(readFileSync("client/src/components/spotlight/SpotlightTasks.tsx", "utf8"), /ref=\{bleed\}/, "edge to edge on every phone");
  assert.doesNotMatch(css, /\[data-testid="home-greeting"\] \{ display: block; padding: 22px/, "the old dark card skin is gone");
});

// Automations (shared/automations.ts, server/hubAutomations.ts, components/AutomationsHost.tsx) and AI off
// (shared/aiOff.ts, server/aiOff.ts, lib/aiOff.ts): the owner, Dec 11, 2026.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AUTOMATIONS_FULL, FREE_AUTOMATIONS, automationsGrowPastFree, automationsOf, automationsOn, cleanAutomation, cleanAutomations,
  minutesToNextClock, runOnChange, runOnClock, thenWords, whenWords, type Automation,
} from "../shared/automations";
import { cleanFamily } from "../shared/familyHub";

const read = (f: string) => readFileSync(f, "utf8");
let n = 0; const makeId = () => `t${++n}`;
const task = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, title, notes: "", listId: "personal", assignee: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-01T00:00:00Z", ...extra });
const life = (rules: Partial<Automation>[], tasks: any[] = [], events: any[] = []) => ({
  version: 2, lists: [{ id: "personal", name: "Personal", color: "#7566e8" }, { id: "home", name: "Home", color: "#36b6a5" }], tasks,
  family: { events, automations: { rules: rules.map((r, i) => ({ id: `r${i}`, name: "", on: true, ...r })), tz: "America/Denver", ran: {} } },
});
const work = (rules: Partial<Automation>[], tasks: any[] = []) => ({ tasks, taskLists: [{ id: "admin", name: "Admin", color: "#000000" }], automations: { rules: rules.map((r, i) => ({ id: `w${i}`, name: "", on: true, ...r })), tz: "UTC", ran: {} } });
const at = (date: string, hm: string) => { const [h, m] = hm.split(":").map(Number); return { date, minutes: h * 60 + m, weekday: new Date(`${date}T12:00:00Z`).getUTCDay() }; };

test("rules are cleaned: unknown kinds dropped, actions about 'it' need a task trigger, bad times fixed", () => {
  assert.equal(cleanAutomation({ when: { kind: "nope" }, then: [{ kind: "remind", text: "x" }] }), null);
  assert.equal(cleanAutomation({ when: { kind: "daily", at: "08:00" }, then: [{ kind: "moveToday" }] }), null, "no task to move at a time of day");
  const r = cleanAutomation({ when: { kind: "daily", at: "99:99", days: [5, 1, 1, 9] }, then: [{ kind: "addTasks", titles: ["  A ", "", "B"], due: "zzz" }] })!;
  assert.deepEqual(r.when, { kind: "daily", at: "08:00", days: [1, 5] });
  assert.deepEqual((r.then[0] as any).titles, ["A", "B"]);
  assert.equal((r.then[0] as any).due, "today");
  assert.equal(cleanAutomations({ rules: [] }), undefined);
  assert.equal(cleanAutomations({ rules: [r], tz: "Not/AZone" })!.tz, "UTC");
});

test("LifeHub and FamilyHub keep their automations through the family cleaner", () => {
  const ws = life([{ when: { kind: "daily", at: "18:00", days: [0] }, then: [{ kind: "addTasks", titles: ["Plan the week"], listId: "", due: "today", high: false }] }]);
  const cleaned = cleanFamily(ws.family);
  assert.equal(cleaned.automations?.rules.length, 1);
  assert.equal(cleaned.automations?.tz, "America/Denver");
  assert.equal(cleanFamily({}).automations, undefined);
});

test("finishing a task runs its rule once, in the right list and words only, and rules can't set themselves off", () => {
  const rules = [{ when: { kind: "taskDone", listId: "", contains: "groceries" }, then: [{ kind: "addTasks", titles: ["Put groceries away"], listId: "home", due: "today", high: false }] }] as Partial<Automation>[];
  const before = life(rules, [task("a", "Buy groceries"), task("b", "Call Mom")]);
  const after = { ...before, tasks: before.tasks.map((t) => ({ ...t, done: true })) };
  const out = runOnChange("life", before, after, "2026-12-11", makeId);
  assert.equal(out.fired.length, 1, "only the groceries task matches");
  const added = out.workspace.tasks.find((t: any) => t.title === "Put groceries away");
  assert.ok(added && added.listId === "home" && added.due === "2026-12-11" && added.done === false);
  // The next change sees the added task as already there: nothing runs again.
  const again = runOnChange("life", out.workspace, { ...out.workspace, tasks: [...out.workspace.tasks] }, "2026-12-11", makeId);
  assert.equal(again.fired.length, 0);
  // Nothing finished or added: the same object comes back.
  assert.equal(runOnChange("life", before, before, "2026-12-11").workspace, before);
});

test("a task added to a list can be moved and marked important", () => {
  const rules = [{ when: { kind: "taskAdded", listId: "home", contains: "" }, then: [{ kind: "moveToday" }, { kind: "markHigh" }] }] as Partial<Automation>[];
  const before = life(rules, []);
  const after = { ...before, tasks: [task("x", "Fix the sink", { listId: "home" }), task("y", "Other")] };
  const out = runOnChange("life", before, after, "2026-12-11", makeId);
  assert.equal(out.fired.length, 1);
  const x = out.workspace.tasks.find((t: any) => t.id === "x");
  assert.equal(x.due, "2026-12-11"); assert.equal(x.priority, "high");
  assert.equal(out.workspace.tasks.find((t: any) => t.id === "y").priority, "normal");
});

test("WorkHub's to-dos work the same way (dueDate, priority high, its own lists)", () => {
  const rules = [{ when: { kind: "taskDone", listId: "", contains: "" }, then: [{ kind: "addTasks", titles: ["File it"], listId: "admin", due: "tomorrow", high: true }] }] as Partial<Automation>[];
  const before = work(rules, [{ id: "a", title: "Grade essays", dueDate: "", recurring: "", done: false }]);
  const after = { ...before, tasks: [{ ...before.tasks[0], done: true }] };
  const out = runOnChange("work", before, after, "2026-12-11", makeId);
  const t = out.workspace.tasks.find((x: any) => x.title === "File it");
  assert.deepEqual({ due: t.dueDate, high: t.priority, list: t.listId, recurring: t.recurring }, { due: "2026-12-12", high: "high", list: "admin", recurring: "" });
});

test("a time rule runs once a day, on its days, catches up when late, and not when too late", () => {
  const ws = life([{ when: { kind: "daily", at: "18:00", days: [0] }, then: [{ kind: "addTasks", titles: ["Plan the week", "Tidy up"], listId: "", due: "today", high: false }, { kind: "remind", text: "Weekly reset time" }] }]);
  // 2026-12-13 is a Sunday.
  assert.equal(runOnClock("life", ws, at("2026-12-13", "17:59")).fired.length, 0, "not yet");
  assert.equal(runOnClock("life", ws, at("2026-12-14", "18:00")).fired.length, 0, "Monday isn't a picked day");
  const out = runOnClock("life", ws, at("2026-12-13", "18:20"), undefined, makeId);
  assert.equal(out.fired.length, 1);
  assert.deepEqual(out.fired[0].reminders, ["Weekly reset time"]);
  assert.deepEqual(out.workspace.tasks.slice(0, 2).map((t: any) => t.title), ["Plan the week", "Tidy up"]);
  assert.equal(out.workspace.family.automations.ran.r0, "2026-12-13");
  assert.equal(runOnClock("life", out.workspace, at("2026-12-13", "18:21")).fired.length, 0, "only once that day");
  assert.equal(runOnClock("life", ws, at("2026-12-13", "22:30")).fired.length, 0, "more than 3 hours late: skipped");
});

test("monthly and overdue rules", () => {
  const monthly = life([{ when: { kind: "monthly", at: "09:00", day: 1 }, then: [{ kind: "addTasks", titles: ["Pay the bills"], listId: "", due: "today", high: true }] }]);
  assert.equal(runOnClock("life", monthly, at("2027-01-01", "09:05")).fired.length, 1);
  assert.equal(runOnClock("life", monthly, at("2027-01-02", "09:05")).fired.length, 0);
  const overdue = life([{ when: { kind: "overdue", days: 2 }, then: [{ kind: "moveToday" }] }], [task("a", "Old", { due: "2026-12-08" }), task("b", "Recent", { due: "2026-12-10" }), task("c", "Done", { due: "2026-12-01", done: true })]);
  const out = runOnClock("life", overdue, at("2026-12-11", "08:00"));
  assert.equal(out.fired.length, 1, "only the task 2+ days late and not done");
  assert.equal(out.workspace.tasks.find((t: any) => t.id === "a").due, "2026-12-11");
  assert.equal(out.workspace.tasks.find((t: any) => t.id === "b").due, "2026-12-10");
});

test("calendar events: start and end rules run once per event, with the event's name in the reminder", () => {
  const ws = life([{ when: { kind: "eventEnd", contains: "meeting" }, then: [{ kind: "addTasks", titles: ["Send the meeting notes"], listId: "", due: "today", high: false }, { kind: "remind", text: "{event} just ended" }] }], [],
    [{ id: "e1", title: "Team meeting", date: "2026-12-11", time: "10:00", endTime: "11:00", repeat: "none" }, { id: "e2", title: "Dentist", date: "2026-12-11", time: "10:00", endTime: "11:00", repeat: "none" }]);
  assert.equal(runOnClock("life", ws, at("2026-12-11", "10:59")).fired.length, 0);
  const out = runOnClock("life", ws, at("2026-12-11", "11:01"));
  assert.equal(out.fired.length, 1);
  assert.deepEqual(out.fired[0].reminders, ["Team meeting just ended"]);
  assert.equal(runOnClock("life", out.workspace, at("2026-12-11", "11:02")).fired.length, 0);
  assert.equal(runOnClock("life", ws, at("2026-12-11", "11:45")).fired.length, 0, "more than 30 minutes after: skipped");
});

test("the server knows when to look again", () => {
  const ws = life([{ when: { kind: "daily", at: "18:00", days: [] }, then: [{ kind: "remind", text: "x" }] }, { when: { kind: "taskDone", listId: "", contains: "" }, then: [{ kind: "remind", text: "y" }] }]);
  assert.equal(minutesToNextClock("life", ws, at("2026-12-11", "17:00")), 60);
  assert.equal(minutesToNextClock("life", ws, at("2026-12-11", "19:00")), 23 * 60);
  assert.equal(minutesToNextClock("life", life([{ when: { kind: "taskDone", listId: "", contains: "" }, then: [{ kind: "remind", text: "y" }] }]), at("2026-12-11", "12:00")), null, "no clock rules");
});

test("Free keeps 3 switched on across LifeHub and WorkHub; FamilyHub doesn't count", () => {
  assert.equal(FREE_AUTOMATIONS, 3);
  assert.equal(automationsGrowPastFree(3, 4), true);
  assert.equal(automationsGrowPastFree(5, 5), false, "an account already over keeps what it has");
  assert.equal(automationsGrowPastFree(2, 3), false);
  const ws = life([{ when: { kind: "daily", at: "08:00", days: [] }, then: [{ kind: "remind", text: "a" }] }, { on: false, when: { kind: "daily", at: "08:00", days: [] }, then: [{ kind: "remind", text: "b" }] }]);
  assert.equal(automationsOn(automationsOf("life", ws)), 1);
  const hook = read("server/hubAutomations.ts");
  assert.match(hook, /automationsGrowPastFree\(automationsOn\(automationsOf\(hub, before\)\) \+ otherOn, mine \+ otherOn\)/);
  assert.match(hook, /code: AUTOMATIONS_FULL/);
  assert.equal(AUTOMATIONS_FULL, "todo_automations_full");
  const plan = read("client/src/components/hub-pieces/TodoPlan.tsx");
  assert.match(plan, /d\?\.code === AUTOMATIONS_FULL\) \{ refreshTodoPlan\(\); openUpgrade\("automations"\)/);
  assert.match(plan, /export function automationsRoom/);
});

test("rules read as plain sentences", () => {
  const list = (id: string) => (id === "home" ? "Home" : id);
  assert.equal(whenWords({ kind: "daily", at: "18:00", days: [0] }), "Every Sun at 6 pm");
  assert.equal(whenWords({ kind: "daily", at: "07:30", days: [1, 2, 3, 4, 5] }), "Every weekday at 7:30 am");
  assert.equal(whenWords({ kind: "monthly", at: "09:00", day: 1 }), "On the 1st of every month at 9 am");
  assert.equal(whenWords({ kind: "taskDone", listId: "home", contains: "groceries" }, list), 'When I finish a task in Home with "groceries"');
  assert.equal(thenWords({ kind: "addTasks", titles: ["Put groceries away"], listId: "", due: "today", high: false }), 'Add "Put groceries away" for today');
});

test("every hub has the Automations screen, runs change rules on save, and the server runs the clock", () => {
  const todo = read("client/src/pages/AriseTodo.tsx"), hub = read("client/src/pages/TeacherHub.tsx");
  assert.match(todo, /<AutomationsHost hub=\{familySpace \? "family" : "life"\}/);
  assert.match(hub, /<AutomationsHost hub="work"/);
  assert.match(todo, /runOnChange\("life", previous, value, today\(\)\)/);
  assert.match(hub, /runOnChange\("work", prev, value, localToday\(\)\)/);
  const menu = read("client/src/components/HubMoreMenu.tsx");
  assert.match(menu, /id: "automations", label: "Automations"/);
  assert.match(menu, /id: "ai-switch"/);
  const routes = read("server/routes.ts");
  assert.ok(routes.indexOf("registerAutomationRoutes(app") < routes.indexOf("registerFamilySpaceRoutes(app"), "the save step comes before the hubs' save routes");
  assert.match(read("server/hubAutomations.ts"), /setInterval\(async \(\) => \{[\s\S]*runDueAutomations\(deps\)[\s\S]*timer\.unref\?\.\(\)/);
});

test("AI off: one switch per account; the server refuses AI routes and every hub hides the AI", async () => {
  // Read, not imported: loading the server's database client needs its keys, which tests don't have.
  const guard = read("server/aiOff.ts");
  assert.match(guard, /export const aiOffGuard: RequestHandler/);
  assert.match(guard, /return res\.status\(403\)\.json\(\{ code: AI_OFF, message: AI_OFF_MESSAGE \}\)/);
  const routes = read("server/routes.ts");
  assert.match(routes, /"\/api\/sleep-finder\/ask", "\/api\/comprehension\/review\/:id\/suggest"\], authMiddleware, aiOffGuard\);/);
  assert.ok(routes.indexOf("authMiddleware, aiOffGuard)") < routes.indexOf("authMiddleware, plans.aiMeter)"), "refused before a try is counted");
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.match(s, /const aiOff = useAiOff\(\);/);
    assert.match(s, /&& !aiOff && <LifeAssistant/);
    assert.match(s, /aiAdd\.current = \(\) => \{ if \(aiOff\) \{ hubToast\(AI_OFF_MESSAGE\); return; \}/);
  }
  assert.match(read("client/src/components/family-hub/PhoneTabBar.tsx"), /\{ai && !aiOff && <button/);
  assert.match(read("client/src/components/family-hub/LifePlanApp.tsx"), /if \(aiOffNow\(\)\) \{ offline\(/);
  assert.match(read("client/src/pages/fit/FitFood.tsx"), /\.\.\.\(aiOff \? \[\] : \[\{ id: "ai" as const, label: "AI photo" \}\]\)/);
  assert.match(read("client/src/components/office/OfficeGreeting.tsx"), /\.\.\.\(aiOffNow\(\) \? \[\] :/);
  assert.match(read("client/src/lib/aiOff.ts"), /export async function setAiOff/);
});

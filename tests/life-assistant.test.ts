import test from "node:test";
import assert from "node:assert/strict";
import { applyAll, cleanActions, picture, readAnswer, emptyAssistant, type World, type ATask } from "../shared/lifeAssistant";
import { cleanFamily, emptyFamily } from "../shared/familyHub";
import { emptyFit } from "../shared/fit";

const now = new Date(2026, 10, 28, 9, 30);
let n = 0; const id = () => `x${++n}`;
const task = (p: Partial<ATask>): ATask => ({ id: "a", title: "T", notes: "", listId: "personal", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "", assignee: "", ...p });
const world = (): World => {
  const family = emptyFamily();
  family.groceries = [{ id: "g-milk", name: "Milk", qty: "", aisle: "", checked: false }];
  family.habits = [{ id: "h-read", name: "Read", emoji: "📖", color: "#000", days: ["2026-11-27"] }];
  return { tasks: [task({ id: "late", title: "Pay rent", due: "2026-11-25" }), task({ id: "soon", title: "Call mom", due: "2026-11-30", time: "17:00" })], lists: [{ id: "personal", name: "Personal" }, { id: "work", name: "Work" }], family, fit: emptyFit() };
};

test("the picture shows their real things with refs, overdue first", () => {
  const w = world();
  w.fit!.foods.push({ id: "f1", date: "2026-11-28", meal: "breakfast", name: "Oatmeal", kcal: 300, p: 10, c: 50, f: 5, servings: 1 });
  const p = picture(w, { name: "Jay", now }, { memory: [{ id: "m-veg", text: "Vegetarian", at: "" }], share: {} });
  assert.match(p.text, /Name: Jay/);
  assert.match(p.text, /Saturday 2026-11-28 09:30/);
  assert.match(p.text, /\[t1\] Pay rent · due 2026-11-25 \(OVERDUE\)/);
  assert.match(p.text, /\[t2\] Call mom · due 2026-11-30 17:00/);
  assert.match(p.text, /\[m1\] Vegetarian/);
  assert.match(p.text, /Food today: 300 kcal/);
  assert.deepEqual(p.refs.t1, { kind: "task", id: "late" });
  assert.deepEqual(p.refs.g1, { kind: "grocery", id: "g-milk" });
});

test("areas they turn off aren't shared or changed", () => {
  const w = world();
  const prefs = { memory: [], share: { tasks: false, food: false } };
  const p = picture(w, { name: "Jay", now }, prefs);
  assert.doesNotMatch(p.text, /Pay rent|Food today/);
  const r = applyAll(cleanActions([{ type: "add_task", title: "X" }, { type: "log_water", ml: 500 }]), w, prefs, p.refs, now, id);
  assert.equal(r.done.length, 0);
});

test("changes happen and each can be undone", () => {
  const w = world();
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  const acts = cleanActions([
    { type: "add_task", title: "Dentist", due: "2026-12-01", time: "14:00", list: "work" },
    { type: "complete_task", ref: "t1" },
    { type: "update_task", ref: "t2", due: "2026-11-29" },
    { type: "add_groceries", items: ["milk", "Eggs"] },
    { type: "habit_done", ref: "h1" },
    { type: "log_food", meal: "lunch", items: [{ name: "Salad", kcal: 350, p: 10 }] },
    { type: "log_water", ml: 500 },
    { type: "log_workout", name: "Run", minutes: 30 },
    { type: "remember", text: "Has a dog named Max" },
    { type: "add_event", title: "Game night", date: "2026-11-29", time: "19:00" },
  ]);
  assert.equal(acts.length, 10);
  let r = applyAll(acts, w, emptyAssistant(), p.refs, now, id);
  assert.equal(r.done.length, 10);
  const added = r.world.tasks.find((t) => t.title === "Dentist")!;
  assert.equal(added.listId, "work");
  assert.equal(r.world.tasks.find((t) => t.id === "late")!.done, true);
  assert.equal(r.world.tasks.find((t) => t.id === "soon")!.due, "2026-11-29");
  assert.deepEqual(r.world.family.groceries.map((g) => g.name), ["Milk", "Eggs"]);
  assert.ok(r.world.family.habits[0].days.includes("2026-11-28"));
  assert.equal(r.world.fit!.foods.length, 1);
  assert.equal(r.world.fit!.water["2026-11-28"], 500);
  assert.equal(r.world.fit!.workouts.length, 1);
  assert.equal(r.prefs.memory[0].text, "Has a dog named Max");
  assert.equal(r.world.family.events.at(-1)!.title, "Game night");
  assert.match(r.done[0].label, /Dentist”, Tue, Dec 1 at 2:00 PM/);
  // Undo everything, newest first.
  let world2 = r.world, prefs2 = r.prefs;
  for (const d of [...r.done].reverse()) ({ world: world2, prefs: prefs2 } = d.undo(world2, prefs2));
  assert.equal(world2.tasks.length, 2);
  assert.equal(world2.tasks.find((t) => t.id === "late")!.done, false);
  assert.equal(world2.tasks.find((t) => t.id === "soon")!.due, "2026-11-30");
  assert.equal(world2.family.groceries.length, 1);
  assert.equal(world2.fit!.foods.length, 0);
  assert.equal(world2.fit!.water["2026-11-28"], 0);
  assert.equal(world2.fit!.workouts.length, 0);
  assert.equal(prefs2.memory.length, 0);
});

test("made-up refs and bad values are dropped, removing archives", () => {
  const w = world();
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  const acts = cleanActions([{ type: "complete_task", ref: "t99" }, { type: "complete_task", ref: "late" }, { type: "add_event", title: "X", date: "tomorrow" }, { type: "log_weight", value: -3 }, { type: "nuke" }, { type: "remove_task", ref: "t2" }]);
  const r = applyAll(acts, w, emptyAssistant(), p.refs, now, id);
  assert.equal(r.done.length, 1);
  assert.equal(r.world.tasks.find((t) => t.id === "soon")!.archived, true);
  assert.equal(r.world.tasks.length, 2);
});

test("reads the AI's JSON, even inside a code fence, and plain text as a reply", () => {
  const a = readAnswer('```json\n{"reply":"Done!","actions":[{"type":"log_water","ml":250}],"search":""}\n```');
  assert.equal(a.reply, "Done!"); assert.equal(a.actions.length, 1);
  assert.equal(readAnswer("Just text").reply, "Just text");
  assert.equal(readAnswer('{"reply":"x","search":"weather denver"}').search, "weather denver");
});

test("what it remembers is kept and cleaned with the family", () => {
  const f = cleanFamily({ ...emptyFamily(), assistant: { memory: [{ id: "m", text: "  Likes hiking ", at: "x" }, { text: "" }, 5], share: { money: false, bogus: true } } });
  assert.deepEqual(f.assistant?.memory.map((m) => m.text), ["Likes hiking"]);
  assert.deepEqual(f.assistant?.share, { money: false });
  assert.equal(cleanFamily(emptyFamily()).assistant, undefined);
});

test("the server route sends the picture, does one web search when asked, and returns clean changes", async () => {
  const { registerAssistantRoutes } = await import("../server/lifeAssistant");
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, _a: any, h: any) => { routes[p] = h; } };
  const settings = new Map<string, string>();
  const seen: string[] = [];
  let calls = 0;
  registerAssistantRoutes(app, (_q: any, _r: any, n: any) => n(), {
    getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, configured: () => true,
    search: async (q) => { seen.push(`search:${q}`); return "Sunny, 60F"; },
    ask: async (messages) => {
      calls++; seen.push(messages[0].content.includes("Name: Jay") ? "had picture" : "no picture");
      return calls === 1 ? '{"reply":"","search":"weather denver today"}' : JSON.stringify({ reply: "Sunny! Added it.", actions: [{ type: "add_task", title: "Bring sunglasses" }, { type: "evil" }] });
    },
  });
  let out: any = null, status = 200;
  const res: any = { status(s: number) { status = s; return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
  await routes["/api/assistant"]({ user: { id: 7 }, body: { today: "2026-11-28", about: "Name: Jay", messages: [{ role: "user", content: "weather? and remind me sunglasses" }] } }, res);
  assert.equal(status, 200);
  assert.deepEqual(seen, ["had picture", "search:weather denver today", "had picture"]);
  assert.equal(out.reply, "Sunny! Added it.");
  assert.deepEqual(out.actions.map((a: any) => a.type), ["add_task"]);
  assert.equal(out.searched, "weather denver today");
  assert.equal(JSON.parse(settings.get("assistant_usage_u7")!).count, 1);
});

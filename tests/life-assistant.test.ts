import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { applyAll, cleanActions, picture, readAnswer, emptyAssistant, type World, type ATask } from "../shared/lifeAssistant";
import { cleanFamily, emptyFamily } from "../shared/familyHub";
import { emptyFit, PROGRAMS } from "../shared/fit";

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
  assert.match(p.text, /Food today: 300 of \d+ kcal, so \d+ kcal left/);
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
  const app: any = { post: (p: string, _a: any, h: any) => { routes[p] = h; }, get: () => {} };
  const settings = new Map<string, string>();
  const seen: string[] = [];
  let calls = 0;
  registerAssistantRoutes(app, (_q: any, _r: any, n: any) => n(), {
    getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, configured: () => true,
    search: async (q) => { seen.push(`search:${q}`); return "Sunny, 60F"; },
    ask: async (messages) => {
      // The fact check (server/factCheck.ts) reads the answer against their data: here it finds nothing wrong.
      if (String(messages[0].content).startsWith("You check an assistant's answer")) { seen.push("checked"); return '{"ok": true}'; }
      calls++; seen.push(messages[0].content.includes("Name: Jay") ? "had picture" : "no picture");
      return calls === 1 ? '{"reply":"","search":"weather denver today"}' : JSON.stringify({ reply: "Sunny! Added it.", actions: [{ type: "add_task", title: "Bring sunglasses" }, { type: "evil" }] });
    },
  });
  let out: any = null, status = 200;
  const res: any = { status(s: number) { status = s; return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
  await routes["/api/assistant"]({ user: { id: 7 }, body: { today: "2026-11-28", about: "Name: Jay", messages: [{ role: "user", content: "weather? and remind me sunglasses" }] } }, res);
  assert.equal(status, 200);
  assert.deepEqual(seen, ["had picture", "search:weather denver today", "had picture", "checked"]);
  assert.equal(out.reply, "Sunny! Added it.\n\nSource: a web search (it may not be current)", "web facts always name where they came from");
  assert.deepEqual(out.actions.map((a: any) => a.type), ["add_task"]);
  assert.equal(out.searched, "weather denver today");
  assert.equal(JSON.parse(settings.get("assistant_usage_u7")!).count, 1);
});

test("money: what's left this month, budgets and bills, with the detail to look at", () => {
  const w = world();
  w.family.money = { ...w.family.money, setUp: true, style: "monthly", sources: [{ id: "s1", name: "Job", amount: 3000, freq: "monthly", next: "2026-11-01" } as any], onHand: [] };
  w.family.bills = [{ id: "b1", name: "Rent", amount: 1200, dueDay: 30, category: "Housing", autopay: false, paid: [] }];
  w.family.budget = [{ id: "food", name: "Food", limit: 400 }];
  w.family.expenses = [{ id: "e1", categoryId: "food", amount: 50, date: "2026-11-20", note: "Groceries" }];
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Money in November 2026 \(this month\), exactly as their Budget screen shows it:/);
  assert.match(p.text, /- Left to spend this month: \$/);
  assert.match(p.text, /Food \$50 of \$400/);
  assert.match(p.text, /Rent \$1200/);
  assert.match(p.more.money, /Groceries/);
  const ref = Object.entries(p.refs).find(([, r]) => r.key === "expenses")![0];
  const r = applyAll(cleanActions([{ type: "data_add", key: "expenses", item: { categoryId: "food", amount: 12.5, date: "2026-11-28", note: "Coffee" } }, { type: "data_update", ref, changes: { amount: 55 } }]), w, emptyAssistant(), p.refs, now, id);
  assert.equal(r.done.length, 2);
  assert.deepEqual(r.world.family.expenses.map((e) => [e.note, e.amount]), [["Groceries", 55], ["Coffee", 12.5]]);
  assert.equal(r.done[0].undo(r.world, r.prefs).world.family.expenses.length, 1);
});

test("any plugin's data: listed, looked at, added to, changed and removed; locked apps stay out", () => {
  const w = world();
  w.family.recipes = [{ id: "r1", title: "Tacos", ingredients: ["beef"], steps: "", tags: "", servings: 4, minutes: 20 }];
  w.family.journal = [{ id: "j1", date: "2026-11-27", text: "Secret" } as any];
  w.family.lock = { salt: "s", hash: "h", digits: 4, apps: ["journal"] } as any;
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Plugin data you can look at.*recipes \(1\)/);
  assert.doesNotMatch(p.text + JSON.stringify(p.more), /Secret/);
  assert.match(p.more.recipes, /\[x\d+\] .*Tacos/);
  const ref = Object.entries(p.refs).find(([, r]) => r.id === "r1")![0];
  const r = applyAll(cleanActions([
    { type: "data_add", key: "recipes", item: { title: "Pasta", ingredients: ["noodles"], steps: "Boil", tags: "", servings: 2, minutes: 15 } },
    { type: "data_update", ref, changes: { minutes: 25 } },
    { type: "data_add", key: "journal", item: { date: "2026-11-28", text: "x" } },
    { type: "data_add", key: "lock", item: {} },
    { type: "log_sleep", bed: "23:30", wake: "07:00" },
  ]), w, emptyAssistant(), p.refs, now, id);
  assert.deepEqual(r.world.family.recipes.map((x) => [x.title, x.minutes]), [["Tacos", 25], ["Pasta", 15]]);
  assert.equal(r.world.family.journal.length, 1);
  assert.equal(r.world.fit!.sleep!.nights.length, 1);
  assert.match(r.done.at(-1)!.label, /11:30 PM to 7:00 AM \(7.5 h\)/);
});

test("the app: gallery and themes are described, app changes are left for the screen, look is read", () => {
  const w = world();
  const app = { apps: [{ id: "tasks", label: "Tasks" }], gallery: [{ id: "life-chores", name: "Chores", tagline: "x", category: "Everyday", installed: false }], themes: [{ id: "classic", name: "Classic", tagline: "" }], theme: "classic", night: false, plan: "Free (3 plugins)" };
  const p = picture(w, { name: "Jay", now }, emptyAssistant(), app);
  assert.match(p.text, /Apps in their menu: Tasks \[tasks\]/);
  assert.match(p.more.gallery, /Everyday: life-chores=Chores/);
  const acts = cleanActions([{ type: "add_plugin", id: "life-chores" }, { type: "set_night", on: true }, { type: "set_theme", id: "tile" }]);
  assert.equal(acts.length, 3);
  assert.equal(applyAll(acts, w, emptyAssistant(), p.refs, now, id).done.length, 0);
  assert.deepEqual(readAnswer('{"reply":"","look":["money","gallery"]}').look, ["money", "gallery"]);
});

test("calories left comes from the same goal the fitness app uses", () => {
  const w = world();
  w.fit!.profile = { ...w.fit!.profile, kcalGoal: 2000 };
  w.fit!.foods.push({ id: "f1", date: "2026-11-28", meal: "dinner", name: "Chicken sandwich", kcal: 870, p: 40, c: 90, f: 35, servings: 1 });
  assert.match(picture(w, { name: "Jay", now }, emptyAssistant()).text, /870 of 2000 kcal, so 1130 kcal left/);
});

test("the server sends a plugin's detail only when the AI asks to look", async () => {
  const { registerAssistantRoutes } = await import("../server/lifeAssistant");
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, _a: any, h: any) => { routes[p] = h; }, get: () => {} };
  const prompts: string[] = [];
  registerAssistantRoutes(app, (_q: any, _r: any, n: any) => n(), {
    getSetting: async () => "", upsertSetting: async () => {}, configured: () => true, search: async () => "",
    ask: async (m) => { prompts.push(m[0].content); return prompts.length === 1 ? '{"reply":"","look":["money"]}' : '{"reply":"You have $412 left for fun."}'; },
  });
  let out: any = null;
  const res: any = { status() { return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
  await routes["/api/assistant"]({ user: { id: 1 }, body: { about: "Name: Jay", more: { money: "LEFT=412" }, messages: [{ role: "user", content: "money for fun?" }] } }, res);
  assert.doesNotMatch(prompts[0], /LEFT=412/);
  assert.match(prompts[1], /Their money:\nLEFT=412/);
  assert.equal(out.reply, "You have $412 left for fun.");
  assert.deepEqual(out.looked, ["money"]);
});

test("accountability: who did what today, and today's program workout", () => {
  const w = world();
  w.acct = { me: 1, spaces: [{ id: "s", name: "Us", members: [{ userId: 1, name: "Jay" }, { userId: 2, name: "Tia" }] }],
    tasks: [{ id: "a1", spaceId: "s", title: "Read Bible", notes: "", kind: "check", assignee: 2, createdBy: 1, repeat: { every: "daily", days: [] }, due: "21:00", nag: 0, proof: "none", review: false, worksheet: null, quiz: null, archived: false, createdAt: "2026-11-01T00:00:00Z" } as any],
    checkins: [{ id: "c", taskId: "a1", spaceId: "s", day: "2026-11-28", by: 2, at: "2026-11-28T15:00:00Z", status: "done", note: "", proof: [], answers: {} } as any] };
  w.fit!.program = { id: PROGRAMS[0].id, started: "2026-11-01", done: [] };
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Accountability \(Us with Tia\)/);
  assert.match(p.text, /- Tia: Read Bible: done, waiting for approval/);
  assert.match(p.text, /Training program: .*Next up/);
  assert.match(p.text, /Workouts today: none yet/);
});

test("a failed AI call is tried once more, smaller", async () => {
  const { registerAssistantRoutes } = await import("../server/lifeAssistant");
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, _a: any, h: any) => { routes[p] = h; }, get: () => {} };
  const sizes: number[] = [];
  registerAssistantRoutes(app, (_q: any, _r: any, n: any) => n(), {
    getSetting: async () => "", upsertSetting: async () => {}, configured: () => true,
    ask: async (m) => { sizes.push(m[0].content.length); if (sizes.length === 1) throw new Error("failed"); return '{"reply":"ok"}'; },
  });
  let out: any = null;
  const res: any = { status() { return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
  await routes["/api/assistant"]({ user: { id: 3 }, body: { about: "x".repeat(9000), messages: [{ role: "user", content: "hi" }] } }, res);
  assert.equal(out.reply, "ok");
  assert.ok(sizes[1] < sizes[0]);
});

test("on the iPhone: quick things stay on the phone, the rest goes to the cloud", async () => {
  const { wantsCloud, localPicture, localPrompt, localAnswerOk, LOCAL_SYSTEM } = await import("../shared/lifeAssistant");
  for (const q of ["What's due today?", "I had 2 eggs for breakfast", "Remind me to call mom Friday at 5", "How many calories do I have left?", "Add milk to groceries"]) assert.equal(wantsCloud(q), false, q);
  for (const q of ["What's the weather tomorrow?", "How much money do I have left for fun?", "Did my wife do her accountability?", "Switch to night mode", "Plan my week", "Write an email to my boss", "x".repeat(300)]) assert.equal(wantsCloud(q), true, q);
  const w = world();
  w.fit!.foods.push({ id: "f1", date: "2026-11-28", meal: "breakfast", name: "Oatmeal", kcal: 300, p: 10, c: 50, f: 5, servings: 1 });
  const p = picture(w, { name: "Jay", now }, { memory: [{ id: "m", text: "Vegetarian", at: "" }], share: {} });
  const food = localPicture(p.text, "how many calories left");
  assert.match(food, /Name: Jay/); assert.match(food, /Vegetarian/); assert.match(food, /Food today/);
  assert.doesNotMatch(food, /To-dos/);
  assert.match(localPicture(p.text, "hello"), /To-dos/);
  assert.ok(localPicture(p.text + "\n\n" + "To-dos (x):\n" + "- a\n".repeat(3000), "todo").length <= 4200);
  const prompt = localPrompt(p.text, [{ role: "user", content: "log a banana" }]);
  assert.match(prompt, /They say: log a banana/);
  assert.ok(LOCAL_SYSTEM.length + prompt.length < 9000, "fits Apple's on-device model");
  const ans = (reply: string, actions: any[] = []) => ({ reply, actions, search: "", look: [] });
  assert.equal(localAnswerOk(ans("You have 2 to-dos due today."), "what's due today"), true);
  assert.equal(localAnswerOk(ans("Sure!"), "I ate a banana"), false); // should have logged it
  assert.equal(localAnswerOk(ans('{"reply":"x"}'), "hi"), false);
  assert.equal(localAnswerOk({ ...ans("x"), search: "weather" }, "hi"), false);
});

test("the on-device setting is kept with what it remembers", () => {
  assert.equal(cleanFamily({ ...emptyFamily(), assistant: { memory: [], share: {}, local: false } }).assistant?.local, false);
  assert.equal(cleanFamily({ ...emptyFamily(), assistant: { memory: [], share: {} } }).assistant?.local, undefined);
});

test("the weather comes from Open-Meteo for the place in their Weather plugin", async () => {
  const { registerAssistantRoutes } = await import("../server/lifeAssistant");
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (u: any) => {
    urls.push(String(u));
    if (String(u).includes("geocoding")) return new Response(JSON.stringify({ results: [{ name: "Denver", admin1: "Colorado", country_code: "US", latitude: 39.7, longitude: -105 }] }));
    return new Response(JSON.stringify({ current: { temperature_2m: 41, apparent_temperature: 38, weather_code: 0, wind_speed_10m: 5 }, daily: { time: ["2026-11-28"], weather_code: [0], temperature_2m_max: [50], temperature_2m_min: [25], precipitation_probability_max: [0] } }));
  }) as any;
  try {
    const routes: Record<string, any> = {};
    const prompts: string[] = [];
    registerAssistantRoutes({ post: (p: string, _a: any, h: any) => { routes[p] = h; }, get: () => {} } as any, (_q: any, _r: any, n: any) => n(), {
      getSetting: async () => "", upsertSetting: async () => {}, configured: () => true,
      ask: async (m) => { prompts.push(m[0].content); return prompts.length === 1 ? '{"reply":"","search":"weather today"}' : '{"reply":"Clear and 41°F in Denver."}'; },
    });
    let out: any = null;
    const res: any = { status() { return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
    await routes["/api/assistant"]({ user: { id: 9 }, body: { place: "Denver", tz: "America/Denver", about: "Name: Jay", messages: [{ role: "user", content: "what's the weather" }] } }, res);
    assert.ok(urls.some((u) => u.includes("geocoding") && u.includes("Denver")));
    assert.match(prompts[1], /Weather for Denver, Colorado from Open-Meteo/);
    assert.equal(out.reply, "Clear and 41°F in Denver.\n\nSource: Open-Meteo forecast for Denver, Colorado");
  } finally { globalThis.fetch = realFetch; }
});

test("instant commands: night and day mode, themes, plugins and apps by name, with no AI", async () => {
  const { quickCommand, wantsLocal, claimsWithoutDoing } = await import("../shared/lifeAssistant");
  const app = { apps: [{ id: "budget", label: "Budget" }], gallery: [{ id: "life-chores", name: "Chores", tagline: "", category: "Everyday", installed: false }], themes: [{ id: "tile", name: "Tile", tagline: "" }], theme: "classic", night: false, plan: "Free" };
  assert.deepEqual(quickCommand("Switch to night mode", app), [{ type: "set_night", on: true }]);
  assert.deepEqual(quickCommand("Switch to day mode", app), [{ type: "set_night", on: false }]);
  assert.deepEqual(quickCommand("dark mode", app), [{ type: "set_night", on: true }]);
  assert.deepEqual(quickCommand("turn night mode off", app), [{ type: "set_night", on: false }]);
  assert.deepEqual(quickCommand("change my theme to Tile", app), [{ type: "set_theme", id: "tile" }]);
  assert.deepEqual(quickCommand("add the chores plugin", app), [{ type: "add_plugin", id: "life-chores" }]);
  assert.deepEqual(quickCommand("open my budget", app), [{ type: "open_app", id: "budget" }]);
  assert.equal(quickCommand("what's due today", app), null);
  assert.equal(quickCommand("add milk to groceries", app), null);
  assert.equal(wantsLocal("No you didn't"), false);
  assert.equal(wantsLocal("what's due today?"), true);
  assert.equal(wantsLocal("tell me a joke"), false);
  assert.equal(claimsWithoutDoing("I've switched back to day mode for you.", []), true);
  assert.equal(claimsWithoutDoing("You have 3 to-dos.", []), false);
});

test("an answer that says it did something without doing it is asked again; an empty one gets a friendly reply", async () => {
  const { registerAssistantRoutes } = await import("../server/lifeAssistant");
  const run = async (answers: string[]) => {
    const routes: Record<string, any> = {};
    registerAssistantRoutes({ post: (p: string, _a: any, h: any) => { routes[p] = h; }, get: () => {} } as any, (_q: any, _r: any, n: any) => n(), {
      getSetting: async () => "", upsertSetting: async () => {}, configured: () => true, ask: async () => answers.shift() ?? "",
    });
    let out: any = null, status = 200;
    const res: any = { status(s: number) { status = s; return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
    await routes["/api/assistant"]({ user: { id: 11 }, body: { about: "x", messages: [{ role: "user", content: "add milk" }] } }, res);
    return { out, status };
  };
  const a = await run(['{"reply":"I\'ve added milk to your groceries."}', '{"reply":"Added milk.","actions":[{"type":"add_groceries","items":["milk"]}]}']);
  assert.deepEqual(a.out.actions.map((x: any) => x.type), ["add_groceries"]);
  const b = await run(["", ""]);
  assert.equal(b.status, 200);
  assert.match(b.out.reply, /didn't catch that/);
});

test("their whole history: yesterday at a glance, every day to look at; questions about the past go to the cloud", async () => {
  const { wantsCloud, wantsLocal } = await import("../shared/lifeAssistant");
  const w = world();
  w.fit!.foods.push({ id: "y1", date: "2026-11-27", meal: "dinner", name: "Pizza", kcal: 800, p: 30, c: 90, f: 35, servings: 1 }, { id: "o1", date: "2026-10-01", meal: "lunch", name: "Salad", kcal: 400, p: 20, c: 30, f: 15, servings: 1 });
  w.fit!.workouts.push({ id: "wk", date: "2026-11-27T18:00:00Z", name: "Push day", secs: 3600, exercises: [{ exId: "bench", name: "Bench press", sets: [{ reps: 5, weight: 185, done: true }, { reps: 5, weight: 185, done: true }] }] });
  w.tasks.push(task({ id: "dn", title: "Mow lawn", done: true, completedAt: "2026-11-27T20:00:00Z" }));
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Yesterday's food \(2026-11-27\): 800 kcal/);
  assert.match(p.text, /Yesterday's workouts: Push day 60 min/);
  assert.match(p.text, /To-dos checked off yesterday: Mow lawn/);
  assert.match(p.more["history.food"], /2026-10-01: 400 kcal/);
  assert.match(p.more["history.workouts"], /Bench press 2x5 @185/);
  assert.equal(wantsCloud("how many calories yesterday"), true);
  assert.equal(wantsLocal("How many yesterday"), false);
  assert.equal(wantsCloud("what's my best bench ever"), true);
});

test("attachments: photos and PDFs go to the AI as they are; documents as their text; links are found", async () => {
  const { readFiles, linksIn } = await import("../server/lifeAssistant");
  const b64 = (s: string) => Buffer.from(s).toString("base64");
  const r = readFiles([
    { name: "shot.jpg", type: "image/jpeg", data: "data:image/jpeg;base64,/9j/AAA" },
    { name: "menu.pdf", type: "application/pdf", data: "data:application/pdf;base64,JVBERi0x" },
    { name: "budget.csv", type: "text/csv", data: `data:text/csv;base64,${b64("item,cost\nrent,1200")}` },
    { name: "page.html", type: "text/html", data: `data:text/html;base64,${b64("<p>Hello <b>there</b></p>")}` },
    { name: "huge.bin", type: "x", data: "" },
  ]);
  assert.equal(r.parts[0].type, "image_url");
  assert.equal(r.parts[1].type, "file");
  assert.equal(r.parts[1].file.filename, "menu.pdf");
  assert.match(r.text, /rent,1200/);
  assert.match(r.text, /Hello there/);
  assert.equal(r.problems.length, 1);
  assert.deepEqual(linksIn("read https://a.com/x and https://b.org, and https://a.com/x again"), ["https://a.com/x", "https://b.org"]);
});

test("follow-ups and general questions go to the cloud; nothing changes unless asked; 'I didn't ask' undoes", async () => {
  const { wantsLocal, localAnswerOk, mayChange, wantsUndo } = await import("../shared/lifeAssistant");
  // The iPhone repeated its last answer and logged food and a note nobody asked for.
  assert.equal(wantsLocal("What's the difference between that and just calories"), false);
  assert.equal(wantsLocal("What's kcal"), false);
  assert.equal(wantsLocal("How many calories do I have left?"), true);
  assert.equal(wantsLocal("I didn't ask you to do any of those things"), false);
  const said = "Kcal stands for kilocalories, which is a unit of energy.";
  const bad = { reply: said, search: "", look: [], actions: [{ type: "add_note", title: "Kcal definition", body: "x" }, { type: "log_food", meal: "breakfast", items: [{ name: "Chick-fil A sandwich", kcal: 0 }] }] } as any;
  assert.equal(localAnswerOk(bad, "What does kcal mean", [said]), false);
  assert.equal(localAnswerOk({ ...bad, actions: [] }, "What does kcal mean", [said]), false); // the same answer again
  assert.equal(localAnswerOk({ ...bad, actions: [] }, "What does kcal mean", []), true);
  assert.equal(localAnswerOk({ reply: "Logged.", search: "", look: [], actions: [{ type: "log_food", meal: "breakfast", items: [{ name: "Eggs", kcal: 0 }] }] } as any, "I ate 2 eggs"), false);
  assert.equal(localAnswerOk({ reply: "Logged.", search: "", look: [], actions: [{ type: "log_food", meal: "breakfast", items: [{ name: "Eggs", kcal: 140 }] }] } as any, "I ate 2 eggs"), false); // changes always go to the cloud AI now
  // Questions get answers, not changes; requests and "I did X" may change things.
  assert.equal(mayChange("What's the difference between that and just calories"), false);
  assert.equal(mayChange("Which plugins would help me most?"), false);
  assert.equal(mayChange("Can you add milk to groceries?"), true);
  assert.equal(mayChange("I had 2 eggs and toast for breakfast"), true);
  assert.equal(mayChange("Yes do it"), true);
  for (const q of ["I didn't ask you to do any of those things", "undo that", "Take it back", "why did you log that"]) assert.equal(wantsUndo(q), true, q);
  assert.equal(wantsUndo("How many calories did I have yesterday?"), false);
});

test("answers read aloud skip formatting and links", async () => {
  const { speakable } = await import("../client/src/lib/voice");
  assert.equal(speakable("**You have 1,330 kcal left.**\n\n- Lunch: 500\n- Dinner: 700\nSee https://x.com"), "You have 1,330 kcal left. Lunch: 500 Dinner: 700 See");
});

test("only what they asked for: the Dr Pepper message logs food and touches no to-dos", async () => {
  const { onlyAsked, asked, refText, localAnswerOk, wantsLocal } = await import("../shared/lifeAssistant");
  const pic = { text: "To-dos:\n[t3] Pay overdue invoice · due 2026-11-29\n[t4] Call mom", more: {} as Record<string, string> };
  const title = (r: string) => refText(pic, r);
  assert.equal(title("t3"), "Pay overdue invoice");
  // What came back in the screenshot.
  const junk: any[] = [
    { type: "add_task", title: "Add Dr Pepper 20 ounce to food diary", time: "16:55" },
    { type: "complete_task", ref: "t3" },
    { type: "update_task", ref: "t3", time: "16:55" },
    { type: "log_food", meal: "breakfast", items: [{ name: "Dr Pepper 20 ounce", kcal: 140 }] },
  ];
  for (const q of ["I drank a 20 ounce Dr Pepper", "Dr Pepper 20 ounce", "log a 20oz dr pepper", "had a dr pepper"]) {
    const r = onlyAsked(junk, q, title);
    assert.deepEqual(r.keep.map((a) => a.type), ["log_food"], q);
  }
  // The iPhone's own model never changes anything, and never takes a change request.
  assert.equal(localAnswerOk({ reply: "Added it.", actions: junk, search: "", look: [] } as any, "I drank a Dr Pepper"), false);
  assert.equal(wantsLocal("I drank a Dr Pepper"), false);
  assert.equal(wantsLocal("How many calories do I have left?"), true);
  // Things they do ask for still happen.
  assert.equal(asked({ type: "complete_task", ref: "t3" } as any, "I paid the overdue invoice, check it off", title), true);
  assert.equal(asked({ type: "complete_task", ref: "t3" } as any, "done with the invoice", title), true);
  assert.equal(asked({ type: "complete_task", ref: "t4" } as any, "done with the invoice", title), false); // not the one they named
  assert.equal(asked({ type: "add_task", title: "Call the dentist" } as any, "remind me to call the dentist tomorrow", title), true);
  assert.equal(asked({ type: "add_task", title: "Log water" } as any, "I drank 2 glasses of water", title), false);
  assert.equal(asked({ type: "log_water", ml: 500 } as any, "I drank 2 glasses of water", title), true);
  assert.equal(asked({ type: "log_workout", name: "Run", minutes: 30 } as any, "ran 3 miles this morning", title), true);
  assert.equal(asked({ type: "update_task", ref: "t4", due: "2026-11-30" } as any, "move call mom to tomorrow", title), true);
  assert.equal(asked({ type: "add_groceries", items: ["milk"] } as any, "we're out of milk", title), true);
  // "Yes, do it" after it offered something.
  assert.equal(asked({ type: "add_task", title: "Call mom" } as any, "yes do it", title, "Want me to add a to-do to call mom?"), true);
  // A question changes nothing.
  assert.deepEqual(onlyAsked(junk, "how many calories are in a dr pepper?", title).keep, []);
});

test("the guard reads to-do names from the real picture", async () => {
  const { refText, onlyAsked } = await import("../shared/lifeAssistant");
  const p = picture(world(), { name: "Jay", now }, emptyAssistant());
  const rent = Object.keys(p.refs).find((k) => p.refs[k].kind === "task" && p.refs[k].id === "late")!;
  assert.equal(refText(p, rent), "Pay rent");
  const title = (r: string) => refText(p, r);
  assert.equal(onlyAsked([{ type: "complete_task", ref: rent } as any], "I paid the rent", title).keep.length, 1);
  assert.equal(onlyAsked([{ type: "complete_task", ref: rent } as any], "I drank a Dr Pepper", title).keep.length, 0);
});

test("asked what workout is planned today, it knows today's built-for-you workout, on the phone too (Nov 29, 2026)", async () => {
  const { localPicture, wantsLocal } = await import("../shared/lifeAssistant");
  const w: World = { ...world(), fitToday: { title: "Legs day", why: "Your legs are the most recovered", mins: 45, items: [{ name: "Back Squat", sets: 4, reps: "8-12" }, { name: "Romanian Deadlift", sets: 3, reps: "8-12" }] } };
  for (let i = 0; i < 40; i++) w.tasks.push(task({ id: `t${i}`, title: `A to-do with a fairly long name number ${i}`, due: "2026-11-28" }));
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  assert.match(p.text, /Today's workout, built for them on the Workouts screen[^\n]*Legs day, about 45 min: Back Squat 4×8-12, Romanian Deadlift 3×8-12/);
  const q = "What workout is planned for today";
  assert.ok(wantsLocal(q));
  assert.match(localPicture(p.text, q), /Today's workout, built for them[^\n]*Legs day/, "the to-do list doesn't crowd it out");
});

test("asked to make a tracker and open it: it's a Sheet, it opens, and the hub's own settings are never written (Nov 30, 2026)", async () => {
  const { cleanActions } = await import("../shared/lifeAssistant");
  const { findFile, MAKE_FILE_HELP } = await import("../shared/officeActions");
  const { workListKeys, applyWorkData } = await import("../shared/workAssistant");
  const { emptyWorkspace } = await import("../shared/teacherHub");
  assert.deepEqual(cleanActions([{ type: "open_file", name: " Missing  Assignments Tracker ", kind: "sheet" }]), [{ type: "open_file", name: "Missing Assignments Tracker", kind: "sheet" }]);
  assert.match(MAKE_FILE_HELP, /A tracker, log or list they'll fill in \("a missing assignments tracker"\) is a Sheet/);
  const files = [{ id: "a", kind: "sheet", name: "Budget", updatedAt: "2026-11-01" }, { id: "b", kind: "sheet", name: "Missing Assignments Tracker", updatedAt: "2026-11-30" }, { id: "c", kind: "doc", name: "Missing assignments letter", updatedAt: "2026-11-29" }];
  assert.equal(findFile(files, "missing assignments tracker")?.id, "b");
  assert.equal(findFile(files, "Missing Assignments", "doc")?.id, "c");
  assert.equal(findFile(files, "Field trip"), null);
  // "yes" to its offer to open something is allowed through.
  const { onlyAsked } = await import("../shared/lifeAssistant");
  assert.equal(onlyAsked([{ type: "open_file", name: "Missing Assignments Tracker" } as any], "yes", () => "", "Do you want me to open the Missing Assignments Tracker now?").keep.length, 1);
  const ws: any = { ...emptyWorkspace(), sheetsInstalled: ["work-office-sheet"], menuOrder: ["a"] };
  const keys = workListKeys(ws, false);
  assert.ok(!keys.includes("sheetsInstalled") && !keys.includes("menuOrder"));
  assert.equal(applyWorkData(ws, { type: "data_add", key: "work.sheetsInstalled", item: { title: "Missing Assignments Tracker" } }, {}, undefined, () => "x"), null);
  const ui = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
  assert.match(ui, /sessionStorage\.setItem\(`arise-office-open:\$\{hit\.kind\}`, hit\.id\)/);
  assert.match(ui, /window\.location\.hash = `#\/office\?kind=\$\{hit!\.kind\}`/);
});

test("AI Files: every hub has the plugin, the Office page has the pane, and AI-made files are marked", () => {
  const store = readFileSync("shared/pluginStore.ts", "utf8");
  assert.match(store, /id: `\$\{hub\}-office-ai`[^\n]*name: "AI Files"[^\n]*href: "#\/pro\?app=essentials-ai"/);
  // Essentials opens inside the hub (Dec 6, 2026); its AI Files pane is there.
  const office = readFileSync("client/src/components/office/Essentials.tsx", "utf8");
  assert.match(office, /k === "ai"/);
  assert.match(office, /<AiFiles /);
  const pane = readFileSync("client/src/components/office/AiFiles.tsx", "utf8");
  assert.match(pane, /d\.ai && !d\.trashedAt/);
  assert.match(readFileSync("server/userDocs.ts", "utf8"), /madeBy === "ai"/);
  assert.match(readFileSync("client/src/components/LifeAssistant.tsx", "utf8"), /create\(a\.kind, a\.name, fileContent\(a\), "ai"\)/);
});

test("\"where is it\" opens the file instead of a canned \"I didn't change anything\"", () => {
  const src = readFileSync("client/src/components/LifeAssistant.tsx", "utf8");
  assert.match(src, /const asksForFile = /);
  assert.match(src, /asksForFile \? \{ type: "open_file"/);
  assert.match(src, /if \(!hit && !name\)/);
});

// Opening Ari on a phone: the chat slides up, and the keyboard waits for a tap on the box (Dec 5, 2026).
test("Ari's chat slides up on a phone and doesn't pop the keyboard on open", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("client/src/components/LifeAssistant.tsx", "utf8");
  assert.match(src, /matchMedia\("\(pointer: coarse\)"\)/);
  assert.match(src, /else if \(!phone \|\| d\?\.text\?\.trim\(\)\) box\.current\?\.focus\(\)/);
  assert.match(src, /className="ari-sheet flex/);
  assert.match(readFileSync("client/src/keyboard-inset.css", "utf8"), /\.ari-sheet \{ animation: ari-sheet-up/);
});

// Ari suggested plugins that don't exist and tried to add "fitInstalled" (the owner, Dec 12, 2026).
test("plugin talk gets the real Plugin Store list, and made-up plugin ids are caught", async () => {
  const { galleryEntries, aboutPlugins, unknownPlugins } = await import("../shared/lifeAssistant");
  const text = "Plugin Store (id=name, * means added; add or remove by id):\nMoney: life-budget=Budget*; life-bills=Bills\nFood: life-meals=Meals";
  const g = galleryEntries(text);
  assert.deepEqual(g.map((x) => x.id), ["life-budget", "life-bills", "life-meals"]);
  assert.equal(g[0].name, "Budget");
  assert.equal(aboutPlugins("what plugins should I add?"), true);
  assert.equal(aboutPlugins("recommend an app for my health"), true);
  assert.equal(aboutPlugins("recommend a dinner recipe"), false);
  assert.equal(aboutPlugins("suggest a book to read"), false);
  assert.equal(aboutPlugins("which apps can track sleep?"), true);
  assert.equal(aboutPlugins("Sure", "Would you like me to add any of these plugins for you?"), true);
  assert.equal(aboutPlugins("Sure", "Want me to remind you at 5?"), false);
  assert.equal(aboutPlugins("move my dentist to Friday"), false);
  assert.deepEqual(unknownPlugins([{ type: "add_plugin", id: "fitInstalled" }, { type: "add_plugin", id: "kit-fit:life-fit-food" }, { type: "add_plugin", id: "life-meals" }, { type: "add_plugin", id: "Meals" }], g), ["fitInstalled", "kit-fit:life-fit-food"]);
  const server = readFileSync("server/lifeAssistant.ts", "utf8");
  assert.match(server, /aboutPlugins\(lastText, lastReply\)/);
  assert.match(server, /unknownPlugins\(answer\.actions, gallery\)/);
});

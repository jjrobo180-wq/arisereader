// Arise Offline AI (the owner, Dec 22, 2026): Ari with no internet and no AI model. It controls the app with the same
// changes the cloud AI makes, and answers common-knowledge questions on the device (shared/offlineAi).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { offlineAnswer, clauses, parseWhen, computeAnswer, placeAnswer, factAnswer, findFood, cleanTaughtFacts, factWords, COUNTRY_LIST, STATE_LIST, ELEMENT_LIST } from "../shared/offlineAi/index";
import { registerOfflineAiRoutes, OFFLINE_FACTS_KEY } from "../server/offlineAi";
import { PLUGINS } from "../shared/pluginStore";
import { cleanActions } from "../shared/lifeAssistant";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const now = new Date(2026, 11, 22, 9, 30); // Tuesday, Dec 22, 2026, 9:30 AM
const pic = { refs: {}, more: {}, text: `Name: Sam
To-dos (3 open):
- [t1] Buy milk · due 2026-12-22
- [t2] Call the plumber · due 2026-12-20 (OVERDUE)
- [t3] Finish quarterly report · due 2026-12-23 14:00 · high
- [d1] DONE today: Walk the dog
Grocery list:
- [g1] Eggs
- [g2] Bread (2)

Calendar, yesterday to 2 weeks out (2 events):
- [e1] Wed 2026-12-23 15:00 Dentist @ Smile Dental
- [e2] Fri 2026-12-25 (all day) Christmas dinner at Grandma's

Habits:
- [h1] Read 20 minutes · not done today · 3 day streak

Remembered (things they told you, with when):
- [m1] I'm allergic to peanuts (told you 2026-12-01)

Food today: 450 of 2000 kcal, so 1550 kcal left · protein 20/120g, carbs 50/250g, fat 15/65g
Water today: 500 ml of 2500 ml
Fitness: goal lose, units lb` } as any;
const app = { gallery: [{ id: "life-budget", name: "Budget" }, { id: "life-potty", name: "Potty Training" }], themes: [{ id: "ocean", name: "Ocean" }], apps: [{ id: "calendar", label: "Calendar" }, { id: "fit", label: "Health & Fitness" }] } as any;
const ask = (q: string) => offlineAnswer(q, { pic, app, now });

test("when, in plain words", () => {
  assert.deepEqual(parseWhen("call mom tomorrow at 3", now), { date: "2026-12-23", time: "15:00", endTime: undefined, rest: "call mom", found: true });
  assert.equal(parseWhen("dentist next friday at 2:30pm", now).date, "2026-12-25");
  assert.equal(parseWhen("pay rent on the 1st", now).date, "2027-01-01");
  assert.deepEqual([parseWhen("meeting 1/5 from 10 to 11am", now).time, parseWhen("meeting 1/5 from 10 to 11am", now).endTime], ["10:00", "11:00"]);
  assert.equal(parseWhen("check oven in 20 minutes", now).time, "09:50");
  assert.equal(parseWhen("doctor tuesday", now).date, "2026-12-29", "a weekday that is today means next week");
  assert.equal(parseWhen("gym tonight", now).time, "20:00");
});

test("every kind of change, from plain words, the same changes the cloud AI makes", () => {
  const cases: [string, unknown[]][] = [
    ["remind me to call mom tomorrow at 3", [{ type: "add_task", title: "Call mom", due: "2026-12-23", time: "15:00" }]],
    ["remind me every monday to take out the trash", [{ type: "add_task", title: "Take out the trash", repeat: "weekly" }]],
    ["urgent: call the bank tomorrow", [{ type: "add_task", title: "Call the bank", due: "2026-12-23", priority: "high" }]],
    ["mark buy milk done", [{ type: "complete_task", ref: "t1" }]],
    ["I finished the quarterly report", [{ type: "complete_task", ref: "t3" }]],
    ["delete the buy milk task", [{ type: "remove_task", ref: "t1" }]],
    ["push call the plumber to friday", [{ type: "update_task", ref: "t2", due: "2026-12-25" }]],
    ["add eggs, milk and bread to my grocery list", [{ type: "add_groceries", items: ["Eggs", "Milk", "Bread"] }]],
    ["we need paper towels and soap", [{ type: "add_groceries", items: ["Paper towels", "Soap"] }]],
    ["check off eggs and bread", [{ type: "check_grocery", ref: "g1" }, { type: "check_grocery", ref: "g2" }]],
    ["dentist appointment friday at 2:30", [{ type: "add_event", title: "Dentist appointment", date: "2026-12-25", time: "14:30" }]],
    ["dinner with mom friday at 7", [{ type: "add_event", title: "Dinner with mom", date: "2026-12-25", time: "19:00" }]],
    ["cancel christmas dinner", [{ type: "remove_event", ref: "e2" }]],
    ["move the dentist to Monday at 4", [{ type: "remove_event", ref: "e1" }, { type: "add_event", title: "Dentist", date: "2026-12-28", time: "16:00" }]],
    ["drank 16 oz of water", [{ type: "log_water", ml: 473 }]],
    ["ran 3 miles", [{ type: "log_workout", name: "Run", minutes: 30 }]],
    ["did yoga for 45 minutes", [{ type: "log_workout", name: "Yoga", minutes: 45 }]],
    ["I weigh 182.5", [{ type: "log_weight", value: 182.5 }]],
    ["weighed 80 kg", [{ type: "log_weight", value: 176.4 }]],
    ["slept from 11 to 6:30", [{ type: "log_sleep", bed: "23:00", wake: "06:30" }]],
    ["note: wifi password is sunflower22", [{ type: "add_note", title: "Wifi password is sunflower22", body: "Wifi password is sunflower22" }]],
    ["my goal is to run a 5k by june 1", [{ type: "add_goal", title: "Run a 5k", due: "2027-06-01" }]],
    ["start a habit of drinking water", [{ type: "add_habit", name: "Drinking water" }]],
    ["did my reading habit", [{ type: "habit_done", ref: "h1" }]],
    ["remember that my son Leo is 7", [{ type: "remember", text: "My son Leo is 7" }]],
    ["forget that I'm allergic to peanuts", [{ type: "forget", ref: "m1" }]],
    ["night mode", [{ type: "set_night", on: true }]],
    ["switch to the ocean theme", [{ type: "set_theme", id: "ocean" }]],
    ["open health and fitness", [{ type: "open_app", id: "fit" }]],
    ["add the potty training plugin", [{ type: "add_plugin", id: "life-potty" }]],
    ["add milk to groceries and remind me to pay rent on the 1st", [{ type: "add_groceries", items: ["Milk"] }, { type: "add_task", title: "Pay rent", due: "2027-01-01" }]],
  ];
  for (const [q, want] of cases) {
    const r = ask(q);
    assert.deepEqual(r.actions, want, q);
    assert.equal(r.confident, true, q);
    // What the app's own cleaner keeps (the same check the cloud AI's changes go through).
    assert.deepEqual(cleanActions(r.actions).length, r.actions.length, `${q}: well-formed`);
  }
});

test("food is logged with real calories, and unknown foods are asked about", () => {
  const r = ask("I had 2 eggs and toast for breakfast");
  assert.equal(r.actions.length, 1);
  const a = r.actions[0] as any;
  assert.equal(a.type, "log_food"); assert.equal(a.meal, "breakfast");
  assert.deepEqual(a.items.map((i: any) => [i.name, i.kcal, i.servings ?? 1]), [["Egg, large", 72, 2], ["Toast, white", 79, 1]]);
  assert.deepEqual(ask("log tamales 400 calories for lunch").actions, [{ type: "log_food", meal: "lunch", items: [{ name: "Tamales", kcal: 400 }] }]);
  const unknown = ask("I ate a zorblax");
  assert.equal(unknown.actions.length, 0); assert.match(unknown.reply, /don't know the calories/);
  assert.equal(findFood("oj")?.name, "Orange juice");
  assert.equal(findFood("2 scrambled eggs")?.name, "Scrambled eggs");
});

test("questions about their own things, from what Ari sees", () => {
  assert.match(ask("what's on my calendar tomorrow?").reply, /Dentist/);
  assert.match(ask("what's overdue").reply, /Call the plumber/);
  assert.match(ask("what's on my grocery list").reply, /Eggs[\s\S]*Bread/);
  assert.match(ask("how many calories do I have left").reply, /1550 kcal left/);
  assert.match(ask("what do you remember about me").reply, /allergic to peanuts/);
  assert.doesNotMatch(ask("what's on my calendar tomorrow?").reply, /\[e\d\]/, "no refs in what they read");
});

test("common knowledge: places, science, cooking, the calculator, units, dates and holidays", () => {
  assert.equal(COUNTRY_LIST.length >= 195, true);
  assert.equal(STATE_LIST.length, 50);
  assert.equal(ELEMENT_LIST.length, 118);
  assert.equal(ELEMENT_LIST[78].symbol, "Au");
  assert.equal(placeAnswer("capital of peru"), "The capital of Peru is Lima.");
  assert.equal(placeAnswer("capital of texas"), "The capital of Texas is Austin.");
  assert.match(placeAnswer("capital of georgia")!, /Atlanta[\s\S]*Tbilisi/);
  assert.equal(placeAnswer("capital of the uk"), "The capital of the United Kingdom is London.");
  assert.equal(placeAnswer("symbol for gold"), "The symbol for gold is Au; its atomic number is 79.");
  assert.match(placeAnswer("how far is mars from the sun")!, /228 million km/);
  assert.match(factAnswer("what temp should chicken be cooked to")!, /165°F/);
  assert.match(factAnswer("how many bones are in the human body")!, /206/);
  assert.match(factAnswer("who painted the mona lisa")!, /Leonardo da Vinci/);
  assert.equal(computeAnswer("what's 12 times 7 plus 3", now), "87");
  assert.equal(computeAnswer("20% tip on 45", now), "A 20% tip on $45 is $9, so $54 in all.");
  assert.equal(computeAnswer("350 F to C", now), "350°F is 176.7°C.");
  assert.equal(computeAnswer("how many cups in a gallon", now), "There are 16 cups in a gallon.");
  assert.equal(computeAnswer("70 kg in pounds", now), "70 kilograms is 154.3236 pounds.");
  assert.equal(computeAnswer("how many days until christmas", now), "3 days until Christmas (Friday, December 25, 2026).");
  assert.match(computeAnswer("when is thanksgiving 2027", now)!, /November 25, 2027/);
  assert.match(computeAnswer("when is easter", now)!, /March 28, 2027/);
  assert.equal(computeAnswer("what day of the week was july 4 1776", now), "July 4, 1776 was a Thursday.");
  assert.equal(computeAnswer("is 2028 a leap year", now), "2028 is a leap year.");
  // Through Ari: a question gets an answer and changes nothing.
  const r = ask("what's the capital of France?");
  assert.deepEqual([r.reply, r.actions, r.kind], ["The capital of France is Paris.", [], "answer"]);
  assert.match(ask("what does the budget plugin do?").reply, /Budget/i, "the app's own guide");
});

test("it says plainly what it can't do, and lets the cloud AI answer when there's internet", () => {
  // Offline Ari writes a poem itself now (shared/offlineAi/create.ts), but not "confidently": with internet, the cloud
  // AI still writes it.
  const r = ask("write me a poem about cats");
  assert.equal(r.confident, false); assert.deepEqual(r.actions, []);
  assert.match(r.reply, /^\*\*A poem about a cat\*\*/);
  const u = ask("what is the zorbleflax quotient of a snarkel");
  assert.equal(u.confident, false); assert.match(u.reply, /don't know|not sure|don't have|can't/);
  assert.match(ask("help").reply, /remind me to call mom/);
  assert.deepEqual(clauses("add milk and eggs to groceries and remind me to call mom"), ["add milk and eggs to groceries", "remind me to call mom"]);
});

test("the admin teaches facts as data; every device gets them", async () => {
  assert.equal(factWords("pool hours, when does the pool open"), "pool hours|pool open");
  assert.deepEqual(cleanTaughtFacts([{ k: "x", a: "too short" }, { k: "pool hours", a: "9 to 6", id: "bad id!" }, "junk"]).map((f) => [f.k, f.a]), [["pool hours", "9 to 6"]]);
  assert.match(factAnswer("what are the pool hours", [{ k: "pool hours|pool open", a: "The pool is open 9 to 6." }])!, /9 to 6/);
  assert.equal(offlineAnswer("when does the pool open?", { pic, app, now, facts: [{ k: "pool hours|pool open", a: "The pool is open 9 to 6." }] }).reply, "The pool is open 9 to 6.");

  const store = new Map<string, string>();
  const routes: Record<string, any[]> = {};
  const server: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h), post: (p: string, ...h: any[]) => (routes[`POST ${p}`] = h), delete: (p: string, ...h: any[]) => (routes[`DELETE ${p}`] = h), put: (p: string, ...h: any[]) => (routes[`PUT ${p}`] = h) };
  let t = 1_800_000_000_000;
  registerOfflineAiRoutes(server, (_req: any, _res: any, next: any) => next(), { getSetting: async (k) => store.get(k), saveSetting: async (k, v) => { store.set(k, v); }, now: () => (t += 20_000) });
  const call = async (key: string, user: any, body?: any, params: any = {}) => {
    const out: any = { status: 200 };
    const res: any = { status(c: number) { out.status = c; return res; }, set() { return res; }, json(b: any) { out.body = b; return res; } };
    for (const h of routes[key]) { let go = false; await h({ user, body, params }, res, () => { go = true; }); if (!go) break; }
    return out;
  };
  assert.equal((await call("POST /api/admin/offline-ai/facts", { id: 2 }, { ask: "pool hours", answer: "9 to 6" })).status, 403, "only the admin");
  assert.equal((await call("POST /api/admin/offline-ai/facts", { isAdmin: true }, { ask: "a", answer: "x" })).status, 400);
  const ok = await call("POST /api/admin/offline-ai/facts", { isAdmin: true }, { ask: "pool hours, when does the pool open", answer: "The pool is open 9 to 6." });
  assert.equal(ok.body.facts.length, 1);
  assert.ok(store.get(OFFLINE_FACTS_KEY));
  const got = (await call("GET /api/offline-ai/facts", null)).body;
  assert.deepEqual(got.facts.map((f: any) => f.k), ["pool hours|pool open"]);
  const del = await call("DELETE /api/admin/offline-ai/facts/:id", { isAdmin: true }, undefined, { id: got.facts[0].id });
  assert.deepEqual(del.body.facts, []);
});

test("the plugin is in every hub, Ari uses it with no internet or when chosen, and it isn't loaded at startup", () => {
  for (const hub of ["life", "work"]) {
    const p = PLUGINS.find((x) => x.id === `${hub}-offline-ai`);
    assert.ok(p, hub);
    assert.equal((p!.target as any).href, "#/pro?app=offline-ai");
    assert.equal(p!.category, "Premium", "the owner: under the Premium category");
  }
  assert.match(read("client/src/pages/ProApps.tsx"), /if \(id === "offline-ai"\) return <Suspense[^\n]*<OfflineAiApp \/>/);
  assert.match(read("client/src/pages/ProApps.tsx"), /const OfflineAiApp = lazy\(\(\) => import\("@\/components\/offline-ai\/OfflineAiApp"\)\)/);
  const ari = read("client/src/components/LifeAssistant.tsx");
  assert.match(ari, /const offOn = forced \|\| noNet \|\| offlineFirst\(\);/);
  assert.match(ari, /let off = fileOff \?\? docOff \?\? \(!sent\.length && offOn \? await askOffline\(/);
  assert.match(ari, /if \(useOff && off\) \{ body = \{ reply: off\.reply, actions: off\.actions, visual: off\.visual \}; onPhone = deviceWhere\(\); \}/);
  assert.match(ari, /if \(ctl\.signal\.aborted \|\| sent\.length \|\| !isNetworkError\(err\)\) throw err;/, "the internet dropping falls back to the device");
  assert.match(ari, /if \(d\?\.offline\) \{ showNow\(d\); return; \}/, "nothing goes to the cloud, so no sharing question");
  const lib = read("client/src/lib/offlineAi.ts");
  assert.match(lib, /import\("@shared\/offlineAi"\)/, "loaded on demand");
  assert.doesNotMatch(ari, /from "@shared\/offlineAi/, "never imported at startup");
  assert.match(read("server/routes.ts"), /registerOfflineAiRoutes\(app, authMiddleware,/);
});

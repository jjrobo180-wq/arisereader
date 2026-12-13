// Arise Intelligence acting in premium plugins: "Track potty training, child just ate" logs the meal and starts the
// potty reminder, and it never says "I'll start the timer" without doing it. Run: npx tsx --test tests/ai-app-actions.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AFTER_MEAL_MIN, cleanAppAct, isAiApp, pottyKind, runAppAct } from "../shared/appActions";
import { ASSISTANT_SYSTEM, applyAll, claimsWithoutDoing, onlyAsked, readAnswer } from "../shared/lifeAssistant";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-11-29T19:25:00").getTime();
const potty = { v: 2, kids: [{ id: "k1", name: "Mia" }, { id: "k2", name: "Leo" }], cur: "k1", logs: [], timer: null };

test("she just ate: the meal is logged and the potty reminder starts (20 minutes)", () => {
  const r = runAppAct("pro-potty", potty, { type: "app", app: "pro-potty", do: "log", args: { kind: "food" } }, NOW);
  assert.ok(r.ok);
  const d: any = r.data;
  assert.equal(d.logs[0].kind, "food"); assert.equal(d.logs[0].kid, "k1"); assert.equal(d.logs[0].size, "meal");
  assert.deepEqual(d.timer, { kid: "k1", endAt: NOW + AFTER_MEAL_MIN * 60_000, minutes: AFTER_MEAL_MIN });
  assert.match(r.label, /Logged a meal for Mia; reminder in 20 minutes/);
  assert.equal(r.potty?.kidName, "Mia", "the reminder goes to the phone too");
});

test("start, stop, another child, a time today, and a running reminder isn't reset by a snack", () => {
  const s = runAppAct("pro-potty", potty, { type: "app", app: "pro-potty", do: "start_timer", args: { minutes: 15, child: "leo" } }, NOW);
  assert.ok(s.ok); assert.deepEqual((s.data as any).timer, { kid: "k2", endAt: NOW + 15 * 60_000, minutes: 15 });
  const dflt = runAppAct("pro-potty", potty, { type: "app", app: "pro-potty", do: "start_timer", args: {} }, NOW);
  assert.ok(dflt.ok && (dflt.data as any).timer.minutes > 0, "no minutes: the child's usual gap");
  const stop = runAppAct("pro-potty", s.data, { type: "app", app: "pro-potty", do: "stop_timer", args: {} }, NOW);
  assert.ok(stop.ok); assert.equal((stop.data as any).timer, null);
  const at = runAppAct("pro-potty", potty, { type: "app", app: "pro-potty", do: "log", args: { kind: "pee", at: "18:40" } }, NOW);
  assert.ok(at.ok); assert.equal(new Date((at.data as any).logs[0].at).getHours(), 18);
  const running = { ...potty, timer: { kid: "k1", endAt: NOW + 5 * 60_000, minutes: 20 } };
  const snack = runAppAct("pro-potty", running, { type: "app", app: "pro-potty", do: "log", args: { kind: "snack" } }, NOW);
  assert.ok(snack.ok); assert.deepEqual((snack.data as any).timer, running.timer);
});

test("no child set up, or an app that can't be changed: it says why instead of pretending", () => {
  const r = runAppAct("pro-potty", { v: 2, kids: [] }, { type: "app", app: "pro-potty", do: "start_timer", args: {} }, NOW);
  assert.equal(r.ok, false); assert.match((r as any).why, /no child/);
  assert.equal(isAiApp("pro-potty"), true); assert.equal(isAiApp("notes-lists"), true); assert.equal(isAiApp("billing"), false);
  assert.equal(cleanAppAct({ app: "../x", do: "log" }), null);
  assert.equal(pottyKind("accident"), "acc-pee"); assert.equal(pottyKind("pooped"), "poop"); assert.equal(pottyKind("dinner"), "food");
});

test("every other premium plugin: add, change, remove and settings, by the fields it already has", () => {
  const d = { items: [{ id: "a", name: "Run", at: 1 }], goal: 5 };
  const add = runAppAct("pro-habit-tracker", d, { type: "app", app: "pro-habit-tracker", do: "add", args: { list: "items", item: { name: "Read" } } }, NOW);
  assert.ok(add.ok); assert.equal((add.data as any).items.length, 2); assert.ok((add.data as any).items.find((x: any) => x.name === "Read").id, "gets an id like the others");
  const up = runAppAct("pro-habit-tracker", d, { type: "app", app: "pro-habit-tracker", do: "update", args: { list: "items", id: "a", changes: { name: "Jog", id: "zzz" } } }, NOW);
  assert.ok(up.ok); assert.deepEqual((up.data as any).items[0], { id: "a", name: "Jog", at: 1 });
  const rm = runAppAct("pro-habit-tracker", d, { type: "app", app: "pro-habit-tracker", do: "remove", args: { list: "items", id: "a" } }, NOW);
  assert.ok(rm.ok); assert.equal((rm.data as any).items.length, 0);
  const set = runAppAct("pro-habit-tracker", d, { type: "app", app: "pro-habit-tracker", do: "set", args: { changes: { goal: 7 } } }, NOW);
  assert.ok(set.ok); assert.equal((set.data as any).goal, 7);
  assert.equal(runAppAct("pro-habit-tracker", d, { type: "app", app: "pro-habit-tracker", do: "set", args: { changes: { hacked: 1 } } }, NOW).ok, false, "no new top-level fields");
  assert.equal(runAppAct("pro-habit-tracker", d, { type: "app", app: "pro-habit-tracker", do: "add", args: { list: "nope", item: {} } }, NOW).ok, false);
});

test("the AI's answer keeps the app action, and the conversation from the screenshot now acts", () => {
  const a = readAnswer(JSON.stringify({ reply: "Logged her meal and started a 20-minute potty reminder.", actions: [{ type: "app", app: "pro-potty", do: "log", args: { kind: "food" } }] }));
  assert.equal(a.actions.length, 1); assert.equal(a.actions[0].type, "app");
  for (const q of ["Track potty training, child just ate", "I'm tracking that she just ate so you're supposed to set the timer", "Add to the potty training plugin", "start the potty timer"]) {
    assert.equal(onlyAsked(a.actions, q, () => "").keep.length, 1, q);
  }
  const r = applyAll(a.actions, { tasks: [], lists: [], family: {} as any, fit: null }, {} as any, {}, new Date(NOW), () => "x");
  assert.equal(r.done.length, 0, "the screen runs app actions, not applyAll");
  assert.match(ASSISTANT_SYSTEM, /"app":"pro-potty","do":"start_timer"/);
  assert.match(ASSISTANT_SYSTEM, /NEVER say you did, are doing or will do something/);
  assert.ok(readAnswer(JSON.stringify({ reply: "x", look: ["app:pro-potty"] })).look.includes("app:pro-potty"));
});

test("promises with nothing behind them are caught ('Got it! I'll start the potty training timer now')", () => {
  for (const r of ["Got it! I'll start the potty training timer now to track the time since she just ate.", "I'm starting the timer.", "Starting the timer now!", "I will log that for you.", "Let me set a reminder."]) assert.equal(claimsWithoutDoing(r, []), true, r);
  for (const r of ["Potty training works best with short sits after meals.", "What would you like me to add?"]) assert.equal(claimsWithoutDoing(r, []), false, r);
});

test("wired up: the server reads app data and lists apps; the chat saves, reloads the open app and rings the phone", () => {
  const srv = read("server/lifeAssistant.ts");
  assert.match(srv, /Their premium plugins:/); assert.match(srv, /k\.startsWith\("app:"\)/); assert.match(srv, /I can't do that from here yet/);
  assert.match(read("server/routes.ts"), /readAppData: \(userId, appId\) => userDocStore\.read/);
  const chat = read("client/src/components/LifeAssistant.tsx");
  assert.match(chat, /await runAiAppAct\(token, a\)/); assert.match(chat, /I couldn't do that: /);
  assert.match(read("client/src/lib/aiAppActions.ts"), /syncPottyTimer\(token, timer, kidName\)/);
  assert.match(read("client/src/lib/cloudDocs.ts"), /window\.addEventListener\(APP_DATA_CHANGED, reload\)/);
});

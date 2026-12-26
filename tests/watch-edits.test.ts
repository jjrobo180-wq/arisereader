// Todo Super App's Apple Watch app, rebuilt (Dec 13, 2026): to-dos, notes, groceries and events changed from the watch,
// saved to the account itself (server/watchDuo.ts) or through the iPhone, the same way (shared/watchEdits.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyWatchToLife, applyWatchToWork, watchDays } from "../shared/watchEdits";
import { emptyFamily } from "../shared/familyHub";
import { saveWatchEdits, watchDuoPayload, type WatchDuoDeps } from "../server/watchDuo";

const NOW = "2026-12-13T17:00:00.000Z", TODAY = "2026-12-13";
let n = 0; const mk = () => `id${++n}`;
const lifeWs = () => ({ version: 2, lists: [{ id: "home", name: "Home", color: "#000" }, { id: "work", name: "Work", color: "#111" }],
  tasks: [{ id: "t1", title: "Call the dentist", notes: "", listId: "home", assignee: "", due: TODAY, time: "", priority: "normal", repeat: "none", done: false, createdAt: NOW },
          { id: "t2", title: "Water plants", notes: "", listId: "home", assignee: "", due: TODAY, time: "", priority: "normal", repeat: "weekly", done: false, createdAt: NOW }],
  family: { ...emptyFamily(), notes: [{ id: "n1", title: "Wi-Fi", body: "Home5G", color: "yellow", pinned: false, updatedAt: NOW, html: "<b>Home5G</b>" }, { id: "n2", title: "Secret", body: "x", color: "yellow", pinned: false, updatedAt: NOW, locked: true }],
    groceries: [{ id: "g1", name: "Milk", qty: "", aisle: "", checked: false }] } });

test("to-dos: checked off saying which way (twice changes nothing), repeating ones come back, added once, edited, deleted", () => {
  let ws: any = applyWatchToLife(lifeWs(), [{ type: "toggle", id: "t1", done: true }], TODAY, NOW, mk);
  assert.equal(ws.tasks[0].done, true);
  assert.equal(applyWatchToLife(ws, [{ type: "toggle", id: "t1", done: true }], TODAY, NOW, mk), ws, "already done: nothing changes");
  ws = applyWatchToLife(ws, [{ type: "toggle", id: "t2", done: true }], TODAY, NOW, mk);
  assert.equal(ws.tasks.filter((t: any) => t.title === "Water plants" && !t.done)[0].due, "2026-12-20", "the next week's copy");
  const add = { type: "add", id: "watch-abc123", title: "  Buy   stamps ", due: "2026-12-14", time: "09:30", listId: "work", important: true, notes: "at the post office" };
  ws = applyWatchToLife(ws, [add, add], TODAY, NOW, mk);
  const added = ws.tasks.filter((t: any) => t.id === "watch-abc123");
  assert.equal(added.length, 1, "sent twice, added once");
  assert.deepEqual([added[0].title, added[0].due, added[0].time, added[0].listId, added[0].priority, added[0].notes], ["Buy stamps", "2026-12-14", "09:30", "work", "high", "at the post office"]);
  ws = applyWatchToLife(ws, [{ type: "edit", id: "watch-abc123", title: "Buy stamps and envelopes", due: "", time: "10:00", important: false, listId: "nope" }], TODAY, NOW, mk);
  const edited = ws.tasks.find((t: any) => t.id === "watch-abc123");
  assert.deepEqual([edited.title, edited.due, edited.time, edited.priority, edited.listId], ["Buy stamps and envelopes", "", "", "normal", "work"], "no day means no time; an unknown list is ignored");
  ws = applyWatchToLife(ws, [{ type: "delete", id: "watch-abc123" }], TODAY, NOW, mk);
  assert.ok(!ws.tasks.some((t: any) => t.id === "watch-abc123"));
});

test("notes (locked ones untouched, formatting dropped when the text changes), groceries and events", () => {
  let ws: any = applyWatchToLife(lifeWs(), [
    { type: "note-add", id: "watch-note01", title: "", text: "Gift ideas\nMom: scarf" },
    { type: "note-edit", id: "n1", text: "Home5G · pw on the fridge" },
    { type: "note-edit", id: "n2", text: "changed" }, { type: "note-delete", id: "n2" },
    { type: "grocery-add", id: "watch-gro001", name: "Eggs" }, { type: "grocery-add", name: "milk" },
    { type: "grocery", id: "g1", done: true }, { type: "grocery-delete", id: "watch-gro001" },
    { type: "event-add", id: "watch-evt001", title: "Soccer", date: "2026-12-15", time: "17:30" },
  ], TODAY, NOW, mk);
  const f = ws.family;
  assert.equal(f.notes[0].body, "Gift ideas\nMom: scarf", "the new note at the top, lines kept");
  const n1 = f.notes.find((x: any) => x.id === "n1");
  assert.equal(n1.body, "Home5G · pw on the fridge");
  assert.equal(n1.html, undefined);
  assert.equal(f.notes.find((x: any) => x.id === "n2").body, "x", "a locked note can't be changed or deleted from the watch");
  assert.deepEqual(f.groceries.map((g: any) => [g.name, g.checked]), [["Milk", true]], "milk not added twice; eggs added then deleted");
  assert.deepEqual(f.events.map((e: any) => [e.title, e.date, e.time]), [["Soccer", "2026-12-15", "17:30"]]);
  ws = applyWatchToLife(ws, [{ type: "event-delete", id: "watch-evt001" }], TODAY, NOW, mk);
  assert.equal(ws.family.events.length, 0);
});

test("WorkHub: to-dos, notes and events", () => {
  const w = { tasks: [{ id: "w1", title: "Grade quizzes", dueDate: TODAY, recurring: "", done: false }], notes: [], events: [{ id: "cal1", title: "Synced", date: TODAY, start: "", end: "", location: "", notes: "", calendarId: "google" }], taskLists: [{ id: "class", name: "Class" }] };
  let ws: any = applyWatchToWork(w, [{ type: "toggle", id: "w1", done: true }, { type: "add", id: "watch-w00001", title: "Email the team", due: TODAY, time: "08:15", listId: "class", important: true },
    { type: "note-add", id: "watch-wn0001", text: "Parent call went well" }, { type: "event-add", id: "watch-we0001", title: "Staff meeting", date: TODAY, time: "15:30" }, { type: "event-delete", id: "cal1" }], TODAY, NOW, mk);
  assert.equal(ws.tasks[0].done, true);
  assert.deepEqual(ws.tasks[1], { id: "watch-w00001", title: "Email the team", dueDate: TODAY, dueTime: "08:15", recurring: "", priority: "high", listId: "class", done: false });
  ws = applyWatchToWork(ws, [{ type: "edit", id: "watch-w00001", due: "", important: false, notes: "cc the principal" }], TODAY, NOW, mk);
  assert.deepEqual([ws.tasks[1].dueDate, ws.tasks[1].dueTime, ws.tasks[1].priority, ws.tasks[1].notes], ["", undefined, undefined, "cc the principal"]);
  assert.equal(ws.notes[0].body, "Parent call went well");
  assert.deepEqual(ws.events.map((e: any) => e.title), ["Synced", "Staff meeting"], "a synced calendar's event isn't deleted from the watch");
  assert.equal(applyWatchToWork(ws, [{ type: "delete", id: "nope" }], TODAY, NOW, mk), ws);
});

test("this weekend and next week", () => {
  assert.deepEqual(watchDays("2026-12-13"), { today: "2026-12-13", tomorrow: "2026-12-14", weekend: "2026-12-19", nextWeek: "2026-12-14" }, "a Sunday");
  assert.deepEqual(watchDays("2026-12-16").weekend, "2026-12-19");
});

test("the server: every hub in one payload, and changes saved over the copy read (tried again when a phone saved first)", async () => {
  let life: any = { workspace: lifeWs(), updatedAt: "a" };
  let fam: any = { workspace: lifeWs(), updatedAt: "f1" };
  let familySaves = 0;
  const deps: WatchDuoDeps = {
    createSession: async () => ({ token: "t" }), nameOf: async () => "Jermaine Smith",
    readLife: async () => life, changeLife: async (_u, change) => { life = { workspace: change(JSON.parse(JSON.stringify(life.workspace))), updatedAt: "b" }; return true; },
    readFamily: async () => fam,
    saveFamily: async (_u, ws, expected) => { familySaves++; if (familySaves === 1) { fam = { ...fam, updatedAt: "f2" }; return false; } if (expected !== fam.updatedAt) return false; fam = { workspace: ws, updatedAt: "f3" }; return true; },
    readWork: async () => null, saveWork: async () => false, makeId: mk, now: () => new Date(NOW),
  };
  const p: any = await watchDuoPayload(deps, 1, TODAY);
  assert.equal(p.name, "Jermaine");
  assert.deepEqual(Object.keys(p.hubs), ["life", "family"], "no WorkHub: no Work");
  assert.equal(p.hubs.life.tasks[0].listId, "home");
  assert.deepEqual(p.hubs.life.lists.map((l: any) => l.name), ["Home", "Work"]);
  assert.equal(await saveWatchEdits(deps, 1, "life", [{ type: "toggle", id: "t1", done: true }], TODAY), true);
  assert.equal(life.workspace.tasks[0].done, true);
  assert.equal(await saveWatchEdits(deps, 1, "family", [{ type: "grocery-add", id: "watch-fam001", name: "Juice" }], TODAY), true);
  assert.equal(familySaves, 2, "the first save lost to a phone, the second went over the newer copy");
  assert.ok(fam.workspace.family.groceries.some((g: any) => g.name === "Juice"));
  assert.equal(await saveWatchEdits(deps, 1, "work", [{ type: "add", title: "x" }], TODAY), false, "no WorkHub to save to");
});

test("wired up: the routes, the phone's session for the watch, and the watch app", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  assert.match(routes, /registerWatchDuoRoutes\(app, authMiddleware, \{/);
  const watch = readFileSync("client/src/lib/watch.ts", "utf8");
  assert.match(watch, /fetch\(`\$\{API_BASE\}\/api\/watch\/duo\/session`/);
  assert.match(watch, /if \(all0\.some\(\(a\) => a\.type === "relink"\)\) void linkWatch\(true\);/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /if \(t && \(typeof a\.done !== "boolean" \|\| a\.done !== t\.done\)\) latest\.current\.toggleDone\(t\);/);
  const app = readFileSync("native/duo-watch/DuoWatchApp.swift", "utf8");
  for (const s of ["/api/watch/duo/edit", "struct DuoTaskEditor", "struct DuoNoteEditor", "struct DuoEventEditor", "\"note-delete\"", "\"grocery-delete\"", ".lineLimit(1).minimumScaleFactor(0.65)"]) assert.ok(app.includes(s), s);
});

test("a to-do checked off on the watch stays checked off: the iPhone's older copy doesn't put it back", () => {
  // The owner, Dec 13, 2026: "I can't mark off tasks on the Apple Watch". Each time the watch woke it asked the iPhone
  // for its last copy, made before the check-off, and showed that instead of the account's newer one.
  const link = readFileSync("native/watch-kit/AriseWatchLink.swift", "utf8");
  assert.match(link, /var fromPhone: \(@MainActor \(\[String: Any\]\) -> \[String: Any\]\?\)\?/);
  assert.match(link, /if let decide = fromPhone \{/, "copies from the iPhone go through the app's check");
  assert.match(link, /func replace\(_ obj: \[String: Any\]\) \{\n\s+guard let data = try\? JSONSerialization\.data\(withJSONObject: obj\) else \{ return \}\n\s+save\(data\)/, "the account's copy is taken as is");
  const app = readFileSync("native/duo-watch/DuoWatchApp.swift", "utf8");
  assert.match(app, /link\.fromPhone = \{ \[weak self\] obj in self\?\.fromPhone\(obj\) \}/);
  assert.match(app, /if connected && !offline && !link\.payload\.isEmpty \{/, "while the watch reaches the account, the phone's copy isn't shown");
  assert.match(app, /if field == "done" \{ DuoSync\.shared\.remember\(hub: hub, key: key, id: id, done: done\) \}/, "check-offs are remembered");
  assert.match(app, /DuoSync\.shared\.remember\(hub: h\.hub, key: "habits", id: x\.id, done: !x\.done\)/);
  assert.match(app, /keep\(&p\)\n\s+link\.replace\(p\)/, "kept over the account's copy too until it has them");
  assert.match(app, /_ = DuoSync\.shared  \/\/ decides what to take from the iPhone/);
});

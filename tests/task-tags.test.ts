// Tagging people on to-dos (shared/taskTags.ts, server/taskTags.ts, client/src/components/teacher-hub/TaskTags.tsx).
// Run with: npx tsx --test tests/task-tags.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyPush, cleanPush, cleanTags, isRecordId, leaveByTagged, newsFor, pushesFrom, recordId, takeNews, taggedForView, taggedLine, tickByTagged, viewFor,
  type TagRecord,
} from "../shared/taskTags";
import { registerTaskTagRoutes } from "../server/taskTags";
import { saveTask } from "../shared/hubTasks";
import { lifeTasksFromWork, lifeTasksToWork } from "../shared/hubSwap";
import { validateWorkspace } from "../shared/todoWorkspace";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const owner = { id: 1, name: "Dana Brooks" };
const allowed = new Map([[2, "Dan Lee"], [3, "Priya Shah"]]);
const push = (extra: Record<string, unknown> = {}) => cleanPush({ taskId: "t-1", title: "Book the bus", notes: "For the trip", dueDate: "2026-12-14", dueTime: "09:30", important: true, done: false, archived: false, tags: [2, 9, 1, 2], ...extra }, owner.id)!;
const AT = "2026-12-11T16:00:00.000Z";

test("a pushed to-do is cleaned: no repeats, not the owner, bad dates dropped", () => {
  const p = push();
  assert.deepEqual(p.tags, [2, 9]);
  assert.equal(cleanPush({ taskId: "bad id!", title: "x", tags: [] }, 1), null);
  assert.equal(cleanPush({ taskId: "ok", title: "  ", tags: [] }, 1), null);
  const p2 = cleanPush({ taskId: "ok", title: "x", dueDate: "tomorrow", dueTime: "09:00", tags: [] }, 1)!;
  assert.equal(p2.dueDate, ""); assert.equal(p2.dueTime, "");
  assert.ok(isRecordId(recordId(1, "work", "t-1")));
  assert.ok(isRecordId(recordId(1, "space-ab_c", "t-1")));
  assert.ok(!isRecordId("1~life~../x"));
});

test("only people the owner may tag stay on it; someone already on it stays", () => {
  const rec = applyPush(null, push(), owner, "life", allowed, AT);
  assert.deepEqual(rec.tags, [{ id: 2, name: "Dan Lee" }]);
  const later = applyPush(rec, push(), owner, "life", new Map(), AT);
  assert.deepEqual(later.tags.map((t) => t.id), [2], "Dan stays even after they stop chatting");
});

test("a check from someone tagged waits for the owner's app, which then decides", () => {
  let rec = applyPush(null, push(), owner, "life", allowed, AT);
  rec = tickByTagged(rec, { id: 2, name: "Dan Lee" }, true, "2026-12-11T17:00:00.000Z");
  assert.equal(rec.done, true); assert.equal(rec.doneBy, "Dan Lee"); assert.equal(rec.doneWaiting, true);
  // The owner's app sends before it heard: Dan's check stays.
  const stale = applyPush(rec, push({ done: false }), owner, "life", allowed, "2026-12-11T17:01:00.000Z");
  assert.equal(stale.done, true); assert.equal(stale.doneWaiting, true);
  const news = newsFor(stale)!;
  assert.equal(news.done, true); assert.equal(news.at, stale.updatedAt);
  // It took the news in (a repeating to-do moved on instead of being done): what it sends now is kept.
  const took = applyPush(stale, push({ done: false, took: news.at }), owner, "life", allowed, "2026-12-11T17:02:00.000Z");
  assert.equal(took.done, false); assert.equal(took.doneWaiting, undefined);
  assert.equal(newsFor(took), null);
});

test("leaving: off the to-do for them, and the owner's app hears who left", () => {
  let rec = applyPush(null, push({ tags: [2, 3] }), owner, "life", allowed, AT);
  rec = leaveByTagged(rec, 3, "2026-12-11T17:00:00.000Z");
  assert.deepEqual(rec.tags.map((t) => t.id), [2]);
  assert.equal(viewFor(rec, 3), null);
  // The owner's app still lists Priya until it hears: she isn't put back on.
  const again = applyPush(rec, push({ tags: [2, 3] }), owner, "life", allowed, "2026-12-11T17:01:00.000Z");
  assert.deepEqual(again.tags.map((t) => t.id), [2]);
  assert.deepEqual(newsFor(again)?.left, [3]);
});

test("what a tagged person sees: this to-do only, not archived, not their own", () => {
  const rec = applyPush(null, push({ tags: [2, 3] }), owner, "work", allowed, AT);
  const v = viewFor(rec, 2)!;
  assert.deepEqual(Object.keys(v).sort(), ["done", "dueDate", "dueTime", "hub", "id", "important", "notes", "others", "ownerName", "title", "updatedAt"].sort());
  assert.equal(v.hub, "work"); assert.deepEqual(v.others, ["Priya Shah"]);
  assert.equal(taggedLine(v), "From Dana Brooks, with Priya Shah");
  assert.equal(viewFor({ ...rec, archived: true }, 2), null);
  assert.equal(viewFor(rec, 1), null);
  assert.equal(viewFor(rec, 7), null);
});

test("views: Today, Upcoming, Completed", () => {
  const list = [{ done: false, dueDate: "2026-12-10" }, { done: false, dueDate: "2026-12-20" }, { done: false, dueDate: "" }, { done: true, dueDate: "2026-12-01" }];
  assert.equal(taggedForView(list, "today", "2026-12-11").length, 1);
  assert.equal(taggedForView(list, "upcoming", "2026-12-11").length, 1);
  assert.equal(taggedForView(list, "all", "2026-12-11").length, 3);
  assert.equal(taggedForView(list, "completed", "2026-12-11").length, 1);
  assert.equal(taggedForView(list, "archived", "2026-12-11").length, 0);
});

test("the owner's app: only to-dos it tagged on are sent; news checks off and takes people off", () => {
  const tasks = [
    { id: "a", title: "Mine", dueDate: "", done: false, tags: [{ id: 2, name: "Dan" }] },
    { id: "b", title: "Tagged by my partner", dueDate: "", done: false, tags: [{ id: 2, name: "Dan" }], taggedBy: 4 },
    { id: "c", title: "Nobody", dueDate: "", done: false },
  ];
  assert.deepEqual(pushesFrom(tasks, 1).map((p) => p.taskId), ["a"]);
  assert.equal(pushesFrom(tasks, 1, { a: "x" })[0].took, "x");
  const next = takeNews(tasks, [{ hub: "life", taskId: "a", done: true, left: [2], at: "x" }], (t, done) => ({ ...t, done }));
  assert.equal(next[0].done, true); assert.deepEqual(next[0].tags, []);
  assert.equal(takeNews(tasks, [], (t) => t), tasks);
  assert.deepEqual(cleanTags([{ id: 2, name: "Dan" }, { id: 2, name: "Dup" }, { id: "x" }, null]), [{ id: 2, name: "Dan" }]);
});

test("tags are kept on the to-do: saving, LifeHub both ways, and the saved LifeHub check", () => {
  let tasks = saveTask([], null, { title: "Call the vet", dueDate: "", recurring: "", priority: false, tags: [{ id: 2, name: "Dan" }], taggedBy: 1 }, () => "v1");
  assert.deepEqual(tasks[0].tags, [{ id: 2, name: "Dan" }]); assert.equal(tasks[0].taggedBy, 1);
  tasks = saveTask(tasks, "v1", { title: "Call the vet today", dueDate: "", recurring: "", priority: false }, () => "x");
  assert.deepEqual(tasks[0].tags, [{ id: 2, name: "Dan" }], "left out keeps them");
  tasks = saveTask(tasks, "v1", { title: "Call the vet today", dueDate: "", recurring: "", priority: false, tags: [] }, () => "x");
  assert.equal(tasks[0].tags, undefined, "none takes everyone off"); assert.equal(tasks[0].taggedBy, undefined);
  const life = [{ id: "l1", title: "Pick up cake", notes: "", listId: "personal", assignee: "", due: "", time: "", priority: "normal" as const, repeat: "none" as const, done: false, createdAt: AT, tags: [{ id: 3, name: "Priya" }], taggedBy: 1 }];
  const work = lifeTasksToWork(life);
  assert.deepEqual(work[0].tags, [{ id: 3, name: "Priya" }]);
  const back = lifeTasksFromWork(life, work, "personal", AT);
  assert.deepEqual(back[0].tags, [{ id: 3, name: "Priya" }]); assert.equal(back[0].taggedBy, 1);
  const ws = { version: 2, lists: [{ id: "personal", name: "Personal", color: "#7566e8" }], tasks: back, family: {} };
  assert.equal(validateWorkspace(ws), true);
  assert.equal(validateWorkspace({ ...ws, tasks: [{ ...back[0], tags: [{ id: "2", name: "Dan" }] }] }), false);
});

function memoryKV() {
  const m = new Map<string, { value: any; at: number }>();
  return {
    async get(k: string) { return m.get(k) ?? null; },
    async set(k: string, value: any) { m.set(k, { value, at: Date.now() }); },
    async getMany(keys: string[]) { const out = new Map<string, { value: any; at: number }>(); for (const k of keys) { const v = m.get(k); if (v) out.set(k, v); } return out; },
  };
}

function harness() {
  const routes: { method: string; re: RegExp; keys: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => {
    const keys: string[] = [];
    const re = new RegExp("^" + path.replace(/:(\w+)/g, (_m, k) => { keys.push(k); return "([^/]+)"; }) + "$");
    routes.push({ method, re, keys, handlers });
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  const names: Record<number, string> = { 1: "Dana Brooks", 2: "Dan Lee", 3: "Priya Shah", 4: "Sam Ortiz" };
  const pushes: { to: number; title: string; url: string }[] = [];
  let clock = Date.parse(AT);
  const contacts: Record<number, number[]> = { 1: [2, 3], 2: [1], 3: [1], 4: [] };
  registerTaskTagRoutes(app, (_req: any, _res: any, next: any) => next(), {
    kv: memoryKV(),
    peopleOf: async (u) => (contacts[u] ?? []).map((id) => ({ id, name: names[id] })),
    notify: async (to, m) => { pushes.push({ to, title: m.title, url: m.url }); },
    now: () => (clock += 1000),
  });
  async function call(user: number, method: string, url: string, body?: any) {
    const r = routes.find((x) => x.method === method && x.re.test(url));
    if (!r) throw new Error(`no route ${method} ${url}`);
    const m = r.re.exec(url)!;
    const req: any = { user: { id: user, displayName: names[user] }, body: body ?? {}, query: {}, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), path: url };
    let status = 200, out: any;
    const res: any = { status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, set() { return res; } };
    for (const h of r.handlers) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    await new Promise((ok) => setTimeout(ok, 5));
    return { status, body: out };
  }
  return { call, pushes };
}

test("routes: tag, see it, check it off, owner hears, leave, untag, delete", async () => {
  const h = harness();
  assert.deepEqual((await h.call(1, "GET", "/api/task-tags/people")).body.people.map((p: any) => p.name), ["Dan Lee", "Priya Shah"]);
  assert.equal((await h.call(1, "PUT", "/api/task-tags/mine", { hub: "nope", tasks: [] })).status, 400);
  const task = { taskId: "t-1", title: "Book the bus", notes: "For the trip", dueDate: "2026-12-14", dueTime: "", important: false, done: false, archived: false, tags: [2, 4] };
  const put = await h.call(1, "PUT", "/api/task-tags/mine", { hub: "life", tasks: [task] });
  assert.equal(put.body.refused, 1, "Sam isn't someone Dana talks to");
  assert.deepEqual(h.pushes.map((p) => [p.to, p.title]), [[2, "Dana Brooks tagged you on a to-do"]]);
  // Sending the same again tells nobody again.
  await h.call(1, "PUT", "/api/task-tags/mine", { hub: "life", tasks: [task] });
  assert.equal(h.pushes.length, 1);
  let dan = (await h.call(2, "GET", "/api/task-tags")).body;
  assert.equal(dan.tagged.length, 1); assert.equal(dan.tagged[0].title, "Book the bus");
  assert.equal((await h.call(4, "GET", "/api/task-tags")).body.tagged.length, 0);
  assert.equal((await h.call(3, "GET", "/api/task-tags")).body.tagged.length, 0);
  const id = dan.tagged[0].id;
  // Someone not on it can't check it off.
  assert.equal((await h.call(3, "POST", `/api/task-tags/r/${encodeURIComponent(id)}/done`, { done: true })).status, 404);
  const ticked = await h.call(2, "POST", `/api/task-tags/r/${encodeURIComponent(id)}/done`, { done: true });
  assert.equal(ticked.body.task.done, true);
  assert.equal(h.pushes.at(-1)!.to, 1, "the owner hears it was checked off");
  const news = (await h.call(1, "GET", "/api/task-tags")).body.news;
  assert.equal(news.length, 1); assert.equal(news[0].done, true); assert.equal(news[0].taskId, "t-1");
  // The owner's app took it in.
  await h.call(1, "PUT", "/api/task-tags/mine", { hub: "life", tasks: [{ ...task, done: true, took: news[0].at }] });
  assert.equal((await h.call(1, "GET", "/api/task-tags")).body.news.length, 0);
  assert.equal((await h.call(2, "GET", "/api/task-tags")).body.tagged[0].done, true);
  // A WorkHub send doesn't touch LifeHub's.
  await h.call(1, "PUT", "/api/task-tags/mine", { hub: "work", tasks: [] });
  assert.equal((await h.call(2, "GET", "/api/task-tags")).body.tagged.length, 1);
  // Dan takes himself off; Dana's app hears it.
  await h.call(2, "POST", `/api/task-tags/r/${encodeURIComponent(id)}/leave`);
  assert.equal((await h.call(2, "GET", "/api/task-tags")).body.tagged.length, 0);
  assert.deepEqual((await h.call(1, "GET", "/api/task-tags")).body.news[0].left, [2]);
  // Tagged Priya, then deleted the to-do: off her list.
  await h.call(1, "PUT", "/api/task-tags/mine", { hub: "life", tasks: [{ ...task, tags: [3] }] });
  assert.equal((await h.call(3, "GET", "/api/task-tags")).body.tagged.length, 1);
  await h.call(1, "PUT", "/api/task-tags/mine", { hub: "life", tasks: [] });
  assert.equal((await h.call(3, "GET", "/api/task-tags")).body.tagged.length, 0);
  assert.equal((await h.call(1, "GET", "/api/task-tags")).body.news.length, 0);
});

test("wired in: the to-do sheet, the Tasks screen, every hub and the server", () => {
  assert.match(read("client/src/components/teacher-hub/HubTaskEdit.tsx"), /<TagPicker /);
  assert.match(read("client/src/components/teacher-hub/HubTasks.tsx"), /<TaggedYou /);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /useTaskTagSync\(/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /useTaskTagSync\(/);
  assert.match(read("server/routes.ts"), /registerTaskTagRoutes\(app/);
  // Night mode: the sheet's parts have their dark colors, and Tagged you sits on the design's own surface.
  const ui = read("client/src/components/teacher-hub/TaskTags.tsx");
  assert.match(ui, /dark:bg-white\/10/);
  assert.match(ui, /<DesignTail design=\{design\}>/);
});

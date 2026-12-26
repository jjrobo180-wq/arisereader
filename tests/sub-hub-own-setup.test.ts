// Sub hubs are their own (Dec 13, 2026): a new one starts with just Home and Tasks; one made before had its main
// hub's setup copied, and it's cleared once (its things stay).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptySubHub, resetSubHubSetup } from "../shared/subHubSetup";
import { TOGGLEABLE, emptyFamily, isOn } from "../shared/familyHub";
import { normalizeWorkspace } from "../shared/teacherHub";
import { registerHubSpaceRoutes } from "../server/hubSpaces";
import type { DocStore } from "../server/userDocs";

function fakeApp() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const map = new Map<string, string>();
  const store: DocStore = { read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); }, remove: async (ps) => { ps.forEach((p) => map.delete(p)); }, list: async () => [] };
  registerHubSpaceRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, store, async (ids) => new Map(ids.map((i) => [i, `Person ${i}`])));
  async function send(user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}) {
    const h = routes.get(`${method} ${path}`)!;
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    await h[h.length - 1]({ user: { id: user }, body, params, query: {} }, res);
    return { status, data };
  }
  return { send, map };
}

test("a new LifeHub-like sub hub has every plugin off; a WorkHub-like one shows only Home and Tasks", () => {
  const life = emptySubHub("life") as any;
  assert.deepEqual(life.tasks, []);
  for (const s of TOGGLEABLE) assert.equal(isOn(s, life.family), false, s);
  const work = normalizeWorkspace(emptySubHub("work"));
  assert.deepEqual(Object.entries(work.visibleTabs).filter(([, on]) => on).map(([t]) => t).sort(), ["overview", "tasks"]);
});

test("the server makes a sub hub empty even when the phone sends the main hub's setup; a hub of its own still copies", async () => {
  const a = fakeApp();
  const copy = { version: 2, lists: [{ id: "personal", name: "Personal", color: "#7c3aed" }], tasks: [], family: { ...emptyFamily(), sections: { money: true }, kitInstalled: ["x"] } };
  const sub = (await a.send(1, "POST", "/api/hub-spaces", { name: "Kids", base: "life", parent: "life", workspace: copy })).data.space;
  const ws = (await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id: sub.id })).data.workspace;
  assert.equal(isOn("money", ws.family), false); assert.deepEqual(ws.family.kitInstalled ?? [], []);
  const own = (await a.send(1, "POST", "/api/hub-spaces", { name: "Mine", base: "life", parent: null, workspace: copy })).data.space;
  assert.equal(isOn("money", (await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id: own.id })).data.workspace.family), true);
});

test("a sub hub made before is cleared once: plugins and settings go, its to-dos and records stay", async () => {
  const a = fakeApp();
  const sub = (await a.send(1, "POST", "/api/hub-spaces", { name: "Kids", base: "life", parent: "life" })).data.space;
  // As it was saved before this change: a copy of LifeHub's setup and its own things, with no reset mark.
  const old = { version: 2, lists: [{ id: "personal", name: "Personal", color: "#000000" }],
    tasks: [{ id: "t1", title: "Mine", notes: "", listId: "personal", assignee: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-01" }],
    family: { ...emptyFamily(), sections: { money: true, notes: true }, kitInstalled: ["x"], members: [{ id: "m1", name: "Ava", emoji: "", color: "#db2777", kind: "kid" }] } };
  a.map.set(`_hubspaces/${sub.id}.ws.json`, JSON.stringify({ workspace: old, updatedAt: "2026-12-01T00:00:00.000Z" }));
  const got = (await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id: sub.id })).data;
  assert.equal(isOn("money", got.workspace.family), false); assert.equal(isOn("notes", got.workspace.family), false);
  assert.deepEqual(got.workspace.family.kitInstalled ?? [], []);
  assert.equal(got.workspace.tasks[0].title, "Mine"); assert.equal(got.workspace.family.members[0].name, "Ava");
  assert.notEqual(got.updatedAt, "2026-12-01T00:00:00.000Z", "phones see the change");
  // Turned back on after, and saved: it stays on (cleared only once).
  got.workspace.family.sections = { ...got.workspace.family.sections, money: true };
  assert.equal((await a.send(1, "PUT", "/api/hub-spaces/:id/workspace", { workspace: got.workspace, baseUpdatedAt: got.updatedAt }, { id: sub.id })).status, 200);
  assert.equal(isOn("money", (await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id: sub.id })).data.workspace.family), true);
});

test("a WorkHub-like sub hub made before keeps its own things and name", () => {
  const out = normalizeWorkspace(resetSubHubSetup("work", { version: 1, profile: { school: "Lincoln", gradeBand: "", subject: "" }, tasks: [{ id: "t" }], kitInstalled: ["k"], visibleTabs: { gradebook: true } })!);
  assert.equal(out.profile.school, "Lincoln"); assert.equal(out.tasks.length, 1); assert.equal(out.visibleTabs.gradebook, false);
  assert.equal((out as any).kitInstalled?.length ?? 0, 0);
});

test("the + screen sends no setup for a sub hub and says it starts empty", () => {
  const s = readFileSync("client/src/lib/hubSpaces.tsx", "utf8");
  assert.match(s, /const from = !inside && /);
  assert.match(s, /It starts empty, with just Home and Tasks/);
});

test("a LifeHub-like sub hub doesn't come with Docs, Slides, Sheets and Designs: they're added from the store", () => {
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /\(customSpace\?\.parent \? \[\] : essentialsIds\("life"\)\)/);
});

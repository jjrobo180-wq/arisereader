// Arise Business Hub, part 4 (Dec 12, 2026): projects with stages, each task its own row, assignments in the inbox.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROJECT_STARTS, cleanProjectFields, cleanTaskFields, stagesFrom, taskDone } from "../shared/business/projects";
import { memoryBizDb } from "../server/business/db";
import { registerBusinessRoutes, startBusiness } from "../server/business/workspaces";
import { registerBusinessItemRoutes } from "../server/business/items";
import { registerBusinessInboxRoutes } from "../server/business/events";

test("stages and task fields are cleaned; the last stage is done", () => {
  const stages = stagesFrom(PROJECT_STARTS[1].stages);
  assert.deepEqual(stages.map((s) => s.name), ["New request", "Quoted", "Scheduled", "In progress", "Invoiced", "Paid"]);
  assert.ok(stages[5].done && !stages[0].done);
  assert.deepEqual(cleanProjectFields({ stages: [] }).stages.map((s) => s.name), ["To do", "Doing", "Done"], "never a project with no stages");
  const t = cleanTaskFields({ stage: "s9", assignees: [2, 2, "3", -1], start: "2026-12-20", due: "2026-12-18", priority: "urgent", notes: "x" }, stages);
  assert.deepEqual(t, { stage: "s1", assignees: [2, 3], start: "2026-12-18", due: "2026-12-18", priority: null, notes: "x" }, "a start after the due date moves to it");
  const kept = cleanTaskFields({ stage: "s6" }, stages, t);
  assert.deepEqual([kept.stage, kept.assignees, kept.due], ["s6", [2, 3], "2026-12-18"], "only the fields sent change");
  assert.ok(taskDone(kept, stages));
});

test("projects: tasks are their own rows, two people change two fields at once, assignments reach the inbox", async () => {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const db = memoryBizDb();
  const deps = { db, origin: "https://arisetodo.com", people: async (ids: number[]) => new Map(ids.map((i) => [i, { name: ["", "Boss", "Ann", "Bo", "Cy"][i], email: `${i}@x.com` }])), sendInvite: async () => true };
  const pass = ((_q: any, _s: any, n: any) => n()) as any;
  registerBusinessRoutes(app, pass, deps); registerBusinessItemRoutes(app, pass, deps); registerBusinessInboxRoutes(app, pass, deps);
  const call = async (user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}, query: Record<string, string> = {}) => {
    const h = routes.get(`${method} ${path}`)!; let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    await h[h.length - 1]({ user: { id: user }, body, params, query, headers: {}, ip: "1" }, res);
    return { status, data };
  };
  const ws = await startBusiness(db, 1, "Shop");
  const id = ws.id;
  for (const [u, role] of [[2, "member"], [3, "member"], [4, "guest"]] as const) {
    const inv = await call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role }, { id });
    await call(u, "POST", "/api/business/invites/:code/accept", undefined, { code: inv.data.code });
  }
  const W = "/api/business/workspaces/:id/items";
  const project = (await call(2, "POST", W, { kind: "project", title: "Smith kitchen", fields: { stages: stagesFrom(PROJECT_STARTS[1].stages) } }, { id })).data.item;
  assert.equal(project.fields.stages.length, 6);
  assert.equal((await call(2, "POST", W, { kind: "task", title: "Loose task" }, { id })).status, 400, "a task goes in a project");
  const task = (await call(2, "POST", W, { kind: "task", title: "Measure", parentId: project.id, fields: { assignees: [3], due: "2026-12-15" } }, { id })).data.item;
  assert.deepEqual([task.fields.stage, task.fields.assignees, task.fields.due], ["s1", [3], "2026-12-15"]);
  const bo = await call(3, "GET", "/api/business/workspaces/:id/inbox", undefined, { id });
  assert.deepEqual(bo.data.inbox.map((n: any) => [n.kind, n.text]), [["assign", "Ann assigned you “Measure” in Smith kitchen"]]);
  // Two people, two fields, no version named: both stick.
  await call(2, "PATCH", `${W}/:oid`, { fields: { stage: "s3" } }, { id, oid: task.id });
  const both = await call(3, "PATCH", `${W}/:oid`, { fields: { due: "2026-12-16" } }, { id, oid: task.id });
  assert.deepEqual([both.data.item.fields.stage, both.data.item.fields.due], ["s3", "2026-12-16"]);
  const renamed = await call(3, "PATCH", `${W}/:oid`, { title: "Measure and photo" }, { id, oid: task.id });
  assert.equal(renamed.data.item.title, "Measure and photo", "a task's title changes without a version too");
  // Assigning someone new tells only them.
  await call(3, "PATCH", `${W}/:oid`, { fields: { assignees: [3, 2] } }, { id, oid: task.id });
  assert.equal((await call(2, "GET", "/api/business/workspaces/:id/inbox", undefined, { id })).data.inbox[0].text, "Bo assigned you “Measure and photo” in Smith kitchen");
  // Tasks take the project's sharing: the guest sees nothing, then the project and its tasks.
  const list = async (u: number) => (await call(u, "GET", W, undefined, { id })).data.items.map((i: any) => i.title).sort();
  assert.deepEqual(await list(4), []);
  await call(2, "POST", `${W}/:oid/shares`, { to: { userId: 4 }, level: "comment" }, { id, oid: project.id });
  assert.deepEqual(await list(4), ["Measure and photo", "Smith kitchen"]);
  assert.equal((await call(4, "PATCH", `${W}/:oid`, { fields: { stage: "s6" } }, { id, oid: task.id })).status, 403, "commenting isn't editing");
  // Search finds a task by its notes.
  await call(2, "PATCH", `${W}/:oid`, { fields: { notes: "Bring the laser measure" } }, { id, oid: task.id });
  assert.deepEqual((await call(3, "GET", "/api/business/workspaces/:id/search", undefined, { id }, { q: "laser" })).data.items.map((i: any) => i.title), ["Measure and photo"]);
});

test("the hub has Projects with board, list, timeline and calendar", () => {
  const src = readFileSync("client/src/components/business/BizProjects.tsx", "utf8");
  for (const v of ["board", "list", "timeline", "calendar"]) assert.match(src, new RegExp(`"${v}"`), v);
  assert.match(readFileSync("client/src/pages/BusinessHub.tsx", "utf8"), /id: "projects", label: "Projects"/);
});

test("Chat: each company is a team in Team Chat with everyone but guests, kept up to date", async () => {
  const { businessChatTeams } = await import("../server/business/workspaces");
  const db = memoryBizDb();
  const ws = await startBusiness(db, 1, "Shop");
  await db.insert("biz_members", { workspace_id: ws.id, user_id: 2, role: "admin", perms: { add: [], remove: [] }, title: "", status: "active", joined_at: "", invited_by: 1 });
  await db.insert("biz_members", { workspace_id: ws.id, user_id: 3, role: "member", perms: { add: [], remove: [] }, title: "", status: "active", joined_at: "", invited_by: 1 });
  await db.insert("biz_members", { workspace_id: ws.id, user_id: 4, role: "guest", perms: { add: [], remove: [] }, title: "", status: "active", joined_at: "", invited_by: 1 });
  await db.insert("biz_members", { workspace_id: ws.id, user_id: 5, role: "member", perms: { add: [], remove: [] }, title: "", status: "removed", joined_at: "", invited_by: 1 });
  const people = async (ids: number[]) => new Map(ids.map((i) => [i, { name: `P${i}`, email: null }]));
  const teams = await businessChatTeams(db, people, 3);
  assert.deepEqual(teams.map((t) => [t.name, t.members.map((m) => [m.id, m.admin])]), [["Shop", [[1, true], [2, true], [3, false]]]], "no guests, nobody removed; owners and admins run channels");
  assert.deepEqual(await businessChatTeams(db, people, 4), [], "a guest isn't in the company's channels");
  const chat = readFileSync("server/teamChat.ts", "utf8");
  assert.match(chat, /if \(team\?\.business\) \{\s+const mine = await businessTeams\(me\);/, "only who works there now (or at a partner company, for a shared channel)");
  assert.match(chat, /if \(hub === "business"\) \{\s+const biz = await businessTeams\(me\);/);
  assert.match(readFileSync("client/src/pages/BusinessHub.tsx", "utf8"), /<TeamChat token=\{token\} hub="business" \/>/);
});

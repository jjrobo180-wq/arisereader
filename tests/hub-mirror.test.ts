// Mirrored sub-hubs (Dec 13, 2026): shared live with roles (owner, manager, editor, viewer), private things kept out,
// and everyone told it's a mirror.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultHidden, maySetRole, mergeMirrorSave, mirrorLine, mirrorView, roleOf, type HubMirror } from "../shared/hubMirror";
import { cleanHubSpace } from "../shared/hubSpaces";
import { emptyFamily } from "../shared/familyHub";
import { registerHubSpaceRoutes } from "../server/hubSpaces";
import type { DocStore } from "../server/userDocs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const lifeMirror: HubMirror = { since: "2026-12-13", joinAs: "viewer", hidden: defaultHidden("life") };
const workMirror: HubMirror = { since: "2026-12-13", joinAs: "viewer", hidden: defaultHidden("work") };

function lifeWs() {
  return {
    version: 2, lists: [{ id: "l1", name: "Inbox", color: "#4f46e5" }], tasks: [{ id: "t1", title: "Order supplies", notes: "", listId: "l1", assignee: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-13" }],
    family: {
      ...emptyFamily(),
      journal: [{ id: "j", text: "secret" }], pills: [{ id: "p", name: "pill", memberId: "m1" }], bills: [{ id: "b", amount: 90 }],
      chores: [{ id: "c", title: "Dishes" }],
      notes: [{ id: "n1", title: "Open note", locked: false }, { id: "n2", title: "Passwords", locked: true }],
      lock: { salt: "aa", hash: "bb", digits: 4, apps: ["chores"] },
    },
  };
}

test("everyone but the owner gets the hub without private things, the passcode or locked notes", () => {
  const v: any = mirrorView("life", lifeWs(), lifeMirror, emptyFamily() as any);
  assert.deepEqual(v.family.journal, emptyFamily().journal);
  assert.deepEqual(v.family.pills, []);
  assert.deepEqual(v.family.bills, []);
  assert.equal(v.family.lock, null, "the passcode never leaves");
  assert.deepEqual(v.family.notes.map((n: any) => n.id), ["n1"], "locked notes stay out");
  assert.deepEqual(v.family.chores, [], "an app behind the passcode stays out too");
  assert.deepEqual(v.tasks, lifeWs().tasks, "shared things come through");
  // With "Keep private" unticked for money, bills come through.
  const open: any = mirrorView("life", lifeWs(), { ...lifeMirror, hidden: lifeMirror.hidden.filter((h) => h !== "money") }, emptyFamily() as any);
  assert.equal(open.family.bills.length, 1);
  // WorkHub-like: parent logs and IEP notes stay out, students and lessons come through.
  const w: any = mirrorView("work", { students: [{ name: "Ava" }], parentLogs: [{ id: 1 }], iepNotes: [{ id: 2 }], notes: [{ id: "a", locked: true }, { id: "b" }], lock: { apps: [] } }, workMirror);
  assert.deepEqual(w.students, [{ name: "Ava" }]);
  assert.deepEqual(w.parentLogs, []); assert.deepEqual(w.iepNotes, []);
  assert.deepEqual(w.notes.map((n: any) => n.id), ["b"]); assert.equal(w.lock, null);
});

test("an editor's save can't see, change or delete the private things", () => {
  const saved = lifeWs();
  const theirs: any = mirrorView("life", saved, lifeMirror, emptyFamily() as any);
  theirs.tasks = [...theirs.tasks, { id: "t2", title: "Call vendor", notes: "", listId: "l1", assignee: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-13" }];
  theirs.family.journal = [{ id: "x", text: "overwritten" }];
  theirs.family.notes = [...theirs.family.notes, { id: "n2", title: "hijack", locked: false }];
  const kept: any = mergeMirrorSave("life", saved, theirs, lifeMirror);
  assert.deepEqual(kept.tasks.map((t: any) => t.id), ["t1", "t2"], "their change goes in");
  assert.deepEqual(kept.family.journal, saved.family.journal, "private things come from the saved copy");
  assert.deepEqual(kept.family.pills, saved.family.pills);
  assert.deepEqual(kept.family.lock, saved.family.lock);
  assert.deepEqual(kept.family.chores, saved.family.chores);
  const n2 = kept.family.notes.filter((n: any) => n.id === "n2");
  assert.equal(n2.length, 1); assert.equal(n2[0].title, "Passwords", "a locked note can't be replaced");
});

test("roles: who can give whom which role", () => {
  const s = cleanHubSpace({ id: "haaaaaaaaaa", name: "x", color: "#4f46e5", base: "work", ownerId: 1, members: [{ id: 1 }, { id: 2, role: "manager" }, { id: 3, role: "viewer" }, { id: 4 }], mirror: workMirror })!;
  assert.equal(roleOf(s, 1), "owner"); assert.equal(roleOf(s, 2), "manager"); assert.equal(roleOf(s, 3), "viewer");
  assert.equal(roleOf(s, 4), "editor", "someone in the hub before mirroring keeps editing");
  assert.equal(maySetRole("owner", "viewer", "manager"), true);
  assert.equal(maySetRole("manager", "viewer", "editor"), true);
  assert.equal(maySetRole("manager", "viewer", "manager"), false, "managers don't make managers");
  assert.equal(maySetRole("manager", "manager", "viewer"), false);
  assert.equal(maySetRole("editor", "viewer", "editor"), false);
  assert.equal(maySetRole("owner", "owner", "viewer"), false);
  assert.match(mirrorLine("owner", "", 3), /mirroring this live to 2 people/);
  assert.match(mirrorLine("viewer", "Dana", 3), /Mirror of Dana's hub · Viewer/);
});

function fakeApp() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const map = new Map<string, string>();
  const store: DocStore = { read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); }, remove: async (ps) => { ps.forEach((p) => map.delete(p)); }, list: async () => [] };
  let t = Date.parse("2026-12-13T12:00:00Z");
  registerHubSpaceRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, store, async (ids) => new Map(ids.map((i) => [i, `Person ${i}`])), () => (t += 1000));
  async function send(user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}, query: Record<string, string> = {}) {
    const h = routes.get(`${method} ${path}`)!;
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    await h[h.length - 1]({ user: { id: user }, body, params, query }, res);
    return { status, data };
  }
  return { send };
}

test("a boss mirrors a sub-hub: staff join as viewers, a manager is made, privacy holds on the server", async () => {
  const a = fakeApp();
  const made = await a.send(1, "POST", "/api/hub-spaces", { name: "Front desk", color: "#db2777", base: "life", parent: "life" });
  const id = made.data.space.id, code = made.data.space.code;
  // A sub-hub starts empty (Dec 13, 2026); the owner fills it.
  const first = await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id });
  assert.equal((await a.send(1, "PUT", "/api/hub-spaces/:id/workspace", { workspace: lifeWs(), baseUpdatedAt: first.data.updatedAt }, { id })).status, 200);
  // Someone already in it before mirroring keeps editing.
  await a.send(2, "POST", "/api/hub-spaces/join", { code });
  const on = await a.send(1, "POST", "/api/hub-spaces/:id/mirror", { on: true }, { id });
  assert.equal(on.status, 200); assert.equal(on.data.space.mirror.joinAs, "viewer");
  assert.deepEqual(on.data.space.mirror.hidden, defaultHidden("life"));
  const viewer = await a.send(3, "POST", "/api/hub-spaces/join", { code });
  assert.equal(viewer.data.space.members.find((m: any) => m.id === 3).role, "viewer");
  assert.deepEqual(viewer.data.space.members.map((m: any) => m.id).sort(), [1, 3], "a viewer sees the owner and themselves");
  assert.equal(viewer.data.space.count, 3); assert.equal(viewer.data.space.code, undefined);
  // The viewer gets the mirror without private things, and can't save.
  const ws = await a.send(3, "GET", "/api/hub-spaces/:id/workspace", undefined, { id });
  assert.equal(ws.data.role, "viewer");
  assert.equal(ws.data.workspace.family.lock, null);
  assert.deepEqual(ws.data.workspace.family.pills, []);
  assert.equal((await a.send(3, "PUT", "/api/hub-spaces/:id/workspace", { workspace: ws.data.workspace, baseUpdatedAt: ws.data.updatedAt }, { id })).data.code, "MIRROR_VIEW_ONLY");
  assert.equal((await a.send(3, "PATCH", "/api/hub-spaces/:id", { name: "mine now" }, { id })).status, 403);
  // The owner still gets everything.
  assert.equal((await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id })).data.workspace.family.pills.length, 1);
  // The editor saves; private things survive on the server.
  const ed = await a.send(2, "GET", "/api/hub-spaces/:id/workspace", undefined, { id });
  const next = { ...ed.data.workspace, tasks: [...ed.data.workspace.tasks, { id: "t2", title: "New", notes: "", listId: "l1", assignee: "", due: "", time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-13" }] };
  const put = await a.send(2, "PUT", "/api/hub-spaces/:id/workspace", { workspace: next, baseUpdatedAt: ed.data.updatedAt }, { id });
  assert.equal(put.status, 200, JSON.stringify(put.data));
  const owner = (await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id })).data.workspace;
  assert.equal(owner.tasks.length, 2); assert.equal(owner.family.pills.length, 1); assert.equal(owner.family.lock.hash, "bb");
  assert.deepEqual(owner.family.notes.map((n: any) => n.id).sort(), ["n1", "n2"]);
  // A viewer polling with the last copy's time hears about the change.
  assert.notEqual((await a.send(3, "GET", "/api/hub-spaces/:id/workspace", undefined, { id }, { since: ws.data.updatedAt })).data.unchanged, true);
  // Roles: the owner makes 2 a manager; the manager gets the code and promotes the viewer to editor, but can't make managers.
  await a.send(1, "POST", "/api/hub-spaces/:id/role", { userId: 2, role: "manager" }, { id });
  const mgr = await a.send(2, "GET", "/api/hub-spaces/:id", undefined, { id });
  assert.equal(mgr.data.space.code, code); assert.equal(mgr.data.space.members.length, 3);
  assert.equal((await a.send(2, "POST", "/api/hub-spaces/:id/role", { userId: 3, role: "editor" }, { id })).status, 200);
  assert.equal((await a.send(2, "POST", "/api/hub-spaces/:id/role", { userId: 3, role: "manager" }, { id })).status, 403);
  assert.equal((await a.send(3, "POST", "/api/hub-spaces/:id/role", { userId: 3, role: "manager" }, { id })).status, 403);
  // Only the owner turns mirroring off; then everyone can change everything again.
  assert.equal((await a.send(2, "POST", "/api/hub-spaces/:id/mirror", { on: false }, { id })).status, 403);
  const off = await a.send(1, "POST", "/api/hub-spaces/:id/mirror", { on: false }, { id });
  assert.equal(off.data.space.mirror, undefined);
  assert.ok(off.data.space.members.every((m: any) => !m.role));
});

test("the hub pages show the mirror and ask for the newest copy every few seconds", () => {
  const page = read("client/src/pages/HubSpacePage.tsx");
  assert.match(page, /MirrorPill/);
  for (const f of ["client/src/lib/useTodoCloud.ts", "client/src/components/teacher-hub/useHubWorkspace.ts"]) {
    const src = read(f);
    assert.match(src, /MIRROR_LIVE_MS/, `${f} asks often while a mirror is open`);
    assert.match(src, /viewOnly/, `${f} never saves for a viewer`);
  }
  assert.match(read("client/src/components/HubSwitch.tsx"), /MirrorMark/);
  assert.match(read("client/src/lib/hubSpaces.tsx"), /data-testid="hubs-mirror"/);
});

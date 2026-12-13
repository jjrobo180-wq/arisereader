// Sharing inside the plugins (Dec 13, 2026, the owner: "no more business hub — just collaboration and team additions"):
// to-do lists, notes, calendars and Kanban boards shared with people or Chat's teams, to view or edit, with comments,
// @mentions and an activity feed, in every hub. shared/collab.ts, server/collab.ts, lib/collab.ts, components/collab/.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { accessOf, canEdit, cleanData, collabUrl, describeChange, findMentions, type ListData } from "../shared/collab";
import { registerCollabRoutes, sameHub, teamChatTeams } from "../server/collab";
import { memoryKV } from "../server/podcastDirectory";

const read = (p: string) => readFileSync(p, "utf8");

test("access: the owner, then the higher of a direct share and a team's", () => {
  const item = { ownerId: 1, people: [{ id: 2, name: "Ann", level: "view" as const }], teams: [{ id: "t1", name: "Crew", level: "edit" as const }] };
  assert.equal(accessOf(item, 1, []), "owner");
  assert.equal(accessOf(item, 2, []), "view");
  assert.equal(accessOf(item, 2, ["t1"]), "edit", "a team share can raise a direct one");
  assert.equal(accessOf(item, 3, ["t1"]), "edit");
  assert.equal(accessOf(item, 4, ["t2"]), null);
  assert.ok(canEdit("owner") && canEdit("edit") && !canEdit("view") && !canEdit(null));
});

test("contents are cleaned; @mentions find the longest name; changes read as words", () => {
  const list = cleanData("list", { tasks: [{ id: "a", title: "  Milk  ", done: true, doneBy: 2 }, { id: "a", title: "dup" }, { id: "b", title: "" }, { id: "c", title: "Eggs", due: "2026-12-20", assignee: 3 }] });
  assert.deepEqual(list.tasks.map((t) => [t.id, t.title, t.done, t.due, t.assignee]), [["a", "Milk", true, "", null], ["c", "Eggs", false, "2026-12-20", 3]]);
  const cal = cleanData("calendar", { events: [{ id: "e", title: "Lunch", date: "2026-12-20", start: "13:00", end: "12:00" }, { id: "x", title: "No date" }] });
  assert.deepEqual(cal.events.map((e) => [e.title, e.start, e.end]), [["Lunch", "13:00", ""]], "an end before the start is dropped");
  assert.equal(cleanData("board", {}).columns.length, 3, "a board always has columns");
  const people = [{ id: 1, name: "Ann" }, { id: 2, name: "Ann Lee" }, { id: 3, name: "Bo" }];
  assert.deepEqual(findMentions("thanks @Ann Lee and @bo!", people).sort(), [2, 3]);
  assert.deepEqual(findMentions("email ann@annex.com", people), []);
  const before: ListData = { tasks: [{ id: "a", title: "Milk", done: false, due: "", assignee: null, notes: "", doneBy: null }] };
  const after: ListData = { tasks: [{ ...before.tasks[0], done: true, assignee: 3 }, { id: "b", title: "Bread", done: false, due: "", assignee: null, notes: "", doneBy: null }] };
  assert.deepEqual(describeChange("list", before, after, new Map([[3, "Bo"]])), ["checked off “Milk”", "gave “Milk” to Bo", "added “Bread”"]);
  assert.equal(collabUrl({ id: "abc123", kind: "board", hub: "work" }), "/#/workhub?go=pro&app=work-pro-kanban&shared=abc123");
  assert.equal(collabUrl({ id: "abc123", kind: "list", hub: "family" }), "/#/familyhub?go=tasks&shared=abc123");
  assert.ok(sameHub("life", "family") && !sameHub("work", "life"), "LifeHub and FamilyHub share; WorkHub keeps its own");
});

function harness() {
  const routes: { method: string; re: RegExp; keys: string[]; h: any }[] = [];
  const add = (method: string) => (path: string, ...hs: any[]) => {
    const keys: string[] = [];
    routes.push({ method, re: new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; })}$`), keys, h: hs[hs.length - 1] });
  };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const kv = memoryKV();
  const names: Record<number, string> = { 1: "Ann", 2: "Bo", 3: "Cy", 4: "Di" };
  const pushes: { to: number; title: string }[] = [];
  let clock = Date.parse("2026-12-13T12:00:00Z");
  registerCollabRoutes(app, (_q: any, _s: any, n: any) => n(), {
    kv, ...teamChatTeams(kv),
    findUser: async (who) => { const id = Number(Object.entries(names).find(([, n]) => n.toLowerCase() === who.toLowerCase())?.[0]); return id ? { id, name: names[id] } : null; },
    peopleOf: async () => [], notify: async (to, m) => { pushes.push({ to, title: m.title }); }, now: () => (clock += 1000),
  });
  const call = async (user: number, method: string, url: string, body?: any) => {
    const [path, qs] = url.split("?");
    const r = routes.find((x) => x.method === method && x.re.test(path));
    if (!r) throw new Error(`no route ${method} ${path}`);
    const m = r.re.exec(path)!;
    let status = 200, out: any;
    const res: any = { status(s: number) { status = s; return res; }, json(j: any) { out = j; return res; }, set() { return res; } };
    await r.h({ user: { id: user, displayName: names[user], role: "parent" }, body: body ?? {}, query: Object.fromEntries(new URLSearchParams(qs || "")), params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) }, res);
    await new Promise((ok) => setTimeout(ok, 5));
    return { status, body: out };
  };
  return { call, kv, pushes };
}

test("share a list with a person to edit, and a Chat team to view; a stale save gets the newest copy", async () => {
  const { call, kv, pushes } = harness();
  // A Chat team (server/teamChat.ts keeps them under "tc:"): Cy and Di.
  await kv.set("tc:team:crew1", { id: "crew1", name: "Crew", color: "#123456", members: [{ id: 3, name: "Cy" }, { id: 4, name: "Di" }] });
  for (const u of [3, 4]) await kv.set(`tc:me:${u}`, { teams: ["crew1"], chats: [] });
  const made = await call(1, "POST", "/api/collab", { kind: "list", hub: "life", title: "Groceries", data: { tasks: [{ id: "a", title: "Milk" }] } });
  const id = made.body.item.id;
  assert.equal(made.body.item.access, "owner");
  assert.equal((await call(2, "GET", `/api/collab/${id}`)).status, 404, "not shared yet");
  await call(1, "POST", `/api/collab/${id}/people`, { who: "bo", level: "edit" });
  await call(1, "POST", `/api/collab/${id}/teams`, { teamId: "crew1", level: "view" }).then((r) => assert.equal(r.status, 404, "Ann isn't in that team"));
  await kv.set("tc:me:1", { teams: ["crew1"], chats: [] });
  await kv.set("tc:team:crew1", { id: "crew1", name: "Crew", color: "#123456", members: [{ id: 1, name: "Ann" }, { id: 3, name: "Cy" }, { id: 4, name: "Di" }] });
  assert.equal((await call(1, "POST", `/api/collab/${id}/teams`, { teamId: "crew1", level: "view" })).status, 200);
  assert.ok(pushes.some((p) => p.to === 2 && /shared a list with you/.test(p.title)) && pushes.some((p) => p.to === 3 && /with Crew/.test(p.title)));
  // Bo sees it in his list and edits it; Cy (team, view only) can't.
  assert.deepEqual((await call(2, "GET", "/api/collab?kind=list&hub=family")).body.items.map((i: any) => [i.title, i.access]), [["Groceries", "edit"]], "LifeHub's shared things show in FamilyHub too");
  assert.deepEqual((await call(2, "GET", "/api/collab?kind=list&hub=work")).body.items, [], "but not in WorkHub");
  const saved = await call(2, "PUT", `/api/collab/${id}`, { rev: 1 + 3, data: { tasks: [{ id: "a", title: "Milk", done: true, doneBy: 2 }] } });
  assert.equal(saved.status, 409, "made on an old version");
  const rev = saved.body.item.rev;
  const ok = await call(2, "PUT", `/api/collab/${id}`, { rev, data: { tasks: [{ id: "a", title: "Milk", done: true, doneBy: 2 }] } });
  assert.equal(ok.body.item.rev, rev + 1);
  assert.equal(ok.body.item.activity[0].text, "checked off “Milk”");
  assert.equal((await call(3, "PUT", `/api/collab/${id}`, { rev: rev + 1, data: { tasks: [] } })).status, 403, "view only");
  // Comments with @mentions, by anyone on it (viewers too).
  const c = await call(3, "POST", `/api/collab/${id}/comments`, { text: "@Bo can you grab bread?", target: "a" });
  assert.deepEqual(c.body.item.comments.map((x: any) => [x.name, x.mentions, x.target]), [["Cy", [2], "a"]]);
  assert.ok(pushes.some((p) => p.to === 2 && p.title === "Cy mentioned you"));
  // Leaving, and the owner deleting it for everyone.
  assert.deepEqual((await call(2, "DELETE", `/api/collab/${id}/people/2`)).body, { ok: true });
  assert.equal((await call(2, "GET", `/api/collab/${id}`)).status, 404);
  assert.equal((await call(3, "DELETE", `/api/collab/${id}`)).status, 403);
  assert.equal((await call(1, "DELETE", `/api/collab/${id}`)).status, 200);
  assert.deepEqual((await call(3, "GET", "/api/collab")).body.items, []);
});

test("the Business Hub is gone, and sharing is wired into the app and every hub's plugins", () => {
  for (const p of ["client/src/pages/BusinessHub.tsx", "client/src/lib/business.ts", "server/business", "shared/business"]) assert.ok(!existsSync(p), p);
  assert.ok(!/businesshub/.test(read("client/src/App.tsx")) && !/businesshub/.test(read("shared/todoNativeRoutes.ts")));
  assert.ok(!/For my business/.test(read("client/src/pages/NativeSignIn.tsx")) && !/For my business/.test(read("client/src/pages/SignIn.tsx")));
  assert.match(read("server/routes.ts"), /registerCollabRoutes\(app, authMiddleware, \{/);
  assert.match(read("client/src/lib/collab.ts"), /export function useCollab/);
  for (const [file, kind] of [["client/src/components/teacher-hub/HubTasks.tsx", "list"], ["client/src/components/family-hub/Notes.tsx", "note"], ["client/src/components/family-hub/FamilyCalendar.tsx", "calendar"], ["client/src/components/pro/apps/work.tsx", "board"]]) {
    assert.match(read(file), new RegExp(`<SharedSection[^>]*kind="${kind}"`), `${file}: shared ${kind}s`);
  }
});

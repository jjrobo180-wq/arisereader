// Arise Business Hub, part 2 (Dec 12, 2026): pages and docs as their own rows, versions, trash, and sharing with
// people, teams, free guests and read-only links.
import test from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import assert from "node:assert/strict";
import { accessTo, canShareAt, chainOf, generalOf, type AccessItem, type AccessShare } from "../shared/business/access";
import { cleanItemHtml, inTrash, makesLoop } from "../shared/business/items";
import { memoryBizDb } from "../server/business/db";
import { registerBusinessRoutes, startBusiness } from "../server/business/workspaces";
import { registerBusinessItemRoutes } from "../server/business/items";

const NOW = Date.parse("2026-12-12T12:00:00Z");
const item = (id: string, parent: string | null, by = 1, general: AccessItem["general"] = null): AccessItem => ({ id, parent_id: parent, created_by: by, general });
const share = (object_id: string, to: Partial<AccessShare>): AccessShare => ({ object_id, to_kind: "user", to_user: null, to_team: null, level: "view", expires_at: null, ...to });

test("access: owners and admins see everything, the maker has full access, everyone else gets general access", () => {
  const byId = new Map([item("p", null, 1), item("d", "p", 1), item("x", null, 5, "none")].map((i) => [i.id, i]));
  const chain = (id: string) => chainOf(id, byId);
  const m = (userId: number, role: any, perms?: any) => ({ userId, role, perms, status: "active" });
  assert.equal(accessTo(m(1, "owner"), chain("x"), [], [], NOW), "full");
  assert.equal(accessTo(m(2, "admin"), chain("x"), [], [], NOW), "full");
  assert.equal(accessTo(m(5, "member"), chain("x"), [], [], NOW), "full", "the maker");
  assert.equal(accessTo(m(3, "member"), chain("d"), [], [], NOW), "edit", "everyone at the company can edit by default");
  assert.equal(accessTo(m(3, "member"), chain("x"), [], [], NOW), "none", "a private item");
  assert.equal(accessTo(m(3, "member", { add: ["projects.seeAll"], remove: [] }), chain("x"), [], [], NOW), "view", "see every project");
  assert.equal(accessTo(m(3, "member"), chain("x"), [share("x", { to_kind: "team", to_team: "t1", level: "edit" })], ["t1"], NOW), "edit", "shared with my team");
  assert.equal(accessTo(m(3, "member"), chain("x"), [share("x", { to_user: 3, level: "comment", expires_at: "2026-12-01T00:00:00Z" })], [], NOW), "none", "an expired share counts for nothing");
  assert.equal(accessTo({ ...m(3, "member"), status: "removed" }, chain("d"), [], [], NOW), "none");
  // Guests: only what's shared with them, and inherited from what it's inside.
  assert.equal(accessTo(m(9, "guest"), chain("d"), [], [], NOW), "none", "never general access");
  assert.equal(accessTo(m(9, "guest"), chain("d"), [share("p", { to_user: 9, level: "comment" })], [], NOW), "comment", "sharing a project shares what's in it");
  assert.equal(accessTo(m(9, "guest"), chain("d"), [share("p", { to_kind: "team", to_team: "t1", level: "edit" })], ["t1"], NOW), "none", "never through a team");
  // General access is inherited unless set.
  const priv = new Map([item("p", null, 1, "view"), item("d", "p", 1), item("e", "p", 1, "edit")].map((i) => [i.id, i]));
  assert.equal(generalOf(chainOf("d", priv)), "view");
  assert.equal(generalOf(chainOf("e", priv)), "edit");
  assert.ok(canShareAt("full", "edit") && canShareAt("edit", "edit") && !canShareAt("comment", "view"));
});

test("pages are cleaned, loops and the trash are caught", () => {
  assert.equal(cleanItemHtml('<p>Hi<script>alert(1)</script><img src="x" onerror="y"></p>'), "<p>Hi</p>");
  assert.equal(cleanItemHtml("x".repeat(900_000)), null, "too long is turned back, never cut short");
  const byId = new Map([{ id: "a", parent_id: null, deleted_at: null }, { id: "b", parent_id: "a", deleted_at: null }, { id: "c", parent_id: "b", deleted_at: null }].map((i) => [i.id, i as any]));
  assert.ok(makesLoop("a", "c", byId) && !makesLoop("c", "a", byId));
  byId.get("a")!.deleted_at = "2026-12-12";
  assert.ok(inTrash("c", byId), "what's inside goes to the trash with it");
});

function harness() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const db = memoryBizDb();
  let clock = NOW;
  const emails: Record<number, string> = { 1: "boss@shop.com", 2: "ann@shop.com", 3: "bo@shop.com", 4: "cy@client.com" };
  const sent: string[] = [];
  const deps = { db, origin: "https://arisetodo.com", now: () => clock, people: async (ids: number[]) => new Map(ids.map((i) => [i, { name: `Person ${i}`, email: emails[i] ?? null }])), sendInvite: async (to: string) => { sent.push(to); return true; } };
  registerBusinessRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, deps);
  registerBusinessItemRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, deps);
  async function call(user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}, query: Record<string, string> = {}) {
    const h = routes.get(`${method} ${path}`);
    assert.ok(h, `no route ${method} ${path}`);
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    await h![h!.length - 1]({ user: user ? { id: user } : undefined, body, params, query, headers: {}, ip: `10.0.0.${user}` }, res);
    return { status, data };
  }
  async function company() {
    const ws = await startBusiness(db, 1, "Shop");
    for (const u of [2, 3]) {
      const inv = await call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "member" }, { id: ws.id });
      await call(u, "POST", "/api/business/invites/:code/accept", undefined, { code: inv.data.code });
    }
    return ws.id;
  }
  return { db, call, company, sent, tick: (ms: number) => { clock += ms; } };
}
const W = "/api/business/workspaces/:id/items";

test("pages: make, edit over the version seen, a stale save is turned back, and versions can be put back", async () => {
  const h = harness();
  const id = await h.company();
  const made = await h.call(1, "POST", W, { kind: "page", title: "Handbook", html: "<h1>Welcome</h1><script>x</script>" }, { id });
  assert.equal(made.status, 200);
  const page = made.data.item;
  assert.deepEqual([page.title, page.body.html, page.version, page.level, page.generalNow], ["Handbook", "<h1>Welcome</h1>", 1, "full", "edit"]);
  const list = await h.call(2, "GET", W, undefined, { id });
  assert.deepEqual(list.data.items.map((i: any) => [i.title, i.level]), [["Handbook", "edit"]], "everyone at the company can edit it");
  const saved = await h.call(2, "PATCH", `${W}/:oid`, { title: "Staff handbook", html: "<p>v2</p>", baseVersion: 1 }, { id, oid: page.id });
  assert.equal(saved.data.item.version, 2);
  const stale = await h.call(3, "PATCH", `${W}/:oid`, { html: "<p>mine</p>", baseVersion: 1 }, { id, oid: page.id });
  assert.equal(stale.status, 409, "someone else saved in between");
  assert.equal(stale.data.item.body.html, "<p>v2</p>", "and is shown what's there now");
  const versions = await h.call(3, "GET", `${W}/:oid/versions`, undefined, { id, oid: page.id });
  assert.deepEqual(versions.data.versions.map((v: any) => [v.version, v.title]), [[1, "Handbook"]]);
  const back = await h.call(3, "POST", `${W}/:oid/versions/:v/restore`, undefined, { id, oid: page.id, v: "1" });
  assert.deepEqual([back.data.item.version, back.data.item.title, back.data.item.body.html], [3, "Handbook", "<h1>Welcome</h1>"], "put back as a new version");
  assert.equal((await h.call(3, "GET", `${W}/:oid/versions`, undefined, { id, oid: page.id })).data.versions.length, 2, "nothing is lost");
  // Inside a page, and no loops.
  const child = await h.call(2, "POST", W, { kind: "page", title: "Holidays", parentId: page.id }, { id });
  assert.equal(child.data.item.parentId, page.id);
  assert.equal((await h.call(1, "PATCH", `${W}/:oid`, { parentId: child.data.item.id }, { id, oid: page.id })).status, 400);
});

test("private pages, sharing with a person and a team, and who may change sharing", async () => {
  const h = harness();
  const id = await h.company();
  const made = await h.call(2, "POST", W, { kind: "doc", title: "Pricing ideas", general: "none" }, { id });
  const oid = made.data.item.id;
  assert.deepEqual((await h.call(3, "GET", W, undefined, { id })).data.items, [], "a private doc isn't listed for others");
  assert.equal((await h.call(3, "GET", `${W}/:oid`, undefined, { id, oid })).status, 404);
  assert.equal((await h.call(1, "GET", `${W}/:oid`, undefined, { id, oid })).data.item.level, "full", "the owner sees everything");
  const shared = await h.call(2, "POST", `${W}/:oid/shares`, { to: { userId: 3 }, level: "view" }, { id, oid });
  assert.deepEqual(shared.data.item.shares.map((s: any) => [s.to, s.userId, s.level]), [["user", 3, "view"]]);
  assert.equal((await h.call(3, "GET", `${W}/:oid`, undefined, { id, oid })).data.item.level, "view");
  assert.equal((await h.call(3, "PATCH", `${W}/:oid`, { html: "<p>x</p>", baseVersion: 1 }, { id, oid })).status, 403);
  assert.equal((await h.call(3, "POST", `${W}/:oid/shares`, { to: { userId: 1 }, level: "view" }, { id, oid })).status, 403, "viewers can't share");
  // A team.
  const teamed = await h.call(1, "POST", "/api/business/workspaces/:id/teams", { name: "Sales" }, { id });
  const team = teamed.data.workspace.teams[0].id;
  await h.call(1, "PUT", "/api/business/workspaces/:id/teams/:teamId/members", { userId: 3 }, { id, teamId: team });
  await h.call(2, "POST", `${W}/:oid/shares`, { to: { teamId: team }, level: "edit" }, { id, oid });
  assert.equal((await h.call(3, "GET", `${W}/:oid`, undefined, { id, oid })).data.item.level, "edit", "the team's share is higher");
  assert.equal((await h.call(3, "PATCH", `${W}/:oid`, { general: "edit" }, { id, oid })).status, 403, "only full access changes who can see it");
  // Removing the team share.
  const view = await h.call(2, "GET", `${W}/:oid`, undefined, { id, oid });
  const teamShare = view.data.item.shares.find((s: any) => s.to === "team");
  await h.call(2, "DELETE", `${W}/:oid/shares/:sid`, undefined, { id, oid, sid: teamShare.id });
  assert.equal((await h.call(3, "GET", `${W}/:oid`, undefined, { id, oid })).data.item.level, "view");
});

test("guests: invited to one doc by email, they see only that doc and can't share or make things", async () => {
  const h = harness();
  const id = await h.company();
  const doc = (await h.call(2, "POST", W, { kind: "doc", title: "Quote for Cy" }, { id })).data.item;
  await h.call(2, "POST", W, { kind: "doc", title: "Internal notes" }, { id });
  const asked = await h.call(2, "POST", `${W}/:oid/shares`, { to: { email: "cy@client.com" }, level: "comment" }, { id, oid: doc.id });
  assert.equal(asked.status, 200);
  assert.equal(asked.data.invited.emailed, true);
  assert.deepEqual(h.sent, ["cy@client.com"]);
  const code = asked.data.invited.link.split("join=")[1];
  const preview = await h.call(4, "GET", "/api/business/invites/:code", undefined, { code });
  assert.deepEqual(preview.data.item, { title: "Quote for Cy", kind: "doc" }, "the invite says what's shared");
  await h.call(4, "POST", "/api/business/invites/:code/accept", undefined, { code });
  const mine = await h.call(4, "GET", W, undefined, { id });
  assert.deepEqual(mine.data.items.map((i: any) => [i.title, i.level]), [["Quote for Cy", "comment"]], "only the shared doc");
  const opened = await h.call(4, "GET", `${W}/:oid`, undefined, { id, oid: doc.id });
  assert.deepEqual(opened.data.item.shares, [], "a guest doesn't see who else it's shared with");
  assert.equal((await h.call(4, "POST", `${W}/:oid/shares`, { to: { userId: 3 }, level: "view" }, { id, oid: doc.id })).status, 403);
  assert.equal((await h.call(4, "POST", W, { kind: "page", title: "Mine" }, { id })).status, 403, "guests don't make things at the top");
  // Sharing by email with someone already in the company shares it with them, no invite.
  const known = await h.call(2, "POST", `${W}/:oid/shares`, { to: { email: "BO@shop.com" }, level: "edit" }, { id, oid: doc.id });
  assert.equal(known.data.invited, undefined);
  assert.ok(known.data.item.shares.some((s: any) => s.userId === 3 && s.level === "edit"));
});

test("links: anyone with the link can view, with a password and an end date; the trash turns it off", async () => {
  const h = harness();
  const id = await h.company();
  const page = (await h.call(2, "POST", W, { kind: "page", title: "Menu", html: "<p>Tacos</p>" }, { id })).data.item;
  assert.equal((await h.call(2, "POST", `${W}/:oid/shares`, { to: { link: true }, level: "edit" }, { id, oid: page.id })).status, 403, "members can't share outside");
  const made = await h.call(1, "POST", `${W}/:oid/shares`, { to: { link: true }, password: "taco", expiresAt: "2026-12-20T00:00:00Z" }, { id, oid: page.id });
  const link = made.data.item.shares.find((s: any) => s.to === "link");
  assert.equal(link.level, "view", "links are view only");
  assert.ok(link.hasPassword);
  const token = link.link.split("/bshare/")[1];
  assert.equal((await h.call(0, "POST", "/api/business/links/:token", {}, { token })).status, 401);
  assert.equal((await h.call(0, "POST", "/api/business/links/:token", { password: "nope" }, { token })).status, 401);
  const ok = await h.call(0, "POST", "/api/business/links/:token", { password: "taco" }, { token });
  assert.deepEqual([ok.status, ok.data.title, ok.data.html, ok.data.workspace], [200, "Menu", "<p>Tacos</p>", "Shop"]);
  h.tick(9 * 86_400_000);
  assert.equal((await h.call(0, "POST", "/api/business/links/:token", { password: "taco" }, { token })).status, 410, "past its end date");
  // Trash and back.
  assert.equal((await h.call(3, "DELETE", `${W}/:oid`, undefined, { id, oid: page.id })).status, 403, "members delete only what they made");
  assert.equal((await h.call(2, "DELETE", `${W}/:oid`, undefined, { id, oid: page.id })).status, 200);
  assert.deepEqual((await h.call(3, "GET", W, undefined, { id })).data.items, []);
  assert.deepEqual((await h.call(2, "GET", W, undefined, { id }, { trash: "1" })).data.items.map((i: any) => i.title), ["Menu"]);
  assert.equal((await h.call(2, "POST", `${W}/:oid/restore`, undefined, { id, oid: page.id })).status, 200);
  assert.equal((await h.call(3, "GET", W, undefined, { id })).data.items.length, 1);
});

test("the hub has Docs & Wiki, its editor saves over the version seen, and share links open without an account", () => {
  const read = (p: string) => require("node:fs").readFileSync(p, "utf8") as string;
  const hub = read("client/src/pages/BusinessHub.tsx");
  assert.match(hub, /id: "docs", label: "Docs"/);
  assert.match(read("client/src/components/business/BizPeople.tsx"), /ws\.me\.role !== "guest" && <div role="tablist"/, "guests have no Teams");
  const page = read("client/src/components/business/BizPage.tsx");
  assert.match(page, /baseVersion: overVersion \?\? sent\.version/, "a save names the version it was made over");
  assert.match(page, /Someone else changed this page/, "and a turned-back save asks whose version to keep");
  assert.match(page, /useRichEditor\(/, "the same editor as Notes");
  assert.match(read("client/src/components/business/BizShare.tsx"), /As a free guest, to just this/);
  assert.match(read("client/src/App.tsx"), /path="\/bshare\/:token"/);
  assert.match(read("client/src/pages/BizSharePage.tsx"), /sanitizeHtml\(page\.html\)/);
});

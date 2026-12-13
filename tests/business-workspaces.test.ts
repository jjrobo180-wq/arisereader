// Arise Business Hub, slice 1 (Dec 12, 2026): companies, roles with custom permissions, teams and invites.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { can, canEditPerms, canInvite, canRemove, canSetRole, canTransfer, permsOf, rolesYouCanGive, tidyEdits, type BizActor } from "../shared/business/roles";
import { cleanInviteCode, inviteLink, inviteOpen, isBizId, makeBizId, makeInviteCode } from "../shared/business/types";
import { memoryBizDb } from "../server/business/db";
import { registerBusinessRoutes, startBusiness, inBusiness } from "../server/business/workspaces";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const A = (userId: number, role: BizActor["role"], perms?: BizActor["perms"]): BizActor => ({ userId, role, perms, status: "active" });

test("roles: the owner has everything, a guest nothing, an admin everything but billing", () => {
  assert.equal(permsOf(A(1, "owner", { add: [], remove: ["billing", "members.manage"] })).size, 10, "the owner's powers can't be taken away");
  assert.equal(permsOf(A(2, "guest", { add: ["projects.seeAll", "members.manage"], remove: [] })).size, 0, "a guest gets no workspace powers, whatever is added");
  assert.ok(can(A(3, "admin"), "members.manage"));
  assert.ok(!can(A(3, "admin"), "billing"));
  assert.ok(can(A(4, "manager"), "members.invite") && !can(A(4, "manager"), "members.manage"));
  assert.ok(can(A(5, "member"), "projects.create") && !can(A(5, "member"), "members.invite"));
  assert.ok(can(A(5, "member", { add: ["projects.seeAll"], remove: [] }), "projects.seeAll"), "custom permissions add a power");
  assert.ok(!can(A(4, "manager", { add: [], remove: ["share.outside"] }), "share.outside"), "and take one away");
  assert.ok(!can({ ...A(3, "admin"), status: "removed" }, "members.manage"), "someone removed has no powers");
  assert.deepEqual(tidyEdits("manager", { add: ["members.invite", "projects.seeAll"], remove: ["billing", "share.outside"] }), { add: ["projects.seeAll"], remove: ["share.outside"] });
});

test("roles: nobody changes their own role, the owner, or anyone at or above them", () => {
  const owner = A(1, "owner"), admin = A(2, "admin"), admin2 = A(22, "admin"), manager = A(3, "manager"), member = A(4, "member");
  assert.ok(canSetRole(owner, member, "admin"), "the owner can make admins");
  assert.ok(!canSetRole(owner, member, "owner"), "ownership moves only by transfer");
  assert.ok(!canSetRole(admin, admin, "member"), "not your own role");
  assert.ok(!canSetRole(admin, owner, "member"), "not the owner's");
  assert.ok(!canSetRole(admin, admin2, "member"), "not someone at your level");
  assert.ok(canSetRole(admin, member, "manager"));
  assert.ok(!canSetRole(admin, member, "admin"), "only roles under your own");
  assert.ok(!canSetRole(manager, member, "guest"), "managers can't change roles");
  assert.ok(canSetRole(A(3, "manager", { add: ["members.manage"], remove: [] }), member, "guest"), "unless they were given that power");
  // Powers.
  assert.ok(canEditPerms(admin, member, { add: ["projects.seeAll"], remove: [] }));
  assert.ok(!canEditPerms(admin, member, { add: ["billing"], remove: [] }), "billing is the owner's to give");
  assert.ok(canEditPerms(owner, member, { add: ["billing"], remove: [] }));
  const limited = A(2, "admin", { add: [], remove: ["share.outside"] });
  assert.ok(!canEditPerms(limited, member, { add: ["share.outside"], remove: [] }), "only powers you have yourself");
  assert.ok(!canEditPerms(admin, A(9, "guest"), { add: ["projects.create"], remove: [] }), "guests have no powers to edit");
  // Removing and transfer.
  assert.ok(canRemove(member, member), "anyone can leave");
  assert.ok(!canRemove(owner, owner), "except the owner, who hands it on first");
  assert.ok(canRemove(admin, manager) && !canRemove(manager, member));
  assert.ok(canTransfer(owner, admin) && !canTransfer(owner, A(9, "guest")) && !canTransfer(admin, member));
  // Invites.
  assert.deepEqual(rolesYouCanGive(owner), ["admin", "manager", "member", "guest"]);
  assert.deepEqual(rolesYouCanGive(manager), ["member", "guest"]);
  assert.deepEqual(rolesYouCanGive(member), ["guest"], "members can bring in free guests");
  assert.ok(!canInvite(A(9, "guest"), "guest"));
});

test("ids and invite codes", () => {
  const w = makeBizId("w"), t = makeBizId("t");
  assert.ok(isBizId(w, "w") && isBizId(t, "t") && !isBizId(w, "t"));
  const c = makeInviteCode();
  assert.equal(cleanInviteCode(` ${c.slice(0, 5).toLowerCase()}-${c.slice(5)} `), c);
  assert.equal(cleanInviteCode("ABCDEFGH10"), null, "no look-alike characters");
  assert.equal(inviteLink("https://arisetodo.com/", c), `https://arisetodo.com/app#/businesshub?join=${c}`);
  const now = Date.parse("2026-12-12T12:00:00Z");
  assert.ok(inviteOpen({ revoked: false, uses: 0, max_uses: 1, expires_at: "2026-12-13T00:00:00Z" }, now));
  assert.ok(!inviteOpen({ revoked: false, uses: 1, max_uses: 1, expires_at: "2026-12-13T00:00:00Z" }, now));
  assert.ok(!inviteOpen({ revoked: false, uses: 0, max_uses: 1, expires_at: "2026-12-11T00:00:00Z" }, now));
  assert.ok(!inviteOpen({ revoked: true, uses: 0, max_uses: 1, expires_at: "2026-12-13T00:00:00Z" }, now));
});

function harness() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const db = memoryBizDb();
  let clock = Date.parse("2026-12-12T12:00:00Z");
  const sent: { to: string; link: string }[] = [];
  const emails: Record<number, string> = { 1: "boss@shop.com", 2: "ann@shop.com", 3: "bo@shop.com", 4: "cy@client.com", 5: "di@shop.com", 9: "admin@arise.com" };
  registerBusinessRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, {
    db, origin: "https://arisetodo.com", now: () => clock,
    people: async (ids) => new Map(ids.map((i) => [i, { name: `Person ${i}`, email: emails[i] ?? null }])),
    sendInvite: async (to, info) => { sent.push({ to, link: info.link }); return true; },
  });
  async function call(user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
    const h = routes.get(`${method} ${path}`);
    assert.ok(h, `no route ${method} ${path}`);
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    const { adminPreview, ...onUser } = extra;
    await h![h!.length - 1]({ user: { id: user, ...onUser }, adminPreview, body, params, query: {}, headers: {}, ip: `10.0.0.${user}`, socket: {} }, res);
    return { status, data };
  }
  return { db, call, sent, tick: (ms: number) => { clock += ms; } };
}

test("only business accounts get the hub: signing up as a business makes the workspace, personal accounts get none", async () => {
  const h = harness();
  const ws = await startBusiness(h.db, 1, "  Bright   Cleaning Co  ");
  assert.equal(ws.name, "Bright Cleaning Co");
  assert.ok(await inBusiness(h.db, 1));
  assert.ok(!(await inBusiness(h.db, 2)));
  const boss = await h.call(1, "GET", "/api/business/me");
  assert.deepEqual(boss.data.workspaces.map((w: any) => [w.name, w.role]), [["Bright Cleaning Co", "owner"]]);
  assert.equal(boss.data.canStart, true, "a business owner can start a second company");
  const personal = await h.call(2, "GET", "/api/business/me");
  assert.deepEqual(personal.data, { workspaces: [], canStart: false });
  const tried = await h.call(2, "POST", "/api/business/workspaces", { name: "Side gig" });
  assert.equal(tried.status, 403);
  assert.equal(tried.data.code, "not_business");
  assert.equal((await h.call(9, "POST", "/api/business/workspaces", { name: "Test Co" }, {}, { isAdmin: true })).status, 200, "the site admin can make one to test");
  assert.equal((await h.call(1, "GET", "/api/business/workspaces/:id", undefined, { id: ws.id }, { adminPreview: true })).status, 403, "never from an admin preview");
});

test("invites: a link joins people with its role and teams; members can't hand out roles above their own", async () => {
  const h = harness();
  const ws = await startBusiness(h.db, 1, "Bright Cleaning Co");
  const id = ws.id;
  // A team first, so the invite can put people in it.
  const teamed = await h.call(1, "POST", "/api/business/workspaces/:id/teams", { name: "Crew A" }, { id });
  const crew = teamed.data.workspace.teams[0];
  assert.equal(crew.name, "Crew A");
  const made = await h.call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "member", teamIds: [crew.id, "tbogusbogusbog"] }, { id });
  assert.equal(made.status, 200);
  assert.match(made.data.link, /#\/businesshub\?join=[A-Z2-9]{10}$/);
  const code = made.data.code;
  // Someone outside can't read the workspace.
  assert.equal((await h.call(2, "GET", "/api/business/workspaces/:id", undefined, { id })).status, 404);
  const preview = await h.call(2, "GET", "/api/business/invites/:code", undefined, { code });
  assert.deepEqual([preview.data.workspace.name, preview.data.role, preview.data.from, preview.data.already], ["Bright Cleaning Co", "member", "Person 1", false]);
  const joined = await h.call(2, "POST", "/api/business/invites/:code/accept", undefined, { code });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.workspace.me.role, "member");
  assert.deepEqual(joined.data.workspace.teams[0].members, [{ userId: 2, lead: false }], "the invite put them in its team");
  assert.deepEqual(joined.data.workspace.invites, [], "a member doesn't see the company's invites");
  assert.equal((await h.call(2, "POST", "/api/business/invites/:code/accept", undefined, { code })).status, 200, "joining twice is fine");
  assert.equal((await h.call(2, "GET", "/api/business/me")).data.workspaces.length, 1, "an invited person has the hub now");
  // A member can't invite managers, but can bring in a free guest.
  assert.equal((await h.call(2, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "manager" }, { id })).status, 403);
  const guestInvite = await h.call(2, "POST", "/api/business/workspaces/:id/invites", { email: "cy@client.com", role: "guest" }, { id });
  assert.equal(guestInvite.status, 200);
  assert.equal(guestInvite.data.emailed, true);
  assert.deepEqual(h.sent.map((s) => s.to), ["cy@client.com"]);
  assert.deepEqual(guestInvite.data.workspace.invites.map((i: any) => i.email), ["cy@client.com"], "they see the invites they sent");
  // The guest joins and sees only themselves and the owner: no directory, no teams.
  const guest = await h.call(4, "POST", "/api/business/invites/:code/accept", undefined, { code: guestInvite.data.code });
  assert.equal(guest.data.workspace.me.role, "guest");
  assert.deepEqual(guest.data.workspace.people.map((p: any) => p.userId).sort(), [1, 4]);
  assert.deepEqual(guest.data.workspace.teams, []);
  assert.equal(guest.data.workspace.people.find((p: any) => p.userId === 1).email, null, "a guest isn't shown emails");
  // An emailed invite works once.
  assert.equal((await h.call(5, "POST", "/api/business/invites/:code/accept", undefined, { code: guestInvite.data.code })).status, 410);
  // Inviting someone already in it.
  assert.equal((await h.call(1, "POST", "/api/business/workspaces/:id/invites", { email: "ANN@shop.com", role: "member" }, { id })).status, 409);
});

test("invites run out, can be cancelled, and wrong codes are limited", async () => {
  const h = harness();
  const ws = await startBusiness(h.db, 1, "Shop");
  const made = await h.call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "member" }, { id: ws.id });
  h.tick(8 * 86_400_000);
  assert.equal((await h.call(2, "POST", "/api/business/invites/:code/accept", undefined, { code: made.data.code })).status, 410, "a link lasts 7 days");
  const again = await h.call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "member" }, { id: ws.id });
  assert.equal((await h.call(1, "DELETE", "/api/business/workspaces/:id/invites/:code", undefined, { id: ws.id, code: again.data.code })).status, 200);
  assert.equal((await h.call(2, "POST", "/api/business/invites/:code/accept", undefined, { code: again.data.code })).status, 410, "a cancelled invite doesn't work");
  for (let i = 0; i < 10; i++) assert.equal((await h.call(3, "GET", "/api/business/invites/:code", undefined, { code: "ABCDEFGHJK" })).status, 404);
  assert.equal((await h.call(3, "GET", "/api/business/invites/:code", undefined, { code: again.data.code })).status, 429, "too many wrong codes have to wait");
});

test("people: roles, custom permissions, titles, removing, leaving and handing the company on", async () => {
  const h = harness();
  const ws = await startBusiness(h.db, 1, "Shop");
  const id = ws.id;
  for (const u of [2, 3]) {
    const inv = await h.call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "member" }, { id });
    await h.call(u, "POST", "/api/business/invites/:code/accept", undefined, { code: inv.data.code });
  }
  const promoted = await h.call(1, "PATCH", "/api/business/workspaces/:id/members/:userId", { role: "manager", title: "Crew lead" }, { id, userId: "2" });
  const ann = promoted.data.workspace.people.find((p: any) => p.userId === 2);
  assert.deepEqual([ann.role, ann.title], ["manager", "Crew lead"]);
  // The manager can't change roles, or their own.
  assert.equal((await h.call(2, "PATCH", "/api/business/workspaces/:id/members/:userId", { role: "admin" }, { id, userId: "2" })).status, 403);
  assert.equal((await h.call(2, "PATCH", "/api/business/workspaces/:id/members/:userId", { role: "guest" }, { id, userId: "3" })).status, 403);
  // Custom permissions: the owner lets Bo see every project.
  const custom = await h.call(1, "PATCH", "/api/business/workspaces/:id/members/:userId", { perms: { add: ["projects.seeAll"], remove: [] } }, { id, userId: "3" });
  assert.deepEqual(custom.data.workspace.people.find((p: any) => p.userId === 3).perms, { add: ["projects.seeAll"], remove: [] });
  const bo = await h.call(3, "GET", "/api/business/workspaces/:id", undefined, { id });
  assert.ok(bo.data.workspace.me.perms.includes("projects.seeAll"));
  // Anyone can change their own title.
  assert.equal((await h.call(3, "PATCH", "/api/business/workspaces/:id/members/:userId", { title: "Cleaner" }, { id, userId: "3" })).status, 200);
  assert.equal((await h.call(3, "PATCH", "/api/business/workspaces/:id/members/:userId", { title: "Boss" }, { id, userId: "2" })).status, 403);
  // The owner can't be removed; a member can leave; the workspace disappears from their hub.
  assert.equal((await h.call(2, "DELETE", "/api/business/workspaces/:id/members/:userId", undefined, { id, userId: "1" })).status, 403);
  assert.deepEqual((await h.call(3, "DELETE", "/api/business/workspaces/:id/members/:userId", undefined, { id, userId: "3" })).data, { left: true });
  assert.equal((await h.call(3, "GET", "/api/business/me")).data.workspaces.length, 0);
  assert.equal((await h.call(3, "GET", "/api/business/workspaces/:id", undefined, { id })).status, 404);
  // Handing the company on.
  const handed = await h.call(1, "POST", "/api/business/workspaces/:id/transfer", { userId: 2 }, { id });
  assert.equal(handed.data.workspace.ownerId, 2);
  assert.equal(handed.data.workspace.me.role, "admin");
  assert.equal((await h.call(1, "DELETE", "/api/business/workspaces/:id", { name: "Shop" }, { id })).status, 403, "only the owner deletes it");
  assert.equal((await h.call(2, "DELETE", "/api/business/workspaces/:id", { name: "nope" }, { id })).status, 400, "after typing its name");
  assert.equal((await h.call(2, "DELETE", "/api/business/workspaces/:id", { name: "shop" }, { id })).status, 200);
  assert.equal(h.db.rows.biz_members.length, 0);
});

test("teams: make, rename, add people and leads, keep guests out, delete", async () => {
  const h = harness();
  const ws = await startBusiness(h.db, 1, "Shop");
  const id = ws.id;
  const inv = await h.call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "member" }, { id });
  await h.call(2, "POST", "/api/business/invites/:code/accept", undefined, { code: inv.data.code });
  const g = await h.call(1, "POST", "/api/business/workspaces/:id/invites", { link: true, role: "guest" }, { id });
  await h.call(4, "POST", "/api/business/invites/:code/accept", undefined, { code: g.data.code });
  assert.equal((await h.call(2, "POST", "/api/business/workspaces/:id/teams", { name: "Sales" }, { id })).status, 403, "members don't make teams");
  const made = await h.call(1, "POST", "/api/business/workspaces/:id/teams", { name: "Sales" }, { id });
  const team = made.data.workspace.teams[0];
  assert.equal((await h.call(1, "POST", "/api/business/workspaces/:id/teams", { name: "sales" }, { id })).status, 409);
  await h.call(1, "PATCH", "/api/business/workspaces/:id/teams/:teamId", { name: "Sales & Service" }, { id, teamId: team.id });
  const added = await h.call(1, "PUT", "/api/business/workspaces/:id/teams/:teamId/members", { userId: 2, lead: true }, { id, teamId: team.id });
  assert.deepEqual(added.data.workspace.teams[0], { id: team.id, name: "Sales & Service", color: team.color, members: [{ userId: 2, lead: true }] });
  assert.deepEqual(added.data.workspace.people.find((p: any) => p.userId === 2).teams, [team.id]);
  assert.equal((await h.call(1, "PUT", "/api/business/workspaces/:id/teams/:teamId/members", { userId: 4 }, { id, teamId: team.id })).status, 400, "guests aren't put in teams");
  // Making someone a guest takes them off their teams.
  const guested = await h.call(1, "PATCH", "/api/business/workspaces/:id/members/:userId", { role: "guest" }, { id, userId: "2" });
  assert.deepEqual(guested.data.workspace.teams[0].members, []);
  const gone = await h.call(1, "DELETE", "/api/business/workspaces/:id/teams/:teamId", undefined, { id, teamId: team.id });
  assert.deepEqual(gone.data.workspace.teams, []);
});

test("the tables are server-only, and the hub is wired into sign-up, the switcher and the app", () => {
  const sql = read("migrations/business_suite.sql");
  for (const t of ["biz_workspaces", "biz_members", "biz_invites", "biz_teams", "biz_team_members"]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${t}`), t);
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), `${t} has row level security (no browser access)`);
  }
  assert.match(read("server/ariseTodo.ts"), /startBusiness/, "the email sign-up makes the workspace");
  assert.match(read("client/src/pages/NativeSignIn.tsx"), /native-signup-business/, "the app's sign-up asks personal or business");
  assert.match(read("client/src/pages/SignIn.tsx"), /signup-business/, "and so does the website's");
  assert.match(read("client/src/components/HubSwitch.tsx"), /#\/businesshub/, "the hub switcher shows it to business accounts");
  assert.match(read("shared/todoNativeRoutes.ts"), /"\/businesshub"/, "it opens in the To Do app");
  assert.match(read("client/src/App.tsx"), /path="\/businesshub"/);
});

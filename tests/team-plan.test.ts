// Todo Super App Team (Dec 12, 2026; the owner: "build checkout where a company picks how many people and pays"):
// shared/teams.ts, server/plans.ts /api/team/*, client/public/teams/. The owner of a team in Chat (Dec 13, 2026: Chat's
// teams, server/teamChat.ts chatTeamsForPlan) picks 3 to 50 people, pays with Stripe, and the team's people, first to
// join first, get All Access.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import express from "express";
import { registerPlanRoutes } from "../server/plans";
import { TEAM, clampPeople, teamPrice, seatsAllowed } from "../shared/teams";
import { PLAN_KINDS, priceOf } from "../shared/plans";

const NOW = Date.parse("2026-12-12T18:00:00Z"), DAY = 86_400_000, WHSEC = "whsec_testsecret1234567890";

test("prices: $12 a person a month, $120 a person a year, 3 to 50 people", () => {
  assert.equal(clampPeople(1), 3); assert.equal(clampPeople(80), 50); assert.equal(clampPeople("12"), 12); assert.equal(clampPeople("x"), 3);
  assert.deepEqual(teamPrice(10, "month"), { perPerson: 1200, total: 12000, perPersonMonthly: 1200 });
  assert.deepEqual(teamPrice(10, "year"), { perPerson: 12000, total: 120000, perPersonMonthly: 1000 });
  assert.ok(PLAN_KINDS.includes("team") && PLAN_KINDS.includes("team_year"));
  assert.deepEqual([priceOf("team").cents, priceOf("team").interval, priceOf("team").seats(20)], [1200, "month", 20]);
  assert.deepEqual([priceOf("team_year").cents, priceOf("team_year").interval], [12000, "year"]);
  assert.equal(seatsAllowed({ name: "x", code: "x", members: new Array(6).fill(null) as any }, 5), false);
  // The homepage shows the same prices.
  const home = readFileSync("client/public/educator.html", "utf8");
  assert.match(home, new RegExp(`\\$${TEAM.monthlyCentsPerPerson / 100} <span>/ person / month`));
  assert.match(home, new RegExp(`\\$${TEAM.yearlyCentsPerPerson / 1200} a person a month</strong> paid yearly`));
});

const USERS: Record<number, any> = {
  5: { id: 5, displayName: "Owner", role: "parent", email: "boss@acme.co" },
  6: { id: 6, displayName: "Admin", role: "parent" }, 7: { id: 7, displayName: "Worker", role: "parent" },
  8: { id: 8, displayName: "Late", role: "parent" }, 9: { id: 9, displayName: "Guest", role: "parent" },
  1: { id: 1, displayName: "Site admin", role: "parent", isAdmin: true }, 2: { id: 2, displayName: "Tester", role: "parent" },
};
// Company "acme1234": owner 5, admin 6, member 7, member 8 (joined last), guest 9.
const MEMBERS = [
  { ws: "acme1234", user: 5, role: "owner" }, { ws: "acme1234", user: 6, role: "admin" }, { ws: "acme1234", user: 7, role: "member" },
  { ws: "acme1234", user: 8, role: "member" }, { ws: "acme1234", user: 9, role: "guest" },
  // The site admin's own test company, with one person in it.
  { ws: "admin123", user: 1, role: "owner" }, { ws: "admin123", user: 2, role: "member" },
];

async function setup(t: any) {
  const settings = new Map<string, string>([["plans_enforced", "1"]]);
  const calls: { method: string; url: string; form: URLSearchParams }[] = [];
  let sub: any = null;
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { (req as any).rawBody = Buffer.from(buf); } }));
  const auth = (req: any, res: any, next: any) => { const u = USERS[Number(String(req.headers.authorization || "").replace("Bearer ", ""))]; if (!u) return res.status(401).json({}); req.user = u; next(); };
  registerPlanRoutes(app, auth, (q: any, r: any, next: any) => (q.user?.isAdmin ? next() : r.status(403).json({})), {
    getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, readSetting: async (k) => settings.get(k) ?? "",
    userForToken: async (tk) => USERS[Number(tk)] ?? null, getUser: async (id) => USERS[id] ?? null,
    countTeacherStudents: async () => 0, countSchoolStudents: async () => 0, schoolName: async () => "", schools: async () => [],
    envStripeKey: () => "sk_test_ABCDEFGHIJKLMNOP1234", envWebhookSecret: () => WHSEC, now: () => NOW,
    chatTeamsOf: async (userId) => MEMBERS.filter((m) => m.user === userId).map((m) => ({ workspaceId: m.ws, name: "Acme", role: m.role })),
    teamSeatOrder: async (ws) => MEMBERS.filter((m) => m.ws === ws && m.role !== "guest").map((m) => m.user),
    fetch: (async (url: any, init: any) => {
      const c = { method: init?.method || "GET", url: String(url), form: new URLSearchParams(init?.body || "") };
      calls.push(c);
      let out: any = {};
      if (c.url.endsWith("/checkout/sessions")) out = { id: "cs_test_12345678", url: "https://checkout.stripe.com/c/pay/cs_test_12345678" };
      else if (c.url.includes("/subscriptions/") && c.method === "POST") { sub = { ...sub, items: { data: [{ id: "si_9", quantity: Number(c.form.get("items[0][quantity]")) }] } }; out = sub; }
      else if (c.url.includes("/subscriptions/")) out = sub;
      else if (c.url.includes("/billing_portal/")) out = { url: "https://billing.stripe.com/p/session/x" };
      return new Response(JSON.stringify(out), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch,
  } as any);
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>((r) => server.once("listening", () => r())); t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const call = async (user: number | null, method: string, path: string, body?: any, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", "X-Forwarded-Proto": "https", Host: "arisetodo.com", ...(user ? { Authorization: `Bearer ${user}` } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  };
  const pay = (seats: number, kind = "team") => {
    sub = { id: "sub_team", customer: "cus_team", status: "active", current_period_end: Math.floor((NOW + 30 * DAY) / 1000), metadata: { kind, ownerId: "5", buyerId: "5", workspaceId: "acme1234" }, items: { data: [{ id: "si_9", quantity: seats }] } };
    const payload = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated", created: Math.floor(NOW / 1000), data: { object: sub } });
    const time = Math.floor(NOW / 1000);
    return call(null, "POST", "/api/billing/webhook", payload, { "Stripe-Signature": `t=${time},v1=${createHmac("sha256", WHSEC).update(`${time}.${payload}`).digest("hex")}` });
  };
  return { call, calls, settings, pay };
}

test("checkout: the owner picks people and billing; Stripe gets the count and the per-person price", async (t) => {
  const { call, calls, settings } = await setup(t);
  const r = await call(5, "POST", "/api/team/checkout", { workspaceId: "acme1234", people: 12, yearly: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.url, /^https:\/\/checkout\.stripe\.com\//);
  const f = calls.find((c) => c.url.endsWith("/checkout/sessions"))!.form;
  assert.equal(f.get("mode"), "subscription");
  assert.equal(f.get("line_items[0][quantity]"), "12");
  assert.equal(f.get("line_items[0][price_data][unit_amount]"), "12000");
  assert.equal(f.get("line_items[0][price_data][recurring][interval]"), "year");
  assert.equal(f.get("line_items[0][adjustable_quantity][minimum]"), "4", "at least everyone already in the company");
  assert.equal(f.get("metadata[kind]"), "team_year");
  assert.equal(f.get("metadata[workspaceId]"), "acme1234");
  assert.match(f.get("success_url")!, /\/teams\/\?paid=\{CHECKOUT_SESSION_ID\}$/);
  assert.equal(settings.get("team_ws_acme1234"), "5");
  // Only the owner or an admin can buy; a member or guest can't.
  assert.equal((await call(7, "POST", "/api/team/checkout", { workspaceId: "acme1234", people: 5 })).status, 403);
  assert.equal((await call(9, "POST", "/api/team/checkout", { workspaceId: "acme1234", people: 5 })).status, 403);
  assert.equal((await call(5, "POST", "/api/team/checkout", { workspaceId: "nope9999", people: 5 })).status, 403);
});

test("paid: people take seats in the order they joined, guests never; more seats lets the next one in", async (t) => {
  const { call, pay } = await setup(t);
  assert.equal((await call(7, "GET", "/api/all-access")).body.live, false, "nothing before paying");
  await call(5, "POST", "/api/team/checkout", { workspaceId: "acme1234", people: 3 });
  assert.equal((await pay(3)).status, 200);
  for (const [u, live] of [[5, true], [6, true], [7, true], [8, false], [9, false]] as const) assert.equal((await call(u, "GET", "/api/all-access")).body.live, live, `user ${u}`);
  const me = (await call(5, "GET", "/api/team")).body;
  assert.deepEqual([me.companies[0].people, me.companies[0].plan.seats, me.companies[0].plan.canManage, me.companies[0].plan.live], [4, 3, true, true]);
  assert.equal((await call(7, "GET", "/api/team")).body.companies[0].plan.canManage, false);
  // Fewer seats than people can't be picked; more can, and Stripe prorates.
  assert.equal((await call(5, "POST", "/api/team/seats", { workspaceId: "acme1234", people: 3 })).status, 409);
  const up = await call(5, "POST", "/api/team/seats", { workspaceId: "acme1234", people: 5 });
  assert.equal(up.status, 200, JSON.stringify(up.body));
  assert.equal(up.body.seats, 5);
  assert.equal((await call(8, "GET", "/api/all-access")).body.live, true, "the late joiner now has a seat");
  assert.equal((await call(6, "POST", "/api/team/seats", { workspaceId: "acme1234", people: 6 })).status, 403, "only the person who pays");
  assert.match((await call(5, "POST", "/api/team/portal", {})).body.url, /^https:\/\/billing\.stripe\.com\//);
  assert.equal((await call(5, "POST", "/api/team/checkout", { workspaceId: "acme1234", people: 5 })).status, 409, "one plan per company");
});

test("the checkout page: website only, linked from pricing, back here after signing in", () => {
  const page = readFileSync("client/public/teams/index.html", "utf8");
  for (const s of ['"/api/team/checkout"', '"/api/team/seats"', '"/api/team/portal"', '"/api/billing/confirm"', 'localStorage.setItem("arise_team_return"']) assert.ok(page.includes(s), s);
  assert.match(page, /const T = \{ month: 1200, year: 12000, min: 3, max: 50 \};/, "the same prices as shared/teams.ts");
  assert.match(readFileSync(".github/scripts/prune_todo_bundle.sh", "utf8"), /\n  teams\n/, "left out of the iPhone app");
  assert.match(readFileSync("server/index.ts", "utf8"), /\{ path: "\/teams\/", lastmod: "2026-12-12"/);
  const app = readFileSync("client/src/App.tsx", "utf8");
  assert.match(app, /const teamReturn = isHubAccount\(user\) \? takeTeamReturn\(\) : null;/);
  assert.match(readFileSync("client/src/lib/teamCheckout.ts", "utf8"), /if \(isNativeApp\(\)\) return null;/, "never in the iPhone app");
});

test("LifeHub search lists the Plugin Store once", () => {
  const src = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(src, /if \(!phoneItems\.some\(\(it\) => it\.id === "app-store"\)\) out\.push\(\{ id: "store", kind: "Section", title: "Plugin Store"/);
});

test("the site admin can test a Team plan with no charge, change its seats and end it; nobody else can", async (t) => {
  const { call, calls } = await setup(t);
  assert.equal((await call(5, "POST", "/api/team/test", { workspaceId: "acme1234", people: 5 })).status, 403, "only the site admin");
  assert.equal((await call(2, "GET", "/api/all-access")).body.live, false);
  assert.equal((await call(1, "GET", "/api/team")).body.admin, true);
  const on = await call(1, "POST", "/api/team/test", { workspaceId: "admin123", people: 3 });
  assert.equal(on.status, 200, JSON.stringify(on.body));
  assert.ok(!calls.some((c) => c.url.includes("/checkout/") || c.url.includes("/subscriptions")), "no Stripe, no charge");
  const view = (await call(1, "GET", "/api/team")).body.companies.find((c: any) => c.id === "admin123");
  assert.deepEqual([view.plan.live, view.plan.test, view.plan.seats, view.plan.canManage], [true, true, 3, true]);
  assert.equal((await call(2, "GET", "/api/all-access")).body.live, true, "the admin's test company's people get All Access");
  assert.equal((await call(1, "POST", "/api/team/seats", { workspaceId: "admin123", people: 7 })).body.seats, 7);
  assert.equal((await call(1, "POST", "/api/team/test/end", {})).status, 200);
  assert.equal((await call(2, "GET", "/api/all-access")).body.live, false, "ended");
});

test("only the team's owner buys; the plan pays for one of Chat's teams", async (t) => {
  const { call } = await setup(t);
  assert.equal((await call(6, "POST", "/api/team/checkout", { workspaceId: "acme1234", people: 5 })).status, 403, "someone on the team who doesn't own it");
  const routes = readFileSync("server/routes.ts", "utf8");
  assert.match(routes, /chatTeamsOf: \(userId\) => chatTeamsForPlan\(/);
  assert.match(routes, /teamSeatOrder: \(teamId\) => chatTeamSeatOrder\(/);
  assert.match(readFileSync("server/teamChat.ts", "utf8"), /if \(!t \|\| !m \|\| t\.family\) continue;/, "not a family's own team");
});

test("the Team card and the Teams page list what a company gets for the higher price", () => {
  for (const f of ["client/public/educator.html", "client/public/teams/index.html"]) {
    const h = readFileSync(f, "utf8");
    const list = h.slice(h.indexOf('data-testid="team-features"'), h.indexOf("</ul>", h.indexOf('data-testid="team-features"')));
    for (const x of ["Everything in All Access", "Shared to-do lists, notes, calendars and Kanban boards", "a whole team", "@mentions", "activity feed", "Team Chat"]) assert.ok(list.includes(x), `${f}: ${x}`);
    assert.ok(!h.includes("Business Hub"), `${f}: the Business Hub is gone`);
  }
  const page = readFileSync("client/public/teams/index.html", "utf8");
  assert.ok(page.includes('"/api/team/test"') && page.includes('"/api/team/test/end"') && page.includes("d.admin ?"), "the admin's test button");
});

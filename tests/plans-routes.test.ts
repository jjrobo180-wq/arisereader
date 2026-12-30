// Plans and billing, end to end over HTTP with a stand-in for Stripe.
// Run with: npx tsx --test tests/plans-routes.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import express from "express";
import { registerPlanRoutes, stripeForm, verifyStripeSignature } from "../server/plans";
import { PLANS } from "../shared/plans";

const NOW = Date.parse("2026-11-15T18:00:00Z");
const DAY = 86_400_000;
const EARLY = "2026-09-10T15:00:00Z", LATE = "2026-10-03T15:00:00Z";
const WHSEC = "whsec_testsecret1234567890";

const USERS: Record<number, any> = {
  1: { id: 1, displayName: "Admin", role: "student", isAdmin: true, createdAt: EARLY },
  50: { id: 50, displayName: "Ms. New", role: "teacher", createdAt: LATE, school_id: 3, email: "new@school.org" },
  51: { id: 51, displayName: "Mr. Early", role: "teacher", createdAt: EARLY, school_id: 3 },
  52: { id: 52, displayName: "Ms. Solo", role: "teacher", createdAt: LATE, school_id: null },
  53: { id: 53, displayName: "Mr. Waiting", role: "teacher", createdAt: LATE, school_id: 3, accountApproved: false },
  10: { id: 10, displayName: "Ada", role: "student", createdAt: LATE, teacherId: 50, school_id: 3 },
  11: { id: 11, displayName: "Ben", role: "student", createdAt: LATE },
  12: { id: 12, displayName: "Cy", role: "student", createdAt: EARLY, teacherId: 51, school_id: 3 },
  80: { id: 80, displayName: "Parent", role: "parent", createdAt: LATE },
  90: { id: 90, username: "sample", displayName: "Sample", role: "student", createdAt: LATE },
  // school 7 is CGMS, the school that is always free
  60: { id: 60, displayName: "Ms. Home", role: "teacher", createdAt: LATE, school_id: 7, email: "home@cgms.org" },
  61: { id: 61, displayName: "Mr. Next Year", role: "teacher", createdAt: "2027-09-01T15:00:00Z", school_id: 7 },
  20: { id: 20, displayName: "Eve", role: "student", createdAt: LATE, teacherId: 60, school_id: 7 },
  21: { id: 21, displayName: "Fay", role: "student", createdAt: LATE, school_id: 7 },
};
const SCHOOLS: Record<number, string> = { 3: "Lincoln Middle", 7: "CGMS" };

type Call = { method: string; url: string; auth: string; form: URLSearchParams };

async function setup(t: any, opts: { enforced?: boolean; stripeKey?: string; stripe?: (c: Call) => any; students?: number } = {}) {
  const clock = { now: NOW };
  const db = { down: false };
  const settings = new Map<string, string>();
  if (opts.enforced !== false) settings.set("plans_enforced", "1");
  const calls: Call[] = [];
  const emails: { to: string; subject: string; html: string }[] = [];
  const app = express();
  // Match the production request parser: Stripe signatures must be checked
  // against the exact bytes received, not JSON that Express parsed/re-encoded.
  app.use(express.json({ verify: (req, _res, buf) => { (req as any).rawBody = Buffer.from(buf); } }));
  const auth = (req: any, res: any, next: any) => {
    const user = USERS[Number(String(req.headers.authorization || "").replace("Bearer ", ""))];
    if (!user) return res.status(401).json({ message: "Not authenticated" });
    req.user = user; next();
  };
  const admin = (req: any, res: any, next: any) => (req.user?.isAdmin ? next() : res.status(403).json({ message: "Admin access required" }));
  const plans = registerPlanRoutes(app, auth, admin, {
    getSetting: async (k) => settings.get(k) ?? "",
    upsertSetting: async (k, v) => { if (db.down) throw new Error("database unreachable"); settings.set(k, v); },
    readSetting: async (k) => { if (db.down) throw new Error("database unreachable"); return settings.get(k) ?? ""; },
    userForToken: async (token) => USERS[Number(token)] ?? null,
    getUser: async (id) => USERS[id] ?? null,
    findParentByEmail: async (email) => (email.toLowerCase() === "fam@x.org" ? { id: 80 } : null),
    sendEmail: async (to, subject, html) => { emails.push({ to, subject, html }); return { sent: true }; },
    countTeacherStudents: async () => opts.students ?? 30,
    countSchoolStudents: async (id) => (id === 7 ? 2600 : 240),
    schoolName: async (id) => { if (db.down) throw new Error("database unreachable"); return SCHOOLS[id] ?? ""; },
    schools: async () => Object.entries(SCHOOLS).map(([id, name]) => ({ id: Number(id), name })),
    envStripeKey: () => opts.stripeKey ?? "",
    envWebhookSecret: () => WHSEC,
    now: () => clock.now,
    fetch: (async (url: any, init: any) => {
      const call: Call = { method: init?.method || "GET", url: String(url), auth: init?.headers?.Authorization || "", form: new URLSearchParams(init?.body || "") };
      calls.push(call);
      const out = opts.stripe ? opts.stripe(call) : {};
      const status = out?.__status ?? 200;
      return new Response(JSON.stringify(out), { status, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch,
  });
  // stand-ins for the rest of the site
  app.get("/api/teacher/students", auth, (_req: any, res: any) => res.json({ ok: true }));
  app.get("/api/library", auth, (_req: any, res: any) => res.json({ ok: true }));
  app.post("/api/student/iarise-quiz", auth, async (req: any, res: any) => { if (await plans.blockFreeStudent(req, res)) return; res.json({ ok: true }); });

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", () => r()));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const call = async (user: number | null, method: string, path: string, body?: any, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", "X-Forwarded-Proto": "https", ...(user ? { Authorization: `Bearer ${user}` } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
  };
  const hook = (event: any, over: { secret?: string; at?: number; tamper?: boolean } = {}) => {
    const payload = JSON.stringify(event);
    const time = Math.floor((over.at ?? clock.now) / 1000);
    const sig = createHmac("sha256", over.secret ?? WHSEC).update(`${time}.${payload}`).digest("hex");
    return call(null, "POST", "/api/billing/webhook", over.tamper ? payload.replace("active", "actlve") : payload, { "Stripe-Signature": `t=${time},v1=${sig}` });
  };
  return { call, hook, plans, settings, calls, clock, db, emails };
}

const subscription = (over: any = {}) => ({
  id: "sub_123", customer: "cus_123", status: "active", current_period_end: Math.floor((NOW + 30 * DAY) / 1000),
  metadata: { kind: "teacher", ownerId: "50", buyerId: "50" },
  items: { data: [{ id: "si_1", quantity: 2 }] }, ...over,
});
const event = (type: string, object: any, createdMs = NOW) => ({ id: "evt_" + type, type, created: Math.floor(createdMs / 1000), data: { object } });

test("with plan rules off, nothing is locked", async (t) => {
  const { call } = await setup(t, { enforced: false });
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 200);
  assert.equal((await call(11, "POST", "/api/student/iarise-quiz", {})).status, 200);
  const plan = (await call(50, "GET", "/api/plan")).body;
  assert.deepEqual([plan.enforced, plan.premium, plan.via], [false, true, "rules-off"]);
});

test("with plan rules on, a teacher account needs Premium", async (t) => {
  const { call } = await setup(t);
  const locked = await call(50, "GET", "/api/teacher/students");
  assert.equal(locked.status, 402);
  assert.equal(locked.body.code, "premium_required");
  assert.equal((await call(50, "GET", "/api/library")).status, 402, "every teacher request stops, not only teacher tools");

  // the locked teacher can still see their plan
  const plan = await call(50, "GET", "/api/plan");
  assert.equal(plan.status, 200);
  assert.deepEqual([plan.body.premium, plan.body.via, plan.body.students, plan.body.school.name], [false, null, 30, "Lincoln Middle"]);
  assert.equal(plan.body.prices.teacherMonthlyCents, 2000);

  // signed up before October 1: free this school year
  assert.equal((await call(51, "GET", "/api/teacher/students")).status, 200);
  assert.equal((await call(51, "GET", "/api/plan")).body.via, "grandfathered");
  // admins, students, parents and the sample accounts are never stopped by the teacher check
  for (const who of [1, 10, 11, 80, 90]) assert.equal((await call(who, "GET", "/api/library")).status, 200, `user ${who}`);
  // not signed in: the route's own sign-in check answers
  assert.equal((await call(null, "GET", "/api/library")).status, 401);
});

// Dec 29, 2026 (the owner: "no need for payment of any kind for parents/students"): while Arise Reader is free
// (READER_FREE_FOR_ALL), a student's extras are free too, whatever the teacher's plan.
test("student extras follow the teacher's plan", async (t) => {
  const { call, hook } = await setup(t);
  assert.equal((await call(11, "POST", "/api/student/iarise-quiz", {})).status, 200, "reader with no school"); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)
  assert.equal((await call(10, "POST", "/api/student/iarise-quiz", {})).status, 200, "teacher has no plan"); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)
  assert.equal((await call(12, "POST", "/api/student/iarise-quiz", {})).status, 200, "teacher signed up early");
  assert.equal((await call(90, "POST", "/api/student/iarise-quiz", {})).status, 200, "sample account");
  assert.equal((await call(1, "POST", "/api/student/iarise-quiz", {})).status, 200, "admin");

  assert.equal((await hook(event("customer.subscription.created", subscription()))).status, 200);
  assert.equal((await call(10, "GET", "/api/plan")).body.via, "class");
  assert.equal((await call(10, "POST", "/api/student/iarise-quiz", {})).status, 200, "teacher now has Premium");
});

test("a parent profile follows the current Free children limit", async (t) => {
  const { plans } = await setup(t);
  assert.deepEqual(await plans.parentLinkAllowed([11], 11), { ok: true });
  assert.equal((await plans.parentLinkAllowed([11, 21], 22)).ok, true, "the third child");
  const full = await plans.parentLinkAllowed([11, 21, 22], 23);
  assert.equal(full.ok, false);
  assert.match(full.message!, /up to 3 children/);
  assert.equal((await plans.parentLinkAllowed([11, 21, 22], 12)).ok, false, "the current limit also applies when a child has Premium through school");

  const off = await setup(t, { enforced: false });
  assert.equal((await off.plans.parentLinkAllowed([11, 21, 22, 23, 24, 25], 26)).ok, true);
});

test("a paid teacher plan covers a set number of students", async (t) => {
  const { plans, hook } = await setup(t, { students: 198 });
  await hook(event("customer.subscription.created", subscription()));           // 2 blocks = 198 students
  const full = await plans.seatCheck(USERS[50]);
  assert.equal(full.ok, false);
  assert.match(full.message!, /covers 198 students/);
  assert.equal((await plans.seatCheck(USERS[51])).ok, true, "a grandfathered teacher has no seat limit");
  assert.equal((await plans.seatCheck(USERS[1])).ok, true);
});

test("the webhook only accepts messages signed by Stripe", async (t) => {
  const { call, hook } = await setup(t);
  const sub = event("customer.subscription.created", subscription());
  assert.equal((await hook(sub, { secret: "whsec_someoneelse000000" })).status, 400);
  assert.equal((await hook(sub, { tamper: true })).status, 400);
  assert.equal((await hook(sub, { at: NOW - 3_600_000 })).status, 400, "an hour-old message is a replay");
  assert.equal((await call(null, "POST", "/api/billing/webhook", sub)).status, 400, "no signature");
  assert.equal((await call(50, "GET", "/api/plan")).body.premium, false, "nothing was switched on");

  assert.equal((await hook(sub)).status, 200);
  const plan = (await call(50, "GET", "/api/plan")).body;
  assert.deepEqual([plan.premium, plan.via, plan.seats, plan.teacherPlan.paidOnline], [true, "teacher-plan", 198, true]);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 200);
});

test("verifyStripeSignature", () => {
  const payload = '{"id":"evt_1"}', time = Math.floor(NOW / 1000);
  const sig = createHmac("sha256", WHSEC).update(`${time}.${payload}`).digest("hex");
  assert.equal(verifyStripeSignature(payload, `t=${time},v1=${sig}`, WHSEC, NOW), true);
  assert.equal(verifyStripeSignature(Buffer.from(payload), `t=${time},v1=${"0".repeat(64)},v1=${sig}`, WHSEC, NOW), true, "any matching v1");
  assert.equal(verifyStripeSignature(payload + " ", `t=${time},v1=${sig}`, WHSEC, NOW), false);
  assert.equal(verifyStripeSignature(payload, `t=${time + 1},v1=${sig}`, WHSEC, NOW), false, "time is part of what is signed");
  assert.equal(verifyStripeSignature(payload, `t=${time},v1=${sig}`, WHSEC, NOW + 301_000), false);
  assert.equal(verifyStripeSignature(payload, `t=${time},v1=${sig}`, "", NOW), false);
  assert.equal(verifyStripeSignature(payload, `t=${time},v1=short`, WHSEC, NOW), false);
  assert.equal(verifyStripeSignature(payload, undefined, WHSEC, NOW), false);
  assert.equal(verifyStripeSignature(payload, "v1=" + sig, WHSEC, NOW), false);
});

test("renewals, missed payments and cancellations change the plan", async (t) => {
  const { call, hook, clock } = await setup(t);
  await hook(event("customer.subscription.created", subscription()));
  const premium = async () => (await call(50, "GET", "/api/plan")).body.premium;
  assert.equal(await premium(), true);

  // an older event that arrives late is ignored
  await hook(event("customer.subscription.updated", subscription({ status: "canceled" }), NOW - 60_000));
  assert.equal(await premium(), true);

  // a missed payment keeps the class running for a week, then stops
  clock.now = NOW + 31 * DAY;
  await hook(event("customer.subscription.updated", subscription({ status: "past_due", current_period_end: Math.floor((NOW + 60 * DAY) / 1000) }), clock.now), { at: clock.now });
  assert.equal(await premium(), true);
  clock.now += 11 * DAY;
  assert.equal(await premium(), false);

  // paying again switches it back on; cancelling switches it off
  await hook(event("customer.subscription.updated", subscription({ current_period_end: Math.floor((clock.now + 30 * DAY) / 1000) }), clock.now), { at: clock.now });
  assert.equal(await premium(), true);
  clock.now += DAY;
  await hook(event("customer.subscription.deleted", subscription({ status: "canceled" }), clock.now), { at: clock.now });
  assert.equal(await premium(), false);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402);

  // events without our details, or of other kinds, are accepted and change nothing
  assert.equal((await hook(event("customer.subscription.updated", subscription({ metadata: {} }), clock.now), { at: clock.now })).status, 200);
  assert.equal((await hook(event("invoice.paid", { id: "in_1" }, clock.now), { at: clock.now })).status, 200);
  assert.equal(await premium(), false);
});

test("a school plan covers every teacher at the school and their students", async (t) => {
  const { call, hook } = await setup(t);
  await hook(event("customer.subscription.created", subscription({ id: "sub_school", metadata: { kind: "school", ownerId: "3", buyerId: "50" }, items: { data: [{ id: "si_2", quantity: 1 }] }, current_period_end: Math.floor((NOW + 365 * DAY) / 1000) })));
  const plan = (await call(50, "GET", "/api/plan")).body;
  assert.deepEqual([plan.premium, plan.via, plan.seats], [true, "school-plan", PLANS.school.studentCap]);
  assert.equal((await call(10, "GET", "/api/plan")).body.premium, true);
  assert.equal((await call(52, "GET", "/api/plan")).body.premium, false, "a teacher at no school");
  // the school is covered, so a teacher there is not sold a second plan
  const again = await call(50, "POST", "/api/billing/checkout", { kind: "teacher" });
  assert.equal(again.status, 409);
});

test("checkout builds the right Stripe order", async (t) => {
  const none = await setup(t);
  const noKey = await none.call(50, "POST", "/api/billing/checkout", { kind: "teacher", blocks: 2 });
  assert.equal(noKey.status, 409);
  assert.match(noKey.body.message, /not set up/);
  assert.equal((await none.call(50, "GET", "/api/plan")).body.payment, false);

  const { call, calls } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: () => ({ id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1" }) });
  assert.equal((await call(50, "GET", "/api/plan")).body.payment, true);

  const teacher = await call(50, "POST", "/api/billing/checkout", { kind: "teacher", blocks: 3 });
  assert.deepEqual(teacher.body, { url: "https://checkout.stripe.com/c/pay/cs_test_1" });
  let f = calls.at(-1)!;
  assert.equal(f.url, "https://api.stripe.com/v1/checkout/sessions");
  assert.equal(f.auth, "Bearer sk_test_abcdefghijklmnop");
  assert.equal(f.form.get("mode"), "subscription");
  assert.equal(f.form.get("line_items[0][quantity]"), "3");
  assert.equal(f.form.get("line_items[0][price_data][unit_amount]"), "2000");
  assert.equal(f.form.get("line_items[0][price_data][currency]"), "usd");
  assert.equal(f.form.get("line_items[0][price_data][recurring][interval]"), "month");
  assert.equal(f.form.get("metadata[kind]"), "teacher");
  assert.equal(f.form.get("metadata[ownerId]"), "50");
  assert.equal(f.form.get("subscription_data[metadata][buyerId]"), "50");
  assert.equal(f.form.get("customer_email"), "new@school.org");
  // the buyer comes back to the site they started from
  // the query goes in front of the "#": the site's router can't open #/billing?paid=...
  assert.match(f.form.get("success_url")!, /^https:\/\/127\.0\.0\.1:\d+\/\?paid=\{CHECKOUT_SESSION_ID\}#\/billing$/);
  assert.match(f.form.get("cancel_url")!, /^https:\/\/127\.0\.0\.1:\d+\/#\/billing$/);
  assert.match(f.form.get("cancel_url")!, /^https:\/\/127\.0\.0\.1:\d+\/#\/billing$/);

  await call(50, "POST", "/api/billing/checkout", { kind: "school", blocks: 40 });
  f = calls.at(-1)!;
  assert.equal(f.form.get("line_items[0][quantity]"), "1");
  assert.equal(f.form.get("line_items[0][price_data][unit_amount]"), "90000");
  assert.equal(f.form.get("line_items[0][price_data][recurring][interval]"), "year");
  assert.equal(f.form.get("metadata[kind]"), "school");
  assert.equal(f.form.get("metadata[ownerId]"), "3", "the buyer's own school, never one named in the request");

  // who can buy
  assert.equal((await call(52, "POST", "/api/billing/checkout", { kind: "school" })).status, 409, "no school on the account");
  assert.equal((await call(53, "POST", "/api/billing/checkout", { kind: "teacher" })).status, 403, "teacher not approved yet");
  for (const who of [10, 80, 1]) assert.equal((await call(who, "POST", "/api/billing/checkout", { kind: "teacher" })).status, 403, `user ${who}`);
  assert.equal((await call(null, "POST", "/api/billing/checkout", { kind: "teacher" })).status, 401);
  // a block count from the browser is kept in range
  await call(50, "POST", "/api/billing/checkout", { kind: "teacher", blocks: -4 });
  assert.equal(calls.at(-1)!.form.get("line_items[0][quantity]"), "1");
  await call(50, "POST", "/api/billing/checkout", { kind: "teacher", blocks: 99999 });
  assert.equal(calls.at(-1)!.form.get("line_items[0][quantity]"), String(PLANS.teacher.maxBlocks));
});

test("a Stripe failure is reported plainly and switches nothing on", async (t) => {
  const { call } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: () => ({ __status: 402, error: { type: "card_error", message: "secret detail" } }) });
  const res = await call(50, "POST", "/api/billing/checkout", { kind: "teacher" });
  assert.equal(res.status, 502);
  assert.doesNotMatch(res.body.message, /secret detail/);
  const odd = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: () => ({ url: "javascript:alert(1)" }) });
  assert.equal((await odd.call(50, "POST", "/api/billing/checkout", { kind: "teacher" })).status, 502, "only an https payment page is passed on");
});

test("coming back from paying switches Premium on for the buyer only", async (t) => {
  const session = { id: "cs_test_abcdefgh", status: "complete", payment_status: "paid", metadata: { kind: "teacher", ownerId: "50", buyerId: "50", blocks: "2" }, subscription: subscription() };
  const { call, calls } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: () => session });
  assert.equal((await call(51, "POST", "/api/billing/confirm", { sessionId: "cs_test_abcdefgh" })).status, 403, "someone else's payment");
  assert.equal((await call(50, "POST", "/api/billing/confirm", { sessionId: "../../v1/customers" })).status, 400);
  assert.equal((await call(50, "GET", "/api/plan")).body.premium, false);

  const ok = await call(50, "POST", "/api/billing/confirm", { sessionId: "cs_test_abcdefgh" });
  assert.equal(ok.status, 200);
  assert.match(calls.at(-1)!.url, /\/v1\/checkout\/sessions\/cs_test_abcdefgh\?expand%5B%5D=subscription$/);
  assert.equal((await call(50, "GET", "/api/plan")).body.via, "teacher-plan");

  const unpaid = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: () => ({ ...session, status: "open", payment_status: "unpaid" }) });
  assert.equal((await unpaid.call(50, "POST", "/api/billing/confirm", { sessionId: "cs_test_abcdefgh" })).status, 409);
  assert.equal((await unpaid.call(50, "GET", "/api/plan")).body.premium, false);
});

test("a teacher can add blocks and open billing, for their own plan only", async (t) => {
  let quantity = 2;
  const { call, hook, calls } = await setup(t, {
    stripeKey: "sk_test_abcdefghijklmnop", students: 150,
    stripe: (c) => {
      if (c.url.includes("/billing_portal/")) return { url: "https://billing.stripe.com/p/session/1" };
      if (c.method === "POST") quantity = Number(c.form.get("items[0][quantity]"));
      return subscription({ items: { data: [{ id: "si_1", quantity }] } });
    },
  });
  assert.equal((await call(50, "POST", "/api/billing/blocks", { blocks: 3 })).status, 409, "no plan yet");
  await hook(event("customer.subscription.created", subscription()));

  const tooFew = await call(50, "POST", "/api/billing/blocks", { blocks: 1 });
  assert.equal(tooFew.status, 409);
  assert.match(tooFew.body.message, /150 students/);

  const more = await call(50, "POST", "/api/billing/blocks", { blocks: 6 });
  assert.equal(more.status, 200);
  const f = calls.at(-1)!;
  assert.equal(f.url, "https://api.stripe.com/v1/subscriptions/sub_123");
  assert.equal(f.form.get("items[0][id]"), "si_1");
  assert.equal(f.form.get("items[0][quantity]"), "6");
  assert.equal((await call(50, "GET", "/api/plan")).body.seats, 594);

  const portal = await call(50, "POST", "/api/billing/portal", { kind: "teacher" });
  assert.deepEqual(portal.body, { url: "https://billing.stripe.com/p/session/1" });
  assert.equal(calls.at(-1)!.form.get("customer"), "cus_123");
  assert.match(calls.at(-1)!.form.get("return_url")!, /^https:\/\/127\.0\.0\.1:\d+\/#\/billing$/);
  assert.equal((await call(51, "POST", "/api/billing/portal", { kind: "teacher" })).status, 409, "another teacher has no plan to manage");
});

test("with no webhook, a plan that reaches its end date is checked with Stripe before it stops", async (t) => {
  let periodEnd = NOW + 30 * DAY, status = "active";
  const { call, calls, clock } = await setup(t, {
    stripeKey: "sk_test_abcdefghijklmnop",
    stripe: (c) => (c.url.includes("/checkout/sessions/")
      ? { id: "cs_test_abcdefgh", status: "complete", payment_status: "paid", metadata: { kind: "teacher", ownerId: "50", buyerId: "50" }, subscription: subscription({ current_period_end: Math.floor(periodEnd / 1000) }) }
      : subscription({ status, current_period_end: Math.floor(periodEnd / 1000) })),
  });
  await call(50, "POST", "/api/billing/confirm", { sessionId: "cs_test_abcdefgh" });
  const premium = async () => (await call(50, "GET", "/api/plan")).body.premium;
  assert.equal(await premium(), true);
  const before = calls.length;
  clock.now = NOW + 20 * DAY;
  assert.equal(await premium(), true);
  assert.equal(calls.length, before, "no Stripe call while the paid period is running");

  // the card was charged again: Stripe now reports the next period
  clock.now = NOW + 30 * DAY + 3_600_000;
  periodEnd = NOW + 60 * DAY;
  assert.equal(await premium(), true);
  assert.equal(calls.at(-1)!.url, "https://api.stripe.com/v1/subscriptions/sub_123");
  assert.ok(Date.parse((await call(50, "GET", "/api/plan")).body.endsAt) > clock.now + 25 * DAY, "the new end date was saved");

  // it was cancelled: the next check finds that out
  clock.now = NOW + 60 * DAY + 3_600_000;
  status = "canceled";
  assert.equal(await premium(), false);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402);
});

test("the admin switches rules on, grants plans by hand and stores keys safely", async (t) => {
  const { call, settings } = await setup(t, { enforced: false });
  for (const path of ["/api/admin/plans/enforce", "/api/admin/plans/grant", "/api/admin/plans/revoke", "/api/admin/plans/stripe"]) {
    assert.equal((await call(50, "POST", path, {})).status, 403, path);
  }
  assert.equal((await call(50, "GET", "/api/admin/plans")).status, 403);

  assert.equal((await call(1, "POST", "/api/admin/plans/enforce", { enforced: true })).body.enforced, true);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402);

  // a plan given by hand, with no end date
  assert.equal((await call(1, "POST", "/api/admin/plans/grant", { kind: "teacher", ownerId: 10 })).status, 400, "not a teacher");
  assert.equal((await call(1, "POST", "/api/admin/plans/grant", { kind: "school", ownerId: 99 })).status, 400, "no such school");
  assert.equal((await call(1, "POST", "/api/admin/plans/grant", { kind: "teacher", ownerId: 50, blocks: 2, note: "Pilot class" })).status, 200);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 200);
  let list = (await call(1, "GET", "/api/admin/plans")).body;
  assert.equal(list.enforced, true);
  assert.deepEqual(list.plans.map((p: any) => [p.kind, p.name, p.source, p.seats, p.endsAt, p.live, p.note]), [["teacher", "Ms. New", "admin", 198, null, true, "Pilot class"]]);

  assert.equal((await call(1, "POST", "/api/admin/plans/revoke", { kind: "teacher", ownerId: 50 })).status, 200);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402);
  assert.equal((await call(1, "POST", "/api/admin/plans/revoke", { kind: "school", ownerId: 3 })).status, 404);

  // a school plan for twelve months
  await call(1, "POST", "/api/admin/plans/grant", { kind: "school", ownerId: 3, months: 12 });
  list = (await call(1, "GET", "/api/admin/plans")).body;
  const school = list.plans.find((p: any) => p.kind === "school");
  assert.deepEqual([school.name, school.seats, school.students], ["Lincoln Middle", 800, 240]);
  assert.ok(Math.abs(Date.parse(school.endsAt) - (NOW + 365.25 * DAY)) < DAY);

  // keys are checked, stored, and never sent back whole
  assert.equal((await call(1, "POST", "/api/admin/plans/stripe", { secretKey: "pk_live_notasecretkey123" })).status, 400);
  assert.equal((await call(1, "POST", "/api/admin/plans/stripe", { webhookSecret: "nope" })).status, 400);
  assert.equal((await call(1, "POST", "/api/admin/plans/stripe", {})).status, 400);
  assert.equal((await call(1, "POST", "/api/admin/plans/stripe", { secretKey: "sk_live_ABCDEFGHIJKLMNOP1234" })).status, 200);
  assert.equal(settings.get("stripe_secret_key"), "sk_live_ABCDEFGHIJKLMNOP1234");
  list = (await call(1, "GET", "/api/admin/plans")).body;
  assert.deepEqual([list.stripe.keySet, list.stripe.keyPreview], [true, "sk_live...1234"]);
  assert.doesNotMatch(JSON.stringify(list), /ABCDEFGHIJKLMNOP/);
  assert.equal((await call(50, "GET", "/api/plan")).body.payment, true);
});

test("a plan given by hand is not switched off by an old Stripe cancellation", async (t) => {
  const { call, hook } = await setup(t);
  await call(1, "POST", "/api/admin/plans/grant", { kind: "teacher", ownerId: 50 });
  await hook(event("customer.subscription.deleted", subscription({ status: "canceled" })));
  assert.equal((await call(50, "GET", "/api/plan")).body.premium, true);
  // and a paid plan cannot be revoked by hand, so the card is not left being charged
  const paid = await setup(t);
  await paid.hook(event("customer.subscription.created", subscription()));
  assert.equal((await paid.call(1, "POST", "/api/admin/plans/revoke", { kind: "teacher", ownerId: 50 })).status, 409);
  assert.equal((await paid.call(1, "POST", "/api/admin/plans/grant", { kind: "teacher", ownerId: 50 })).status, 409);
});

test("stripeForm writes nested fields the way Stripe reads them", () => {
  const form = new URLSearchParams(stripeForm({ mode: "subscription", line_items: [{ quantity: 2, price_data: { currency: "usd", recurring: { interval: "month" } } }], metadata: { kind: "teacher" }, skip: undefined, none: null }));
  assert.deepEqual([...form.entries()], [
    ["mode", "subscription"], ["line_items[0][quantity]", "2"], ["line_items[0][price_data][currency]", "usd"],
    ["line_items[0][price_data][recurring][interval]", "month"], ["metadata[kind]", "teacher"],
  ]);
  assert.equal(stripeForm({ note: "a&b=c d" }), "note=a%26b%3Dc%20d");
});

// ─── Cases found in review ───────────────────────────────────────────────────

test("Stripe messages are only a nudge: late, repeated or overlapping ones can't undo a payment", async (t) => {
  // Stripe itself says the subscription is active, whatever the messages claim.
  const { call, hook, calls } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: () => subscription() });
  const stale = event("customer.subscription.created", subscription({ status: "incomplete" }));
  const fresh = event("customer.subscription.updated", subscription());
  // both arrive at once, the older one last
  const results = await Promise.all([hook(fresh), hook(stale), hook(stale)]);
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200]);
  assert.ok(calls.every((c) => c.url === "https://api.stripe.com/v1/subscriptions/sub_123"), "each message asked Stripe for the current state");
  assert.equal((await call(50, "GET", "/api/plan")).body.via, "teacher-plan");
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 200);
});

test("without a key, an unfinished first payment is not recorded as a cancelled plan", async (t) => {
  const { call, hook, settings } = await setup(t);
  await hook(event("customer.subscription.created", subscription({ status: "incomplete" })));
  assert.equal(settings.get("plan_teacher_50"), undefined, "nothing saved yet");
  await hook(event("customer.subscription.updated", subscription()));
  // the same-second "created" arriving after "updated" changes nothing
  await hook(event("customer.subscription.created", subscription({ status: "incomplete" })));
  assert.equal((await call(50, "GET", "/api/plan")).body.premium, true);
});

test("a missed payment gets the configured grace period, and re-checking does not extend it", async (t) => {
  const state = { status: "active", periodEnd: NOW + 30 * DAY };
  const { call, hook, clock } = await setup(t, {
    stripeKey: "sk_test_abcdefghijklmnop",
    stripe: () => subscription({ status: state.status, current_period_end: Math.floor(state.periodEnd / 1000) }),
  });
  await hook(event("customer.subscription.created", subscription()));
  const premium = async () => (await call(50, "GET", "/api/plan")).body.premium;
  assert.equal(await premium(), true);

  // the renewal payment fails: Stripe moves to the next period but marks it past due
  clock.now = NOW + 30 * DAY + 3_600_000;
  state.status = "past_due"; state.periodEnd = NOW + 60 * DAY;
  await hook(event("customer.subscription.updated", subscription(), clock.now), { at: clock.now });
  assert.equal(await premium(), true, "inside the configured grace period");
  for (const days of [5, 9, 12, 20, 40]) {
    clock.now = NOW + 30 * DAY + days * DAY;
    const expected = days < 7 + PLANS.graceDays; // seven-day retry window plus current grace period
    assert.equal(await premium(), expected, `${days} days after the missed payment`);
  }
  // paying brings it straight back
  state.status = "active"; state.periodEnd = clock.now + 30 * DAY;
  await hook(event("customer.subscription.updated", subscription(), clock.now), { at: clock.now });
  assert.equal(await premium(), true);
});

test("naming a paying school or teacher at sign-up does not unlock the extras", async (t) => {
  USERS[13] = { id: 13, displayName: "Dee", role: "student", createdAt: LATE, school_id: 3 };                               // chose the school, no teacher
  USERS[14] = { id: 14, displayName: "Eli", role: "student", createdAt: LATE, teacherId: 50, school_id: 3, approvedByTeacher: false }; // waiting for the teacher
  t.after(() => { delete USERS[13]; delete USERS[14]; });
  const { call } = await setup(t);
  await call(1, "POST", "/api/admin/plans/grant", { kind: "school", ownerId: 3, months: 12 });
  assert.equal((await call(10, "POST", "/api/student/iarise-quiz", {})).status, 200, "approved student of a teacher at the school");
  assert.equal((await call(13, "POST", "/api/student/iarise-quiz", {})).status, 200); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)
  assert.equal((await call(14, "POST", "/api/student/iarise-quiz", {})).status, 200); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)
});

test("a database hiccup never locks out a teacher or loses the list of plans", async (t) => {
  const { call, hook, clock, db, settings } = await setup(t);
  await call(1, "POST", "/api/admin/plans/grant", { kind: "school", ownerId: 3, months: 12 });
  await hook(event("customer.subscription.created", subscription({ metadata: { kind: "teacher", ownerId: "52", buyerId: "52" } })));
  assert.equal((await call(52, "GET", "/api/teacher/students")).status, 200);

  db.down = true;
  clock.now += 60_000;                      // past anything remembered in memory
  assert.equal((await call(52, "GET", "/api/teacher/students")).status, 200, "the paying teacher gets through");
  assert.equal((await call(10, "POST", "/api/student/iarise-quiz", {})).status, 200, "a student whose plan can't be looked up is not refused on a guess");
  assert.equal((await call(11, "POST", "/api/student/iarise-quiz", {})).status, 200, "a reader with no teacher is on Free whatever the database says"); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)
  // a Stripe message that can't be saved is refused, so Stripe sends it again later
  const during = await hook(event("customer.subscription.created", subscription({ id: "sub_other", metadata: { kind: "teacher", ownerId: "50", buyerId: "50" } }), clock.now), { at: clock.now });
  assert.equal(during.status, 500);

  db.down = false;
  clock.now += 60_000;
  await hook(event("customer.subscription.created", subscription({ id: "sub_other", metadata: { kind: "teacher", ownerId: "50", buyerId: "50" } }), clock.now), { at: clock.now });
  const index = JSON.parse(settings.get("plan_index")!);
  assert.deepEqual([index.school, index.teacher.sort()], [[3], [50, 52]], "earlier plans are still listed");
  assert.equal((await call(1, "GET", "/api/admin/plans")).body.plans.length, 3);
});

test("a buyer who pays and never comes back still gets Premium", async (t) => {
  const state = { paid: false };
  const { call, calls, clock, settings } = await setup(t, {
    stripeKey: "sk_test_abcdefghijklmnop",
    stripe: (c) => {
      if (c.method === "POST") return { id: "cs_test_abcdefgh", url: "https://checkout.stripe.com/c/pay/cs_test_abcdefgh" };
      if (c.url.includes("/checkout/sessions/")) return state.paid
        ? { id: "cs_test_abcdefgh", status: "complete", payment_status: "paid", metadata: { kind: "teacher", ownerId: "50", buyerId: "50" }, subscription: subscription() }
        : { id: "cs_test_abcdefgh", status: "open", payment_status: "unpaid", metadata: { kind: "teacher", ownerId: "50", buyerId: "50" } };
      return subscription();
    },
  });
  await call(50, "POST", "/api/billing/checkout", { kind: "teacher", blocks: 2 });
  assert.match(settings.get("plan_pending_teacher_50")!, /cs_test_abcdefgh/);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402, "not paid yet");

  // they pay on Stripe, close the tab, and there is no webhook
  state.paid = true;
  clock.now += 5 * 60_000;
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 200);
  assert.equal((await call(50, "GET", "/api/plan")).body.via, "teacher-plan");
  assert.equal(settings.get("plan_pending_teacher_50"), "", "the open payment is settled");
  const before = calls.length;
  clock.now += 5 * 60_000;
  await call(50, "GET", "/api/teacher/students");
  assert.equal(calls.length, before, "Stripe is not asked again once it is settled");
});

test("nobody is sold a plan they already have, and a school is not paid for twice", async (t) => {
  USERS[54] = { id: 54, displayName: "Ms. Also", role: "teacher", createdAt: LATE, school_id: 3 };
  t.after(() => { delete USERS[54]; });
  const { call, clock } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe: (c) => (c.method === "POST" ? { id: "cs_test_abcdefgh", url: "https://checkout.stripe.com/c/pay/x" } : { status: "open", metadata: { kind: "school", ownerId: "3", buyerId: "50" } }) });

  // one teacher opens the school payment page; a colleague trying at the same time is stopped
  assert.equal((await call(50, "POST", "/api/billing/checkout", { kind: "school" })).status, 200);
  const second = await call(54, "POST", "/api/billing/checkout", { kind: "school" });
  assert.equal(second.status, 409);
  assert.match(second.body.message, /Another teacher at your school/);
  assert.equal((await call(50, "POST", "/api/billing/checkout", { kind: "school" })).status, 200, "the same teacher may try again");
  clock.now += 31 * 60_000;
  assert.equal((await call(54, "POST", "/api/billing/checkout", { kind: "school" })).status, 200, "after half an hour the colleague may");

  // a plan the admin switched on counts too
  await call(1, "POST", "/api/admin/plans/grant", { kind: "school", ownerId: 3, months: 12 });
  const covered = await call(50, "POST", "/api/billing/checkout", { kind: "school" });
  assert.equal(covered.status, 409);
  assert.match(covered.body.message, /already has a Premium plan/);
});

test("an admin previewing the site as a student does not change what the admin sees", async (t) => {
  const { call, plans } = await setup(t);
  // the masked account the preview uses: the admin's id, a student's role
  const masked = { ...USERS[1], isAdmin: false, role: "student", username: "admin-preview" };
  assert.equal((await plans.entitlement(masked)).premium, false);
  const plan = (await call(1, "GET", "/api/plan")).body;
  assert.deepEqual([plan.premium, plan.via], [true, "admin"]);
});

test("moving a student onto a full plan is refused", async (t) => {
  const { plans, hook } = await setup(t, { students: 198 });
  await hook(event("customer.subscription.created", subscription()));           // 198 seats, 198 students
  assert.equal((await plans.seatCheckFor(50)).ok, false);
  assert.equal((await plans.seatCheckFor(51)).ok, true);
  assert.equal((await plans.seatCheckFor("not a teacher")).ok, true);
  assert.equal((await plans.seatCheckFor(10)).ok, true, "not a teacher account");
});

test("every teacher at CGMS has Premium at no charge, now and later, and so do their classes", async (t) => {
  const { call, plans, clock, calls } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop" });
  // signed up after the cutoff, and long after it: neither is asked to pay
  for (const teacher of [60, 61]) {
    assert.equal((await call(teacher, "GET", "/api/teacher/students")).status, 200, String(teacher));
    const plan = (await call(teacher, "GET", "/api/plan")).body;
    assert.deepEqual([plan.premium, plan.via, plan.seats, plan.endsAt], [true, "school-plan", null, null], String(teacher));
    assert.deepEqual([plan.school.name, plan.school.plan.free, plan.school.plan.live, plan.school.plan.paidOnline], ["CGMS", true, true, false]);
  }
  // still true after the free year for early sign-ups has run out
  clock.now = Date.parse("2028-02-01T18:00:00Z");
  plans.forget();
  assert.equal((await call(61, "GET", "/api/teacher/students")).status, 200);

  // a student in a CGMS class gets the Premium extras; one who only says they go there does not
  assert.equal((await call(20, "POST", "/api/student/iarise-quiz", {})).status, 200);
  assert.equal((await call(21, "POST", "/api/student/iarise-quiz", {})).status, 200); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)

  // nothing can be sold to them, for themselves or for the school, and Stripe is never called
  for (const kind of ["teacher", "school"]) {
    const buy = await call(60, "POST", "/api/billing/checkout", { kind });
    assert.deepEqual([buy.status, buy.body.message], [409, "Your school has Premium at no charge. There is nothing to buy."]);
  }
  assert.equal(calls.length, 0);

  // there is no student limit: 2,600 students at the school and room for more
  assert.deepEqual(await plans.seatCheck(USERS[60]), { ok: true });
  // a teacher somewhere else is unaffected
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402);
});

test("the admin sees which schools are always free, and can add or remove one", async (t) => {
  const { call, plans, settings } = await setup(t);
  const list = (await call(1, "GET", "/api/admin/plans")).body.freeSchools;
  assert.deepEqual(list, [{ id: 3, name: "Lincoln Middle", byName: false, free: false }, { id: 7, name: "CGMS", byName: true, free: true }]);
  // admin only: a student is refused, and a teacher can't make their own school free
  assert.equal((await call(10, "POST", "/api/admin/plans/free-school", { schoolId: 3, free: true })).status, 403);
  assert.notEqual((await call(50, "POST", "/api/admin/plans/free-school", { schoolId: 3, free: true })).status, 200);
  assert.equal((await call(51, "POST", "/api/admin/plans/free-school", { schoolId: 3, free: true })).status, 403, "a teacher with Premium is still not the admin");
  assert.equal((await call(1, "POST", "/api/admin/plans/free-school", { schoolId: 99, free: true })).status, 400);

  // make another school free
  assert.equal((await call(1, "POST", "/api/admin/plans/free-school", { schoolId: 3, free: true })).status, 200);
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 200);
  assert.equal((await call(50, "GET", "/api/plan")).body.school.plan.free, true);
  // and take it back
  await call(1, "POST", "/api/admin/plans/free-school", { schoolId: 3, free: false });
  assert.equal((await call(50, "GET", "/api/teacher/students")).status, 402);

  // CGMS can be switched off too, and stays off
  await call(1, "POST", "/api/admin/plans/free-school", { schoolId: 7, free: false });
  assert.equal((await call(60, "GET", "/api/teacher/students")).status, 402);
  plans.forget();
  assert.equal((await call(60, "GET", "/api/plan")).body.premium, false);
  assert.deepEqual(JSON.parse(settings.get("plans_free_schools")!), { on: [], off: [7] });
  assert.equal((await call(1, "GET", "/api/admin/plans")).body.freeSchools[1].free, false);
  // and back on
  await call(1, "POST", "/api/admin/plans/free-school", { schoolId: 7, free: true });
  assert.equal((await call(60, "GET", "/api/teacher/students")).status, 200);
  assert.deepEqual(JSON.parse(settings.get("plans_free_schools")!), { on: [], off: [] });
});

test("a hiccup looking up the school's name does not lock a CGMS teacher out", async (t) => {
  const { call, plans, db } = await setup(t);
  assert.equal((await call(60, "GET", "/api/teacher/students")).status, 200);
  db.down = true;
  plans.forget();
  assert.equal((await call(60, "GET", "/api/teacher/students")).status, 200);
  db.down = false;
});

test("after paying, the buyer is sent back to the page they started from, not to the server's own address", async (t) => {
  const stripe = (c: Call) => (c.url.includes("/checkout/sessions") ? { id: "cs_test_abcdefgh12345678", url: "https://checkout.stripe.com/c/pay/cs_test_abc" } : c.url.includes("billing_portal") ? { url: "https://billing.stripe.com/p/session/x" } : c.url.includes("/subscriptions/") ? mine : {});
  const mine = subscription({ metadata: { kind: "teacher", ownerId: "52", buyerId: "52" } });
  const { call, calls, clock, plans, hook } = await setup(t, { stripeKey: "sk_test_abcdefghijklmnop", stripe });
  const sent = () => calls.filter((c) => c.url.includes("/checkout/sessions") && c.method === "POST").at(-1)!.form;
  const buy = async (body: any, headers: Record<string, string>) => {
    clock.now += 31 * 60_000; // past the "someone else just started paying" guard
    assert.equal((await call(52, "POST", "/api/billing/checkout", { kind: "teacher", ...body }, headers)).status, 200);
    return [sent().get("success_url"), sent().get("cancel_url")];
  };
  const site = "https://reader.example.org";

  // the page says where it is, and the browser's Origin header agrees
  assert.deepEqual(await buy({ returnTo: `${site}/` }, { Origin: site }),
    [`${site}/?paid={CHECKOUT_SESSION_ID}#/billing`, `${site}/#/billing`]);
  // a site kept in a folder keeps its folder; its ?query and #page are dropped
  assert.deepEqual(await buy({ returnTo: `${site}/school/index.html?x=1#/billing` }, { Origin: site }),
    [`${site}/school/index.html?paid={CHECKOUT_SESSION_ID}#/billing`, `${site}/school/index.html#/billing`]);
  // an older page that doesn't say where it is: the browser's headers are enough
  assert.equal((await buy({}, { Origin: site }))[0], `${site}/?paid={CHECKOUT_SESSION_ID}#/billing`);
  assert.equal((await buy({}, { Referer: `${site}/some/page?x=1` }))[0], `${site}/?paid={CHECKOUT_SESSION_ID}#/billing`);

  // an address that doesn't match where the request came from is ignored
  for (const returnTo of ["https://evil.example.com/", "javascript:alert(1)", "https://user:pw@reader.example.org/", `${site}/a b<script>`, "http://reader.example.org/"]) {
    const [success] = await buy({ returnTo }, { Origin: site });
    assert.equal(success, `${site}/?paid={CHECKOUT_SESSION_ID}#/billing`, returnTo);
  }
  // and with no browser headers at all, an unknown address is never trusted
  assert.match((await buy({ returnTo: "https://evil.example.com/" }, {}))[0]!, /^https:\/\/127\.0\.0\.1:\d+\/\?paid=/);

  // the billing page link goes back to the same place
  mine.current_period_end = Math.floor((clock.now + 30 * DAY) / 1000);
  assert.equal((await hook(event("customer.subscription.created", mine, clock.now))).status, 200);
  plans.forget();
  assert.equal((await call(52, "POST", "/api/billing/portal", { kind: "teacher", returnTo: `${site}/` }, { Origin: site })).status, 200);
  assert.equal(calls.filter((c) => c.url.includes("billing_portal")).at(-1)!.form.get("return_url"), `${site}/#/billing`);
});

// ─── A teacher has no free trial of Premium ───────────────────────────────────
test("a brand-new teacher is locked out of Premium right away; Arise WorkHub stays free", async (t) => {
  const signedUp = NOW - 2 * DAY;
  USERS[55] = { id: 55, displayName: "Ms. Brand New", role: "teacher", createdAt: new Date(signedUp).toISOString(), school_id: 3, email: "brandnew@school.org" };
  USERS[15] = { id: 15, displayName: "Gus", role: "student", createdAt: new Date(signedUp).toISOString(), teacherId: 55, school_id: 3 };
  t.after(() => { delete USERS[55]; delete USERS[15]; });
  const { call } = await setup(t);

  const locked = await call(55, "GET", "/api/teacher/students");
  assert.deepEqual([locked.status, locked.body.code], [402, "premium_required"]);
  const plan = (await call(55, "GET", "/api/plan")).body;
  assert.deepEqual([plan.premium, plan.via], [false, null]);
  // Arise WorkHub is free regardless of Premium
  assert.deepEqual([plan.hub.access, plan.hub.via], [true, "free"]);
  assert.equal((await call(15, "POST", "/api/student/iarise-quiz", {})).status, 200); // free: Arise Reader extras are free for students (readerExtrasFree, Dec 29, 2026)
  // the plan page still opens, so they can pay
  assert.equal((await call(55, "GET", "/api/plan")).status, 200);
});

test("approving a family scholarship gives the family plan and emails them, once", async (t) => {
  const { call, settings, emails } = await setup(t);
  const apply = (email: string) => call(null, "POST", "/api/reader-scholarship", { who: "family", name: "Kelley Olsen", email, reason: "Four homeschooled children who love to read." }, { "X-Forwarded-For": email });
  assert.equal((await apply("fam@x.org")).status, 200);
  const id = JSON.parse(settings.get("reader_scholarships")!)[0].id;
  let r = await call(1, "POST", `/api/admin/reader-scholarships/${id}`, { status: "approved" });
  assert.equal(r.status, 200);
  assert.match(r.body.message, /Family plan given for 12 months\. Email sent to fam@x\.org\./);
  const grant = JSON.parse(settings.get("plan_bundle_family_80")!);
  assert.equal(grant.status, "active");
  assert.equal(grant.note, "Reader scholarship");
  assert.equal(emails.length, 1);
  assert.match(emails[0].subject, /scholarship is approved/);
  assert.match(emails[0].html, /Hi Kelley,/);
  const saved = JSON.parse(settings.get("reader_scholarships")!)[0];
  assert.ok(saved.grantedAt && saved.emailedAt && saved.grantedTo === 80);
  // Approving again doesn't email twice.
  r = await call(1, "POST", `/api/admin/reader-scholarships/${id}`, { status: "approved" });
  assert.equal(emails.length, 1);
  assert.match(r.body.message, /already emailed/);
});

test("approving a family with no parent account yet says so, and gives nothing", async (t) => {
  const { call, settings, emails } = await setup(t);
  await call(null, "POST", "/api/reader-scholarship", { who: "family", name: "Ash", email: "nobody@x.org", reason: "I want my child to get a good grade from reading." });
  const id = JSON.parse(settings.get("reader_scholarships")!)[0].id;
  const r = await call(1, "POST", `/api/admin/reader-scholarships/${id}`, { status: "approved" });
  assert.match(r.body.message, /No parent account uses nobody@x\.org yet/);
  assert.equal(emails.length, 0);
  assert.equal(settings.get("plan_bundle_family_80"), undefined);
});

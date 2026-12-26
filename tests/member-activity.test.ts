// Member activity: sign-ups, free trials, payments and cancellations go on the admin's list and to the
// admin's iPhone, once each (shared/memberActivity.ts, server/memberActivity.ts, server/plans.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createPrivateKey, sign, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  addMemberEvents, appleChange, appleDetail, appleNoticeKind, cleanMemberEvents, isAppleTrial, memberPush, memberTally, MEMBER_ACTIVITY_LIMIT, type MemberEvent,
} from "../shared/memberActivity";
import { createMemberActivity, LAST_USER_KEY, ACTIVITY_KEY } from "../server/memberActivity";
import { allAccessProductOf } from "../server/appleStore";
import { registerPlanRoutes } from "../server/plans";
import { infoFromGrant, planView } from "../shared/todoAdmin";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-01T18:00:00Z");

test("a purchase counts once: trial, then paid, then renewals; the same purchase again is nothing new", () => {
  const trial = { originalTransactionId: "7", expiresDate: NOW + 3 * DAY, offerType: 1, offerDiscountType: "FREE_TRIAL" };
  assert.equal(isAppleTrial(trial), true);
  assert.equal(appleChange(null, trial, NOW), "trial");
  const seenTrial = { originalTransactionId: "7", endsAt: new Date(NOW + 3 * DAY).toISOString(), status: "active", appleTrial: true };
  assert.equal(appleChange(seenTrial, trial, NOW), null, "the app sends it again on every open");
  assert.equal(appleChange(seenTrial, { originalTransactionId: "7", expiresDate: NOW + 33 * DAY, price: 9990, currency: "USD" }, NOW), "converted");
  const seenPaid = { originalTransactionId: "7", endsAt: new Date(NOW + 33 * DAY).toISOString(), status: "active" };
  assert.equal(appleChange(seenPaid, { originalTransactionId: "7", expiresDate: NOW + 63 * DAY }, NOW), "renewed");
  assert.equal(appleChange(null, { originalTransactionId: "8", expiresDate: NOW + 30 * DAY }, NOW), "paid", "bought with no trial");
  assert.equal(appleChange(null, { originalTransactionId: "9", expiresDate: NOW - DAY }, NOW), null, "an old purchase seen for the first time is not news");
  assert.equal(appleChange(seenPaid, { originalTransactionId: "7", expiresDate: NOW + 33 * DAY, revocationDate: NOW }, NOW), "refunded");
  assert.equal(appleChange({ ...seenPaid, status: "canceled", endsAt: new Date(NOW).toISOString() }, { originalTransactionId: "7", revocationDate: NOW }, NOW), null, "a refund already saved");
  assert.equal(appleNoticeKind("DID_CHANGE_RENEWAL_STATUS", "AUTO_RENEW_DISABLED"), "cancelled");
  assert.equal(appleNoticeKind("DID_CHANGE_RENEWAL_STATUS", "AUTO_RENEW_ENABLED"), "resumed");
  assert.equal(appleNoticeKind("DID_FAIL_TO_RENEW", undefined), "payment_failed");
  assert.equal(appleNoticeKind("EXPIRED", "VOLUNTARY"), "ended");
  assert.equal(appleNoticeKind("DID_RENEW", undefined), null, "a renewal shows in the purchase itself");
  assert.equal(appleDetail("trial", { originalTransactionId: "7", expiresDate: Date.parse("2026-12-25T08:22:21Z") }), "Free until Dec 25, 2026");
  assert.equal(appleDetail("converted", { originalTransactionId: "7", expiresDate: Date.parse("2027-01-25T08:22:21Z"), price: 9990, currency: "USD" }), "Paid $9.99 · renews Jan 25, 2027");
});

const ev = (o: Partial<MemberEvent>): MemberEvent => ({ id: "x", at: new Date(NOW).toISOString(), kind: "signup", userId: 1, name: "Ana", email: "ana@x.com", detail: "Todo Super App", ...o });

test("the notification reads plainly; several sign-ups become one; test purchases send nothing", () => {
  assert.deepEqual(memberPush([ev({ kind: "trial", detail: "Free until Dec 25, 2026", name: "Mindy" })]), { title: "Free trial started", body: "Mindy · Free until Dec 25, 2026" });
  assert.deepEqual(memberPush([ev({ id: "a" }), ev({ id: "b", name: "Bo" }), ev({ id: "c", name: "Cy" }), ev({ id: "d", name: "Di" })]), { title: "4 new sign-ups", body: "Ana, Bo, Cy and 1 more" });
  assert.equal(memberPush([ev({ kind: "paid", test: true })]), null);
  const list = addMemberEvents([ev({ id: "old", at: new Date(NOW - DAY).toISOString() })], [ev({ id: "new" }), ev({ id: "old", at: new Date(NOW - DAY).toISOString() })]);
  assert.deepEqual(list.map((e) => e.id), ["new", "old"], "newest first, no repeats");
  assert.equal(addMemberEvents([], Array.from({ length: 400 }, (_, i) => ev({ id: `e${i}` }))).length, MEMBER_ACTIVITY_LIMIT);
  assert.deepEqual(cleanMemberEvents([{ junk: 1 }, ev({ id: "ok" }), null]).map((e) => e.id), ["ok"]);
  assert.deepEqual(memberTally([ev({}), ev({ id: "t", kind: "trial" }), ev({ id: "p", kind: "converted" }), ev({ id: "q", kind: "paid", test: true }), ev({ id: "z", kind: "cancelled", at: new Date(NOW - 9 * DAY).toISOString() })], NOW), { signup: 1, trial: 1, paid: 1, cancelled: 0 });
});

test("the admin page calls Apple's free trial a free trial, not paying", () => {
  const g: any = { kind: "all_access", ownerId: 5, source: "apple", status: "active", seats: 1, endsAt: new Date(NOW + 3 * DAY).toISOString(), updatedAt: new Date(NOW).toISOString(), appleTrial: true };
  const v = planView(infoFromGrant(g, NOW), false, NOW, "Todo Super App Unlimited");
  assert.equal(v.tier, "trial"); assert.equal(v.label, "Free trial"); assert.match(v.detail, /^Apple charges /);
  assert.equal(planView(infoFromGrant({ ...g, appleTrial: undefined }, NOW), false, NOW, "Todo Super App Unlimited").tier, "paid");
  assert.match(planView(infoFromGrant({ ...g, cancelAtPeriodEnd: true }, NOW), false, NOW).detail, /^Cancelled: ends /);
});

// A small stand-in for the database: settings and users, with the calls server/memberActivity.ts makes.
function fakeDb(users: any[], settings = new Map<string, string>()) {
  const from = (table: string) => {
    const rows = () => (table === "users" ? users : [...settings].map(([key, value]) => ({ key, value })));
    const f: { col: string; op: string; v: any }[] = [];
    let ord: { col: string; asc: boolean } | null = null, lim = 1000, patch: any = null, upsert: any = null;
    const q: any = {
      select: () => q, eq: (col: string, v: any) => { f.push({ col, op: "eq", v }); return q; }, gt: (col: string, v: any) => { f.push({ col, op: "gt", v }); return q; }, gte: (col: string, v: any) => { f.push({ col, op: "gte", v }); return q; },
      in: (col: string, v: any[]) => { f.push({ col, op: "in", v }); return q; }, order: (col: string, o: any) => { ord = { col, asc: o?.ascending !== false }; return q; }, limit: (n: number) => { lim = n; return q; },
      update: (p: any) => { patch = p; return q; }, upsert: (r: any) => { upsert = r; return q; },
      maybeSingle: () => q.then((r: any) => ({ data: r.data[0] ?? null, error: null })),
      then: (ok: any, bad: any) => {
        if (upsert) { settings.set(upsert.key, upsert.value); return Promise.resolve({ data: [upsert], error: null }).then(ok, bad); }
        let list = rows().filter((r: any) => f.every(({ col, op, v }) => op === "eq" ? String(r[col]) === String(v) : op === "gt" ? Number(r[col]) > Number(v) : op === "gte" ? r[col] != null && String(r[col]) >= String(v) : v.includes(r[col])));
        if (ord) { const { col, asc } = ord; list = [...list].sort((a: any, b: any) => (asc ? 1 : -1) * (Number(a[col]) - Number(b[col]))); }
        list = list.slice(0, lim);
        if (patch) for (const r of list) settings.set(r.key, patch.value);
        return Promise.resolve({ data: list, error: null }).then(ok, bad);
      },
    };
    return q;
  };
  return { from, settings };
}

test("new accounts are picked up once a minute, once each, without the admin or sample accounts", async () => {
  const users: any[] = [
    { id: 1, username: "admin", is_admin: true, created_at: new Date(NOW - DAY).toISOString() },
    { id: 2, username: "old", display_name: "Old", role: "todo", created_at: new Date(NOW - 10 * DAY).toISOString() },
    { id: 5, username: "older", display_name: "Older", role: "todo", created_at: new Date(NOW - 60 * DAY).toISOString() },
  ];
  const db = fakeDb(users);
  const sent: any[] = [];
  const m = createMemberActivity({ db: () => db as any, notify: async (msg) => { sent.push(msg); }, now: () => NOW, log: () => {} });
  assert.equal(await m.checkSignups(), 0, "the first check notes where to start, and sends nothing");
  assert.equal(db.settings.get(LAST_USER_KEY), "5");
  assert.deepEqual((await m.list()).map((e) => e.name), ["Old"], "the last 30 days are listed quietly, without the admin");
  assert.equal(sent.length, 0);
  users.push({ id: 6, username: "mindy", display_name: "Mindy Menchaca", email: "m@x.com", role: "todo", created_at: new Date(NOW).toISOString() });
  users.push({ id: 7, username: "sample-teacher", role: "teacher" });
  assert.equal(await m.checkSignups(), 1);
  assert.equal(sent.length, 1); assert.equal(sent[0].title, "New sign-up"); assert.equal(sent[0].body, "Mindy Menchaca · Todo Super App");
  assert.equal(await m.checkSignups(), 0, "not twice"); assert.equal(sent.length, 1);
  const list = await m.list();
  assert.deepEqual(list.map((e) => [e.kind, e.name]), [["signup", "Mindy Menchaca"], ["signup", "Old"]]);
  assert.equal(JSON.parse(db.settings.get(ACTIVITY_KEY)!).length, 2);
});

// The whole path, with Apple's signed messages (the made-up chain in tests/fixtures, as in apple-store.test.ts).
const CHAIN = JSON.parse(readFileSync("tests/fixtures/apple-test-chain.json", "utf8"));
const ROOT = createHash("sha256").update(new X509Certificate(Buffer.from(CHAIN.x5c[2], "base64")).raw).digest("hex").toUpperCase();
const KEY = createPrivateKey(CHAIN.leafKey);
const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jws = (payload: unknown) => { const h = enc({ alg: "ES256", x5c: CHAIN.x5c }), b = enc(payload); return `${h}.${b}.${sign("sha256", Buffer.from(`${h}.${b}`), { key: KEY, dsaEncoding: "ieee-p1363" }).toString("base64url")}`; };
const BUNDLE = "com.arisereader.arisetodo";

test("Apple's purchase and notices report: trial, cancelled, back on, turned into paid, ended — each once", async () => {
  const settings = new Map<string, string>();
  let clock = NOW;
  const routes: Record<string, Function[]> = {};
  const app: any = { get: (p: string, ...h: Function[]) => { routes["GET " + p] = h; }, post: (p: string, ...h: Function[]) => { routes["POST " + p] = h; }, use: () => {} };
  const USERS: Record<number, any> = { 90: { id: 90, role: "todo" } };
  const auth = (req: any, _res: any, next: any) => { req.user = USERS[Number(req.headers.authorization)]; return next(); };
  const plans = registerPlanRoutes(app, auth as any, ((_q: any, _s: any, n: any) => n()) as any, {
    appleVerify: { rootSha256: ROOT }, getSetting: async (k: string) => settings.get(k) ?? "", upsertSetting: async (k: string, v: string) => { settings.set(k, v); },
    userForToken: async (t: string) => USERS[Number(t)] ?? null, getUser: async (id: number) => USERS[id] ?? null,
    countTeacherStudents: async () => 0, countSchoolStudents: async () => 0, parentChildIds: async () => [], studentParentIds: async () => [], teacherStudentIds: async () => [],
    schoolName: async () => "", envStripeKey: () => "", fetch: (async () => ({ ok: false, json: async () => ({}) })) as any, now: () => clock,
  } as any);
  const heard: { kind: string; userId: number; test?: boolean }[] = [];
  plans.onMember((c) => heard.push({ kind: c.kind, userId: c.userId, ...(c.test ? { test: true } : {}) }));
  const call = async (method: string, path: string, who: number | null, body: any = {}) => {
    const req: any = { headers: { authorization: who === null ? "" : String(who) }, body, originalUrl: path };
    const out: any = { status: 200, body: null };
    const res: any = { status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; return res; }, set() { return res; } };
    const chain = routes[`${method} ${path}`]; let i = 0; const next = async () => { const h = chain[i++]; if (h) await h(req, res, next); }; await next();
    return out;
  };
  const tx = (o: any = {}) => ({ bundleId: BUNDLE, productId: allAccessProductOf(BUNDLE), originalTransactionId: "3000", transactionId: "3000", purchaseDate: NOW, signedDate: NOW, expiresDate: NOW + 3 * DAY, environment: "Production", offerType: 1, offerDiscountType: "FREE_TRIAL", ...o });
  const notice = (type: string, subtype: string | undefined, t: any, autoRenewStatus?: number) => ({ signedPayload: jws({ notificationType: type, subtype, notificationUUID: `${type}-${subtype}-${t.transactionId}`, data: { bundleId: BUNDLE, signedTransactionInfo: jws(t), ...(autoRenewStatus === undefined ? {} : { signedRenewalInfo: jws({ originalTransactionId: "3000", autoRenewStatus }) }) } }) });

  const token = (await call("GET", "/api/all-access/apple-token", 90)).body.token;
  assert.equal((await call("POST", "/api/all-access/apple", 90, { transaction: jws(tx({ appAccountToken: token })) })).status, 200);
  await call("POST", "/api/all-access/apple", 90, { transactions: [jws(tx({ appAccountToken: token }))] });
  assert.deepEqual(heard, [{ kind: "trial", userId: 90 }], "opening the app again is not a second trial");
  const seen = await plans.allAccess(90, USERS[90]);
  assert.equal(seen.grant?.appleTrial, true);

  await call("POST", "/api/apple/notifications", null, notice("DID_CHANGE_RENEWAL_STATUS", "AUTO_RENEW_DISABLED", tx(), 0));
  assert.equal((await plans.allAccess(90, USERS[90])).grant?.cancelAtPeriodEnd, true, "set to stop when the trial ends");
  await call("POST", "/api/apple/notifications", null, notice("DID_CHANGE_RENEWAL_STATUS", "AUTO_RENEW_ENABLED", tx(), 1));
  assert.equal((await plans.allAccess(90, USERS[90])).grant?.cancelAtPeriodEnd, undefined);

  clock = NOW + 3 * DAY + 60_000;
  const paid = tx({ transactionId: "3001", signedDate: clock, purchaseDate: clock, expiresDate: NOW + 33 * DAY, offerType: undefined, offerDiscountType: undefined, price: 9990, currency: "USD" });
  await call("POST", "/api/apple/notifications", null, notice("DID_RENEW", undefined, paid, 1));
  await call("POST", "/api/all-access/apple", 90, { transactions: [jws({ ...paid, appAccountToken: token })] });
  const g = (await plans.allAccess(90, USERS[90])).grant;
  assert.equal(g?.appleTrial, undefined, "paying now"); assert.equal(g?.status, "active");

  clock = NOW + 34 * DAY;
  await call("POST", "/api/apple/notifications", null, notice("EXPIRED", "VOLUNTARY", paid, 0));
  assert.deepEqual(heard.map((h) => h.kind), ["trial", "cancelled", "resumed", "converted", "ended"]);

  // Apple's test purchases are listed as tests (no notification goes out for them).
  await call("POST", "/api/all-access/apple", 90, { transaction: jws(tx({ originalTransactionId: "4000", transactionId: "4000", appAccountToken: token, environment: "Sandbox", signedDate: clock, purchaseDate: clock, expiresDate: clock + 3 * DAY })) });
  assert.deepEqual(heard.at(-1), { kind: "trial", userId: 90, test: true });
});

// Academic Recovery Advisory referrals: cleaning, ordering, and the routes (private form link, no account).
// Run with: npx tsx --test tests/recovery-referrals.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { cleanReferrals, cleanSubmission, countBySeverity, referralsCsv, sortReferrals, type Referral } from "../shared/recoveryReferrals";
import { registerRecoveryRoutes } from "../server/recoveryReferrals";

const ref = (id: string, severity: 1 | 2 | 3, createdAt: string, extra: Partial<Referral> = {}): Referral =>
  ({ id, teacher: "Ms. Lee", student: `Student ${id}`, grade: "7", work: "Science lab", severity, laptop: "Yes", notes: "", createdAt, status: "new", ...extra });

test("a submission needs a name, a student, the work and a level of 1 to 3", () => {
  assert.deepEqual(cleanSubmission({ teacher: "A", student: "B", work: "C", severity: 4 }), { error: "Please pick how much the student needs this (1, 2 or 3)." });
  assert.ok("error" in cleanSubmission({ teacher: "", student: "B", work: "C", severity: 1 }));
  const ok: any = cleanSubmission({ teacher: " Ms.  Lee ", student: "Ava", work: "Lab 4", severity: "3", laptop: "Maybe", grade: "8" });
  assert.deepEqual([ok.teacher, ok.severity, ok.laptop], ["Ms. Lee", 3, ""]);
});

test("neediest first, done last, oldest first within a level", () => {
  const sorted = sortReferrals([ref("a", 1, "2026-12-01"), ref("b", 3, "2026-12-02"), ref("c", 3, "2026-12-01"), ref("d", 3, "2026-11-30", { status: "done" })]);
  assert.deepEqual(sorted.map((r) => r.id), ["c", "b", "a", "d"]);
  assert.deepEqual(countBySeverity(sorted), { 1: 1, 2: 0, 3: 2 });
});

test("saved rows are cleaned and the spreadsheet text quotes commas and quotes", () => {
  assert.deepEqual(cleanReferrals([ref("a", 2, "x"), { id: "a", student: "dup", severity: 1 }, { id: "z", student: "", severity: 1 }, { id: "q", student: "Q", severity: 9 }]).map((r) => r.id), ["a"]);
  assert.match(referralsCsv([ref("a", 2, "t", { work: 'Lab, "4"' })]), /"Lab, ""4"""/);
});

// A stand-in for Express: it keeps each route's handlers and runs them with a plain request and answer.
function fakeApp() {
  const routes: { method: string; parts: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string, ...handlers: any[]) => { routes.push({ method, parts: path.split("/"), handlers }); };
  const app: any = { get: add("GET"), post: add("POST"), patch: add("PATCH"), delete: add("DELETE") };
  const call = async (method: string, path: string, body?: any) => {
    const parts = path.split("/");
    const route = routes.find((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(":") || p === parts[i]));
    if (!route) return { status: 404, body: { message: "no route" } };
    const params: Record<string, string> = {};
    route.parts.forEach((p, i) => { if (p.startsWith(":")) params[p.slice(1)] = parts[i]; });
    const out: { status: number; body: any } = { status: 200, body: undefined };
    const res: any = { set() { return res; }, type() { return res; }, status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; return res; }, send(b: any) { out.body = b; return res; } };
    const req: any = { params, body, headers: {}, ip: "1.2.3.4", socket: {} };
    for (const h of route.handlers) {
      let went = false;
      await h(req, res, () => { went = true; });
      if (!went) break;
    }
    return out;
  };
  return { app, call };
}

test("routes: link made once, anyone with it can send, a wrong link is refused, the owner can update and delete", async () => {
  const store = new Map<string, string>();
  const { app, call } = fakeApp();
  let n = 0;
  registerRecoveryRoutes(app, (req: any, _res: any, next: any) => { req.user = { id: 7 }; next(); }, {
    gate: async () => true, read: async (k) => store.get(k) ?? null, write: async (k, v) => { store.set(k, v); },
    newToken: () => String(++n).repeat(32).slice(0, 32),
  });
  const first = (await call("GET", "/api/teacher-hub/recovery")).body;
  assert.equal((await call("GET", "/api/teacher-hub/recovery")).body.token, first.token, "the link is made once");
  assert.equal((await call("GET", `/api/recovery-form/${"b".repeat(32)}`)).status, 404);
  assert.equal((await call("GET", `/api/recovery-form/${first.token}`)).status, 200);
  assert.equal((await call("POST", `/api/recovery-form/${first.token}`, { teacher: "Ms. Lee", student: "Ava", work: "Lab 4", severity: 3 })).status, 200);
  assert.equal((await call("POST", `/api/recovery-form/${first.token}`, { teacher: "Ms. Lee", student: "Ava" })).status, 400);
  const list = (await call("GET", "/api/teacher-hub/recovery")).body;
  assert.equal(list.referrals.length, 1);
  const id = list.referrals[0].id;
  assert.equal((await call("PATCH", `/api/teacher-hub/recovery/${id}`, { status: "scheduled" })).status, 200);
  assert.equal((await call("PATCH", `/api/teacher-hub/recovery/${id}`, { status: "nope" })).status, 400);
  assert.equal((await call("GET", "/api/teacher-hub/recovery")).body.referrals[0].status, "scheduled");
  const reset = (await call("POST", "/api/teacher-hub/recovery/reset")).body;
  assert.notEqual(reset.token, first.token);
  assert.equal((await call("GET", `/api/recovery-form/${first.token}`)).status, 404, "the old link stops working");
  assert.equal((await call("GET", `/api/recovery-form/${reset.token}`)).status, 200);
  assert.equal((await call("DELETE", `/api/teacher-hub/recovery/${id}`)).status, 200);
  assert.equal((await call("GET", "/api/teacher-hub/recovery")).body.referrals.length, 0);
});

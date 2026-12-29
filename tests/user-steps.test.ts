// Dec 28, 2026: where new users stop, step by step (shared/userSteps.ts, server/userSteps.ts, the admin page), setup
// ending with a first task, two welcome mornings, Unlimited offered from the second day, Workouts featured in Discover.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addStep, cleanStepRecord, furthestStep, stepFunnel, USER_STEPS, type StepRecord } from "../shared/userSteps";
import { planWelcomeNudges, welcomeOver, welcomeTime } from "../shared/welcomeNudges";
import { createUserSteps, stepFromBody, STEPS_KEY } from "../server/userSteps";

const read = (p: string) => readFileSync(p, "utf8");
const AT = "2026-12-28T15:00:00.000Z";

test("each step counts once; opening on a later day is day 2, a week later day 7", () => {
  let r: StepRecord = cleanStepRecord({});
  r = addStep(r, "open", AT, "2026-12-28");
  r = addStep(r, "setup", AT);
  const again = addStep(r, "setup", "2026-12-29T00:00:00.000Z");
  assert.equal(again.steps.setup, AT, "only the first time");
  assert.equal(r.steps.day2, undefined, "same day isn't coming back");
  r = addStep(r, "open", "2026-12-29T14:00:00.000Z", "2026-12-29");
  assert.equal(r.steps.day2, "2026-12-29T14:00:00.000Z");
  assert.equal(r.steps.day7, undefined);
  r = addStep(r, "open", "2027-01-03T14:00:00.000Z", "2027-01-03");
  assert.ok(r.steps.day7);
  assert.deepEqual(r.days, ["2026-12-28", "2026-12-29", "2027-01-03"]);
  assert.equal(addStep(r, "open", AT, "not a day").days?.length, 3);
  assert.deepEqual(cleanStepRecord({ steps: { setup: "nope", tour: AT, junk: AT } }).steps, { tour: AT });
});

test("the funnel counts each step in order and how many stopped just before it", () => {
  const recs: StepRecord[] = [
    { steps: { setup: AT, first_task: AT, tour: AT, day2: AT } },
    { steps: { setup: AT, tour: AT } },
    { steps: { setup: AT } },
    { steps: {} },
  ];
  const f = stepFunnel(recs);
  assert.deepEqual(f.map((r) => r.step), [...USER_STEPS]);
  assert.deepEqual(f.slice(0, 4).map((r) => [r.step, r.count, r.lost]), [["account", 4, 0], ["setup", 3, 1], ["first_task", 1, 2], ["tour", 2, 0]]);
  assert.equal(f[0].share, 1);
  assert.equal(furthestStep(recs[0]), "day2");
  assert.equal(furthestStep(recs[3]), "account");
  assert.deepEqual(stepFromBody({ step: "open", day: "2026-12-28" }), { step: "open", day: "2026-12-28" });
  assert.equal(stepFromBody({ step: "trial" }), null, "the free trial is the server's to note");
});

function fakeDb(users: any[], settings = new Map<string, string>()) {
  const from = (table: string) => {
    const rows = () => (table === "users" ? users : [...settings].map(([key, value]) => ({ key, value })));
    const f: [string, string, any][] = []; let upsert: any = null;
    const q: any = {
      select: () => q, eq: (c: string, v: any) => { f.push([c, "eq", v]); return q; }, gte: (c: string, v: any) => { f.push([c, "gte", v]); return q; },
      in: (c: string, v: any[]) => { f.push([c, "in", v]); return q; }, order: () => q, limit: () => q, upsert: (r: any) => { upsert = r; return q; },
      maybeSingle: () => q.then((r: any) => ({ data: r.data[0] ?? null, error: null })),
      then: (ok: any, bad: any) => {
        if (upsert) { settings.set(upsert.key, upsert.value); return Promise.resolve({ data: [upsert], error: null }).then(ok, bad); }
        const list = rows().filter((r: any) => f.every(([c, op, v]) => op === "eq" ? String(r[c]) === String(v) : op === "gte" ? String(r[c]) >= String(v) : v.includes(r[c])));
        return Promise.resolve({ data: list, error: null }).then(ok, bad);
      },
    };
    return q;
  };
  return { from, settings };
}

test("the server keeps each account's steps and reports the new accounts' funnel", async () => {
  const now = Date.parse(AT);
  const users = [
    { id: 1, username: "admin", is_admin: true, role: "todo", created_at: AT },
    { id: 2, username: "ana", display_name: "Ana", role: "todo", created_at: AT },
    { id: 3, username: "bo", display_name: "Bo", role: "todo", created_at: AT },
    { id: 4, username: "old", display_name: "Old", role: "todo", created_at: AT },
  ];
  const db = fakeDb(users);
  const s = createUserSteps({ db: () => db as any, now: () => now, log: () => {} });
  await Promise.all([s.record(2, "open", "2026-12-28"), s.record(2, "setup"), s.record(2, "first_task")]);
  await s.record(3, "open", "2026-12-28");
  await s.record(2, "trial");
  assert.deepEqual(Object.keys(JSON.parse(db.settings.get(STEPS_KEY(2))!).steps).sort(), ["first_task", "setup", "trial"], "steps sent together all stay");
  const rep = await s.report(30);
  assert.equal(rep.tracked, 2); assert.equal(rep.untracked, 1, "made before steps were kept");
  assert.deepEqual(rep.funnel.slice(0, 3).map((r) => r.count), [2, 1, 1]);
  assert.equal(rep.people.find((p) => p.id === 2)?.furthest, "trial");
});

test("two welcome mornings, after the wake-up time, skipping a morning they already opened the app", () => {
  assert.deepEqual(welcomeTime("07:00"), [7, 30]);
  assert.deepEqual(welcomeTime("05:00"), [7, 0]);
  assert.deepEqual(welcomeTime(undefined), [8, 30]);
  const plan = { made: "2026-12-28", wake: "07:00", first: "Call the dentist", routine: true };
  const evening = new Date(2026, 11, 28, 21, 0);
  const n = planWelcomeNudges(plan, evening);
  assert.equal(n.length, 2);
  assert.equal(n[0].at.getDate(), 29); assert.equal(n[0].at.getHours(), 7); assert.equal(n[0].at.getMinutes(), 30);
  assert.equal(n[0].body, "Today: Call the dentist. Tap to see your day.");
  assert.equal(n[1].at.getDate(), 30);
  const nextMorningEarly = new Date(2026, 11, 29, 6, 0);
  assert.deepEqual(planWelcomeNudges(plan, nextMorningEarly).map((x) => x.at.getDate()), [30], "they're here on the 29th already");
  assert.equal(welcomeOver(plan, new Date(2026, 11, 31, 12)), true);
});

test("setup ends with a first task; Unlimited waits for a later day; the steps are sent; Workouts leads Discover", () => {
  const setup = read("client/src/components/DuoSetup.tsx");
  assert.match(setup, /\.\.\.\(onFirstTask \? \["first" as const\] : \[\]\)\];/, "the last page");
  assert.match(setup, /title="What's one thing you need to do today\?"/);
  assert.match(setup, /trackStep\(userId, "setup"\);/);
  assert.match(setup, /planWelcome\(userId, \{ wake,/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<DuoSetup onFirstTask=\{\(title\) => setData\(\(d\) => \(\{ \.\.\.d, tasks: \[\.\.\.d\.tasks, \{ \.\.\.emptyTask\([^)]*\), title, due: currentDay \}\] \}\)\)\}/);
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(hub);
    assert.match(s, /<AllAccessPopup later userId=\{user\.id\}/, hub);
    assert.match(s, /trackStep\(user\.id, "open"\); void keepWelcomeNudges\(user\.id\);/, hub);
    assert.match(s, /trackStep\(user\.id, "first_task"\)/, hub);
  }
  assert.match(read("client/src/components/AllAccessPopup.tsx"), /if \(later && !pastFirstDay\(userId\)\) return;/);
  assert.match(read("client/src/components/UnlimitedScreen.tsx"), /trackStep\(null, "saw_unlimited"\)/);
  assert.match(read("client/src/components/UnlimitedScreen.tsx"), /if \(trialDays > 0\) trackStep\(null, "tapped_trial"\);/);
  assert.match(read("client/src/components/AppWalkthrough.tsx"), /trackStep\(userId, "tour"\)/);
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /trackStep\(user\?\.id, "store"\)/);
  assert.match(store, /const DISCOVER_TOP = "life-fit-workouts";/);
  assert.match(store, /live\.find\(\(p\) => p\.id === DISCOVER_TOP\) \?\? live\.find\(\(p\) => p\.name === "Arise Email"\)/);
  assert.match(store, /\[\.\.\.live\.filter\(\(p\) => ON_PREMIUM_SHELF\.includes\(p\.id\)\), \.\.\.paid\]/);
  assert.match(read("server/todoAdmin.ts"), /if \(!c\.test && \(c\.kind === "trial" \|\| c\.kind === "paid"\)\) void steps\.record\(c\.userId, "trial"\);/);
  assert.match(read("client/src/pages/TodoAdmin.tsx"), /<StepsPanel api=\{api\} onOpen=\{setOpen\} \/>/);
});

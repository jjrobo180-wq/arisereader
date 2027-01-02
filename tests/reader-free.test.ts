// Arise Reader is 100% free for everyone until the owner sets a cap (READER_FREE_FOR_ALL in shared/plans.ts).
// Run with: npx tsx --test tests/reader-free.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { READER_FREE_FOR_ALL, readerAccessFor, readerExtrasFree } from "../shared/plans";

const NEW = "2026-11-20T00:00:00Z"; // after the paid plans started: these accounts were locked before
const now = Date.parse("2026-11-22T00:00:00Z");

test("the switch is on", () => assert.equal(READER_FREE_FOR_ALL, true));

test("a brand-new student and parent with no plan read free", () => {
  for (const role of ["student", "parent"] as const) {
    const p = { id: 9, role, createdAt: NEW, username: "newkid" } as any;
    assert.deepEqual(readerAccessFor(p, { now }), { access: false, via: null }, `${role}: locked without the switch`);
    assert.deepEqual(readerAccessFor(p, { now, freeForAll: true }), { access: true, via: "free" }, `${role}: free with it`);
  }
});

test("a family that pays still counts as paying (their paid rewards keep working)", () => {
  const grant = { startsAt: "2026-11-01T00:00:00Z", endsAt: "2027-11-01T00:00:00Z" } as any;
  const kid = { id: 3, role: "student", createdAt: NEW, username: "kid" } as any;
  assert.equal(readerAccessFor(kid, { now, freeForAll: true, familyGrants: [grant] }).via, "family-plan");
});

test("the server turns it on after the plan lookups, and the paid-rewards check still asks for a real family plan", () => {
  const server = readFileSync(join(new URL("..", import.meta.url).pathname, "server/plans.ts"), "utf8");
  assert.match(server, /value = readerAccessFor\(p, \{ \.\.\.facts, freeForAll: READER_FREE_FOR_ALL \}\);/);
  const routes = readFileSync(join(new URL("..", import.meta.url).pathname, "server/routes.ts"), "utf8");
  assert.match(routes, /a\.via === "family-plan" \|\| a\.via === "admin"/);
});

test("teachers: a school or district license; every teacher signed up before the change keeps their account", () => {
  const before = { id: 1, role: "teacher", createdAt: "2026-11-20T00:00:00Z", username: "t1" } as any;
  const after = { id: 2, role: "teacher", createdAt: "2026-11-24T00:00:00Z", username: "t2" } as any;
  const later = Date.parse("2026-12-01T00:00:00Z");
  assert.deepEqual(readerAccessFor(before, { now: later, freeForAll: true }), { access: true, via: "existing" });
  assert.deepEqual(readerAccessFor(after, { now: later, freeForAll: true }), { access: false, via: null }, "free for all doesn't cover new teachers");
  const grant = { startsAt: "2026-11-01T00:00:00Z", endsAt: "2027-11-01T00:00:00Z" } as any;
  assert.equal(readerAccessFor(after, { now: later, freeForAll: true, schoolGrant: grant }).via, "school-plan");
  assert.equal(readerAccessFor({ ...after, createdAt: null }, { now: later }).access, true, "no sign-up date on record: an old account");
});

test("the teacher pages sell school and district licenses, not one-teacher plans", () => {
  const billing = readFileSync(join(new URL("..", import.meta.url).pathname, "client/src/pages/Billing.tsx"), "utf8");
  assert.doesNotMatch(billing, /data-testid="billing-buy-teacher"/, "no one-teacher Reader plan for sale");
  assert.match(billing, /data-testid="billing-district"/);
  assert.match(billing, /Teacher accounts come with a school license/);
  const sub = readFileSync(join(new URL("..", import.meta.url).pathname, "client/src/pages/ReaderSubscribe.tsx"), "utf8");
  assert.match(sub, /\{ who: "Students & parents", price: "Free"/);
  assert.match(sub, /\{ who: "Districts", price: "Ask"/);
  assert.doesNotMatch(sub, /who: "Teachers"/);
});

test("the pricing page: free for students and parents, school and district licenses, no family or class plans", () => {
  const p = readFileSync(join(new URL("..", import.meta.url).pathname, "client/src/pages/Pricing.tsx"), "utf8");
  for (const id of ["pricing-family", "pricing-school", "pricing-district"]) assert.match(p, new RegExp(`data-testid="${id}"`));
  assert.match(p, /<p className="mt-3 text-5xl font-black">\$0<\/p>/);
  assert.doesNotMatch(p, /familyPlan|\/ month/, "no monthly family or class price");
  const landing = readFileSync(join(new URL("..", import.meta.url).pathname, "client/public/reader-landing.html"), "utf8");
  assert.doesNotMatch(landing, /\$7 a month|\$20 a month/);
  assert.match(landing, /@media \(max-width:1340px\)\{\.lnk\{display:none\}\.lnk1\{display:inline-block!important\}\}/, "the menu fits on laptop screens: the two sign-in links become one");
});

// The owner, Dec 29, 2026: the Arise Reader app told a parent about Arise To Do's plans, and Reader must never ask a
// student or parent to pay for anything.
test("nothing in Arise Reader asks a student or parent to pay", () => {
  const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.equal(readerExtrasFree("student"), true);
  assert.equal(readerExtrasFree("parent"), true);
  assert.equal(readerExtrasFree("teacher"), false);
  // The Reader app's plan page is Reader's own, not Todo Super App's.
  const plans = rd("client/src/components/NativePlans.tsx");
  assert.match(plans, /if \(isReaderApp\(\)\) return <ReaderPlans \/>;/);
  assert.match(plans, /Arise Reader is free/);
  // A new parent goes straight to Reader; a student or parent never sees the plan page.
  assert.match(rd("client/src/pages/ParentSignup.tsx"), /READER_FREE_FOR_ALL \? "\/reader" : "\/subscribe"/);
  assert.match(rd("client/src/pages/ReaderSubscribe.tsx"), /const freeRole = READER_FREE_FOR_ALL && !!user && user\.role !== "teacher";/);
  assert.match(rd("client/src/pages/ReaderSubscribe.tsx"), /if \(freeRole && !readerLocked\(plan\)\) return <Redirect/);
  // Their extras (AI study sets, lessons from topics) are free, and no refusal quotes a price.
  const server = rd("server/plans.ts");
  assert.match(server, /if \(readerExtrasFree\(req\.user\?\.role\)\) return false;/);
  assert.doesNotMatch(server, /A family plan is \$7 a month/);
});

// Dec 30, 2026 to Jan 1, 2027 (the "Sign-up check" workflow): when the server said a parent was locked, the Reader's gate
// (App.tsx) sent them to the plan page and the plan page sent them straight back, until Safari stopped it
// ("history.replaceState() more than 100 times", then "Something went wrong"). The plan page now shows for an account
// the server locks, and only sends a free student or parent on when it isn't.
test("the plan page and the Reader's gate never send a locked account back and forth", () => {
  const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const sub = rd("client/src/pages/ReaderSubscribe.tsx");
  const wrapper = sub.slice(sub.indexOf("export default function ReaderSubscribe()"), sub.indexOf("function SubscribeScreen()"));
  assert.match(wrapper, /const \{ plan \} = usePlan\(freeRole \? token : null\);/, "it knows the plan the gates went by");
  assert.doesNotMatch(wrapper, /return <Redirect[^;]*;\s*\n\s*return <Redirect/, "no unconditional redirect");
  // The gates lock on the same test the plan page checks.
  const app = rd("client/src/App.tsx");
  assert.match(app, /readerLocked\(plan\)\) return <Redirect to="\/subscribe" replace \/>/);
  assert.match(rd("client/src/lib/plan.ts"), /export const readerLocked = \(plan: PlanInfo \| null\) => !!plan && !!plan\.reader && plan\.reader\.access === false;/);
  // A new parent goes from sign-up to the Reader's page: its code is ready, so no spinner shows in between.
  assert.match(app, /if \(READER_FREE_FOR_ALL\) AriseReader\.preload\(\);/);
});

test("the browser sign-up check follows the flow the apps have now", () => {
  const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const check = rd("script/readerSignupCheck.mjs");
  // Reader free: it reads the same switch, and its fake server lets a student or parent read free like the real one.
  assert.match(check, /READER_FREE_FOR_ALL\\s\*=\\s\*true\/\.test\(await readFile\("shared\/readerFree\.ts"/);
  assert.match(check, /READER_FREE && \(u\.role === "parent" \|\| u\.role === "student"\) \? \{ access: true, via: "free" \}/);
  assert.match(check, /"a locked account sees the plan page, not pages bouncing back and forth"/);
  // Every button and screen it taps or waits for is still in the apps.
  const ids: Record<string, string> = {
    "native-continue": "client/src/pages/TodoStart.tsx", "native-email": "client/src/pages/TodoStart.tsx",
    "unlimited-screen": "client/src/components/UnlimitedScreen.tsx", "unlimited-close": "client/src/components/UnlimitedScreen.tsx",
    "all-access-popup": "client/src/components/AllAccessPopup.tsx", "all-access-popup-later": "client/src/components/AllAccessPopup.tsx",
    "reader-subscribe-site": "client/src/pages/ReaderSubscribe.tsx",
  };
  for (const [id, file] of Object.entries(ids)) {
    assert.ok(check.includes(id), `the check uses ${id}`);
    assert.match(rd(file), new RegExp(`(data-testid|testId)=["{]"?${id}"`), `${id} is in ${file}`);
  }
  for (const id of ["native-name", "native-signup-email", "native-password", "native-username"]) assert.match(rd("client/src/pages/NativeSignIn.tsx"), new RegExp(`testId="${id}"`));
  for (const id of ["parent-display-name", "parent-email", "parent-password"]) assert.match(rd("client/src/pages/ParentSignup.tsx"), new RegExp(`id="${id}"`));
  // The Unlimited screen comes from the second day (AllAccessPopup's `later`); the check plays an earlier first day.
  assert.match(rd("client/src/components/AllAccessPopup.tsx"), /const FIRST = \(id: unknown\) => `arise-first-open:\$\{id\}`;/);
  assert.match(check, /localStorage\.setItem\("arise-first-open:9500", "2026-12-01"\)/);
});

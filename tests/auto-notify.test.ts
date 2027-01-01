// Automatic notifications like Duolingo's (shared/autoNotify.ts, server/autoNotify.ts), and the admin's day-by-day
// view of them (client/src/components/admin/AdminAutoNotify.tsx). The owner, Dec 29, 2026.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAMPAIGNS, DEFAULT_AUTO, cleanAutoConfig, dueNow, fill, isQuiet, localNow, pick, planDays, plusDays, sendMinute, stateOf, wants, type Person } from "../shared/autoNotify";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const TODAY = "2026-12-29"; // a Tuesday
const person = (days: string[], extra: Partial<Person> = {}): Person => ({ userId: 7, name: "Jordan Lee", days: new Set(days), firstDay: "2026-11-01", usualHour: null, ...extra });
const back = (n: number) => plusDays(TODAY, -n);

test("where a person stands: streak, days away, days this week", () => {
  const s = stateOf(person([back(1), back(2), back(3), back(5)]), TODAY);
  assert.deepEqual(s, { activeToday: false, lastDay: back(1), daysAway: 1, streak: 3, weekDays: 4 });
  assert.equal(stateOf(person([TODAY, back(1)]), TODAY).streak, 2, "today counts once they came");
});

test("who gets which kind: daily, streak at risk, come back on days 3/7/14/30 only, tips on days 1-3, recap on Sundays", () => {
  const regular = person([back(1), back(2), back(3)]);
  assert.ok(wants("daily", regular, stateOf(regular, TODAY), TODAY));
  assert.ok(wants("streak", regular, stateOf(regular, TODAY), TODAY));
  const came = person([TODAY, back(1)]);
  assert.equal(wants("daily", came, stateOf(came, TODAY), TODAY), null, "no reminder once they opened the app");
  for (const [away, step] of [[3, 3], [7, 7], [14, 14], [30, 30], [4, null], [31, null]] as const) {
    const p = person([back(away)]);
    assert.deepEqual(wants("comeback", p, stateOf(p, TODAY), TODAY), step === null ? null : { step }, `away ${away}`);
  }
  const fresh = person([back(2)], { firstDay: back(2) });
  assert.deepEqual(wants("welcome", fresh, stateOf(fresh, TODAY), TODAY), { step: 2 });
  const sunday = "2027-01-03";
  const wk = person([plusDays(sunday, -2), plusDays(sunday, -4)]);
  assert.ok(wants("weekly", wk, stateOf(wk, sunday), sunday));
  assert.equal(wants("weekly", wk, stateOf(wk, TODAY), TODAY), null, "only Sundays");
});

test("sending: at their time, never at night, at most two a day, one kind once a day", () => {
  const p = person([back(1), back(2)], { usualHour: 7 });
  assert.equal(sendMinute("daily", 7), 9 * 60, "an hour after they usually open it, not before 9 AM");
  assert.equal(sendMinute("daily", null), 18 * 60);
  assert.equal(dueNow(DEFAULT_AUTO, p, { day: TODAY, minutes: 8 * 60 + 50 }, []), null, "not yet");
  const d = dueNow(DEFAULT_AUTO, p, { day: TODAY, minutes: 9 * 60 + 5 }, []);
  assert.equal(d?.id, "daily");
  assert.equal(dueNow(DEFAULT_AUTO, p, { day: TODAY, minutes: 9 * 60 + 10 }, ["daily"]), null, "once a day");
  const s = dueNow(DEFAULT_AUTO, p, { day: TODAY, minutes: 20 * 60 + 35 }, ["daily"]);
  assert.equal(s?.id, "streak"); assert.match(s!.msg.title + s!.msg.body, /2/);
  assert.equal(dueNow(DEFAULT_AUTO, p, { day: TODAY, minutes: 20 * 60 + 35 }, ["daily", "weekly"]), null, "two a day at most");
  assert.ok(isQuiet(22 * 60) && isQuiet(7 * 60) && !isQuiet(12 * 60));
  assert.equal(dueNow({ ...DEFAULT_AUTO, on: false }, p, { day: TODAY, minutes: 9 * 60 + 5 }, []), null, "the admin's off switch");
  const off = cleanAutoConfig({ campaigns: { daily: { on: false } } });
  assert.notEqual(dueNow(off, p, { day: TODAY, minutes: 9 * 60 + 5 }, [])?.id, "daily", "one kind off");
});

test("the widgets message: once ever, to settled iPhone users, at noon", () => {
  const p = person([back(1), back(3), back(5)], { firstDay: back(5), iphone: true });
  assert.ok(wants("widgets", p, stateOf(p, TODAY), TODAY));
  const noon = { day: TODAY, minutes: 12 * 60 + 5 };
  const d = dueNow(DEFAULT_AUTO, p, noon, []);
  assert.equal(d?.id, "widgets"); assert.match(d!.msg.body, /Add Widget/);
  const no = (x: Partial<Person>, days = [back(1), back(3), back(5)]) => { const q = person(days, { firstDay: back(5), iphone: true, ...x }); return wants("widgets", q, stateOf(q, TODAY), TODAY); };
  assert.equal(no({ iphone: false }), null, "not on the website");
  assert.equal(no({ toldWidgets: true }), null, "never twice");
  assert.equal(no({ firstDay: back(3) }), null, "not while the welcome tips are still going");
  assert.equal(no({}, [back(1), back(5)]), null, "not before they've used it a few days");
  assert.equal(no({}, [back(8), back(9), back(10)]), null, "not to someone who's gone");
  assert.ok(no({}, [TODAY, back(1), back(2)]), "fine on a day they've been here");
  // The admin's plan counts each person once, and the server remembers who's had it.
  const plan = planDays(DEFAULT_AUTO, [p], TODAY, 5).map((x) => x.items.find((i) => i.id === "widgets")!.people);
  assert.deepEqual(plan, [1, 0, 0, 0, 0]);
  const srv = read("server/autoNotify.ts");
  assert.match(srv, /auto_notify_widgets_/); assert.match(srv, /go=store&plugin=/);
});

test("words: the same message for everyone each day, names and numbers filled in, no name left dangling", () => {
  assert.deepEqual(pick(DEFAULT_AUTO, "daily", TODAY), pick(DEFAULT_AUTO, "daily", TODAY));
  assert.notDeepEqual(pick(DEFAULT_AUTO, "daily", TODAY), pick(DEFAULT_AUTO, "daily", plusDays(TODAY, 1)), "a different one each day");
  assert.equal(pick(DEFAULT_AUTO, "comeback", TODAY, 7).title, DEFAULT_AUTO.campaigns.comeback.messages[1].title);
  assert.deepEqual(fill({ title: "What's on today, {name}?", body: "{streak} days. Make it {next}." }, { name: "Jordan Lee", streak: 6 }), { title: "What's on today, Jordan?", body: "6 days. Make it 7." });
  assert.equal(fill({ title: "What's on today, {name}?", body: "" }, { name: "" }).title, "What's on today?");
  const all = JSON.stringify(DEFAULT_AUTO);
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(all), "no emoji");
  for (const c of CAMPAIGNS) for (const m of DEFAULT_AUTO.campaigns[c.id].messages) assert.ok(m.title.length <= 70 && m.body.length <= 180);
});

test("the admin's settings are cleaned: steps keep one message each, empty lists go back to the defaults", () => {
  const c = cleanAutoConfig({ on: true, campaigns: { comeback: { messages: [{ title: "Only one" }] }, daily: { messages: [] }, nope: {} } });
  assert.equal(c.campaigns.comeback.messages.length, 4);
  assert.equal(c.campaigns.comeback.messages[0].title, "Only one");
  assert.equal(c.campaigns.daily.messages.length, DEFAULT_AUTO.campaigns.daily.messages.length);
  assert.ok(!("nope" in c.campaigns));
});

test("the plan, day by day: exact words each day, Sunday's recap, and comeback counts that move with the days", () => {
  const people = [person([back(1)]), person([back(5)], { userId: 8 }), person([back(10)], { userId: 9 })];
  const plan = planDays(DEFAULT_AUTO, people, TODAY, 14);
  assert.equal(plan.length, 14);
  assert.equal(plan[0].day, TODAY);
  const sunday = plan.find((d) => d.day === "2027-01-03")!;
  assert.ok(sunday.items.some((i) => i.id === "weekly"));
  assert.ok(!plan[0].items.some((i) => i.id === "weekly"));
  const cb = (d: number) => plan[d].items.find((i) => i.id === "comeback")!.people;
  assert.equal(cb(0), 0); assert.equal(cb(2), 2, "back(1) hits 3 days away and back(5) hits 7 in two days");
  assert.equal(cb(4), 1, "back(10) hits 14 in four days");
  assert.equal(plan[0].items.find((i) => i.id === "comeback")!.messages.length, 4);
  assert.deepEqual(planDays({ ...DEFAULT_AUTO, on: false }, people, TODAY, 3).flatMap((d) => d.items), []);
});

test("their own clock", () => {
  const t = Date.parse("2026-12-30T02:30:00Z");
  assert.deepEqual(localNow(t, "America/Chicago"), { day: "2026-12-29", minutes: 20 * 60 + 30 });
  assert.equal(localNow(t, "Not/AZone").day, "2026-12-29", "a bad time zone falls back, never throws");
});

test("wired up: the server sends and logs, the admin sees it day by day, everyone can turn it off in every hub", () => {
  const srv = read("server/autoNotify.ts");
  for (const r of ['app.get("/api/admin/auto-notify", auth, admin', 'app.put("/api/admin/auto-notify", auth, admin', 'app.post("/api/admin/auto-notify/test", auth, admin', 'app.get("/api/me/reminders", auth', 'app.put("/api/me/reminders", auth']) assert.ok(srv.includes(r), r);
  assert.match(srv, /auto_notify_log_/); assert.match(srv, /auto_notify_off_/); assert.match(srv, /notifyUser\(p\.userId/);
  assert.match(srv, /u\.is_admin === true/, "the admin's own account isn't nagged (its visits aren't counted)");
  const idx = read("server/index.ts");
  assert.match(idx, /registerAutoNotifyRoutes\(app, authMiddleware\)/); assert.match(idx, /startAutoNotify\(\)/);
  const ui = read("client/src/components/admin/AdminAutoNotify.tsx");
  for (const t of ["Coming up", "Sent", "Kinds & words", "Send me today's", "Automatic notifications"]) assert.ok(ui.includes(t), t);
  assert.match(read("client/src/pages/TodoAdmin.tsx"), /<AdminAutoNotify api=\{api\} \/>/);
  assert.match(read("client/src/components/family-hub/NotificationSettings.tsx"), /<RemindersCard /);
  assert.match(read("client/src/components/teacher-hub/HubNotifySettings.tsx"), /<RemindersCard /);
});

test("Arise Reader: parents are reminded to add their child, get a Sunday update, and kids a reading reminder (Dec 31, 2026)", () => {
  const parent = (kids: number, firstDay = back(3), days = [back(1)]) => person(days, { role: "parent", kids, firstDay });
  // No child yet: days 1, 3 and 7 after signing up, at 6 PM.
  assert.deepEqual(wants("parentAddKid", parent(0), stateOf(parent(0), TODAY), TODAY), { step: 3 });
  assert.equal(wants("parentAddKid", parent(0, back(2)), stateOf(parent(0, back(2)), TODAY), TODAY), null, "only days 1, 3 and 7");
  assert.equal(wants("parentAddKid", parent(1), stateOf(parent(1), TODAY), TODAY), null, "not once a child is on the account");
  const six = dueNow(DEFAULT_AUTO, parent(0), { day: TODAY, minutes: 18 * 60 + 5 }, []);
  assert.equal(six?.id, "parentAddKid"); assert.match(six!.msg.title + six!.msg.body, /child/i);
  // With a child: Sundays.
  const sunday = "2027-01-03";
  assert.ok(wants("parentUpdate", parent(2), stateOf(parent(2), sunday), sunday));
  assert.equal(wants("parentUpdate", parent(2), stateOf(parent(2), TODAY), TODAY), null, "only Sundays");
  assert.equal(wants("parentUpdate", parent(0), stateOf(parent(0), sunday), sunday), null);
  // Kids: read in the last week, not yet today, at 4 PM; and none of the hub's to-do reminders.
  const kid = person([back(2)], { role: "student" });
  assert.ok(wants("kidRead", kid, stateOf(kid, TODAY), TODAY));
  const d = dueNow(DEFAULT_AUTO, kid, { day: TODAY, minutes: 16 * 60 + 5 }, []);
  assert.equal(d?.id, "kidRead"); assert.match(d!.msg.title, /read|Points|story|Keep/i);
  for (const id of ["daily", "streak", "comeback", "welcome", "weekly", "widgets"] as const) assert.equal(wants(id, kid, stateOf(kid, TODAY), TODAY), null, `${id} isn't for students`);
  const away = person([back(9)], { role: "student" });
  assert.equal(wants("kidRead", away, stateOf(away, TODAY), TODAY), null, "not after a week away");
  // The admin sees all three in Automatic notifications, with their words, day by day.
  for (const id of ["parentAddKid", "parentUpdate", "kidRead"]) assert.ok(CAMPAIGNS.some((c) => c.id === id), id);
  const plan = planDays(DEFAULT_AUTO, [parent(0, back(0)), kid], TODAY, 8);
  assert.ok(plan.some((day) => day.items.some((i) => i.id === "parentAddKid" && i.people === 1)));
  assert.ok(plan.some((day) => day.items.some((i) => i.id === "kidRead")));
  const srv = read("server/autoNotify.ts");
  assert.match(srv, /parent_student_links/);
  assert.match(srv, /u\.role === "student" \? "\/#\/library"/);
});

// Potty Training on the Kindle Fridge Screen (the owner, Jan 2, 2027: "is potty training plugin built into kindle …
// and a timer and yes"): the Potty box, logging from the Kindle into the phone's Potty Training data, the sit timer,
// and never on WorkHub. Run with: npx tsx --test tests/kindle-potty.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { KINDLE_CSS, applyKindle, registerKindleRoutes } from "../server/kindle";
import { KINDLE_CARDS_CSS } from "../server/kindleCards";
import { applyWorkTv } from "../shared/tvActions";
import { emptyFamily } from "../shared/familyHub";
import { KINDLE_CARDS, WORK_CARDS, cardsFor, cleanKindle, defaultKindle } from "../shared/kindleSettings";
import { blankChild, cleanData } from "../shared/pro/potty/model";
import { clockAt, offsetFrom, pottyLogFromKindle, pottyOnKindle, pottySitFromKindle, pottyUndoFromKindle } from "../shared/pro/potty/kindle";

const UA = "Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/531.2+ (KHTML, like Gecko) Version/5.0 Safari/533.2+ Kindle/3.0+";
const NOW = Date.parse("2027-01-02T19:00:00Z"), day = "2027-01-02"; // noon in Denver (UTC-7)
const MIN = 60_000;

function potty(kids = 1) {
  const a = { ...blankChild("k1", 0), name: "Ariana", birth: "2024-01", goal: 10, prize: "Pick a new book", interval: 90 };
  const b = { ...blankChild("k2", 1), name: "Leo", birth: "2023-03", goal: 5, prize: "Park trip", interval: 60 };
  return {
    v: 2, kids: kids > 1 ? [a, b] : [a], cur: "k1",
    logs: [
      { id: "e1", kid: "k1", at: NOW - 100 * MIN, kind: "pee" },
      { id: "e2", kid: "k1", at: NOW - 60 * MIN, kind: "acc-pee" },
      { id: "e3", kid: "k1", at: NOW - 30 * MIN, kind: "try" },
      { id: "old", kid: "k1", at: NOW - 30 * 3600_000, kind: "poop" },
    ],
    stickers: [], prizes: [], timer: { kid: "k1", endAt: NOW + 25 * MIN, minutes: 60 }, autoTimer: true,
  };
}

test("the Kindle's clock is worked out from its time of day", () => {
  assert.equal(offsetFrom("12:00 PM", NOW), -7 * 60);
  assert.equal(offsetFrom("8:00 AM", Date.parse("2027-01-02T16:00:00Z")), -8 * 60);
  assert.equal(offsetFrom("1:00 AM", Date.parse("2027-01-02T23:00:00Z")), 120, "the day after UTC's");
  assert.equal(clockAt(NOW + 25 * MIN, -420), "12:25 PM");
});

test("each child: next try, today's wins, accidents and tries, and the prize", () => {
  const [k] = pottyOnKindle(potty(), NOW, day, -420);
  assert.equal(k.name, "Ariana");
  assert.equal(k.next?.words, "Next try at 12:25 PM"); assert.equal(k.next?.why, "in 25 min");
  assert.deepEqual([k.wins, k.accidents, k.tries], [1, 1, 1], "yesterday's poop isn't today's");
  assert.equal(k.prize.goal, 10); assert.equal(k.prize.prize, "Pick a new book");
  assert.equal(k.sitFor, 3, "a 3-year-old sits 3 minutes");
  const due = pottyOnKindle({ ...potty(), timer: { kid: "k1", endAt: NOW - 5 * MIN, minutes: 60 } }, NOW, day, -420)[0];
  assert.equal(due.next?.words, "Time to try now"); assert.equal(due.next?.now, true);
  const two = pottyOnKindle(potty(2), NOW, day, -420);
  assert.deepEqual(two.map((x) => x.name), ["Ariana", "Leo"]);
  assert.equal(two[1].next, null, "Leo has no timer and no trip today");
});

test("logging from the Kindle works like the phone: the entry, the timer moved, the prize counted", () => {
  const out = pottyLogFromKindle(potty(), { kid: "k1", kind: "pee", now: NOW, by: "Sam", id: "kx1" }, -420);
  assert.ok(!("error" in out));
  if ("error" in out) return;
  const e = out.data.logs.find((x) => x.id === "kx1")!;
  assert.deepEqual([e.kind, e.at, e.by], ["pee", NOW, "Sam"]);
  assert.equal(out.data.timer?.endAt, NOW + 90 * MIN, "the usual 90 minutes from now");
  assert.match(out.message, /Nice, Ariana! \d+ of 10 to Pick a new book · next try at 1:30 PM/);
  assert.deepEqual(cleanData(out.data).logs.length, 5, "the phone's cleanData keeps it");
  const back = pottyUndoFromKindle(out.data, "kx1");
  assert.ok(!("error" in back) && back.data.logs.every((x) => x.id !== "kx1"));
  assert.ok("error" in pottyLogFromKindle(potty(), { kid: "nope", kind: "pee", now: NOW, by: "", id: "z" }));
  assert.ok("error" in pottyLogFromKindle(potty(), { kid: "k1", kind: "note" as any, now: NOW, by: "", id: "z" }));
});

test("the sit timer: starts by age, counts down by the minute, then Done, and logging ends it", () => {
  const s = pottySitFromKindle(potty(), { kid: "k1", now: NOW });
  assert.ok(!("error" in s)); if ("error" in s) return;
  assert.deepEqual(s.data.sit, { kid: "k1", endAt: NOW + 3 * MIN, minutes: 3 });
  assert.deepEqual(cleanData(s.data).sit, s.data.sit, "kept by the phone's cleanData");
  assert.deepEqual(pottyOnKindle(s.data, NOW + 61_000, day, -420)[0].sit, { left: 2, done: false, minutes: 3 });
  assert.deepEqual(pottyOnKindle(s.data, NOW + 3 * MIN, day, -420)[0].sit, { left: 0, done: true, minutes: 3 });
  const logged = pottyLogFromKindle(s.data, { kid: "k1", kind: "poop", now: NOW + 3 * MIN, by: "", id: "kx2" }, -420);
  assert.ok(!("error" in logged)); if ("error" in logged) return;
  assert.equal(logged.data.sit, null);
  assert.equal(logged.data.logs.at(-1)?.init, "schedule");
  const stopped = pottySitFromKindle(s.data, { kid: "k1", now: NOW, stop: true });
  assert.ok(!("error" in stopped) && stopped.data.sit === null);
});

test("the Potty box is off until switched on, and never on WorkHub", () => {
  assert.ok(KINDLE_CARDS.some((c) => c.id === "potty"));
  assert.equal(defaultKindle().cards.find((c) => c.id === "potty")?.on, false);
  assert.ok(!WORK_CARDS.includes("potty"));
  const k = cleanKindle({ cards: [{ id: "potty", on: true }] });
  assert.ok(cardsFor(k, "family").includes("potty"));
  assert.ok(!cardsFor(k, "work").includes("potty"));
});

test("the box's styles keep to the old Kindle browser's rules", () => {
  for (const css of [KINDLE_CSS, KINDLE_CARDS_CSS]) assert.doesNotMatch(css, /display:\s*(flex|grid)|calc\(|\bvw\b|\bvh\b|var\(--|\drem\b/);
});

async function open(data: any, hubUser = "parent") {
  const db: Record<string, any> = { life: { version: 2, lists: [], tasks: [], family: emptyFamily() }, family: null, work: { version: 2, tasks: [] } };
  const store = { potty: data as any, saves: 0 };
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  const save = (hub: string, apply: any) => async (_id: number, a: any, d: string) => {
    const out = apply(db[hub], a, d, new Date(NOW).toISOString(), () => "n1");
    if ("error" in out) return { ok: false as const, message: out.error };
    db[hub] = out.workspace;
    return { ok: true as const, created: out.created, message: out.message };
  };
  registerKindleRoutes(app, {
    signIn: async () => ({ status: 401, body: {} }), session: async (t) => (t === "tok" ? { user: { id: 7, role: hubUser === "teacher" ? "teacher" : "parent", displayName: "Sam Smith" } } : null), endSession: async () => 0,
    link: { start: () => null, poll: () => ({ status: "expired" }) },
    read: { life: async () => ({ workspace: db.life }), family: async () => null, work: async () => ({ workspace: db.work }) },
    changeLife: save("life", applyKindle), changeFamily: save("family", applyKindle), changeWork: save("work", applyWorkTv), now: () => NOW,
    settings: async () => ({ cards: [{ id: "potty", on: true }, { id: "todo", on: true }] }),
    extras: { potty: async () => store.potty },
    potty: {
      change: async (_id, fn) => { const out = fn(store.potty); if ("error" in out) return { ok: false, message: out.error }; store.potty = out.data; store.saves++; return { ok: true, message: out.message, created: out.created }; },
    },
  });
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const jar = new Map<string, string>([["arise_kindle", "tok"], ["arise_kindle_auto", "America/Denver"]]);
  const go = async (path: string, form?: Record<string, string>) => {
    const res = await fetch(base + path, { method: form ? "POST" : "GET", redirect: "manual", body: form ? new URLSearchParams(form) : undefined, headers: { "user-agent": UA, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"), i = kv.indexOf("="); if (/Max-Age=0/.test(c)) jar.delete(kv.slice(0, i)); else jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, to: res.headers.get("location"), text: await res.text() };
  };
  return { go, store, jar, close: () => server.close() };
}

test("on the Kindle: the box shows, Pee logs into Potty Training, Undo takes it back, the sit timer runs", async () => {
  const k = await open(potty());
  try {
    let r = await k.go("/kindle/fridge");
    assert.match(r.text, /Ariana/); assert.match(r.text, /Next try at 12:25 PM/); assert.match(r.text, /Today: 1 win · 1 accident · 1 try/);
    assert.match(r.text, /name="id" value="k1:pee"/); assert.match(r.text, /Start sit timer, 3 min/);
    assert.match(r.text, /data-every="60"/, "a try within the hour refreshes every minute");
    const key = /name="k" value="([^"]+)"/.exec(r.text)![1];
    await k.go("/kindle/do", { k: key, a: "potty", id: "k1:pee", back: "/kindle/fridge", hub: "life" });
    assert.equal(k.store.potty.logs.length, 5); assert.equal(k.store.potty.logs.at(-1).by, "Sam");
    r = await k.go("/kindle/fridge");
    assert.match(r.text, /Nice, Ariana!/); assert.match(r.text, /Today: 2 wins/);
    const made = /name="made" value="([^"]+)"/.exec(r.text)![1];
    await k.go("/kindle/do", { k: key, a: "potty", id: "k1:pee", made, undo: "1", back: "/kindle/fridge" });
    assert.equal(k.store.potty.logs.length, 4, "Undo took it back");
    await k.go("/kindle/do", { k: key, a: "potty", id: "k1:sit", back: "/kindle/fridge" });
    assert.equal(k.store.potty.sit.endAt, NOW + 3 * MIN);
    r = await k.go("/kindle/fridge");
    assert.match(r.text, /Ariana is sitting/); assert.match(r.text, /3 min/); assert.match(r.text, /Stop sit timer/);
    await k.go("/kindle/do", { k: key, a: "potty", id: "k1:nonsense", back: "/kindle/fridge" });
    assert.equal(k.store.saves, 3, "an unknown tap saves nothing");
  } finally { k.close(); }
});

test("two children each get their own buttons; with no child yet it says to add one", async () => {
  let k = await open(potty(2));
  try {
    const r = await k.go("/kindle/fridge");
    assert.match(r.text, /name="id" value="k1:pee"/); assert.match(r.text, /name="id" value="k2:acc-pee"/);
    assert.match(r.text, /Leo[\s\S]*No try planned/);
  } finally { k.close(); }
  k = await open({ v: 2, kids: [], logs: [] });
  try { assert.match((await k.go("/kindle/fridge")).text, /Add your child in Potty Training/); } finally { k.close(); }
});

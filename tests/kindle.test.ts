// Todo Super App on a Kindle (server/kindle.ts): signing in, checking off, adding, and staying small and old-browser safe.
// Run with: npx tsx --test tests/kindle.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { KINDLE_CSS, KINDLE_JS, applyKindle, isKindleReader, kindleData, localTime, registerKindleRoutes } from "../server/kindle";
import { applyWorkTv } from "../shared/tvActions";
import { emptyFamily } from "../shared/familyHub";
import { validateWorkspace } from "../shared/todoWorkspace";

const UA = "Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/531.2+ (KHTML, like Gecko) Version/5.0 Safari/533.2+ Kindle/3.0+";
const NOW = Date.parse("2026-12-31T19:00:00Z"), day = "2026-12-31";
const task = (id: string, title: string, due: string, more = {}) => ({ id, title, notes: "", listId: "l1", assignee: "", due, time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-01", ...more });
const life = () => ({ version: 2, lists: [{ id: "l1", name: "Home", color: "#112233" }, { id: "l2", name: "School & co", color: "#112233" }],
  tasks: [task("t1", "Call <b>dentist</b>", day), task("t2", "Water plants", day, { repeat: "weekly" }), task("t3", "Far away", "2027-03-01")],
  family: { ...emptyFamily(), sections: { kitchen: true, chores: true }, groceries: [{ id: "g1", name: "Milk", qty: "2", aisle: "Dairy", checked: false }], notes: [] } }) as Record<string, any>;

async function open(user: any = { id: 7, role: "todo", displayName: "Sam" }) {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  const db: Record<string, any> = { life: life(), family: null, work: { tasks: [{ id: "w1", title: "Grade", dueDate: day, recurring: "", done: false }], students: [{ id: "s1", name: "SECRET STUDENT", iepDate: day }], meetings: [{ student: "s1", type: "IEP", date: day }], events: [{ id: "e1", title: "Staff meeting", date: day, start: "08:00", students: ["s1"] }], schedules: [{ student: "s1", day: "Thursday", start: "09:00" }] } };
  let n = 0, approved = ""; const ended: string[] = [];
  const save = (hub: string, apply: any) => async (_id: number, a: any, d: string) => {
    const out = apply(JSON.parse(JSON.stringify(db[hub])), a, d, new Date(NOW).toISOString(), () => `n${++n}`);
    if ("error" in out) return { ok: false as const, message: out.error };
    db[hub] = out.workspace;
    return { ok: true as const, created: out.created, message: out.message };
  };
  registerKindleRoutes(app, {
    signIn: async (_r, u, p) => (u === "sam" && p === "right" ? { status: 200, body: { token: "tok", user: {} } } : { status: 401, body: { message: "Invalid username or password" } }),
    session: async (t) => (t === "tok" && !ended.includes(t) ? { user } : null), endSession: async (t) => ended.push(t),
    link: { start: () => ({ code: "K7QX2M", poll: "secret" }), poll: (s) => (s !== "secret" ? { status: "expired" } : approved ? { status: "done", token: approved } : { status: "waiting" }) },
    read: { life: async () => ({ workspace: db.life }), family: async () => (db.family ? { workspace: db.family } : null), work: async () => ({ workspace: db.work }) },
    changeLife: save("life", applyKindle), changeFamily: save("family", applyKindle), changeWork: save("work", applyWorkTv), now: () => NOW,
  });
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const jar = new Map<string, string>([["arise_kindle_auto", "America/Denver"]]);
  const go = async (path: string, form?: Record<string, string>, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, { method: form ? "POST" : "GET", redirect: "manual", body: form ? new URLSearchParams(form) : undefined,
      headers: { "user-agent": UA, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers } });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"), i = kv.indexOf("="); if (/Max-Age=0/.test(c)) jar.delete(kv.slice(0, i)); else jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, to: res.headers.get("location"), text: await res.text(), cookies: res.headers.getSetCookie(), headers: res.headers };
  };
  return { go, db, jar, ended, approve: () => { approved = "tok"; }, close: () => server.close() };
}
const key = (text: string) => /name="k" value="([^"]+)"/.exec(text)![1];

test("only Kindle e-readers are Kindles, not Fire tablets or phones", () => {
  assert.ok(isKindleReader(UA));
  assert.ok(isKindleReader("Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/537.36+ (KHTML, like Gecko) Version/136.0.7103.159 Safari/537.36+ Kindle/3.0+"));
  assert.ok(!isKindleReader("Mozilla/5.0 (Linux; Android 9; KFTRWI) AppleWebKit/537.36 Silk/120.0 like Chrome/120.0 Safari/537.36"));
  assert.ok(!isKindleReader("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15"));
  assert.ok(!isKindleReader(undefined));
});

test("the day is the Kindle's own, not the server's", () => {
  const late = Date.parse("2027-01-01T04:30:00Z");
  assert.deepEqual(localTime("America/Denver", late), { day: "2026-12-31", time: "9:30 PM" });
  assert.deepEqual(localTime("-420", late), { day: "2026-12-31", time: "9:30 PM" });
  for (const z of ["", "UTC", "0", "Not/AZone", "9999"]) assert.equal(localTime(z, late), null);
});

test("signing in with a password: wrong, right, and out again", async () => {
  const k = await open();
  try {
    const first = await k.go("/kindle");
    assert.match(first.text, /Sign in with your phone/);
    const wrong = await k.go("/kindle/signin", { username: 'sam"><script>', password: "nope" });
    assert.equal(wrong.status, 401);
    assert.match(wrong.text, /Invalid username or password/);
    assert.ok(!wrong.text.includes('"><script>'));
    assert.ok(!wrong.text.includes("nope"));
    const ok = await k.go("/kindle/signin", { username: "sam", password: "right" }, { "x-forwarded-proto": "https" });
    assert.equal(ok.to, "/kindle");
    assert.match(ok.cookies.find((c) => c.startsWith("arise_kindle="))!, /Path=\/kindle;.*HttpOnly; SameSite=Lax; Secure/);
    const today = await k.go("/kindle");
    assert.match(today.text, /Thursday<\/b><div class="day">31</);
    await k.go("/kindle/signout", { k: key(today.text) });
    assert.deepEqual(k.ended, ["tok"]);
    assert.match((await k.go("/kindle")).text, /Sign in with your phone/);
  } finally { k.close(); }
});

test("signing in with a phone", async () => {
  const k = await open();
  try {
    assert.match((await k.go("/kindle/code")).text, /K7QX2M/);
    assert.equal((await k.go("/kindle/code/check")).text, "waiting");
    assert.match((await k.go("/kindle/code?go=1")).text, /Not yet/);
    k.approve();
    assert.equal((await k.go("/kindle/code/check")).text, "done");
    assert.match((await k.go("/kindle")).text, /2 left/);
  } finally { k.close(); }
});

test("checking off, undo with a repeating task, adding to a list, and groceries", async () => {
  const k = await open();
  try {
    k.jar.set("arise_kindle", "tok");
    const today = await k.go("/kindle"), f = key(today.text);
    assert.ok(today.text.includes("Call &lt;b&gt;dentist&lt;/b&gt;"));
    await k.go("/kindle/do", { k: f, a: "toggle", id: "t2", back: "/kindle/fridge" });
    assert.equal(k.db.life.tasks.length, 4);
    const after = await k.go("/kindle/fridge");
    assert.match(after.text, /Done: Water plants/);
    const made = /name="made" value="([^"]+)"/.exec(after.text)![1];
    await k.go("/kindle/do", { k: f, a: "toggle", id: "t2", made, undo: "1" });
    assert.equal(k.db.life.tasks.length, 3);
    const added = await k.go("/kindle/do", { k: f, a: "add", title: "x".repeat(400), due: "tomorrow", list: "l2", back: "/kindle/tasks?list=l2" });
    assert.equal(added.to, "/kindle/tasks?list=l2");
    const t = k.db.life.tasks[3];
    assert.deepEqual([t.listId, t.due, t.title.length], ["l2", "2027-01-01", 200]);
    assert.ok(validateWorkspace(k.db.life), "what a Kindle saves, the phone can open");
    await k.go("/kindle/do", { k: f, a: "groceryAdd", title: "Eggs" });
    await k.go("/kindle/do", { k: f, a: "groceryAdd", title: "eggs" });
    await k.go("/kindle/do", { k: f, a: "grocery", id: "g1" });
    assert.deepEqual(k.db.life.family.groceries.map((g: any) => [g.name, g.checked]), [["Milk", true], ["Eggs", false]]);
    assert.match((await k.go("/kindle/tasks")).text, /Far away/, "later tasks show on Tasks");
  } finally { k.close(); }
});

test("nothing is changed from another site, or sent to one", async () => {
  const k = await open();
  try {
    k.jar.set("arise_kindle", "tok");
    const f = key((await k.go("/kindle")).text);
    await k.go("/kindle/do", { k: "guess", a: "toggle", id: "t1" });
    assert.equal((await k.go("/kindle/do", { k: f, a: "toggle", id: "t1" }, { origin: "https://evil.example" })).status, 403);
    assert.equal(k.db.life.tasks[0].done, false);
    for (const back of ["https://evil.example", "//evil.example", "/kindle/../app", "/kindle\r\nX: y"]) assert.equal((await k.go("/kindle/do", { k: f, a: "add", title: "a", back })).to, "/kindle");
  } finally { k.close(); }
});

test("WorkHub is for teachers, and nothing about a student is ever sent", async () => {
  const k = await open({ id: 7, role: "teacher", displayName: "Mr. J" }), other = await open();
  try {
    for (const x of [k, other]) { x.jar.set("arise_kindle", "tok"); x.jar.set("arise_kindle_hub", "work"); }
    for (const p of ["", "/tasks", "/week", "/more", "/fridge"]) assert.ok(!/SECRET|IEP/.test((await k.go("/kindle" + p)).text), p);
    assert.match((await k.go("/kindle")).text, /Grade[\s\S]*WorkHub|Staff meeting/);
    assert.match((await other.go("/kindle")).text, /LifeHub, updated/);
    assert.equal(kindleData("work", k.db.work, day).events.length, 1);
  } finally { k.close(); other.close(); }
});

test("the grocery list: a tab in every hub, on the fridge screen, and with Kitchen off", async () => {
  const k = await open({ id: 7, role: "teacher", displayName: "Mr. J" });
  try {
    k.jar.set("arise_kindle", "tok");
    k.db.life.family.sections = {};
    k.db.family = life();
    assert.match((await k.go("/kindle/fridge")).text, /Groceries<[\s\S]*Milk/);
    for (const hub of ["life", "family", "work"]) {
      k.jar.set("arise_kindle_hub", hub);
      assert.match((await k.go("/kindle")).text, /href="\/kindle\/grocery"><svg[\s\S]*?<\/svg>Grocery</, hub);
      const page = await k.go("/kindle/grocery");
      assert.match(page.text, /Milk/, hub);
      const done = await k.go("/kindle/do", { k: key(page.text), a: "groceryAdd", title: `From ${hub}`, back: "/kindle/grocery" });
      assert.equal(done.to, "/kindle/grocery");
    }
    assert.deepEqual(k.db.life.family.groceries.map((g: any) => g.name), ["Milk", "From life", "From work"]);
    assert.deepEqual(k.db.family.family.groceries.map((g: any) => g.name), ["Milk", "From family"]);
    assert.equal((await k.go("/kindle/shop")).to, "/kindle/grocery");
  } finally { k.close(); }
});

test("every page opens, is small, and no family is a plain message", async () => {
  const k = await open();
  try {
    k.jar.set("arise_kindle", "tok");
    k.db.life.tasks = Array.from({ length: 300 }, (_, i) => task(`t${i}`, `Task number ${i}`, day));
    for (const p of ["", "/fridge", "/tasks", "/tasks?p=3", "/week", "/grocery", "/more", "/settings"]) {
      const r = await k.go("/kindle" + p);
      assert.equal(r.status, 200, p);
      assert.ok(Buffer.byteLength(r.text) < 30_000, `${p} is ${Buffer.byteLength(r.text)} bytes`);
      assert.match(r.headers.get("cache-control")!, /no-store/);
    }
    k.jar.set("arise_kindle_hub", "family");
    assert.match((await k.go("/kindle")).text, /no FamilyHub here yet/);
  } finally { k.close(); }
});

test("the older Kindle browser can read the styles and the script", () => {
  assert.doesNotMatch(KINDLE_CSS, /flex|grid|calc\(|var\(|\drem|\d(vw|vh)|transition|animation|shadow/);
  assert.doesNotMatch(KINDLE_JS, /=>|\b(let|const|class)\s|`|fetch\(|classList|\.closest|Promise/);
  assert.doesNotThrow(() => new Function(KINDLE_JS));
});

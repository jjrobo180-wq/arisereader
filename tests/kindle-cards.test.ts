// The Kindle Fridge Screen's new boxes, pages, layouts and looks (Jan 2, 2027: "do all ... all 25 features and build it
// into the plugin so users can easily toggle on and off as well as add more layouts and customization").
// Run with: npx tsx --test tests/kindle-cards.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import { KINDLE_CSS, applyKindle, registerKindleRoutes } from "../server/kindle";
import { hubExtras, qrSvg, readPages, recipeSteps, waterOf, wordOfDay } from "../server/kindleCards";
import { applyWorkTv } from "../shared/tvActions";
import { emptyFamily } from "../shared/familyHub";
import { KINDLE_CARDS, KINDLE_LAYOUTS, addTimer, cardsFor, cleanKindle, defaultKindle, nextPickup, recyclingOn, timersNow, trashWords, wifiCode } from "../shared/kindleSettings";

const UA = "Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/531.2+ (KHTML, like Gecko) Version/5.0 Safari/533.2+ Kindle/3.0+";
const NOW = Date.parse("2027-01-02T19:00:00Z"), day = "2027-01-02"; // a Saturday
const NEW = KINDLE_CARDS.map((c) => c.id).filter((id) => !["date", "next", "todo", "grocery", "dinner", "chores", "countdowns", "birthdays"].includes(id));

function family() {
  const f: any = emptyFamily();
  f.sections = { ...f.sections, money: true, behavior: true, polls: true, trips: true, goals: true, chores: true, notes: true, meals: true, kitchen: true, weather: true, calendar: true };
  f.members = [{ id: "m1", name: "Mom", emoji: "", color: "#000", kind: "adult" }, { id: "k1", name: "Ava", emoji: "", color: "#000", kind: "kid" }];
  f.chores = [{ id: "c1", title: "Dishes", memberId: "k1", rotation: [], days: [0, 1, 2, 3, 4, 5, 6], points: 5 }];
  f.bills = [{ id: "b1", name: "Power", amount: 120, dueDay: 5, category: "", autopay: false, paid: [] }, { id: "b2", name: "Rent", amount: 900, dueDay: 1, category: "", autopay: false, paid: ["2027-01"] }];
  f.polls = [{ id: "p1", question: "Pizza or tacos?", kind: "dinner", options: [{ id: "o1", label: "Tacos" }], votes: { m1: "o1" }, closed: false, createdAt: day, closesOn: "" }];
  f.trips = [{ id: "t1", name: "Disney", destination: "", start: "2027-01-14", end: "2027-01-20", budget: 0, notes: "", stops: [], packing: [{ id: "x", item: "Hat", memberId: "", packed: true }, { id: "y", item: "Shoes", memberId: "", packed: false }] }];
  f.goals = [{ id: "g1", title: "Save for a boat", why: "", category: "money", memberId: "", due: "", kind: "number", target: 100, current: 40, unit: "", milestones: [], done: false, createdAt: day, doneAt: "" }];
  f.habits = [{ id: "h1", name: "Read 20 minutes", emoji: "", color: "", days: [] }];
  f.routines = [{ id: "r1", name: "Morning", emoji: "", steps: [{ id: "s1", text: "Brush teeth" }], doneDate: "", doneSteps: [] }];
  f.recipes = [{ id: "rc1", title: "Tacos", ingredients: ["1 lb beef", "Tortillas"], steps: "1. Brown the beef\n2. Warm the tortillas\n3. Serve", tags: "", servings: 4, minutes: 20 }];
  f.meals = [{ id: "ml1", date: day, slot: "dinner", text: "", recipeId: "rc1" }];
  f.notes = [{ id: "n1", title: "Wi-Fi at Grandma's", body: "ask", color: "", pinned: true, updatedAt: day }, { id: "n2", title: "SECRET LOCKED", body: "x", color: "", pinned: true, updatedAt: day, locked: true }];
  f.bulletins = [{ id: "bl1", title: "Soccer moved to 4", body: "", color: "yellow", important: true, until: "", by: "m1", createdAt: "2027-01-02T10:00:00Z" }];
  f.weather = { place: "Denver, CO", unit: "F" };
  return f;
}
const life = () => ({ version: 2, lists: [{ id: "l1", name: "Home", color: "#123" }], tasks: [], family: family() }) as Record<string, any>;

test("every new box is off until it's switched on; settings are cleaned", () => {
  const d = defaultKindle();
  for (const id of NEW) assert.equal(d.cards.find((c) => c.id === id)?.on, false, `${id} starts off`);
  assert.equal(KINDLE_LAYOUTS.length, 7);
  const c = cleanKindle({
    layout: "dashboard", cards: [{ id: "wifi", on: true, size: "l", col: 1 }, { id: "bills", on: true, size: "huge", col: 7 }],
    look: { header: "clock", corners: "square", contrast: "bold", nightShows: "nope", splitBy: "hubs" },
    wifi: { name: "Home", password: "p".repeat(200), security: "bogus", hidden: "yes" },
    emergency: { poison: "", lines: [{ label: "Neighbor", value: "555" }, {}, {}, {}, {}, {}] },
    trash: { trash: [1, 1, 9, -1], recycle: [4], recycleEvery: 2, recycleFrom: "2027-01-07" },
    timers: [{ label: "Bus", ends: new Date(Date.now() + 600_000).toISOString() }, { label: "old", ends: "2020-01-01T00:00:00Z" }, { ends: "bad" }],
  });
  assert.equal(c.layout, "dashboard");
  assert.deepEqual(c.cards.slice(0, 2).map(({ id, on, size, col }) => [id, on, size, col]), [["wifi", true, "l", 1], ["bills", true, "m", 1]]);
  assert.deepEqual(c.look, { header: "clock", corners: "square", contrast: "bold", nightShows: "clock", splitBy: "hubs" });
  assert.equal(c.wifi.password.length, 63); assert.equal(c.wifi.security, "WPA"); assert.equal(c.wifi.hidden, false);
  assert.equal(c.emergency.poison, "", "poison control can be cleared"); assert.equal(c.emergency.lines.length, 1);
  assert.deepEqual(c.trash, { trash: [1], recycle: [4], recycleEvery: 2, recycleFrom: "2027-01-07" });
  assert.deepEqual(c.timers.map((t) => t.label), ["Bus"], "old and broken timers are dropped");
  assert.equal(cleanKindle(null).emergency.poison, "1-800-222-1222");
});

test("WorkHub's Kindle never gets the new boxes", () => {
  const s = cleanKindle({ cards: NEW.map((id) => ({ id, on: true })) });
  assert.deepEqual(cardsFor(s, "work").filter((id) => NEW.includes(id)), []);
  assert.equal(cardsFor(s, "family").filter((id) => NEW.includes(id)).length, NEW.length);
});

test("trash and recycling days, every week or every other week", () => {
  const t = { trash: [1], recycle: [4], recycleEvery: 2 as const, recycleFrom: "2027-01-07" }; // Monday trash, every other Thursday
  assert.equal(trashWords(t, "2027-01-03")?.words, "Trash goes out tomorrow");
  assert.equal(trashWords(t, "2027-01-04")?.words, "Trash goes out today");
  assert.ok(recyclingOn(t, "2027-01-07")); assert.ok(!recyclingOn(t, "2027-01-14")); assert.ok(recyclingOn(t, "2027-01-21"));
  assert.equal(trashWords(t, "2027-01-13"), null);
  assert.equal(nextPickup(t, "2027-01-08"), "Trash Monday");
  assert.equal(trashWords({ trash: [4], recycle: [4], recycleEvery: 1, recycleFrom: "" }, "2027-01-06")?.words, "Trash and recycling go out tomorrow");
});

test("timers count down by the minute and say Done", () => {
  let s = addTimer(defaultKindle(), "Bus", 14, NOW);
  s = addTimer(s, "Cookies", 1, NOW);
  assert.deepEqual(timersNow(s, NOW + 30_000).map((t) => [t.label, t.minutes, t.done]), [["Cookies", 1, false], ["Bus", 14, false]]);
  assert.deepEqual(timersNow(s, NOW + 61_000)[0], { id: s.timers[1].id, label: "Cookies", minutes: 0, done: true });
});

test("the Wi-Fi code is the one phones read, and draws as a QR code", () => {
  assert.equal(wifiCode({ name: "Home;Net", password: 'p"w', security: "WPA", hidden: false }), 'WIFI:T:WPA;S:Home\\;Net;P:p\\"w;;');
  assert.equal(wifiCode({ name: "Cafe", password: "", security: "nopass", hidden: true }), "WIFI:T:nopass;S:Cafe;H:true;;");
  const svg = qrSvg("WIFI:T:WPA;S:Home;P:secret;;");
  assert.match(svg, /^<svg viewBox="0 0 \d+ \d+"/); assert.match(svg, /<path d="M/);
  assert.ok(svg.length < 8000, `the code is ${svg.length} bytes`);
});

test("articles split into pages at paragraphs; recipes into steps", () => {
  const text = Array.from({ length: 12 }, (_, i) => `Paragraph ${i} ${"word ".repeat(40)}`).join("\n\n");
  const pages = readPages(text);
  assert.ok(pages.length > 2);
  assert.ok(pages.every((p) => p.join("").length <= 1200));
  assert.equal(pages.flat().length, 12, "no paragraph is lost");
  assert.deepEqual(recipeSteps("1. Brown the beef\n2) Warm\n- Serve"), ["Brown the beef", "Warm", "Serve"]);
  assert.deepEqual(recipeSteps("1. Heat oven 2. Mix 3. Bake"), ["Heat oven", "Mix", "Bake"]);
});

test("water from Health & Fitness: today's amount and the streak", () => {
  const fit = { profile: { units: "lb", waterGoalMl: 2000 }, water: { "2027-01-02": 1000, "2027-01-01": 2100, "2026-12-31": 2000, "2026-12-30": 100 } };
  assert.deepEqual(waterOf(fit, day), { amount: 34, goal: 68, unit: "oz", streak: 2 });
  assert.equal(waterOf(null, day), null);
  assert.equal(wordOfDay(day).word, wordOfDay(day).word);
});

test("the hub's boxes: bills, stars, polls, trip, goals, habits, the chore chart, the board (never locked notes)", () => {
  const h = hubExtras(life(), day);
  assert.equal(h.bills[0].name, "Power"); assert.deepEqual(h.billsPaid, { paid: 1, total: 2 });
  assert.deepEqual(h.stars.map((s) => s.name), ["Ava"]);
  assert.equal(h.polls[0].waiting, 1); assert.equal(h.trip?.daysToGo, 12); assert.equal(h.trip?.packed, 1);
  assert.equal(h.goals[0].progress, 0.4);
  assert.deepEqual(h.habits, [{ id: "h1", name: "Read 20 minutes", done: false }]);
  assert.equal(h.chart[0].name, "Ava"); assert.equal(h.chart[0].days.length, 7);
  assert.equal(h.board[0].by, "Mom"); assert.equal(h.tonight, "rc1");
  assert.equal(h.recipes[0].steps.length, 3);
});

async function open(settings: any) {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  const db: Record<string, any> = { life: life(), family: { version: 2, lists: [], tasks: [{ id: "ft", title: "Family thing", due: day, listId: "", done: false }], family: family() }, work: { tasks: [{ id: "w1", title: "Grade", dueDate: day, done: false }], students: [{ id: "s1", name: "SECRET STUDENT" }] } };
  let n = 0;
  const save = (hub: string, apply: any) => async (_id: number, a: any, d: string) => {
    const out = apply(JSON.parse(JSON.stringify(db[hub])), a, d, new Date(NOW).toISOString(), () => `n${++n}`);
    if ("error" in out) return { ok: false as const, message: out.error };
    db[hub] = out.workspace;
    return { ok: true as const, created: out.created, message: out.message };
  };
  registerKindleRoutes(app, {
    signIn: async () => ({ status: 401, body: {} }), session: async (t) => (t === "tok" ? { user: { id: 7, role: "teacher", displayName: "Sam" } } : null), endSession: async () => 0,
    link: { start: () => null, poll: () => ({ status: "expired" }) },
    read: { life: async () => ({ workspace: db.life }), family: async () => ({ workspace: db.family }), work: async () => ({ workspace: db.work }) },
    changeLife: save("life", applyKindle), changeFamily: save("family", applyKindle), changeWork: save("work", applyWorkTv), now: () => NOW,
    settings: async () => settings,
    extras: {
      weather: async () => ({ place: "Denver, CO", unit: "F", current: { temp: 41, feels: 38, code: 0, wind: 3, humidity: 30 }, days: [{ date: day, code: 0, high: 48, low: 22, rain: 0 }] }),
      history: async () => [{ year: 1959, text: "Luna 1 became the first spacecraft to reach the Moon's vicinity.", title: "Luna 1", url: "", image: "" }],
      headlines: async () => [{ title: "Big storm heads east", source: "AP" }],
      fit: async () => ({ profile: { units: "lb", waterGoalMl: 2500 }, water: { [day]: 1200 } }),
      readLater: async () => ({ items: [{ id: "abcdefgh12", title: "How bees talk", site: "Example", minutes: 6, archived: false, addedAt: day }] }),
      article: async () => ({ text: Array.from({ length: 8 }, (_, i) => `Bees ${i} ${"buzz ".repeat(60)}`).join("\n\n") }),
      photo: { latest: async () => ({ id: "p1.m1", caption: "Beach day", by: "Mom" }), bytes: async () => ({ type: "image/jpeg", bytes: Buffer.from([255, 216, 255]) }) },
    },
  });
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const jar = new Map<string, string>([["arise_kindle", "tok"], ["arise_kindle_auto", "America/Denver"]]);
  const go = async (path: string, form?: Record<string, string>) => {
    const res = await fetch(base + path, { method: form ? "POST" : "GET", redirect: "manual", body: form ? new URLSearchParams(form) : undefined, headers: { "user-agent": UA, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"), i = kv.indexOf("="); if (/Max-Age=0/.test(c)) jar.delete(kv.slice(0, i)); else jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, to: res.headers.get("location"), text: await res.text(), type: res.headers.get("content-type") || "" };
  };
  return { go, db, jar, close: () => server.close() };
}
const allOn = (more: any = {}) => ({
  cards: KINDLE_CARDS.map((c) => ({ id: c.id, on: true })),
  wifi: { name: "Home", password: "hunter22", security: "WPA" }, emergency: { doctor: "Dr. Lee 555-0100", address: "12 Elm St" },
  trash: { trash: [0], recycle: [], recycleEvery: 1 }, timers: [{ id: "tm1", label: "Bus", ends: new Date(Date.now() + 14 * 60_000 + 30_000).toISOString() }], ...more,
});

test("the fridge screen shows every new box, in every layout, and stays small", async () => {
  const k = await open(allOn());
  try {
    const r = await k.go("/kindle/fridge");
    assert.equal(r.status, 200);
    for (const words of ["Bills due", "1 of 2 paid", "Stars", "Pizza or tacos?", "Disney", "12 days to go", "Save for a boat", "Meals", "Wi-Fi at Grandma", "41&deg;", "Read 20 minutes", "Brush teeth",
      "Water", "On this day in 1959", "Quote of the day", "Big storm heads east", "How bees talk", "Cooking tonight", "Word of the day", "Guest Wi-Fi", "hunter22", "<svg viewBox", "In an emergency", "Dr. Lee",
      "Chore chart", "Message board", "Soccer moved to 4", "Bus", "Beach day", "/kindle/photo?id=p1.m1", "Trash goes out tomorrow", "5 pts"]) assert.ok(r.text.includes(words), `shows ${words}`);
    // The timer's minutes left depend on the test's clock; a running timer shows "N min" (or "N h N min") under its name.
    if (r.text.includes("Bus")) assert.match(r.text, /Bus<\/div><div class="big"[^>]*>\d+ (h \d+ )?min</, "shows the minutes left");
    assert.ok(!r.text.includes("SECRET LOCKED"), "a locked hub note never shows");
    assert.match(r.text, /data-every="60"/, "a running timer refreshes the screen every minute");
    assert.ok(Buffer.byteLength(r.text) < 60_000, `everything on is ${Buffer.byteLength(r.text)} bytes`);
    for (const layout of ["widgets", "list", "calendar", "split", "week", "photo", "dashboard"]) {
      const k2 = await open(allOn({ layout }));
      try { const p = await k2.go("/kindle/fridge"); assert.equal(p.status, 200, layout); assert.match(p.text, /Bills due/, layout); } finally { k2.close(); }
    }
  } finally { k.close(); }
});

test("looks: square corners, extra bold, the clock as the header, night choices", async () => {
  const k = await open(allOn({ look: { header: "clock", corners: "square", contrast: "bold" } }));
  try {
    const r = await k.go("/kindle/fridge");
    assert.match(r.text, /class="s1 sq hi"/);
    assert.match(r.text, /<div class="day">12:00<\/div>/, "noon in Denver, big");
  } finally { k.close(); }
  const night = await open({ night: { on: true, from: "11:00", to: "13:00" }, look: { nightShows: "tomorrow" } });
  try { assert.match((await night.go("/kindle/fridge")).text, /<h2>Tomorrow<\/h2>/); } finally { night.close(); }
  const blank = await open({ night: { on: true, from: "11:00", to: "13:00" }, look: { nightShows: "blank" } });
  try { assert.match((await blank.go("/kindle/fridge")).text, /class="blank"/); } finally { blank.close(); }
});

test("Split by hubs puts FamilyHub beside LifeHub, and a check-off goes to the right hub", async () => {
  const k = await open({ layout: "split", look: { splitBy: "hubs" } });
  try {
    const r = await k.go("/kindle/fridge");
    assert.match(r.text, /FamilyHub[\s\S]*LifeHub/); assert.match(r.text, /Family thing/);
    const key = /name="k" value="([^"]+)"/.exec(r.text)![1];
    await k.go("/kindle/do", { k: key, a: "toggle", id: "ft", back: "/kindle/fridge", hub: "family" });
    assert.equal(k.db.family.tasks[0].done, true);
  } finally { k.close(); }
});

test("habits and routines check off on the Kindle", async () => {
  const k = await open(allOn());
  try {
    const key = /name="k" value="([^"]+)"/.exec((await k.go("/kindle/fridge")).text)![1];
    await k.go("/kindle/do", { k: key, a: "habit", id: "h1", back: "/kindle/fridge" });
    assert.deepEqual(k.db.life.family.habits[0].days, [day]);
    await k.go("/kindle/do", { k: key, a: "routine", id: "r1:s1", back: "/kindle/fridge" });
    assert.deepEqual(k.db.life.family.routines[0].doneSteps, ["s1"]);
    await k.go("/kindle/do", { k: key, a: "habit", id: "h1", back: "/kindle/fridge" });
    assert.deepEqual(k.db.life.family.habits[0].days, [], "tapping again takes it back");
  } finally { k.close(); }
});

test("the pages: meals, chore chart, Read Later's reader, cooking mode, the photo", async () => {
  const k = await open(allOn());
  try {
    assert.match((await k.go("/kindle/meals")).text, /Tacos/);
    const chart = await k.go("/kindle/chart");
    assert.match(chart.text, /<table class="ch">/); assert.match(chart.text, /Dishes/);
    assert.match((await k.go("/kindle/read")).text, /How bees talk/);
    const p1 = await k.go("/kindle/read/abcdefgh12");
    assert.match(p1.text, /<h1>How bees talk<\/h1>/); assert.match(p1.text, /1 of \d/); assert.doesNotMatch(p1.text, /data-every/, "reading doesn't refresh itself");
    assert.match((await k.go("/kindle/read/abcdefgh12?p=2")).text, /2 of \d/);
    const cook = await k.go("/kindle/cook/rc1");
    assert.match(cook.text, /Ingredients/); assert.match(cook.text, /1 lb beef/); assert.doesNotMatch(cook.text, /data-every/);
    assert.match((await k.go("/kindle/cook/rc1?p=2")).text, /Step 1 of 3[\s\S]*Brown the beef/);
    const photo = await k.go("/kindle/photo?id=p1.m1");
    assert.equal(photo.status, 200); assert.match(photo.type, /image\/jpeg/);
  } finally { k.close(); }
});

test("WorkHub's Kindle stays to-dos and the calendar", async () => {
  const k = await open(allOn());
  try {
    k.jar.set("arise_kindle_hub", "work");
    const r = await k.go("/kindle/fridge");
    assert.match(r.text, /Grade/);
    for (const words of ["Bills due", "Guest Wi-Fi", "Message board", "SECRET STUDENT", "Chore chart"]) assert.ok(!r.text.includes(words), `no ${words}`);
  } finally { k.close(); }
});

test("the new styles keep to what the Kindle's old browser knows", () => {
  assert.doesNotMatch(KINDLE_CSS, /flex|grid|calc\(|var\(|\drem|\d(vw|vh)|transition|animation|shadow/);
});

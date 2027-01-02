// Kindle Fridge Screen (the owner, Jan 1, 2027): the Kindle's layout, boxes, notes and night hours set from the phone,
// read by the Kindle pages (server/kindle.ts), with a live preview for the phone. Run: npx tsx --test tests/kindle-plugin.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import express from "express";
import { KINDLE_CSS, registerKindleRoutes } from "../server/kindle";
import { addNote, cardsFor, cleanKindle, defaultKindle, isNight, moveCard, notesFor, to24 } from "../shared/kindleSettings";
import { emptyFamily } from "../shared/familyHub";
import { PLUGINS } from "../shared/pluginStore";
import { premiumCard, premiumWidget } from "../shared/premiumWidgets";

const UA = "Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/531.2+ (KHTML, like Gecko) Version/5.0 Safari/533.2+ Kindle/3.0+";
const NOW = Date.parse("2026-12-31T19:00:00Z"), day = "2026-12-31";
const task = (id: string, title: string, due: string) => ({ id, title, notes: "", listId: "l1", assignee: "", due, time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-01" });

test("settings are cleaned: every box once, known layouts, notes kept short, junk dropped", () => {
  const d = defaultKindle();
  assert.deepEqual(cleanKindle(null), d);
  const c = cleanKindle({ layout: "bogus", cards: [{ id: "todo", on: true }, { id: "todo" }, { id: "nope" }, { id: "date", on: false }], size: 9, zone: "x<y", refresh: 7, night: { on: true, from: "23:00", to: "bad" }, notes: [{ text: "  " }, { text: "Milk!", by: "Mom", pinned: true, until: "2027-01-02", hub: "family", at: "2026-12-31T10:00:00Z" }] });
  assert.equal(c.layout, "widgets");
  assert.deepEqual(c.cards.slice(0, 2).map(({ id, on }) => ({ id, on })), [{ id: "todo", on: true }, { id: "date", on: false }]);
  assert.deepEqual(c.cards.slice(0, 2).map(({ size, col }) => ({ size, col })), [{ size: "m", col: 0 }, { size: "s", col: 0 }], "sizes and columns take their defaults");
  assert.equal(c.cards.length, d.cards.length, "the rest follow in their usual order");
  assert.equal(c.size, -1); assert.equal(c.zone, ""); assert.equal(c.refresh, 10);
  assert.deepEqual(c.night, { on: true, from: "23:00", to: "06:00" });
  assert.equal(c.notes.length, 1); assert.equal(c.notes[0].text, "Milk!");
  assert.equal(moveCard(c, "date", -1).cards[0].id, "date");
});

test("WorkHub's Kindle shows to-dos and the calendar only; notes for every hub skip it", () => {
  let s = cleanKindle({ cards: [{ id: "grocery", on: true }, { id: "todo", on: true }, { id: "chores", on: true }] });
  assert.deepEqual(cardsFor(s, "work"), ["todo", "date", "next"]);
  s = addNote(s, { text: "All hubs", by: "Sam", pinned: false, until: "", hub: "all", at: "2026-12-31T10:00:00Z" });
  s = addNote(s, { text: "Work only", by: "Sam", pinned: false, until: "", hub: "work", at: "2026-12-31T11:00:00Z" });
  s = addNote(s, { text: "Old", by: "Sam", pinned: false, until: "2026-12-30", hub: "all" });
  s = addNote(s, { text: "Pinned", by: "Sam", pinned: true, until: "", hub: "life", at: "2026-12-30T10:00:00Z" });
  assert.deepEqual(notesFor(s, "work", day).map((n) => n.text), ["Work only"]);
  assert.deepEqual(notesFor(s, "life", day).map((n) => n.text), ["Pinned", "All hubs"], "pinned first, the expired one gone");
});

test("night hours, across midnight or not", () => {
  const s = cleanKindle({ night: { on: true, from: "22:00", to: "06:00" } });
  assert.equal(to24("10:15 PM"), "22:15"); assert.equal(to24("12:05 AM"), "00:05");
  assert.ok(isNight(s, "11:30 PM")); assert.ok(isNight(s, "5:59 AM")); assert.ok(!isNight(s, "6:00 AM")); assert.ok(!isNight(s, "12:00 PM"));
  assert.ok(!isNight(cleanKindle({ night: { on: false } }), "11:30 PM"));
  assert.ok(isNight(cleanKindle({ night: { on: true, from: "13:00", to: "15:00" } }), "2:00 PM"));
});

async function open(saved: unknown) {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  const life = { version: 2, lists: [{ id: "l1", name: "Home", color: "#112233" }], tasks: [task("t1", "Call dentist", day)],
    family: { ...emptyFamily(), sections: { kitchen: true }, groceries: [{ id: "g1", name: "Milk", qty: "", aisle: "Dairy", checked: false }], notes: [] } };
  registerKindleRoutes(app, {
    signIn: async () => ({ status: 401, body: {} }), session: async (t) => (t === "tok" ? { user: { id: 7, role: "todo", displayName: "Sam" } } : null), endSession: async () => 0,
    link: { start: () => null, poll: () => ({ status: "expired" }) },
    read: { life: async () => ({ workspace: life }), family: async () => null, work: async () => ({ workspace: { tasks: [] } }) },
    changeLife: async () => null, changeFamily: async () => null, changeWork: async () => null, now: () => NOW, settings: async () => saved,
  });
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = async (path: string, headers: Record<string, string> = {}) => { const r = await fetch(base + path, { redirect: "manual", headers: { "user-agent": UA, cookie: "arise_kindle=tok; arise_kindle_auto=America/Denver", ...headers } }); return { status: r.status, text: await r.text() }; };
  return { get, close: () => server.close() };
}

test("the Kindle shows the layout, boxes and notes set on the phone, and a quiet clock at night", async () => {
  const saved = addNote(cleanKindle({ layout: "list", cards: [{ id: "grocery", on: true }, { id: "todo", on: true }, { id: "date", on: false }], size: 2, refresh: 30 }), { text: "Dentist at 3, don't forget", by: "Mom", pinned: true, until: "", hub: "all", at: "2026-12-31T10:00:00Z" });
  const k = await open(saved);
  try {
    const t = (await k.get("/kindle")).text;
    assert.match(t, /class="kn pin"><div class="tx">Dentist at 3, don&#39;t forget/, "the note, big");
    assert.match(t, /<div class="L">/, "Big list");
    assert.ok(t.indexOf("Shopping") < t.indexOf("To do"), "in the order picked");
    assert.doesNotMatch(t, /class="day"/, "the date box is off");
    assert.match(t, /data-every="1800"/, "refreshes every 30 minutes");
    assert.match(t, /<div class="s2">/, "Large text");
  } finally { k.close(); }
  // 12:00 PM in Denver is not night; 19:00Z is noon there, so make the night hours cover it.
  const k2 = await open({ ...saved, layout: "calendar", night: { on: true, from: "11:00", to: "13:00" } });
  try {
    const f = (await k2.get("/kindle/fridge")).text;
    assert.match(f, /class="qt"><div class="tm">12:00</, "the quiet clock on the fridge screen at night");
    assert.match((await k2.get("/kindle")).text, /Coming up/, "Calendar first (Today isn't quiet)");
  } finally { k2.close(); }
});

test("the phone's live preview: signed in, with unsaved settings", async () => {
  const k = await open(null);
  try {
    assert.equal((await k.get("/api/kindle/preview")).status, 401);
    const s = Buffer.from(JSON.stringify(addNote(defaultKindle(), { text: "Hello fridge", by: "Sam", pinned: false, until: "", hub: "all" }))).toString("base64url");
    const r = await k.get(`/api/kindle/preview?hub=life&zone=America/Denver&s=${s}`, { authorization: "Bearer tok" });
    assert.equal(r.status, 200);
    const html = JSON.parse(r.text).html as string;
    assert.match(html, /Hello fridge/); assert.match(html, /Call dentist/); assert.match(html, /<body class="k">/);
  } finally { k.close(); }
});

test("the new styles still suit the older Kindle browser", () => {
  assert.doesNotMatch(KINDLE_CSS, /flex|grid|calc\(|var\(|\drem|\d(vw|vh)|transition|animation|shadow/);
});

test("a premium plugin in every hub, with its widget, opening the plugin", () => {
  for (const hub of ["life", "work"]) {
    const p = PLUGINS.find((x) => x.id === `${hub}-kindle`);
    assert.ok(p, hub); assert.equal(p!.tier, "premium"); assert.equal(p!.name, "Kindle Fridge Screen");
    assert.match(JSON.stringify(p!.target), /#\/pro\?app=kindle/);
  }
  assert.ok(premiumWidget("kindle"));
  const card = premiumCard("kindle", { hub: "life", today: day, now: NOW, family: null, fit: null, forecast: null, acct: null, feeds: { kindle: { data: addNote(defaultKindle(), { text: "Milk", by: "Sam", pinned: true, until: "", hub: "all" }) } } } as any);
  assert.match(JSON.stringify(card), /Milk/);
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /if \(id === "kindle"\) return/);
});

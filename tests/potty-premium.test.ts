// The owner, Jan 2, 2027: "make the potty plugin a premium plugin if it already isnt and make a widget for it".
import { test } from "node:test";
import assert from "node:assert/strict";
import { familyShareable, pluginsFor } from "../shared/pluginStore";
import { premiumCard, premiumWidget, feedUrl } from "../shared/premiumWidgets";

test("Potty Training is a premium plugin in every hub, on the Health trackers shelf, and shared in FamilyHub", () => {
  for (const hub of ["life", "work"] as const) {
    const p = pluginsFor(hub, { teacher: true, arise: true }).find((x) => x.id === `${hub}-pro-potty`);
    assert.ok(p, hub); assert.equal(p!.tier, "premium"); assert.equal(p!.shelf, "Health trackers");
    if (hub === "life") assert.ok(familyShareable(p!));
  }
});

test("its widget: today's wins and accidents, the next try and today's trips, from the plugin's own data", () => {
  assert.equal(premiumWidget("pro-potty")?.name, "Potty Training");
  assert.equal(feedUrl("pro-potty", { family: null, today: "2027-01-02", hub: "life" }), "/api/app-data/pro-potty");
  const now = Date.parse("2027-01-02T19:00:00Z"), ago = (h: number) => now - h * 3600e3;
  const data = { v: 2, kids: [{ id: "k1", name: "Maya", goal: 10 }], cur: "k1", stickers: [{ id: "s", kid: "k1", s: "x", at: ago(1) }],
    logs: [{ id: "a", kid: "k1", at: ago(1), kind: "pee" }, { id: "b", kid: "k1", at: ago(2), kind: "acc-pee" }, { id: "c", kid: "k1", at: ago(3), kind: "poop" }, { id: "d", kid: "k1", at: ago(4), kind: "drink" }],
    timer: { kid: "k1", endAt: now + 30 * 60e3, minutes: 30 } };
  const today = new Date(now); const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const c = premiumCard("pro-potty", { hub: "family", today: day, now, family: null, fit: null, forecast: null, acct: null, played: {}, feeds: { "pro-potty": { data } } });
  assert.equal(c.value, "2"); assert.equal(c.unit, "potty wins today"); assert.match(c.title!, /^Next try /); assert.match(c.detail!, /Maya · 1 accident today/);
  assert.deepEqual(c.rows!.map((r) => r.t), ["Pee", "Pee accident", "Poop"], "drinks aren't trips");
  assert.equal(premiumCard("pro-potty", { hub: "life", today: day, now, family: null, fit: null, forecast: null, acct: null, played: {}, feeds: {} }).action, "Set up");
});

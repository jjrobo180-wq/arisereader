// Arise To Do's Accountability, Chores and Sleep widgets on the iPhone (Dec 14, 2026): the Swift side
// (native/widget-extension/DuoLife.swift) reads the "duo.life" slot that the app sends (shared/lifeWidgets.ts,
// client/src/lib/duoBoard.ts publishLifeWidgets), and add_widget.rb builds it into the To Do app's widgets.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanLifeWidgets } from "../shared/lifeWidgets";
import { readDuoLink } from "../client/src/lib/duoLinks";

const swift = readFileSync("native/widget-extension/DuoLife.swift", "utf8");
const rb = readFileSync(".github/scripts/add_widget.rb", "utf8");

test("the widgets read the duo.life slot's life key and every field the app sends", () => {
  assert.match(swift, /let slot = all\["duo\.life"\] as\? \[String: Any\], let raw = slot\["life"\]/);
  const d = cleanLifeWidgets({
    date: "Mon, Dec 14",
    acct: { space: "S", done: 1, due: 2, rate: 50, week: [100, -1], next: [{ title: "a", by: "1 PM", late: false }], partner: { name: "P", done: 1, due: 1, rate: 90 }, goals: [{ title: "g", who: "You", pct: 40, text: "t", onTrack: true }], review: 1 },
    chores: { done: 1, due: 3, board: [{ name: "Ava", points: 4, emoji: "" }], next: [{ title: "Dishes", who: "Leo", points: 5 }], reward: { name: "Movie", have: 3, cost: 9 } },
    sleep: { score: 80, label: "Good", hours: "7h 10m", bed: "11 PM", wake: "6 AM", week: [7], goalH: 8, debt: "On track", windDown: "10 PM", bedtime: "10:30 PM", tip: "x" },
  });
  const keys = new Set<string>();
  const walk = (v: unknown) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x); } };
  walk(d);
  keys.delete("emoji"); // The quiet look shows a person's initial, never an emoji.
  for (const k of keys) assert.match(swift, new RegExp(`var ${k}\\b`), `DuoLife.swift reads "${k}"`);
});

test("Small and Medium widgets for Accountability, Chores and Sleep, each opening its plugin", () => {
  for (const k of ["Arise.duo.life.accountability", "Arise.duo.life.chores", "Arise.duo.life.sleep"]) assert.ok(swift.includes(`"${k}"`), k);
  assert.equal((swift.match(/\.supportedFamilies\(\[\.systemSmall, \.systemMedium\]\)/g) || []).length, 3);
  assert.ok(swift.includes('"arisetodo://open?s=accountability"'));
  assert.ok(swift.includes('"arisetodo://open?s=chores"'));
  assert.ok(swift.includes('"arisetodo://open?s=cooked&page=sleep"'));
  assert.deepEqual(readDuoLink("arisetodo://open?s=cooked&page=sleep"), { kind: "section", section: "cooked", page: "sleep" });
  assert.deepEqual(readDuoLink("arisetodo://open?s=chores"), { kind: "section", section: "chores" });
  assert.deepEqual(readDuoLink("arisetodo://open?s=cooked&page=../x"), { kind: "section", section: "cooked" }, "a bad page is dropped");
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /section === "cooked" && page\) \{ window\.location\.hash = `#\/lifehub\?go=cooked&page=/);
});

test("the quiet look: white and charcoal, #37352f text, black for what matters, no emoji", () => {
  assert.match(swift, /static let background = pair\(0xFFFFFF, 0x191919\)/);
  assert.match(swift, /static let text = pair\(0x37352F, 0xE3E3E1\)/);
  assert.match(swift, /static let ink = pair\(0x191919, 0xE3E3E1\)/);
  assert.ok(!/\p{Extended_Pictographic}/u.test(swift), "no emoji");
  assert.ok(!swift.includes("design: .rounded"), "plain type, not the rounded Health & Fitness type");
});

test("add_widget.rb builds them in, and the top-level bundle stays within WidgetBundle's ten", () => {
  assert.match(rb, /native\/widget-extension\/DuoLife\.swift/);
  const designs = /designs\.\(w\) then "([^"]*)"/.exec(rb)?.[1] ?? "";
  assert.ok(designs.includes("DuoLifeWidgets().body"));
  const entries = designs.split("\\n").length + 1; // and the focus timer's Live Activity
  assert.ok(entries <= 10, `${entries} entries`);
  const inner = /struct DuoLifeWidgets: WidgetBundle \{\s*var body: some Widget \{([\s\S]*?)\}\s*\}/.exec(swift)?.[1] ?? "";
  assert.equal(inner.trim().split("\n").length, 3);
});

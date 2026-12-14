// Family today and Groceries widgets, for the iPhone and Apple HomeView (the owner, Dec 13, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyFamily } from "../shared/familyHub";
import { checkGroceryFromWidget, homeWidget } from "../shared/homeWidgets";
import { applyDuoWidgetTaps } from "../client/src/lib/duoWidgets";

const fam = () => {
  const f = emptyFamily();
  f.members = [{ id: "m1", name: "Mia", emoji: "👧", color: "#f00", kind: "kid" }];
  const cal = f.calendars[0].id;
  f.events = [
    { id: "e1", title: "Drop-off", date: "2026-12-14", time: "07:30", endTime: "08:00", calendarId: cal, memberIds: ["m1"], location: "", notes: "", repeat: "none" },
    { id: "e2", title: "Soccer", date: "2026-12-14", time: "16:00", endTime: "", calendarId: cal, memberIds: [], location: "", notes: "", repeat: "none" },
    { id: "e3", title: "Dentist", date: "2026-12-15", time: "09:00", endTime: "", calendarId: cal, memberIds: [], location: "", notes: "", repeat: "none" },
  ];
  f.groceries = [{ id: "g1", name: "Milk", qty: "2", aisle: "Dairy", checked: false }, { id: "g2", name: "Bananas", qty: "", aisle: "Produce", checked: true }, { id: "g3", name: "Bread", qty: "", aisle: "Bakery", checked: false }];
  return f;
};

test("today's events in order with who and colour, past ones marked, tomorrow's next; groceries still to get by aisle", () => {
  const h = homeWidget(fam(), new Date(2026, 11, 14, 12, 0));
  assert.deepEqual(h.events.map((e) => [e.title, e.time, e.past, e.who]), [["Drop-off", "7:30 AM", true, "👧"], ["Soccer", "4:00 PM", false, ""]]);
  assert.equal(h.tomorrow[0].title, "Dentist");
  assert.deepEqual(h.groceries.map((g) => g.name), ["Bread", "Milk"]);
  assert.equal(h.groceryLeft, 2);
});

test("a grocery checked off on the widget is marked as got, once", () => {
  const f = checkGroceryFromWidget(fam(), "g1");
  assert.equal(f.groceries.find((g) => g.id === "g1")!.checked, true);
  const out = applyDuoWidgetTaps([{ id: "duo.grocery", action: "check", item: "g3", amount: 0 } as any], [], fam(), "2026-12-14", () => "x").family;
  assert.equal(out.groceries.find((g) => g.id === "g3")!.checked, true);
});

test("the widgets are in the app's widget list and LifeHub sends their data", () => {
  const sw = readFileSync("native/widget-extension/DuoLife.swift", "utf8");
  assert.match(sw, /HomeFamilyWidget\(\)\n\s+HomeGroceryWidget\(\)/);
  assert.match(sw, /Button\(intent: CheckOffIntent\(slot: "duo\.grocery", item: g\.id\)\)/);
  assert.match(sw, /\.supportedFamilies\(\[\.systemSmall, \.systemMedium, \.systemLarge\]\)/);
  const hub = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(hub, /publishLifeWidgets\(\{ home: homeWidget\(family, new Date\(\)\) \}\)/);
  assert.match(hub, /t\.id === "duo\.chores" \|\| t\.id === "duo\.grocery"/);
});

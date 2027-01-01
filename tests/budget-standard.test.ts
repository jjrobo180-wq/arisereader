// Budget & Bills up to standard (Dec 31, 2026): a debt payoff planner and a bill calendar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { billCalendar, payoffOrder, payoffPlan } from "../shared/debtPlan";
import { cleanMoney } from "../shared/moneyPlan";

const debts = [{ id: "card", name: "Visa", balance: 3000, apr: 24, min: 90 }, { id: "car", name: "Car", balance: 8000, apr: 6, min: 250 }, { id: "store", name: "Store card", balance: 500, apr: 18, min: 25 }];

test("snowball pays the smallest first, avalanche the highest rate, and extra money saves interest and months", () => {
  assert.deepEqual(payoffOrder(debts, "snowball").map((d) => d.id), ["store", "card", "car"]);
  assert.deepEqual(payoffOrder(debts, "avalanche").map((d) => d.id), ["card", "store", "car"]);
  const min = payoffPlan(debts, 0, "avalanche"), more = payoffPlan(debts, 300, "avalanche");
  assert.ok(more.months < min.months && more.interest < min.interest);
  assert.ok(payoffPlan(debts, 300, "avalanche").interest <= payoffPlan(debts, 300, "snowball").interest);
  assert.ok(Object.keys(more.paidOffMonth).length === 3 && !more.stuck);
  assert.equal(payoffPlan([{ id: "x", name: "X", balance: 10000, apr: 30, min: 10 }], 0, "avalanche").stuck, true);
});

test("debts are kept with the budget", () => {
  const m = cleanMoney({ debts, debtMethod: "snowball", debtExtra: 120 });
  assert.equal(m.debts?.length, 3);
  assert.equal(m.debtMethod, "snowball");
  assert.equal(m.debtExtra, 120);
});

test("the bill calendar puts each bill on its day (the 31st on a short month's last day)", () => {
  const weeks = billCalendar("2027-02", [{ id: "rent", day: 1 }, { id: "phone", day: 31 }]);
  const cells = weeks.flat();
  assert.equal(cells.find((c) => c.day === 1)?.items[0].id, "rent");
  assert.equal(cells.find((c) => c.day === 28)?.items[0].id, "phone");
  assert.equal(cells.length % 7, 0);
});

test("wired: the Debts tab and the Calendar view", () => {
  const s = readFileSync("client/src/components/family-hub/Money.tsx", "utf8");
  assert.match(s, /\["debts", "Debts"\]/);
  assert.match(s, /\{shown === "debts" && <DebtsTab /);
  assert.match(s, /<BillCalendar month=\{month\}/);
});

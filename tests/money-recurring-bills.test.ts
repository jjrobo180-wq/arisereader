// The owner, Dec 27, 2026: "allow me to edit the recurring bills set up without resetting the whole thing and having
// to start over".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { editRecurringBills, emptyMoney, viewMonth, type MoneyPlan, type PlanBill } from "../shared/moneyPlan";

const rent: PlanBill = { id: "rent", name: "Rent or mortgage", amount: 2120, dueDay: 13, category: "Housing", autopay: false, paid: ["2026-11"] };
const car: PlanBill = { id: "car", name: "Car Payment", amount: 685, dueDay: 13, category: "Car", autopay: false, paid: [] };
const cut: PlanBill = { id: "cut", name: "Haircut", amount: 80, dueDay: 1, category: "", autopay: false, paid: [] };
const base = (): { money: MoneyPlan; bills: PlanBill[] } => ({
  money: { ...emptyMoney(), setUp: true, goals: [{ id: "g", name: "Emergency fund", kind: "save", target: 1000, start: 0, monthly: 50, due: "", color: "" }],
    months: {
      "2026-11": { bills: [rent, car, cut], sources: [], budget: [] }, // a past month
      "2026-12": { bills: [rent, { ...car, amount: 700 }, cut, { id: "gift", name: "Christmas gifts", amount: 300, dueDay: 20, category: "", autopay: false, paid: [] }], sources: [], budget: [] },
    } },
  bills: [rent, car, cut],
});

test("editing a recurring bill changes the plan and this month on, and nothing else is reset", () => {
  const f = base();
  const r = editRecurringBills(f, [{ ...rent, amount: 2200 }, car, cut], "2026-12");
  assert.equal(r.bills.find((b) => b.id === "rent")?.amount, 2200);
  assert.deepEqual(r.bills.find((b) => b.id === "rent")?.paid, ["2026-11"], "its paid months stay");
  assert.deepEqual(r.money.goals, f.money.goals, "goals untouched");
  assert.equal(r.money.months?.["2026-11"].bills.find((b) => b.id === "rent")?.amount, 2120, "a past month stays as it was");
  const dec = r.money.months!["2026-12"].bills;
  assert.equal(dec.find((b) => b.id === "rent")?.amount, 2200, "this month gets the change");
  assert.equal(dec.find((b) => b.id === "car")?.amount, 700, "a bill this month changed for itself keeps its own amount");
  assert.ok(dec.some((b) => b.id === "gift"), "this month's own one-off bill stays");
});

test("a new bill is added from this month on; a bill taken out goes from this month on", () => {
  const phone: PlanBill = { id: "phone", name: "Phone", amount: 90, dueDay: 5, category: "Phone & internet", autopay: true, paid: [] };
  const r = editRecurringBills(base(), [rent, car, phone], "2026-12");
  const dec = r.money.months!["2026-12"].bills.map((b) => b.id);
  assert.ok(dec.includes("phone"));
  assert.ok(!dec.includes("cut"));
  assert.ok(r.money.months!["2026-11"].bills.some((b) => b.id === "cut"), "a past month keeps it");
  // A month with no copy of its own just shows the plan.
  assert.deepEqual(viewMonth(r.money, r.bills, [], "2027-02").bills.map((b) => b.id), ["rent", "car", "phone"]);
});

test("a bill keeps what the Bills screen doesn't show, and loses its parts when it's no longer split", () => {
  const split: PlanBill = { ...rent, parts: [{ day: 1, amount: 1060 }, { day: 15, amount: 1060 }], dueDay: 15 } as PlanBill;
  const withLink = { ...split, link: "https://pay.example" } as PlanBill & { link: string };
  const r = editRecurringBills({ money: emptyMoney(), bills: [withLink] }, [{ ...rent, amount: 2120 }], "2026-12");
  assert.equal((r.bills[0] as PlanBill & { link?: string }).link, "https://pay.example");
  assert.equal(r.bills[0].parts, undefined);
});

test("the Money plugin opens just the Bills screen, from the Bills tab and from Settings", () => {
  const money = readFileSync("client/src/components/family-hub/Money.tsx", "utf8");
  const setup = readFileSync("client/src/components/family-hub/BudgetSetup.tsx", "utf8");
  assert.match(money, /data-testid="budget-edit-recurring"/);
  assert.match(money, /data-testid="budget-settings-bills"/);
  assert.match(money, /onBills=\{saveRecurring\}/);
  assert.match(setup, /useState\(onBills \? STEPS\.indexOf\("Bills"\) : 0\)/);
  assert.match(setup, /data-testid="budget-recurring-save"/);
});

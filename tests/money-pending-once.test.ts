// Bills paid but still pending (ACH draft, check in the mail…) and one-time income (a bonus, a single tip).
// The owner, Dec 12, 2026: "for bills add a pending waiting for ach draft etc," and "on all these allow a one time bonus or tip".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { billStatus, clearBillInMonth, clearPending, cleanMoney, emptyMoney, expectedFrom, payBill, payBillInMonth, paydays, paydaysToConfirm, type IncomeSource, type MoneyPlan, type PlanBill } from "../shared/moneyPlan";
import { cleanFamily, emptyFamily } from "../shared/familyHub";

const plan = (over: Partial<MoneyPlan> = {}): MoneyPlan => ({ ...emptyMoney(), setUp: true, ...over });
const car: PlanBill = { id: "car", name: "Car loan", amount: 400, dueDay: 10, category: "Car", autopay: false, paid: [], pendsAs: "ach" };

test("a pending payment counts as paid (not past due) and shows why until it clears", () => {
  const r = payBill(plan(), [car], "car", "2026-12", 400, "2026-12-08", "p1", "ach");
  const st = billStatus(r.plan, r.bills[0], "2026-12", "2026-12-20");
  assert.equal(st.state, "paid", "not past due while the draft is pending");
  assert.equal(st.pending, 400);
  assert.equal(st.pendingKind, "ach");
  const cleared = clearPending(r.plan, "car", "2026-12");
  const after = billStatus(cleared, r.bills[0], "2026-12", "2026-12-20");
  assert.equal(after.state, "paid");
  assert.equal(after.pending, 0);
  assert.equal(after.pendingKind, undefined);
});

test("a part payment can be pending too, and a payment without a reason is not pending", () => {
  const r = payBill(plan(), [car], "car", "2026-12", 150, "2026-12-08", "p1", "check");
  const st = billStatus(r.plan, r.bills[0], "2026-12", "2026-12-05");
  assert.equal(st.state, "partial");
  assert.equal(st.pending, 150);
  assert.equal(st.pendingKind, "check");
  const plain = payBill(plan(), [car], "car", "2026-12", 400, "2026-12-08", "p2");
  assert.equal(billStatus(plain.plan, plain.bills[0], "2026-12", "2026-12-20").pending, 0);
});

test("pending survives saving (cleaner keeps it, drops junk), and the bill keeps its usual pending reason", () => {
  const raw = { ...plan(), payments: [{ id: "a", billId: "car", month: "2026-12", amount: 400, date: "2026-12-08", pending: "ach" }, { id: "b", billId: "car", month: "2026-11", amount: 400, date: "2026-11-08", pending: "nope" }] };
  const m = cleanMoney(raw);
  assert.equal(m.payments[0].pending, "ach");
  assert.equal("pending" in m.payments[1], false);
  const fam = cleanFamily({ ...emptyFamily(), bills: [{ ...car }, { ...car, id: "x", pendsAs: "bogus" }] } as any);
  assert.equal((fam.bills[0] as any).pendsAs, "ach");
  assert.equal("pendsAs" in fam.bills[1], false);
});

test("pay and clear work through the month view (what the Budget screen calls)", () => {
  const f = { money: plan(), bills: [car], budget: [] };
  const paid = payBillInMonth(f, "2026-12", "car", 400, "2026-12-08", "p1", "scheduled");
  assert.equal(billStatus(paid.money, paid.bills[0], "2026-12", "2026-12-09").pendingKind, "scheduled");
  const cleared = clearBillInMonth({ ...paid, budget: [] }, "2026-12", "car");
  assert.equal(billStatus(cleared.money, cleared.bills[0], "2026-12", "2026-12-09").pending, 0);
});

test("one-time income counts once, in its own month, for every kind", () => {
  for (const kind of ["paycheck", "tips", "gig", "other"] as const) {
    const s: IncomeSource = { id: "b", name: "Bonus", kind, frequency: "once", amount: 500, days: [], anchor: "2026-12-19" };
    assert.equal(expectedFrom(s, "2026-12"), 500, kind);
    assert.equal(expectedFrom(s, "2027-01"), 0, kind);
    assert.deepEqual(paydays(s, "2026-12"), ["2026-12-19"], kind);
    assert.deepEqual(paydays(s, "2026-11"), [], kind);
  }
  const p = plan({ sources: [{ id: "b", name: "Holiday bonus", kind: "paycheck", frequency: "once", amount: 500, days: [], anchor: "2026-12-05" }] });
  assert.equal(paydaysToConfirm(p, "2026-12", "2026-12-12").length, 1, "asks if the bonus came");
  assert.equal(cleanMoney(p).sources[0].frequency, "once", "kept when saved");
});

test("Budget screen: pending chip, Cleared button, pay dialog and bill choice; One time on every income kind", () => {
  const ui = readFileSync(new URL("../client/src/components/family-hub/Money.tsx", import.meta.url), "utf8");
  for (const id of ["budget-bill-pending", "budget-bill-clear", "pay-pending", "bill-pends-as", "source-once-date"]) assert.ok(ui.includes(id), id);
  assert.match(ui, /s\.kind === "tips" \? \["irregular", "once"\]/, "tips get One time too");
  assert.match(ui, /"monthly", "irregular", "once"\]/, "paychecks, gigs and other money get One time");
});

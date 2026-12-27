// "Count it in January" (the owner, Dec 26, 2026): a paycheck that came early for the holiday showed as December's
// income when it's for January. Logged money can count in another month; its date stays the day it came.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanMoney, countIncomeIn, emptyMoney, heldForLater, incomeIn, loggedPay, monthPicture, paydays, paydaysToConfirm, receivedIn, type MoneyPlan } from "../shared/moneyPlan";
import { readFileSync } from "node:fs";

const job = { id: "job", name: "Work", kind: "paycheck" as const, frequency: "monthly" as const, amount: 2000, days: [1], anchor: "" };
const early = { id: "p1", sourceId: "job", date: "2026-12-24", amount: 2000, kind: "pay" as const, note: "" };
const plan = (over: Partial<MoneyPlan> = {}): MoneyPlan => ({ ...emptyMoney(), setUp: true, sources: [job], incomeLog: [early], ...over });

test("an early paycheck moved to January counts in January, not December, and keeps the day it came", () => {
  const p = countIncomeIn(plan(), "p1", "2027-01");
  assert.equal(p.incomeLog[0].date, "2026-12-24");
  assert.equal(receivedIn(p, "2026-12"), 0);
  assert.equal(receivedIn(p, "2027-01"), 2000);
  assert.deepEqual(incomeIn(p, "2027-01").map((e) => e.id), ["p1"]);
  // Moved back to December: no month kept.
  const back = countIncomeIn(p, "p1", "2026-12");
  assert.equal(back.incomeLog[0].month, undefined);
  assert.equal(receivedIn(back, "2026-12"), 2000);
});

test("it stands for January's first payday, so January doesn't ask whether it came", () => {
  const p = countIncomeIn(plan(), "p1", "2027-01");
  assert.equal(paydays(job, "2027-01")[0], "2027-01-01");
  assert.ok(loggedPay(p, "job", "2027-01-01"));
  assert.equal(paydaysToConfirm(p, "2027-01", "2027-01-05").length, 0);
  assert.equal(paydaysToConfirm(plan(), "2027-01", "2027-01-05").length, 1, "not moved: January still asks");
});

test("with a bank connected, December's balance holds back the paycheck that's for January", () => {
  const bank = [{ id: "bank-cash-a-2026-12", name: "Checking", amount: 2500, month: "2026-12", bank: true as const }];
  const before = monthPicture(plan({ onHand: bank }), [], [], [], "2026-12", "2026-12-26");
  const after = monthPicture(countIncomeIn(plan({ onHand: bank }), "p1", "2027-01"), [], [], [], "2026-12", "2026-12-26");
  assert.equal(heldForLater(countIncomeIn(plan(), "p1", "2027-01"), "2026-12"), 2000);
  assert.equal(before.onHand, 2500);
  assert.equal(after.onHand, 500);
});

test("the month it counts in is saved, and a month that's the same as the day's is dropped", () => {
  const c = cleanMoney(JSON.parse(JSON.stringify(plan({ incomeLog: [{ ...early, month: "2027-01" }, { ...early, id: "p2", month: "2026-12" }, { ...early, id: "p3", month: "junk" }] }))));
  assert.deepEqual(c.incomeLog.map((e) => e.month), ["2027-01", undefined, undefined]);
});

test("the Income screen offers it: a button on late-month pay, a Counts in choice, and the moved-out list", () => {
  const src = readFileSync("client/src/components/family-hub/Money.tsx", "utf8");
  assert.match(src, /data-testid="budget-income-count-next">Count in \{monthWord\(nextMonth\)\}/);
  assert.match(src, /data-testid="budget-income-counts-in"/);
  assert.match(src, /data-testid="budget-income-moved-out"/);
  assert.match(src, /Came \{day\(e\.date\)\}, counted in \{monthWord\(month\)\}/);
});

// Dec 27, 2026: "the money in still counts in December but I need my money in/current balance to be able to be
// switched to a different month".
import { moveMoneyIn, moneyInTarget, budgetScreen } from "../shared/moneyPlan";
import { syncCash } from "../shared/bankFeed";
import { emptyFamily } from "../shared/familyHub";

const bankRow = { id: "bank-cash-acct1-2026-12", name: "Chime ••4304", amount: 2600, month: "2026-12", bank: true as const };
const cash = [{ id: "acct1", name: "Chime", mask: "4304", institution: "Chime", amount: 2650 }];

test("Count in January: December's bank balance and typed-in money move to January, with the early paycheck", () => {
  const p = plan({ onHand: [bankRow, { id: "c", name: "Cash", amount: 40, month: "2026-12" }] });
  const { plan: q, pay } = moveMoneyIn(p, "2026-12", "2027-01", "2026-12");
  assert.equal(pay, 1);
  assert.deepEqual(q.onHand.map((o) => [o.id, o.month]), [["bank-cash-acct1-2027-01", "2027-01"], ["c", "2027-01"]]);
  assert.deepEqual(q.moneyInMonth, { from: "2026-12", to: "2027-01" });
  assert.equal(receivedIn(q, "2027-01"), 2000);
  assert.equal(moneyInTarget(q, "2026-12"), "2027-01");
});

test("the screens follow: December has no balance, January has it and doesn't count the early paycheck twice", () => {
  const f = { ...emptyFamily(), money: moveMoneyIn(plan({ onHand: [bankRow] }), "2026-12", "2027-01", "2026-12").plan };
  const dec = budgetScreen(f, "2026-12", "2026-12-27"), jan = budgetScreen(f, "2027-01", "2026-12-27");
  assert.equal(dec.pic.onHand, 0);
  assert.equal(jan.pic.onHand, 2600);
  assert.equal(jan.pic.live, true);
  assert.equal(jan.pic.coming, 0, "January's paycheck is already in the balance");
});

test("bank updates in December keep going to January, and moving it back undoes everything", () => {
  const f = { ...emptyFamily(), money: moveMoneyIn(plan({ onHand: [bankRow] }), "2026-12", "2027-01", "2026-12").plan };
  const synced = syncCash(f, cash, "2026-12-28");
  assert.deepEqual(synced.money.onHand.map((o) => [o.month, o.amount]), [["2027-01", 2650]]);
  const { plan: back } = moveMoneyIn(synced.money, "2027-01", "2026-12", "2026-12");
  assert.equal(back.moneyInMonth, undefined);
  assert.deepEqual(back.onHand.map((o) => [o.id, o.month]), [["bank-cash-acct1-2026-12", "2026-12"]]);
  assert.equal(receivedIn(back, "2026-12"), 2000);
  assert.deepEqual(syncCash({ ...f, money: back }, cash, "2026-12-29").money.onHand.map((o) => o.month), ["2026-12"]);
});

test("once January comes, the bank writes January as usual and the switch is kept", () => {
  const f = { ...emptyFamily(), money: moveMoneyIn(plan({ onHand: [bankRow] }), "2026-12", "2027-01", "2026-12").plan };
  assert.deepEqual(syncCash(f, cash, "2027-01-02").money.onHand.map((o) => [o.month, o.amount]), [["2027-01", 2650]]);
  assert.deepEqual(cleanMoney(JSON.parse(JSON.stringify(f.money))).moneyInMonth, { from: "2026-12", to: "2027-01" });
});

test("the Budget offers it at the top and on Money in", () => {
  const src = readFileSync("client/src/components/family-hub/Money.tsx", "utf8");
  for (const id of ["budget-money-in-next", "budget-money-in-away", "budget-money-in-here", "money-in-count-next", "money-in-moved-away", "money-in-moved-here"]) assert.match(src, new RegExp(`data-testid="${id}"`));
});

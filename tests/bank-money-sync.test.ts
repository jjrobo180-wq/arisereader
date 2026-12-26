// Arise Money in step with the bank (Dec 8, 2026): balances are Money in, pay is income, charges pay the bills they
// pay (a Food bill counts food until it's covered), the rest is spending, and the month's math counts once.
// Run with: npx tsx --test tests/bank-money-sync.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { billForCharge, billTarget, cashId, splitSpending, syncMoney, type BankTx } from "../shared/bankFeed";
import { emptyFamily, type Family } from "../shared/familyHub";
import { budgetScreen, cleanMoney, type PlanBill } from "../shared/moneyPlan";

const tx = (o: Partial<BankTx>): BankTx => ({ id: Math.random().toString(36).slice(2), accountId: "acc1", amount: 10, date: "2026-12-03", name: "Thing", merchant: "", category: "GENERAL_MERCHANDISE", detailed: "", pending: false, currency: "USD", ...o });
const bill = (o: Partial<PlanBill>): PlanBill => ({ id: Math.random().toString(36).slice(2), name: "Bill", amount: 100, dueDay: 1, category: "", autopay: false, paid: [], ...o });
function fam(bills: PlanBill[], extra: Partial<Family> = {}): Family {
  const f = emptyFamily();
  return { ...f, bills, money: { ...f.money, setUp: true, sources: [{ id: "job", name: "Job", kind: "paycheck", frequency: "monthly", amount: 2000, days: [1], anchor: "" }] }, ...extra };
}
const TODAY = "2026-12-08";

test("the checking balance is Money in for this month, kept up to date, and never added twice", () => {
  const f = fam([]);
  const a = syncMoney(f, { tx: [], cash: [{ id: "acc1", name: "Checking", mask: "1234", institution: "Chase", amount: 812.4 }] }, TODAY).family;
  assert.deepEqual(a.money.onHand, [{ id: cashId("acc1", "2026-12"), name: "Chase Checking ••1234", amount: 812.4, month: "2026-12", bank: true }]);
  const b = syncMoney(a, { tx: [], cash: [{ id: "acc1", name: "Checking", mask: "1234", institution: "Chase", amount: 640 }] }, TODAY).family;
  assert.equal(b.money.onHand.length, 1);
  assert.equal(b.money.onHand[0].amount, 640, "the new balance replaces the old one");
  assert.equal(syncMoney(b, { tx: [], cash: [{ id: "acc1", name: "Checking", mask: "1234", institution: "Chase", amount: 640 }] }, TODAY).family, b, "nothing changed: the same family, so nothing is saved");
  // An overdrawn account counts below zero, and survives cleaning.
  const c = syncMoney(b, { tx: [], cash: [{ id: "acc1", name: "Checking", mask: "1234", institution: "Chase", amount: -25 }] }, TODAY).family;
  assert.equal(cleanMoney(c.money).onHand[0].amount, -25);
  assert.equal(cleanMoney(c.money).onHand[0].bank, true);
  // Last month's balance stays as it was.
  const jan = syncMoney(c, { tx: [], cash: [{ id: "acc1", name: "Checking", mask: "1234", institution: "Chase", amount: 50 }] }, "2027-01-02").family;
  assert.deepEqual(jan.money.onHand.map((o) => [o.month, o.amount]), [["2026-12", -25], ["2027-01", 50]]);
});

test("pay that lands in the bank is logged as income on the paycheck, once", () => {
  const f = fam([]);
  const pay = tx({ id: "p1", amount: -1985.5, category: "INCOME", detailed: "INCOME_WAGES", name: "ACME PAYROLL", date: "2026-12-01" });
  const r = syncMoney(f, { tx: [pay] }, TODAY);
  assert.deepEqual(r.family.money.incomeLog, [{ id: "bank-p1", sourceId: "job", date: "2026-12-01", amount: 1985.5, kind: "pay", note: "ACME PAYROLL" }]);
  assert.deepEqual(r.used, ["p1"]);
  assert.equal(syncMoney(r.family, { tx: [pay] }, TODAY).family, r.family, "once");
  // Money moved in from your own savings isn't income.
  assert.equal(syncMoney(f, { tx: [tx({ amount: -300, category: "TRANSFER_IN" })] }, TODAY).family.money.incomeLog.length, 0);
});

test("a charge pays the bill it pays: by name, or by kind (rent, power, phone, car), and isn't spending too", () => {
  const netflix = bill({ id: "nf", name: "Netflix", amount: 15.49, category: "Subscriptions" });
  const rent = bill({ id: "rent", name: "Rent", amount: 1200, category: "Housing" });
  const power = bill({ id: "pow", name: "Electric", amount: 90 });
  const phone = bill({ id: "ph", name: "Phone", amount: 60 });
  const car = bill({ id: "car", name: "Car payment", amount: 350 });
  const bills = [netflix, rent, power, phone, car];
  assert.equal(billForCharge(tx({ name: "NETFLIX.COM 866-579", category: "ENTERTAINMENT", amount: 15.49 }), bills)?.id, "nf");
  assert.equal(billForCharge(tx({ name: "ZELLE TO LANDLORD", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_RENT", amount: 1200 }), bills)?.id, "rent");
  assert.equal(billForCharge(tx({ name: "DUKE ENERGY", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY", amount: 88 }), bills)?.id, "pow");
  assert.equal(billForCharge(tx({ name: "VERIZON WIRELESS", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_TELEPHONE", amount: 60 }), bills)?.id, "ph");
  assert.equal(billForCharge(tx({ name: "TOYOTA FINANCIAL", category: "LOAN_PAYMENTS", detailed: "LOAN_PAYMENTS_CAR_PAYMENT", amount: 350 }), bills)?.id, "car");
  assert.equal(billForCharge(tx({ name: "Target", amount: 40 }), bills), null, "shopping pays no bill");

  const f = fam(bills);
  const r = syncMoney(f, { tx: [
    tx({ id: "n1", name: "NETFLIX.COM", merchant: "Netflix", category: "ENTERTAINMENT", amount: 15.49, date: "2026-12-05" }),
    tx({ id: "r1", name: "ZELLE TO LANDLORD", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_RENT", amount: 1200, date: "2026-12-01" }),
    tx({ id: "e1", name: "DUKE ENERGY", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY", amount: 45, date: "2026-12-04" }),
  ] }, TODAY).family;
  assert.deepEqual(r.bills.filter((b) => b.paid.includes("2026-12")).map((b) => b.id).sort(), ["nf", "rent"], "paid in full: marked paid");
  assert.equal(r.money.payments.find((p) => p.billId === "pow")?.amount, 45, "part of the power bill");
  assert.equal(r.expenses.length, 0, "bills paid aren't counted again as spending");
  // A bill already marked paid by hand: the bank charge for it isn't counted again.
  const paidByHand = fam([{ ...rent, paid: ["2026-12"] }]);
  const again = syncMoney(paidByHand, { tx: [tx({ id: "r2", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_RENT", amount: 1200 })] }, TODAY);
  assert.equal(again.family.money.payments.length, 0);
  assert.equal(again.family.expenses.length, 0);
  assert.deepEqual(again.used, ["r2"]);
});

test("a Food bill counts food spending until it's covered; past that, food is spending in Food", () => {
  const food = bill({ id: "food", name: "Food", amount: 100, category: "Groceries" });
  const f = fam([food]);
  const r = syncMoney(f, { tx: [
    tx({ id: "k1", merchant: "Kroger", category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_GROCERIES", amount: 60, date: "2026-12-02" }),
    tx({ id: "c1", merchant: "Chipotle", category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", amount: 55, date: "2026-12-04" }),
  ] }, TODAY).family;
  const s = budgetScreen({ money: r.money, bills: r.bills, budget: r.budget, expenses: r.expenses }, "2026-12", TODAY);
  const st = s.pic;
  assert.equal(st.billsPaid, 100, "$60 and then $40 of the $55 cover the Food bill");
  assert.ok(r.bills[0].paid.includes("2026-12"));
  assert.deepEqual(r.expenses.map((e) => [e.categoryId, e.amount]), [["b-food", 15]], "the other $15 is food spending");
});

test("everything else is spending in its category; unlisted rent or utilities still count", () => {
  const r = syncMoney(fam([]), { tx: [
    tx({ id: "g1", merchant: "Shell", category: "TRANSPORTATION", detailed: "TRANSPORTATION_GAS", amount: 45 }),
    tx({ id: "w1", name: "CITY WATER", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_WATER", amount: 30 }),
    tx({ id: "x1", category: "TRANSFER_OUT", amount: 500 }),
    tx({ id: "pend", amount: 9, pending: true }),
  ] }, TODAY);
  assert.deepEqual(r.family.expenses.map((e) => [e.id, e.categoryId]), [["bank-g1", "b-gas"], ["bank-w1", "b-bank-rent-utilities"]]);
  assert.ok(r.family.budget.some((b) => b.name === "Rent & utilities"));
  assert.deepEqual(r.used.sort(), ["g1", "w1"], "a move to savings and a pending charge aren't used");
});

test("with a bank, the month counts once: balance + pay not in the bank yet − bills still due", () => {
  const rent = bill({ id: "rent", name: "Rent", amount: 1200, dueDay: 1 });
  const phone = bill({ id: "ph", name: "Phone", amount: 60, dueDay: 20 });
  let f = fam([rent, phone]);
  // Paid $2,000 on the 1st, rent went out, $50 of groceries; the bank shows $750 left.
  f = syncMoney(f, { tx: [
    tx({ id: "pay", amount: -2000, category: "INCOME", detailed: "INCOME_WAGES", date: "2026-12-01" }),
    tx({ id: "rent", category: "RENT_AND_UTILITIES", detailed: "RENT_AND_UTILITIES_RENT", amount: 1200, date: "2026-12-01" }),
    tx({ id: "food", category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_GROCERIES", amount: 50, date: "2026-12-03" }),
  ], cash: [{ id: "acc1", name: "Checking", mask: "", institution: "Chime", amount: 750 }] }, TODAY).family;
  const s = budgetScreen({ money: f.money, bills: f.bills, budget: f.budget, expenses: f.expenses }, "2026-12", TODAY);
  assert.equal(s.pic.live, true);
  assert.equal(s.pic.coming, 0, "this month's pay already came in");
  assert.equal(s.pic.leftover, 690, "$750 in the bank less the $60 phone bill still due: pay and rent aren't counted twice");
  assert.equal(s.headline.label, "Left after the bills still due");
  assert.equal(s.safe, null);
  // Before payday: the pay still coming counts.
  const early = budgetScreen({ money: { ...f.money, incomeLog: [] }, bills: f.bills, budget: f.budget, expenses: f.expenses }, "2026-12", TODAY);
  assert.equal(early.pic.coming, 2000);
});

// ─── A card purchase counts right away (Dec 11, 2026) ───
const paidTo = (f: Family, billId: string) => Math.round(f.money.payments.filter((p) => p.billId === billId).reduce((s, p) => s + p.amount, 0) * 100) / 100;

test("a pending card charge at a restaurant comes off the Food bill right away", () => {
  const food = bill({ id: "food", name: "Food", amount: 150, dueDay: 1 });
  const lunch = tx({ id: "pend1", amount: 27.48, category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_RESTAURANT", merchant: "Chipotle", pending: true, date: "2026-12-10" });
  const a = syncMoney(fam([food]), { tx: [lunch], pendingIds: ["pend1"] }, "2026-12-10").family;
  assert.equal(paidTo(a, "food"), 27.48, "$122.52 left on Food");
  // Seen again: counted once.
  assert.equal(paidTo(syncMoney(a, { tx: [lunch], pendingIds: ["pend1"] }, "2026-12-10").family, "food"), 27.48);
  // Without the list of what's pending (an older server), pending charges wait, as before.
  assert.equal(paidTo(syncMoney(fam([food]), { tx: [lunch] }, "2026-12-10").family, "food"), 0);
});

test("when it posts, the posted charge (with its tip) replaces the pending one", () => {
  const food = bill({ id: "food", name: "Food", amount: 150, dueDay: 1 });
  const pend = tx({ id: "pend1", amount: 27.48, category: "FOOD_AND_DRINK", merchant: "Chipotle", pending: true, date: "2026-12-10" });
  const a = syncMoney(fam([food]), { tx: [pend], pendingIds: ["pend1"] }, "2026-12-10").family;
  const posted = tx({ id: "post1", pendingId: "pend1", amount: 32.48, category: "FOOD_AND_DRINK", merchant: "Chipotle", date: "2026-12-11" });
  const b = syncMoney(a, { tx: [posted], pendingIds: [] }, "2026-12-11").family;
  assert.equal(paidTo(b, "food"), 32.48);
  assert.deepEqual(b.money.payments.map((p) => p.id), ["bank-post1"]);
});

test("a cancelled pending charge is taken back, and the bill is owed again", () => {
  const food = bill({ id: "food", name: "Food", amount: 20, dueDay: 1 });
  const pend = tx({ id: "pend1", amount: 25, category: "FOOD_AND_DRINK", merchant: "Diner", pending: true, date: "2026-12-10" });
  const a = syncMoney(fam([food]), { tx: [pend], pendingIds: ["pend1"] }, "2026-12-10").family;
  assert.equal(paidTo(a, "food"), 20);
  assert.ok(a.bills[0].paid.includes("2026-12"), "covered");
  assert.equal(a.expenses.find((e) => e.id === "bank-p-pend1")?.amount, 5, "the $5 past the bill is spending");
  const b = syncMoney(a, { tx: [], pendingIds: [] }, "2026-12-11").family;
  assert.equal(paidTo(b, "food"), 0);
  assert.equal(b.expenses.length, 0);
  assert.ok(!b.bills[0].paid.includes("2026-12"), "owed again");
});

test("a Food bill made after the food charges came in still counts them", () => {
  // The charges came in first, as everyday spending in Food.
  const a = syncMoney(fam([]), { tx: [
    tx({ id: "t1", amount: 12.5, category: "FOOD_AND_DRINK", merchant: "Cafe", date: "2026-12-04" }),
    tx({ id: "t2", amount: 14.98, category: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_GROCERIES", merchant: "Safeway", date: "2026-12-06" }),
    tx({ id: "t3", amount: 40, category: "GENERAL_MERCHANDISE", merchant: "Target", date: "2026-12-06" }),
    tx({ id: "t4", amount: 9, category: "FOOD_AND_DRINK", merchant: "Cafe", date: "2026-11-28" }),
  ] }, TODAY).family;
  assert.equal(a.expenses.length, 4);
  // Then the Food bill: December's food (not November's, not Target) comes off it.
  const withBill = { ...a, bills: [bill({ id: "food", name: "Food", amount: 150, dueDay: 1 })] } as Family;
  const b = syncMoney(withBill, { tx: [] }, TODAY).family;
  const dec = (f: Family) => Math.round(f.money.payments.filter((p) => p.month === "2026-12").reduce((s, p) => s + p.amount, 0) * 100) / 100;
  assert.equal(dec(b), 27.48, "$122.52 left in December");
  assert.deepEqual(b.money.payments.filter((p) => p.month === "2026-11").map((p) => p.amount), [9], "November's food went to November's Food bill");
  assert.deepEqual(b.expenses.map((e) => e.id), ["bank-t3"], "Target is still shopping");
  // And again: nothing counted twice.
  assert.equal(dec(syncMoney(b, { tx: [] }, TODAY).family), 27.48);
});

// ─── Sorting a charge yourself (Dec 11, 2026) ───
test("a charge can go to a bill, or be split: $10 off Food, the rest to Essentials", () => {
  const food = bill({ id: "food", name: "Food", amount: 150, dueDay: 1 });
  const ess = bill({ id: "ess", name: "Essentials", amount: 80, dueDay: 1 });
  const target = tx({ id: "tg", amount: 22.91, category: "GENERAL_MERCHANDISE", merchant: "Target", date: "2026-12-08" });
  const a = syncMoney(fam([food, ess]), { tx: [target] }, TODAY).family;
  const x = a.expenses.find((e) => e.id === "bank-tg")!;
  const b = splitSpending(a, x, [{ to: billTarget("ess"), amount: 12.91 }, { to: billTarget("food"), amount: 10 }]);
  assert.equal(paidTo(b, "food"), 10);
  assert.equal(paidTo(b, "ess"), 12.91);
  assert.equal(b.expenses.length, 0, "it's all on the bills now");
  // The bank doesn't put it back, and Money's own sorting leaves it alone.
  const c = syncMoney(b, { tx: [target] }, TODAY).family;
  assert.equal(c.expenses.length, 0);
  assert.equal(paidTo(c, "food"), 10);
  // Part to a category stays spending there, and isn't moved onto the Food bill later.
  const d = splitSpending(a, x, [{ to: billTarget("food"), amount: 10 }, { to: a.expenses[0].categoryId, amount: 12.91 }]);
  assert.deepEqual(d.expenses.map((e) => [e.id, e.amount]), [["bank-tg~2", 12.91]]);
  assert.equal(paidTo(syncMoney(d, { tx: [] }, TODAY).family, "food"), 10);
});

test("food you sorted onto a category stays there; a Food bill only takes what you haven't sorted", () => {
  const food = bill({ id: "food", name: "Food", amount: 150, dueDay: 1 });
  const lunch = tx({ id: "l1", amount: 20, category: "FOOD_AND_DRINK", merchant: "Cafe", date: "2026-12-04" });
  const a = syncMoney(fam([]), { tx: [lunch] }, TODAY).family;
  const x = a.expenses[0];
  const sorted = splitSpending(a, x, [{ to: x.categoryId, amount: 20 }]);
  const b = syncMoney({ ...sorted, bills: [food] }, { tx: [] }, TODAY).family;
  assert.equal(paidTo(b, "food"), 0, "you kept it as spending");
  assert.equal(b.expenses.length, 1);
});

test("a pending charge you sorted isn't counted again when it posts", () => {
  const food = bill({ id: "food", name: "Food", amount: 150, dueDay: 1 });
  const pend = tx({ id: "p9", amount: 30, category: "GENERAL_MERCHANDISE", merchant: "Target", pending: true, date: "2026-12-10" });
  const a = syncMoney(fam([food]), { tx: [pend], pendingIds: ["p9"] }, "2026-12-10").family;
  const b = splitSpending(a, a.expenses[0], [{ to: billTarget("food"), amount: 10 }, { to: a.expenses[0].categoryId, amount: 20 }]);
  const posted = tx({ id: "q9", pendingId: "p9", amount: 30, category: "GENERAL_MERCHANDISE", merchant: "Target", date: "2026-12-11" });
  const c = syncMoney(b, { tx: [posted], pendingIds: [] }, "2026-12-11").family;
  assert.equal(paidTo(c, "food"), 10);
  assert.equal(c.expenses.reduce((s, e) => s + e.amount, 0), 20, "counted once");
});

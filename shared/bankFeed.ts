// Arise Bank (Plaid, Dec 5, 2026): connect bank and card accounts in every hub (#/pro?app=bank, server/plaidBank.ts).
// It shows each account's balance and its transactions, finds subscriptions (charges that repeat), and fills the
// hub's Budget & bills (shared/moneyPlan.ts) with real spending: each bank charge becomes one expense, once.
//
// This file is the logic both sides share: what counts as spending, which budget category it goes in, and how
// repeating charges are found.
import type { Bill, BudgetCategory, Expense, Family } from "./familyHub";
import { MONEY_LIMITS, billStatus, moneyInTarget, payBillInMonth, viewMonth, type IncomeEntry, type OnHand, type PlanBill } from "./moneyPlan";

export type BankAccount = {
  id: string; itemId: string; name: string; mask: string; type: string; subtype: string;
  current: number | null; available: number | null; limit: number | null; currency: string;
};
export type BankTx = {
  id: string; accountId: string;
  /** Plaid's sign: positive is money out, negative is money in. */
  amount: number;
  date: string; name: string; merchant: string;
  /** Plaid's personal finance category, like FOOD_AND_DRINK, and the detailed one, like FOOD_AND_DRINK_GROCERIES. */
  category: string; detailed: string;
  pending: boolean; logo?: string; currency: string;
  /** A posted charge that replaces a pending one: the pending one's id (Plaid's pending_transaction_id). */
  pendingId?: string;
};
/** `pulling`: Plaid is still getting this bank's transactions (a new connection fills in over minutes to hours). */
export type BankItemView = { id: string; institution: string; accounts: BankAccount[]; added: string; lastSync?: string; error?: string; reconnect?: boolean; pulling?: boolean };
export type BankFrequency = "weekly" | "monthly" | "yearly";
export type BankSubscription = { key: string; name: string; amount: number; frequency: BankFrequency; last: string; next: string; count: number; dueDay: number; category: string; logo?: string; accountId: string };

/** A purchase notification's link opens the confirm or deny pop-up: "#/lifehub?go=money&focus=bank-review"
 *  (server/plaidBank.ts sends it; client/src/pages/AriseTodo.tsx opens components/bank/BankReview.tsx BankReviewSheet). */
export const BANK_REVIEW_FOCUS = "bank-review";
export const opensBankReview = (go: string | null, focus: string | null): boolean => go === "money" && focus === BANK_REVIEW_FOCUS;

export const BANK_LIMITS = { tx: 8000, items: 10, feedDays: 90, fed: 20000, review: 100, noticed: 3000 };

/** Money moving between your own accounts, paying a card or loan, pay coming in and rent or utilities (those are bills) aren't spending. */
const NOT_SPENDING = new Set(["TRANSFER_IN", "TRANSFER_OUT", "LOAN_PAYMENTS", "INCOME", "RENT_AND_UTILITIES"]);
export const isSpending = (t: BankTx) => !t.pending && t.amount > 0 && !NOT_SPENDING.has(t.category);

const CATEGORY_WORDS: Record<string, string> = {
  FOOD_AND_DRINK: "Food & drink", GENERAL_MERCHANDISE: "Shopping", TRANSPORTATION: "Transport", ENTERTAINMENT: "Entertainment", PERSONAL_CARE: "Personal care",
  MEDICAL: "Health", TRAVEL: "Travel", GENERAL_SERVICES: "Services", HOME_IMPROVEMENT: "Home", GOVERNMENT_AND_NON_PROFIT: "Giving & taxes", BANK_FEES: "Fees",
  RENT_AND_UTILITIES: "Rent & utilities", LOAN_PAYMENTS: "Loan payments", TRANSFER_IN: "Transfer in", TRANSFER_OUT: "Transfer out", INCOME: "Income", OTHER: "Other",
};
export const categoryWord = (c: string) => CATEGORY_WORDS[c] ?? (c ? c.toLowerCase().replace(/_/g, " ").replace(/^\w/, (x) => x.toUpperCase()) : "Other");

/** Which budget category a charge goes in: one the person already has (by name, the closest first), or a new one.
 *  Food takes groceries and eating out, Gas takes gas stations (Plaid's TRANSPORTATION_GAS) (Dec 7, 2026). */
const BUDGET_MATCH: { when: (t: BankTx) => boolean; match: RegExp[]; name: string }[] = [
  { when: (t) => t.detailed === "FOOD_AND_DRINK_GROCERIES", match: [/grocer/i, /food/i], name: "Food" },
  { when: (t) => t.category === "FOOD_AND_DRINK", match: [/eat|dining|restaurant/i, /food/i], name: "Food" },
  { when: (t) => t.detailed === "TRANSPORTATION_GAS", match: [/^gas|fuel/i, /transport|car/i], name: "Gas" },
  { when: (t) => t.category === "TRANSPORTATION", match: [/transport|car|travel/i], name: "Transport" },
  { when: (t) => t.category === "ENTERTAINMENT", match: [/fun|entertain|activit/i], name: "Fun & activities" },
  { when: (t) => t.category === "GENERAL_MERCHANDISE", match: [/shop/i], name: "Shopping" },
  { when: (t) => t.category === "PERSONAL_CARE", match: [/personal|beauty|care/i], name: "Personal care" },
  { when: (t) => t.category === "MEDICAL", match: [/health|medic|doctor/i], name: "Health" },
  { when: (t) => t.category === "TRAVEL", match: [/travel|trip|vacation/i], name: "Travel" },
  { when: (t) => t.category === "HOME_IMPROVEMENT", match: [/^home/i], name: "Home" },
  { when: (t) => t.category === "GENERAL_SERVICES", match: [/service/i], name: "Services" },
  { when: (t) => t.category === "GOVERNMENT_AND_NON_PROFIT", match: [/giv|tax|donat/i], name: "Giving & taxes" },
  { when: (t) => t.category === "BANK_FEES", match: [/fee/i], name: "Fees" },
];
export function budgetCategoryFor(t: BankTx, budget: BudgetCategory[]): { id: string; add?: BudgetCategory } {
  const rule = BUDGET_MATCH.find((r) => r.when(t));
  const name = rule?.name ?? "Other";
  for (const re of rule?.match ?? [/^other/i]) {
    const have = budget.find((b) => re.test(b.name));
    if (have) return { id: have.id };
  }
  const id = `b-bank-${name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")}`;
  const already = budget.find((b) => b.id === id);
  return already ? { id } : { id, add: { id, name, limit: 0 } };
}

export const expenseId = (t: BankTx) => `bank-${t.id}`.slice(0, 80);

/** Budget & bills with these bank charges added (each once). Returns the family unchanged when there's nothing new. */
export function feedBudget(family: Family, txs: BankTx[]): { family: Family; added: string[] } {
  const have = new Set(family.expenses.map((e) => e.id));
  const budget = [...family.budget];
  const expenses: Expense[] = [];
  const added: string[] = [];
  for (const t of txs) {
    if (!isSpending(t) || have.has(expenseId(t))) continue;
    const c = budgetCategoryFor(t, budget);
    if (c.add) budget.push(c.add);
    expenses.push({ id: expenseId(t), categoryId: c.id, amount: Math.round(t.amount * 100) / 100, date: t.date, note: (t.merchant || t.name).slice(0, 120) });
    have.add(expenseId(t));
    added.push(t.id);
  }
  if (!expenses.length) return { family, added };
  return { family: { ...family, budget, expenses: [...family.expenses, ...expenses] }, added };
}

// ─── Money in step with the bank (Dec 8, 2026) ──────────────────────────────
// What the owner asked for: once a bank is connected, Money keeps itself up to date. Money in is the bank balance,
// pay that lands in the bank is logged as income, a charge that pays a bill marks that bill paid (all or part), and
// everything else is spending in its category. Each bank transaction is used once.

/** A checking or savings account's balance, sent with the feed (server/plaidBank.ts feedFor). */
export type BankCash = { id: string; name: string; mask: string; institution: string; amount: number };
/** What a checking or savings account has: the available balance (or the current one when the bank gives no
 *  available one). The Bank app's Accounts and Money in both use this, so they always show the same number. */
export const cashAmount = (a: { available: number | null; current: number | null }) => a.available ?? a.current;
/** Every checking and savings balance of the banks that are connected (not the ones waiting to be reconnected). */
export function cashBalances(items: { reconnect?: boolean; institution: string; accounts: { id: string; type: string; name: string; mask: string; available: number | null; current: number | null }[] }[]): BankCash[] {
  return items.filter((i) => !i.reconnect).flatMap((i) => i.accounts.filter((a) => a.type === "depository" && cashAmount(a) !== null)
    .map((a) => ({ id: a.id, name: a.name, mask: a.mask, institution: i.institution, amount: cashAmount(a) as number })));
}
/** "Chime account ••4304", not "Chime Chime account ••4304": the bank's name only when the account's name doesn't start with it. */
export const cashName = (a: BankCash) => {
  const inst = a.institution.trim(), name = a.name.trim();
  const lead = inst && !name.toLowerCase().startsWith(inst.toLowerCase()) ? `${inst} ` : "";
  return `${lead}${name}${a.mask ? ` ••${a.mask}` : ""}`.slice(0, 60);
};
/** Money in, from the bank: this month's (or the month it counts in) balance rows replaced with the bank's own (none left when no bank is connected). */
export function syncCash(f: Family, cash: BankCash[], today: string): Family {
  // "Count in January": while it's the month that was moved, the balance goes in the month it was moved to.
  const month = moneyInTarget(f.money, today.slice(0, 7));
  const rowsNow: OnHand[] = cash.map((a) => ({ id: cashId(a.id, month), name: cashName(a), amount: dollars(a.amount), month, bank: true as const }));
  const old = f.money.onHand;
  const same = rowsNow.length === old.filter((o) => o.bank && o.month === month).length && rowsNow.every((r) => old.some((o) => o.id === r.id && o.amount === r.amount && o.name === r.name));
  return same ? f : { ...f, money: { ...f.money, onHand: [...old.filter((o) => !(o.bank && o.month === month)), ...rowsNow].slice(-MONEY_LIMITS.onHand) } };
}
/** `pendingIds`: every charge the bank still has as pending (Dec 11, 2026). With it, a card purchase counts the
 *  moment it shows up, not 1 to 3 days later when it posts; it's taken back if it's cancelled, and swapped for the
 *  posted charge (with its final amount, a tip added say) when it posts. */
export type BankFeed = { tx: BankTx[]; cash?: BankCash[]; pendingIds?: string[] };

/** The id of what a pending charge put in Money (an expense, a bill payment or both): its own, so it can be taken back. */
export const pendingEntryId = (txId: string) => `bank-p-${txId}`.slice(0, 80);
const PENDING = "bank-p-";

// ─── Spending you've sorted yourself (Dec 11, 2026) ───────────────────────────
// A charge can go to a bill (it comes off what's left to pay) or a category, or be split across several ("$10 of
// this order was food, the rest essentials"). What you sort gets ids "<original>~<n>": the bank's syncing leaves
// them alone (never moved toward a bill, never put back), and the original charge counts as already in Money.
export type SpendLine = { to: string; amount: number };
/** Where a line goes: "bill:<id>" or a budget category's id ("" is Other). */
export const billTarget = (billId: string) => `bill:${billId}`;
export const baseId = (id: string) => id.split("~")[0];
export const isSorted = (id: string) => id.includes("~");

/** Money with this spending sent where the lines say. The lines' amounts are the spending's whole amount. */
export function splitSpending(f: Family, x: Expense, lines: SpendLine[]): Family {
  const good = lines.filter((l) => l.amount > 0.004).map((l) => ({ ...l, amount: dollars(l.amount) }));
  if (!good.length) return f;
  const base = baseId(x.id);
  const used = [...f.expenses.map((e) => e.id), ...f.money.payments.map((p) => p.id)].filter((id) => baseId(id) === base && isSorted(id)).map((id) => Number(id.split("~")[1]) || 0);
  let n = Math.max(0, ...used);
  // Only a bank charge needs the ~ ids; spending you typed in keeps its id for its first line.
  const bank = base.startsWith("bank-");
  const ids = good.map((_, i) => (!bank && i === 0 ? x.id : `${base}~${++n}`));
  const month = x.date.slice(0, 7);
  let next: Family = { ...f, expenses: f.expenses.filter((e) => e.id !== x.id) };
  const added: Expense[] = [];
  good.forEach((l, i) => {
    if (l.to.startsWith("bill:")) {
      next = { ...next, ...payBillInMonth({ money: next.money, bills: next.bills as PlanBill[], budget: next.budget }, month, l.to.slice(5), l.amount, x.date, ids[i]) };
    } else added.push({ ...x, id: ids[i], categoryId: l.to, amount: l.amount });
  });
  return added.length ? { ...next, expenses: [...next.expenses, ...added] } : next;
}

const words = (b: Pick<Bill, "name" | "category">) => `${b.name} ${b.category}`.toLowerCase();
/** What kind of bill a charge could pay, from Plaid's category, as words a bill's name or category would have. */
function billKind(t: BankTx): RegExp | null {
  const d = t.detailed, c = t.category;
  if (d === "RENT_AND_UTILITIES_RENT" || d === "LOAN_PAYMENTS_MORTGAGE_PAYMENT") return /\b(rent|housing|mortgage|apartment|lease|home)\b/;
  if (d === "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY") return /electric|power|energy|utilit|gas bill|\bgas\b/;
  if (d === "RENT_AND_UTILITIES_INTERNET_AND_CABLE") return /internet|wi-?fi|cable|broadband|\btv\b/;
  if (d === "RENT_AND_UTILITIES_TELEPHONE") return /phone|cell|mobile|wireless/;
  if (c === "RENT_AND_UTILITIES") return /water|sewer|trash|garbage|utilit/;
  if (d === "LOAN_PAYMENTS_CAR_PAYMENT") return /\b(car|auto|vehicle)\b/;
  if (d === "LOAN_PAYMENTS_STUDENT_LOAN_PAYMENT") return /student/;
  if (d === "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT") return /credit|card/;
  if (c === "LOAN_PAYMENTS") return /loan/;
  if (d === "MEDICAL_PRESCRIPTIONS" || c === "MEDICAL") return /insurance|health|medical|doctor/;
  if (c === "GENERAL_SERVICES" && /INSURANCE/.test(d)) return /insurance/;
  return null;
}
/** A bill that's really everyday spending (Food, Groceries, Gas): charges count toward it until it's covered. */
function spendingKind(t: BankTx): RegExp | null {
  if (t.category === "FOOD_AND_DRINK") return /food|grocer|dining|eat|restaurant|meal/;
  if (t.detailed === "TRANSPORTATION_GAS") return /fuel|\bgas\b/;
  return null;
}
const isSpendingBill = (b: Pick<Bill, "name" | "category">) => /food|grocer|dining|eat|restaurant|meal|fuel|\bgas\b/.test(words(b)) && !/electric|utilit|power/.test(words(b));
const FOODISH = /food|grocer|dining|eat|restaurant|meal|drink|coffee/i;
const GASSY = /fuel|\bgas\b/i;

/** Takes what these entries put in Money back out (expenses and bill payments), and un-marks a bill that's no
 *  longer paid off without them. */
function dropEntries(f: Family, ids: Set<string>): Family {
  if (!ids.size) return f;
  const gone = f.money.payments.filter((p) => ids.has(p.id));
  let next: Family = { ...f, expenses: f.expenses.filter((e) => !ids.has(e.id)), money: { ...f.money, payments: f.money.payments.filter((p) => !ids.has(p.id)) } };
  for (const p of gone) {
    // Un-marked first (a bill marked paid counts as paid), then marked again if what's left still covers it.
    const mark = (on: boolean) => <T extends { id: string; paid: string[] }>(x: T): T => (x.id !== p.billId ? x : { ...x, paid: on ? (x.paid.includes(p.month) ? x.paid : [...x.paid, p.month]) : x.paid.filter((m) => m !== p.month) });
    const set = (on: boolean) => {
      const layer = next.money.months?.[p.month];
      next = {
        ...next, bills: (next.bills as PlanBill[]).map(mark(on)) as Family["bills"],
        money: { ...next.money, ...(layer ? { months: { ...next.money.months, [p.month]: { ...layer, bills: layer.bills.map(mark(on)) } } } : {}) },
      };
    };
    const was = viewMonth(next.money, next.bills as PlanBill[], next.budget, p.month).bills.find((x) => x.id === p.billId);
    if (!was?.paid.includes(p.month)) continue;
    set(false);
    const v = viewMonth(next.money, next.bills as PlanBill[], next.budget, p.month);
    const b = v.bills.find((x) => x.id === p.billId);
    if (b && billStatus(v.plan, b, p.month, p.date).left <= 0) set(true);
  }
  return next;
}

/** A Food (or Gas) bill made after its charges came in still counts them (Dec 11, 2026): bank spending already in
 *  Money as everyday spending, in that bill's month and a matching category, goes toward the bill until it's covered
 *  (what's past it stays spending). Each charge once: one that's already gone toward a bill is left alone. */
function countTowardSpendingBills(f: Family): Family {
  const paidIds = new Set(f.money.payments.map((p) => p.id));
  const bankSpend = f.expenses.filter((e) => e.id.startsWith("bank-") && !e.id.startsWith("bank-cash-") && !paidIds.has(e.id) && !isSorted(e.id));
  const months = [...new Set(bankSpend.map((e) => e.date.slice(0, 7)))];
  let next = f;
  for (const m of months) {
    const v = viewMonth(next.money, next.bills as PlanBill[], next.budget, m);
    for (const b of v.bills.filter(isSpendingBill)) {
      const kind = GASSY.test(words(b)) && !FOODISH.test(words(b)) ? GASSY : FOODISH;
      const cats = new Set(next.budget.filter((c) => kind.test(c.name)).map((c) => c.id));
      const taken = new Set(next.money.payments.map((p) => p.id));
      const list = next.expenses.filter((e) => e.date.slice(0, 7) === m && cats.has(e.categoryId) && e.id.startsWith("bank-") && !e.id.startsWith("bank-cash-") && !taken.has(e.id) && !isSorted(e.id))
        .sort((a, z) => a.date.localeCompare(z.date));
      for (const e of list) {
        const view = viewMonth(next.money, next.bills as PlanBill[], next.budget, m);
        const bill = view.bills.find((x) => x.id === b.id);
        if (!bill) break;
        const left = billStatus(view.plan, bill, m, e.date).left;
        if (left <= 0.004) break;
        const toBill = dollars(Math.min(left, e.amount));
        next = { ...next, ...payBillInMonth({ money: next.money, bills: next.bills as PlanBill[], budget: next.budget }, m, b.id, toBill, e.date, e.id) };
        const rest = dollars(e.amount - toBill);
        next = { ...next, expenses: rest > 0.004 ? next.expenses.map((x) => (x.id === e.id ? { ...x, amount: rest } : x)) : next.expenses.filter((x) => x.id !== e.id) };
      }
    }
  }
  return next;
}

/** The bill a charge pays, if any: by name first (the bill is "Netflix", the charge is NETFLIX.COM), then by kind
 *  (rent, power, phone, a car payment), the closest amount first. `spending` says it's a Food or Gas bill. */
export function billForCharge(t: BankTx, bills: Pick<Bill, "id" | "name" | "category" | "amount">[]): { id: string; spending: boolean } | null {
  if (t.pending || !(t.amount > 0) || t.category === "TRANSFER_IN" || t.category === "TRANSFER_OUT" || t.category === "INCOME") return null;
  const key = merchantKey(t);
  if (key.length >= 3) {
    const named = bills.find((b) => { const k = merchantKey({ merchant: b.name, name: b.name }); return k.length >= 3 && (k === key || (k.length >= 4 && key.includes(k)) || (key.length >= 4 && k.includes(key))); });
    if (named) return { id: named.id, spending: isSpendingBill(named) };
  }
  const kind = billKind(t);
  if (kind) {
    const fits = bills.filter((b) => kind.test(words(b)) && !isSpendingBill(b));
    if (fits.length) return { id: fits.sort((a, z) => Math.abs(a.amount - t.amount) - Math.abs(z.amount - t.amount))[0].id, spending: false };
  }
  const spend = spendingKind(t);
  if (spend) {
    const fits = bills.filter((b) => spend.test(words(b)) && isSpendingBill(b));
    if (fits.length) return { id: fits[0].id, spending: true };
  }
  return null;
}

const dollars = (n: number) => Math.round(n * 100) / 100;
export const cashId = (accountId: string, month: string) => `bank-cash-${accountId}-${month}`.slice(0, 100);

/** Money, with these bank transactions and balances in it. Returns `used`: the transactions taken (each once). */
export function syncMoney(family: Family, feed: BankFeed, today: string): { family: Family; used: string[] } {
  let f = family;
  const used: string[] = [];
  // Pending charges that posted (their posted charge is here) or were cancelled (the bank no longer has them).
  if (Array.isArray(feed.pendingIds)) {
    const still = new Set(feed.pendingIds.map(pendingEntryId));
    const posted = new Set(feed.tx.filter((t) => !t.pending && t.pendingId).map((t) => pendingEntryId(t.pendingId!)));
    const stale = new Set([...f.expenses.map((e) => e.id), ...f.money.payments.map((p) => p.id)].filter((id) => id.startsWith(PENDING) && !isSorted(id) && (posted.has(id) || !still.has(id))));
    f = dropEntries(f, stale);
  }
  const month = today.slice(0, 7);
  const haveExp = new Set(f.expenses.flatMap((e) => [e.id, baseId(e.id)]));
  const havePay = new Set(f.money.payments.flatMap((p) => [p.id, baseId(p.id)]));
  const haveInc = new Set(f.money.incomeLog.map((e) => e.id));
  const budget = [...f.budget];
  const expenses: Expense[] = [];
  const income: IncomeEntry[] = [];
  const spend = (t: BankTx, amount: number, id: string) => {
    const c = t.category === "RENT_AND_UTILITIES" ? rentCategory(budget) : budgetCategoryFor(t, budget);
    if (c.add) budget.push(c.add);
    expenses.push({ id, categoryId: c.id, amount: dollars(amount), date: t.date, note: (t.merchant || t.name).slice(0, 120) });
  };
  for (const raw of [...feed.tx].sort((a, z) => a.date.localeCompare(z.date))) {
    // A pending charge counts now, under its own id; only charges (money out) are taken while pending.
    const id = raw.pending ? pendingEntryId(raw.id) : expenseId(raw);
    if (raw.pending && (!Array.isArray(feed.pendingIds) || raw.amount <= 0)) continue;
    const t: BankTx = raw.pending ? { ...raw, pending: false } : raw;
    if (haveExp.has(id) || havePay.has(id) || haveInc.has(id)) continue;
    // You sorted this charge yourself while it was pending: the posted one is that same purchase.
    if (t.pendingId && (haveExp.has(pendingEntryId(t.pendingId)) || havePay.has(pendingEntryId(t.pendingId)))) { used.push(t.id); continue; }
    // Pay coming in: logged as income, on the paycheck it's closest to.
    if (t.amount < 0) {
      if (t.category !== "INCOME") continue;
      const amount = dollars(-t.amount);
      const sources = viewMonth(f.money, f.bills as PlanBill[], f.budget, t.date.slice(0, 7)).plan.sources;
      const pay = sources.filter((s) => s.kind === "paycheck").sort((a, z) => Math.abs(a.amount - amount) - Math.abs(z.amount - amount))[0] ?? sources[0];
      income.push({ id, sourceId: pay?.id ?? "", date: t.date, amount, kind: /WAGES|SALARY|PAYROLL/.test(t.detailed) || /payroll|direct dep|salary/i.test(t.name) ? "pay" : "other", note: (t.merchant || t.name).slice(0, 120) });
      used.push(t.id); continue;
    }
    if (t.category === "TRANSFER_IN" || t.category === "TRANSFER_OUT") continue;
    // A charge that pays a bill: that bill, in the charge's month, is paid (all of it, or the part it covers).
    const m = t.date.slice(0, 7);
    const v = viewMonth(f.money, f.bills as PlanBill[], f.budget, m);
    const bill = billForCharge(t, v.bills);
    if (bill) {
      const b = v.bills.find((x) => x.id === bill.id)!;
      const left = billStatus(v.plan, b, m, t.date).left;
      const toBill = bill.spending ? Math.min(left, t.amount) : left > 0 ? t.amount : 0;
      if (toBill > 0) f = { ...f, ...payBillInMonth({ money: f.money, bills: f.bills as PlanBill[], budget: f.budget }, m, b.id, dollars(toBill), t.date, id) };
      // Food or gas past what the bill covers is spending in that category.
      if (bill.spending && t.amount - toBill > 0.004) spend(t, t.amount - toBill, id);
      used.push(t.id); continue;
    }
    if (isSpending(t) || t.category === "RENT_AND_UTILITIES") { spend(t, t.amount, id); used.push(t.id); }
  }
  if (expenses.length || budget.length !== f.budget.length) f = { ...f, budget, expenses: [...f.expenses, ...expenses] };
  f = countTowardSpendingBills(f);
  if (income.length) f = { ...f, money: { ...f.money, incomeLog: [...f.money.incomeLog, ...income].slice(-MONEY_LIMITS.incomeLog) } };
  // Money in: each checking and savings account's balance this month, kept up to date.
  if (Array.isArray(feed.cash)) f = syncCash(f, feed.cash, `${month}-01`);
  return { family: f, used };
}
function rentCategory(budget: BudgetCategory[]): { id: string; add?: BudgetCategory } {
  const have = budget.find((b) => /rent|utilit|housing/i.test(b.name));
  if (have) return { id: have.id };
  const id = "b-bank-rent-utilities";
  return budget.some((b) => b.id === id) ? { id } : { id, add: { id, name: "Rent & utilities", limit: 0 } };
}

// ─── New purchases to confirm or deny (Dec 11, 2026) ─────────────────────────
// Each new purchase sends an alert; the purchase is already counted in Money (so spending is never behind the bank),
// and the alert lets you confirm it in the right category (or a bill) or deny it, which takes it back out.

/** Every id a bank charge can have in Money: as a posted charge, and as the pending charge it started as. */
export const chargeIds = (t: Pick<BankTx, "id" | "pending" | "pendingId">): string[] =>
  [expenseId(t as BankTx), pendingEntryId(t.id), ...(t.pendingId ? [pendingEntryId(t.pendingId)] : [])];
const ofCharge = (t: Pick<BankTx, "id" | "pending" | "pendingId">) => { const ids = new Set(chargeIds(t)); return (id: string) => ids.has(baseId(id)); };

/** Where a charge is in Money now: the category it's spending in, or "bill:<id>" if it went to a bill; null if it isn't in yet. */
export function whereInMoney(f: Family, t: BankTx): string | null {
  const mine = ofCharge(t);
  const x = f.expenses.find((e) => mine(e.id));
  if (x) return x.categoryId;
  const p = f.money.payments.find((q) => mine(q.id));
  return p ? billTarget(p.billId) : null;
}

/** The category a charge would go in, with the new category to add if the budget doesn't have one like it yet. */
export const suggestedFor = (f: Family, t: BankTx) => whereInMoney(f, t) ?? budgetCategoryFor(t, f.budget).id;
export const newCategoryFor = (f: Family, t: BankTx): BudgetCategory | undefined => budgetCategoryFor(t, f.budget).add;

/** Confirmed in `to` (a budget category's id, or "bill:<id>"). Left as it is when it's already there; otherwise it's
 *  moved, as spending you sorted yourself, so the bank's syncing leaves it there (also when a pending charge posts). */
export function confirmCharge(f: Family, t: BankTx, to: string): Family {
  if (whereInMoney(f, t) === to) return f;
  const amount = dollars(t.amount);
  if (!(amount > 0)) return f;
  let next = f;
  // A new category the suggestion named ("Transport", say) is added to the budget.
  if (!to.startsWith("bill:") && to && !next.budget.some((b) => b.id === to)) {
    const add = newCategoryFor(next, t);
    if (add?.id === to) next = { ...next, budget: [...next.budget, add] };
  }
  const mine = ofCharge(t);
  next = dropEntries(next, new Set([...next.expenses.map((e) => e.id), ...next.money.payments.map((p) => p.id)].filter(mine)));
  const base = t.pending ? pendingEntryId(t.id) : expenseId(t);
  const x: Expense = { id: base, categoryId: to.startsWith("bill:") ? "" : to, amount, date: t.date, note: (t.merchant || t.name).slice(0, 120) };
  return splitSpending({ ...next, expenses: [...next.expenses, x] }, x, [{ to, amount }]);
}

/** Denied: taken out of Money (spending or the bill it paid), whatever you'd done with it. */
export function denyCharge(f: Family, t: BankTx): Family {
  const mine = ofCharge(t);
  return dropEntries(f, new Set([...f.expenses.map((e) => e.id), ...f.money.payments.map((p) => p.id)].filter(mine)));
}

// ─── Subscriptions ─────────────────────────────────────────────────────────

/** "NETFLIX.COM 866-579-7172 CA" and "Netflix" both → "netflix". */
export function merchantKey(t: Pick<BankTx, "merchant" | "name">): string {
  return (t.merchant || t.name).toLowerCase().replace(/\.(com|net|org|co)\b.*$/, "").replace(/[#*].*$/, "").replace(/\b\d[\d-]{3,}\b.*$/, "")
    .replace(/[^a-z& ]+/g, " ").replace(/\b(inc|llc|ltd|co|corp|payment|pmt|purchase|recurring|autopay|debit|card|pos)\b/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const addMonths = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); const day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(day, last)); return x.toISOString().slice(0, 10); };

/** Charges that repeat (about every week, month or year, for about the same amount): subscriptions and other bills. */
export function findSubscriptions(txs: BankTx[], today: string): BankSubscription[] {
  const groups = new Map<string, BankTx[]>();
  for (const t of txs) {
    if (t.pending || t.amount <= 0 || t.category === "TRANSFER_IN" || t.category === "TRANSFER_OUT" || t.category === "INCOME") continue;
    if (t.detailed === "FOOD_AND_DRINK_GROCERIES" || t.detailed === "TRANSPORTATION_GAS") continue; // regular shopping isn't a subscription
    if (days(t.date, today) > 400) continue;
    const key = merchantKey(t);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const out: BankSubscription[] = [];
  for (const [key, list] of groups) {
    const ts = [...list].sort((a, b) => a.date.localeCompare(b.date));
    // One charge per date (a split payment counts once).
    const byDate = ts.filter((t, i) => i === 0 || t.date !== ts[i - 1].date);
    if (byDate.length < 2) continue;
    const gaps = byDate.slice(1).map((t, i) => days(byDate[i].date, t.date));
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    const freq: BankFrequency | null = median >= 6 && median <= 8 ? "weekly" : median >= 26 && median <= 35 ? "monthly" : median >= 350 && median <= 380 ? "yearly" : null;
    if (!freq) continue;
    const band = freq === "weekly" ? [5, 9] : freq === "monthly" ? [25, 36] : [340, 390];
    const steady = gaps.filter((g) => g >= band[0] && g <= band[1]).length;
    if (freq !== "yearly" && (byDate.length < 3 || steady < Math.max(2, Math.ceil(gaps.length * 0.6)))) continue;
    const amounts = byDate.map((t) => t.amount);
    const lo = Math.min(...amounts), hi = Math.max(...amounts);
    if (hi - lo > Math.max(2, lo * 0.25)) continue;
    const last = byDate[byDate.length - 1];
    // Stopped: no charge for well over one period.
    if (days(last.date, today) > (freq === "weekly" ? 21 : freq === "monthly" ? 50 : 400)) continue;
    let next = freq === "weekly" ? addDays(last.date, 7) : freq === "monthly" ? addMonths(last.date, 1) : addMonths(last.date, 12);
    while (next < today) next = freq === "weekly" ? addDays(next, 7) : freq === "monthly" ? addMonths(next, 1) : addMonths(next, 12);
    out.push({ key, name: (last.merchant || last.name).slice(0, 80), amount: Math.round(last.amount * 100) / 100, frequency: freq, last: last.date, next, count: byDate.length,
      dueDay: Number(last.date.slice(8, 10)), category: last.category, ...(last.logo ? { logo: last.logo } : {}), accountId: last.accountId });
  }
  return out.sort((a, b) => monthly(b) - monthly(a));
}
/** What a subscription costs a month. */
export const monthly = (s: Pick<BankSubscription, "amount" | "frequency">) => (s.frequency === "weekly" ? (s.amount * 52) / 12 : s.frequency === "yearly" ? s.amount / 12 : s.amount);

/** Is a subscription already one of the hub's bills? */
export const isBill = (s: BankSubscription, bills: { name: string }[]) => bills.some((b) => merchantKey({ merchant: b.name, name: b.name }) === s.key || b.name.toLowerCase() === s.name.toLowerCase());

export function cleanTx(t: any): BankTx | null {
  if (!t || typeof t.transaction_id !== "string" || typeof t.amount !== "number" || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.date))) return null;
  return {
    id: t.transaction_id.slice(0, 80), accountId: String(t.account_id || "").slice(0, 80), amount: t.amount, date: t.date, name: String(t.name || "").slice(0, 160),
    merchant: String(t.merchant_name || "").slice(0, 120), category: String(t.personal_finance_category?.primary || "OTHER").slice(0, 60),
    detailed: String(t.personal_finance_category?.detailed || "").slice(0, 80), pending: !!t.pending, ...(typeof t.logo_url === "string" && /^https:\/\//.test(t.logo_url) ? { logo: t.logo_url } : {}),
    currency: String(t.iso_currency_code || "USD").slice(0, 3),
    ...(typeof t.pending_transaction_id === "string" && t.pending_transaction_id ? { pendingId: t.pending_transaction_id.slice(0, 80) } : {}),
  };
}

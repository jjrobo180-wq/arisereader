// Arise Bank (Plaid, Dec 5, 2026): connect bank and card accounts in every hub (#/pro?app=bank, server/plaidBank.ts).
// It shows each account's balance and its transactions, finds subscriptions (charges that repeat), and fills the
// hub's Budget & bills (shared/moneyPlan.ts) with real spending: each bank charge becomes one expense, once.
//
// This file is the logic both sides share: what counts as spending, which budget category it goes in, and how
// repeating charges are found.
import type { BudgetCategory, Expense, Family } from "./familyHub";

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
};
/** `pulling`: Plaid is still getting this bank's transactions (a new connection fills in over minutes to hours). */
export type BankItemView = { id: string; institution: string; accounts: BankAccount[]; added: string; lastSync?: string; error?: string; reconnect?: boolean; pulling?: boolean };
export type BankFrequency = "weekly" | "monthly" | "yearly";
export type BankSubscription = { key: string; name: string; amount: number; frequency: BankFrequency; last: string; next: string; count: number; dueDay: number; category: string; logo?: string; accountId: string };

export const BANK_LIMITS = { tx: 8000, items: 10, feedDays: 90, fed: 20000 };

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
  };
}

// The Budget app's plan (LifeHub → Budget & bills). Made for how people really get paid: a paycheck every week,
// every two weeks, on the 1st and 15th or once a month; servers and others who get tips; shifts and gigs that
// change; bonuses and commission. Bills can be split (half the rent on the 1st, half on the 15th) and paid a bit
// at a time, and what's still owed carries into the next month. A plan by paycheck shows what each check has to
// cover and what's safe to spend until the next one. Saved in family.money; bills, spending and categories stay
// in family.bills, family.expenses and family.budget (so the calendar, alerts and widgets keep working).
import { cleanDebts } from "./debtPlan";
import type { Bill, Expense, BudgetCategory } from "./familyHub";

/** Cleaned as you type: the start is trimmed but a space (or new line) just typed at the end stays, or the next word could never be typed. */
const typedEnd = (s: string) => s.replace(/^\s+/, "").replace(/ {2,}$/, "");

/** "once": one time only (a bonus, a single tip), on the day in `anchor` (Dec 12, 2026). */
export type PayFrequency = "weekly" | "biweekly" | "semimonthly" | "monthly" | "irregular" | "once";
export type IncomeKind = "paycheck" | "tips" | "gig" | "other";
export type IncomeSource = {
  id: string; name: string; kind: IncomeKind; frequency: PayFrequency;
  /** Take-home for one paycheck (paycheck), or a usual week of tips (tips), or a usual month (gig, other). */
  amount: number;
  /** Days of the month it pays: twice a month ([1, 15]) or once a month ([day]). */
  days: number[];
  /** A payday you know (weekly and every-two-weeks pay count from it), or the day one-time money comes ("once"). */
  anchor: string;
};
/** `month`: the month it counts in, when that isn't the month it came in ("Count it in January": pay that came early
 *  for a holiday is for the month it pays for; the owner, Dec 26, 2026). Its `date` stays the day it came. */
export type IncomeEntry = { id: string; sourceId: string; date: string; amount: number; kind: "pay" | "tips" | "bonus" | "other"; note: string; month?: string };
/** Money you already have on hand (cash, checking, a jar): counted in what's left to spend. */
export type OnHand = { id: string; name: string; amount: number;
  /** The month it's money in for ("2026-11"). Each month is its own: money in for one month never counts in
   *  another unless it's copied over (copyMonth). Older entries without one count in the current month only. */
  month?: string;
  /** A connected bank account's balance, kept up to date by Arise Bank (shared/bankFeed.ts syncMoney, Dec 8, 2026).
   *  It can be zero or below (an overdrawn account), and the month's math counts from it (monthPicture `live`). */
  bank?: true };
/** A payment that's made but hasn't left the account yet, and why (the owner, Dec 12, 2026: "pending, waiting for ACH draft"). */
export type PendingKind = "ach" | "check" | "scheduled" | "processing";
export const PENDING_KINDS: PendingKind[] = ["ach", "check", "scheduled", "processing"];
export const PENDING_LABEL: Record<PendingKind, string> = { ach: "Waiting for the ACH draft", check: "Check in the mail", scheduled: "Scheduled in my bank", processing: "Processing" };
export const PENDING_SHORT: Record<PendingKind, string> = { ach: "ACH draft", check: "Check in the mail", scheduled: "Scheduled", processing: "Processing" };
export type BillPayment = { id: string; billId: string; month: string; amount: number; date: string; pending?: PendingKind };
export type GoalKind = "save" | "debt";
export type Goal = { id: string; name: string; kind: GoalKind; target: number; start: number; due: string; monthly: number; color: string };
export type GoalMove = { id: string; goalId: string; amount: number; date: string };
export type PlanStyle = "paycheck" | "monthly";
export type MoneyPlan = {
  /** Debts and how to pay them off (shared/debtPlan.ts, Dec 31, 2026). */
  debts?: import("./debtPlan").Debt[]; debtMethod?: import("./debtPlan").DebtMethod; debtExtra?: number;
  setUp: boolean; who: "me" | "two" | "family"; style: PlanStyle;
  sources: IncomeSource[]; onHand: OnHand[]; incomeLog: IncomeEntry[]; payments: BillPayment[]; goals: Goal[]; goalMoves: GoalMove[];
  /** Kept aside each month before anything else, so a slow month doesn't break the plan. */
  cushion: number;
  /** Whether what's left unpaid on a bill is added to next month's. Off unless they turn it on: each month
   *  is its own month (Nov 15, 2026). */
  carryBills?: boolean;
  /** "Count only money on hand": pay that's expected but hasn't come is left out. What's left is the money on hand
   *  less the bills still to pay (Nov 16, 2026: expected pay made the month look far better than it was). */
  onHandOnly?: boolean;
  /** The months (YYYY-MM) where "Count expected pay" is turned off. Each month is its own: turning it off in one
   *  month never changes another (Nov 20, 2026). `onHandOnly` above is the old all-months switch, read as this month only. */
  onHandMonths?: string[];
  /** "Count in January" for Money in (the owner, Dec 27, 2026: pay came early for the holiday, so the money in the
   *  bank in December is January's). While it's `from`, the bank's balance is written into `to`. */
  moneyInMonth?: { from: string; to: string };
  /** A month that has been changed has its own copy of the bills, income and spending limits, so editing one month
   *  never touches another. A month with no copy shows the plan as it was set up. See viewMonth / editMonth. */
  months?: Record<string, MonthLayer>;
};
/** One month's own bills (their `paid` lists stay with the plan's bills), income sources and spending limits. */
export type MonthLayer = { bills: PlanBill[]; sources: IncomeSource[]; budget: BudgetCategory[] };
/** A bill can be paid in parts: each part a day of the month and an amount (they add up to the bill). */
export type BillPart = { day: number; amount: number };
export type PlanBill = Bill & { parts?: BillPart[] };

export const MONTH_LAYERS_KEPT = 36;
export const MONEY_LIMITS = { sources: 12, onHand: 400, incomeLog: 4000, payments: 6000, goals: 30, goalMoves: 4000 };
export const emptyMoney = (): MoneyPlan => ({ setUp: false, who: "me", style: "monthly", sources: [], onHand: [], incomeLog: [], payments: [], goals: [], goalMoves: [], cushion: 0 });

// ─── small helpers (own copies, so familyHub.ts can import this file) ───
const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromDay = (s: string) => new Date(`${s}T12:00:00`);
export const addDaysTo = (s: string, n: number) => { const d = fromDay(s); d.setDate(d.getDate() + n); return toDay(d); };
const daysApart = (a: string, b: string) => Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000);
export const lastDayOf = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(y, m, 0).getDate(); };
export const shiftMonth = (month: string, n: number) => { const [y, m] = month.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const onDay = (month: string, day: number) => `${month}-${pad(Math.min(Math.max(1, day), lastDayOf(month)))}`;
export const cents = (n: number) => Math.round(n * 100) / 100;
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const obj = (v: unknown): Record<string, any> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : null);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown, min: number, max: number, fallback = 0) => { const n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
function rows<T>(v: unknown, max: number, clean: (r: Record<string, any>) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const raw of v.slice(-max)) { const r = obj(raw); const row = r && clean(r); if (row) out.push(row); }
  return out;
}

const FREQ = ["weekly", "biweekly", "semimonthly", "monthly", "irregular", "once"] as const;
function cleanSource(s: Record<string, any>): IncomeSource | null {
      const name = typedEnd(str(s.name, 60));
      if (!name) return null;
      const frequency = oneOf(s.frequency, FREQ, "monthly");
      const days = Array.isArray(s.days) ? [...new Set(s.days.map((d: unknown) => Math.round(num(d, 1, 31, 0))).filter((d: number) => d >= 1))].sort((a, b) => a - b).slice(0, 2) as number[] : [];
      return { id: str(s.id, 100), name, kind: oneOf(s.kind, ["paycheck", "tips", "gig", "other"] as const, "paycheck"), frequency, amount: num(s.amount, 0, 10_000_000), days, anchor: isDay(s.anchor) ? s.anchor : "" };
    }
function cleanLayerBill(b: Record<string, any>): PlanBill | null {
  const name = typedEnd(str(b.name, 80));
  const parts = cleanParts(b.parts);
  return name ? { id: str(b.id, 100), name, amount: num(b.amount, 0, 10_000_000), dueDay: Math.round(num(b.dueDay, 1, 31, 1)), category: str(b.category, 40), autopay: b.autopay === true, paid: Array.isArray(b.paid) ? ([...new Set(b.paid.filter(isMonth))].slice(-120) as string[]) : [], ...(parts ? { parts } : {}), ...(PENDING_KINDS.includes(b.pendsAs) ? { pendsAs: b.pendsAs } : {}) } : null;
}
function cleanMonths(v: unknown): Record<string, MonthLayer> | undefined {
  const m = obj(v);
  if (!m) return undefined;
  const out: Record<string, MonthLayer> = {};
  for (const key of Object.keys(m).filter(isMonth).sort().slice(-MONTH_LAYERS_KEPT)) {
    const l = obj(m[key]);
    if (!l) continue;
    out[key] = {
      bills: rows(l.bills, 200, cleanLayerBill),
      sources: rows(l.sources, MONEY_LIMITS.sources, cleanSource),
      budget: rows(l.budget, 60, (c) => { const name = typedEnd(str(c.name, 40)); return name ? { id: str(c.id, 100), name, limit: num(c.limit, 0, 10_000_000) } : null; }),
    };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Cleans a saved plan (anything missing or wrong is filled in or dropped). */
export function cleanMoney(raw: unknown): MoneyPlan {
  const r = obj(raw);
  if (!r) return emptyMoney();
  return {
    setUp: r.setUp === true,
    who: oneOf(r.who, ["me", "two", "family"] as const, "me"),
    style: oneOf(r.style, ["paycheck", "monthly"] as const, "monthly"),
    cushion: num(r.cushion, 0, 10_000_000),
    ...(r.carryBills === true ? { carryBills: true } : {}),
    ...(r.onHandOnly === true ? { onHandOnly: true } : {}),
    ...(Array.isArray(r.onHandMonths) && r.onHandMonths.some((m: unknown) => typeof m === "string" && /^\d{4}-\d{2}$/.test(m))
      ? { onHandMonths: [...new Set((r.onHandMonths as unknown[]).filter((m): m is string => typeof m === "string" && /^\d{4}-\d{2}$/.test(m)))].slice(-120) } : {}),
    ...(cleanMonths(r.months) ? { months: cleanMonths(r.months) } : {}),
    ...(r.moneyInMonth && isMonth(r.moneyInMonth.from) && isMonth(r.moneyInMonth.to) && r.moneyInMonth.from !== r.moneyInMonth.to ? { moneyInMonth: { from: r.moneyInMonth.from, to: r.moneyInMonth.to } } : {}),
    sources: rows(r.sources, MONEY_LIMITS.sources, cleanSource),
    onHand: rows(r.onHand, MONEY_LIMITS.onHand, (o) => {
      const name = typedEnd(str(o.name, 60));
      if (o.bank === true) return name && Number.isFinite(Number(o.amount)) ? { id: str(o.id, 100), name, amount: cents(num(o.amount, -100_000_000, 100_000_000)), ...(isMonth(o.month) ? { month: o.month } : {}), bank: true as const } : null;
      return name && num(o.amount, 0, 100_000_000) > 0 ? { id: str(o.id, 100), name, amount: cents(num(o.amount, 0, 100_000_000)), ...(isMonth(o.month) ? { month: o.month } : {}) } : null;
    }),
    incomeLog: rows(r.incomeLog, MONEY_LIMITS.incomeLog, (e) => isDay(e.date) && num(e.amount, 0, 10_000_000) > 0
      ? { id: str(e.id, 100), sourceId: str(e.sourceId, 100), date: e.date, amount: cents(num(e.amount, 0, 10_000_000)), kind: oneOf(e.kind, ["pay", "tips", "bonus", "other"] as const, "pay"), note: str(e.note, 120), ...(isMonth(e.month) && e.month !== e.date.slice(0, 7) ? { month: e.month } : {}) } : null),
    payments: rows(r.payments, MONEY_LIMITS.payments, (p) => isMonth(p.month) && isDay(p.date) && num(p.amount, 0, 10_000_000) > 0
      ? { id: str(p.id, 100), billId: str(p.billId, 100), month: p.month, amount: cents(num(p.amount, 0, 10_000_000)), date: p.date, ...(PENDING_KINDS.includes(p.pending) ? { pending: p.pending } : {}) } : null),
    goals: rows(r.goals, MONEY_LIMITS.goals, (g) => {
      const name = typedEnd(str(g.name, 60));
      return name ? { id: str(g.id, 100), name, kind: oneOf(g.kind, ["save", "debt"] as const, "save"), target: num(g.target, 0, 100_000_000), start: num(g.start, 0, 100_000_000), due: isDay(g.due) ? g.due : "", monthly: num(g.monthly, 0, 10_000_000), color: /^#[0-9a-f]{6}$/i.test(String(g.color)) ? String(g.color) : "#6e5ae0" } : null;
    }),
    goalMoves: rows(r.goalMoves, MONEY_LIMITS.goalMoves, (m) => isDay(m.date) && Number.isFinite(Number(m.amount)) && Number(m.amount) !== 0
      ? { id: str(m.id, 100), goalId: str(m.goalId, 100), amount: cents(num(m.amount, -100_000_000, 100_000_000)), date: m.date } : null),
    ...(() => { const debts = cleanDebts(r.debts); return debts.length ? { debts, debtMethod: r.debtMethod === "snowball" ? "snowball" as const : "avalanche" as const, debtExtra: cents(num(r.debtExtra, 0, 10_000_000)) } : {}; })(),
  };
}
/** Cleans a bill's parts: 1 to 4 parts, each on a day with an amount above zero. */
export function cleanParts(v: unknown): BillPart[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const parts = v.map(obj).filter(Boolean).map((p) => ({ day: Math.round(num(p!.day, 1, 31, 1)), amount: cents(num(p!.amount, 0, 10_000_000)) })).filter((p) => p.amount > 0).slice(0, 4);
  return parts.length > 1 ? parts.sort((a, b) => a.day - b.day) : undefined;
}

// ─── One month at a time ───
type Editable = { sources: IncomeSource[]; bills: PlanBill[]; budget: BudgetCategory[] };

/** A bill that repeats every month: in the plan, and in each month that has its own copy of the bills (shared/moneyPlan.ts viewMonth). */
export function billEveryMonth(f: { money: MoneyPlan; bills: PlanBill[] }, b: PlanBill): { money: MoneyPlan; bills: PlanBill[] } {
  const put = (list: PlanBill[]) => (list.some((x) => x.id === b.id) ? list.map((x) => (x.id === b.id ? b : x)) : [...list, b]);
  const months = Object.fromEntries(Object.entries(f.money.months ?? {}).map(([m, layer]) => [m, { ...layer, bills: put(layer.bills) }]));
  return { money: { ...f.money, months }, bills: put(f.bills) };
}

/** What a month shows: its own bills, income and spending limits if it has been changed, otherwise the plan as set up.
 *  The `paid` lists always come from the plan's bills (the calendar, alerts and widgets read them there). */
export function viewMonth(plan: MoneyPlan, bills: PlanBill[], budget: BudgetCategory[], month: string): { plan: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] } {
  const layer = plan.months?.[month];
  if (!layer) return { plan, bills, budget };
  const paidOf = new Map(bills.map((b) => [b.id, b.paid]));
  return {
    plan: { ...plan, sources: layer.sources },
    bills: layer.bills.map((b) => (paidOf.has(b.id) ? { ...b, paid: paidOf.get(b.id)! } : b)),
    budget: layer.budget,
  };
}

/** Changes one month only. The first change in a month gives it its own copy of the bills, income and limits;
 *  every other month stays exactly as it was. */
export function editMonth(f: { money: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] }, month: string, edit: (v: Editable) => Editable, setUp = f.money.setUp): { money: MoneyPlan } {
  const v = viewMonth(f.money, f.bills, f.budget, month);
  const next = edit({ sources: v.plan.sources, bills: v.bills, budget: v.budget });
  const months = { ...(f.money.months ?? {}), [month]: { bills: next.bills, sources: next.sources, budget: next.budget } };
  const keep = Object.keys(months).sort().slice(-MONTH_LAYERS_KEPT);
  return { money: { ...f.money, setUp, months: Object.fromEntries(keep.map((k) => [k, months[k]])) } };
}

/** Edits the recurring bills (the ones the setup made) without redoing the setup (the owner, Dec 27, 2026: "allow
 *  me to edit the recurring bills set up without resetting the whole thing"). Income, spending, goals and every past
 *  month stay as they are. A month from `fromMonth` on that has its own copy gets each change too, unless it had
 *  already changed that bill for itself: a bill edited in the list is changed, a new one added, one taken out removed. */
export function editRecurringBills(f: { money: MoneyPlan; bills: PlanBill[] }, next: PlanBill[], fromMonth: string): { money: MoneyPlan; bills: PlanBill[] } {
  const old = new Map(f.bills.map((b) => [b.id, b]));
  const now = new Map(next.map((b) => [b.id, b]));
  const same = (a: PlanBill, b: PlanBill) => JSON.stringify({ ...a, paid: [] }) === JSON.stringify({ ...b, paid: [] });
  // A bill keeps what the Bills screen doesn't show (its link, notes and so on); a bill no longer split loses its parts.
  const bills = next.map((b) => { const was = old.get(b.id); const m: PlanBill = { ...(was ?? {}), ...b, paid: was?.paid ?? b.paid ?? [] }; if (!b.parts) delete m.parts; return m; });
  const months = f.money.months && Object.fromEntries(Object.entries(f.money.months).map(([m, layer]) => {
    if (m < fromMonth) return [m, layer];
    const had = new Set(layer.bills.map((b) => b.id));
    const kept = layer.bills.flatMap((b) => {
      const was = old.get(b.id);
      if (!was || !same(b, was)) return [b]; // this month's own bill, or one it changed for itself
      const to = now.get(b.id);
      const full = to && bills.find((x) => x.id === to.id);
      return full ? [{ ...full, paid: b.paid }] : [];
    });
    const added = bills.filter((b) => !old.has(b.id) && !had.has(b.id));
    return [m, { ...layer, bills: [...kept, ...added] }];
  }));
  return { money: { ...f.money, ...(months ? { months } : {}) }, bills };
}

/** What can be copied from one month to another (the Money app's Copy months): bills, income sources, money
 *  logged as received (a bonus, tips), and spending limits. */
export type MonthCopyPick = { bills: string[]; sources: string[]; logged: string[]; limits: boolean; held?: string[] };
export type MonthCopyItem = { kind: "bill" | "source" | "logged" | "held"; id: string; name: string; amount: number; detail: string; there: "new" | "same" | "changes" };

/** The same day in another month ("2026-03-31" into April → "2026-04-30"). */
export const sameDayIn = (date: string, month: string) => onDay(month, Number(date.slice(8, 10)));

/** What's in `from` that could be copied into `to`, and whether `to` already has it (the same, or different). */
export function monthCopyItems(f: { money: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] }, from: string, to: string, now = from): { items: MonthCopyItem[]; limitsDiffer: boolean } {
  const a = viewMonth(f.money, f.bills, f.budget, from), b = viewMonth(f.money, f.bills, f.budget, to);
  const items: MonthCopyItem[] = [];
  const billKey = (x: PlanBill) => JSON.stringify([x.name, x.amount, x.dueDay, x.category, x.autopay, x.parts ?? []]);
  for (const bill of a.bills) {
    const t = b.bills.find((x) => x.id === bill.id);
    items.push({ kind: "bill", id: bill.id, name: bill.name, amount: bill.amount, detail: `Due the ${ordinal(bill.dueDay)}${bill.autopay ? " · autopay" : ""}`, there: !t ? "new" : billKey(t) === billKey(bill) ? "same" : "changes" });
  }
  const srcKey = (x: IncomeSource) => JSON.stringify([x.name, x.kind, x.frequency, x.amount, x.days, x.anchor]);
  for (const src of a.plan.sources) {
    const t = b.plan.sources.find((x) => x.id === src.id);
    items.push({ kind: "source", id: src.id, name: src.name, amount: src.amount, detail: FREQ_LABEL[src.frequency], there: !t ? "new" : srcKey(t) === srcKey(src) ? "same" : "changes" });
  }
  for (const e of f.money.incomeLog.filter((x) => x.date.startsWith(from))) {
    const day = sameDayIn(e.date, to);
    const dup = f.money.incomeLog.some((x) => x.date === day && x.amount === e.amount && x.kind === e.kind && x.sourceId === e.sourceId);
    items.push({ kind: "logged", id: e.id, name: e.note || ({ pay: "Paycheck", tips: "Tips", bonus: "Bonus", other: "Other income" } as const)[e.kind], amount: e.amount, detail: `Received ${e.date.slice(5).replace("-", "/")} → ${day.slice(5).replace("-", "/")}`, there: dup ? "same" : "new" });
  }
  for (const o of onHandIn(f.money, from, now).filter((x) => !x.bank)) { // a bank balance comes from the bank, never copied
    const t = onHandIn(f.money, to, now).find((x) => x.name === o.name);
    items.push({ kind: "held", id: o.id, name: o.name, amount: o.amount, detail: "Money in", there: !t ? "new" : t.amount === o.amount ? "same" : "changes" });
  }
  const lim = (l: BudgetCategory[]) => JSON.stringify(l.map((c) => [c.id, c.name, c.limit]));
  return { items, limitsDiffer: lim(a.budget) !== lim(b.budget) };
}

/** Copies what was picked from one month into another. Bills and income sources already in the other month
 *  are updated to match (what was paid there stays as it is); new ones are added. Money logged as received
 *  is logged again on the same day of the other month. Only the other month changes. */
export function copyMonth(f: { money: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] }, from: string, to: string, pick: MonthCopyPick, makeId: () => string, now = from): { money: MoneyPlan } {
  if (from === to) return { money: f.money };
  const a = viewMonth(f.money, f.bills, f.budget, from);
  const bills = a.bills.filter((b) => pick.bills.includes(b.id));
  const sources = a.plan.sources.filter((s) => pick.sources.includes(s.id));
  const merge = <T extends { id: string }>(list: T[], add: T[], keep?: (old: T, nu: T) => T) => {
    const out = list.map((x) => { const n = add.find((y) => y.id === x.id); return n ? (keep ? keep(x, n) : n) : x; });
    return [...out, ...add.filter((y) => !list.some((x) => x.id === y.id))];
  };
  const r = editMonth(f, to, (v) => ({
    bills: merge(v.bills, bills.map((b) => ({ ...b, paid: [] })), (old, nu) => ({ ...nu, paid: old.paid })).slice(0, 200),
    sources: merge(v.sources, sources).slice(0, MONEY_LIMITS.sources),
    budget: pick.limits ? merge(v.budget, a.budget) : v.budget,
  }));
  const logged = f.money.incomeLog.filter((e) => e.date.startsWith(from) && pick.logged.includes(e.id))
    .map((e) => ({ ...e, id: makeId(), date: sameDayIn(e.date, to) }))
    .filter((e) => !f.money.incomeLog.some((x) => x.date === e.date && x.amount === e.amount && x.kind === e.kind && x.sourceId === e.sourceId));
  let money = logged.length ? { ...r.money, incomeLog: [...r.money.incomeLog, ...logged].slice(-MONEY_LIMITS.incomeLog) } : r.money;
  const held = onHandIn(f.money, from, now).filter((o) => !o.bank && pick.held?.includes(o.id));
  if (held.length) {
    // Same name in the other month: its amount is updated; otherwise it's added for that month.
    const there = onHandIn(money, to, now);
    const onHand = money.onHand.map((o) => { const n = (o.month ?? now) === to && held.find((h) => h.name === o.name); return n ? { ...o, amount: n.amount } : o; });
    for (const h of held) if (!there.some((o) => o.name === h.name)) onHand.push({ id: makeId(), name: h.name, amount: h.amount, month: to });
    money = { ...money, onHand: onHand.slice(-MONEY_LIMITS.onHand) };
  }
  return { money };
}
/** The month the bank's balance goes in today: this month, or the one it was moved to ("Count in January"). */
export const moneyInTarget = (plan: Pick<MoneyPlan, "moneyInMonth">, month: string) => (plan.moneyInMonth?.from === month ? plan.moneyInMonth.to : month);
/** Counts a month's Money in (the bank's balance and money typed in) in another month, and keeps counting the bank's
 *  balance there while `from` is this month. Pay that came in `from`'s last week is in that balance, so it counts in
 *  `to` too (otherwise `to` would count that paycheck twice: in the balance and as pay still coming). Moving back
 *  undoes both. */
export function moveMoneyIn<T extends MoneyPlan>(plan: T, from: string, to: string, nowMonth: string): { plan: T; pay: number } {
  const back = plan.moneyInMonth?.from === to && plan.moneyInMonth.to === from;
  const moving = plan.onHand.filter((o) => (o.month ?? nowMonth) === from);
  const banks = new Set(moving.filter((o) => o.bank).map((o) => o.name));
  const onHand = [
    ...plan.onHand.filter((o) => (o.month ?? nowMonth) !== from && !(o.bank && o.month === to && banks.has(o.name))),
    ...moving.map((o) => ({ ...o, month: to, ...(o.bank ? { id: o.id.endsWith(`-${from}`) ? `${o.id.slice(0, -from.length)}${to}`.slice(0, 100) : o.id } : {}) })),
  ].slice(-MONEY_LIMITS.onHand);
  const last = lastDayOf(from) - 10; // pay in the last ten days: Christmas Eve pay is the reason this exists
  let pay = 0;
  const incomeLog = plan.incomeLog.map((e) => {
    if (to > from && e.kind === "pay" && e.date.startsWith(from) && !e.month && Number(e.date.slice(8, 10)) > last) { pay++; return { ...e, month: to }; }
    if (back && e.date.startsWith(to) && e.month === from) { pay++; const { month: _m, ...rest } = e; return rest; }
    return e;
  });
  const { moneyInMonth: _old, ...rest } = plan;
  const keep = back ? {} : from >= nowMonth ? { moneyInMonth: { from, to } } : plan.moneyInMonth ? { moneyInMonth: plan.moneyInMonth } : {};
  return { plan: { ...rest, ...keep, onHand, incomeLog } as T, pay };
}
/** The money in for a month. Older entries without a month count in `current` (this month) only. */
export const onHandIn = (plan: MoneyPlan, month: string, current: string) => plan.onHand.filter((o) => (o.month ?? current) === month);
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** Writes a result computed on a month's view (payBill / unpayBill) back: `paid` goes to the plan's bills, and to the
 *  month's copy for a bill that only exists there. */
function applyPaid(f: { money: MoneyPlan; bills: PlanBill[] }, month: string, plan: MoneyPlan, viewBills: PlanBill[]): { money: MoneyPlan; bills: PlanBill[] } {
  const inPlan = new Set(f.bills.map((b) => b.id));
  const bills = f.bills.map((b) => { const v = viewBills.find((x) => x.id === b.id); return v ? { ...b, paid: v.paid } : b; });
  const layer = f.money.months?.[month];
  const months = layer ? { ...f.money.months, [month]: { ...layer, bills: layer.bills.map((b) => (inPlan.has(b.id) ? b : viewBills.find((x) => x.id === b.id) ?? b)) } } : f.money.months;
  return { money: { ...plan, sources: f.money.sources, ...(months ? { months } : {}) }, bills };
}
export function payBillInMonth(f: { money: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] }, month: string, billId: string, amount: number, date: string, id: string, pending?: PendingKind) {
  const v = viewMonth(f.money, f.bills, f.budget, month);
  const r = payBill(v.plan, v.bills, billId, month, amount, date, id, pending);
  return applyPaid(f, month, r.plan, r.bills);
}
export function clearBillInMonth(f: { money: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] }, month: string, billId: string) {
  const v = viewMonth(f.money, f.bills, f.budget, month);
  return applyPaid(f, month, clearPending(v.plan, billId, month), v.bills);
}
export function unpayBillInMonth(f: { money: MoneyPlan; bills: PlanBill[]; budget: BudgetCategory[] }, month: string, billId: string) {
  const v = viewMonth(f.money, f.bills, f.budget, month);
  const r = unpayBill(v.plan, v.bills, billId, month);
  return applyPaid(f, month, r.plan, r.bills);
}

// ─── Income ───
export const FREQ_LABEL: Record<PayFrequency, string> = { weekly: "Every week", biweekly: "Every 2 weeks", semimonthly: "Twice a month", monthly: "Once a month", irregular: "It changes", once: "One time" };
/** The days a source pays in a month (none for income that comes whenever: tips, gigs). */
export function paydays(s: IncomeSource, month: string): string[] {
  const first = `${month}-01`, last = onDay(month, 31);
  if (s.frequency === "once") return s.anchor && s.anchor.startsWith(month) ? [s.anchor] : [];
  if (s.kind === "tips" || s.frequency === "irregular") return [];
  if (s.frequency === "semimonthly") return (s.days.length ? s.days : [1, 15]).map((d) => onDay(month, d));
  if (s.frequency === "monthly") return [onDay(month, s.days[0] ?? 1)];
  const step = s.frequency === "weekly" ? 7 : 14;
  if (!s.anchor) return [];
  // Walk from the known payday to the first payday in the month, then step through it.
  let d = s.anchor;
  const gap = daysApart(d, first);
  d = addDaysTo(d, Math.ceil(gap / step) * step);
  const out: string[] = [];
  while (d <= last) { if (d >= first) out.push(d); d = addDaysTo(d, step); }
  return out;
}
/** What a source usually brings in a month (tips: a usual week, times 52 weeks over 12 months). */
export function expectedFrom(s: IncomeSource, month: string): number {
  // One-time money (a bonus, a single tip) counts in its own month only.
  if (s.frequency === "once") return s.anchor && s.anchor.startsWith(month) ? cents(s.amount) : 0;
  if (s.kind === "tips") return cents((s.amount * 52) / 12);
  if (s.frequency === "irregular") return s.amount;
  return cents(paydays(s, month).length * s.amount);
}
export const expectedIncome = (plan: MoneyPlan, month: string) => cents(plan.sources.reduce((t, s) => t + expectedFrom(s, month), 0));
export const onHandTotal = (plan: MoneyPlan) => cents(plan.onHand.reduce((t, o) => t + o.amount, 0));
/** The month money counts in: its own `month` if it was moved ("Count it in January"), otherwise the month it came. */
export const incomeMonth = (e: Pick<IncomeEntry, "date" | "month">) => e.month ?? e.date.slice(0, 7);
/** Money that came in another month but counts in this one, or came in this one and counts in another. */
export const isMoved = (e: Pick<IncomeEntry, "date" | "month">) => !!e.month && e.month !== e.date.slice(0, 7);
export const incomeIn = (plan: MoneyPlan, month: string) => plan.incomeLog.filter((e) => incomeMonth(e) === month);
export const receivedIn = (plan: MoneyPlan, month: string) => cents(incomeIn(plan, month).reduce((t, e) => t + e.amount, 0));
/** Money that came in this month but counts in a later one: it's in the bank now, but it's for next month. */
export const heldForLater = (plan: MoneyPlan, month: string) => cents(plan.incomeLog.filter((e) => e.date.startsWith(month) && incomeMonth(e) > month).reduce((t, e) => t + e.amount, 0));
/** Counts a logged entry in another month (or back in the month it came, with that month). */
export function countIncomeIn<T extends Pick<MoneyPlan, "incomeLog">>(plan: T, id: string, month: string): T {
  return { ...plan, incomeLog: plan.incomeLog.map((e) => {
    if (e.id !== id) return e;
    const { month: _old, ...rest } = e;
    return month === e.date.slice(0, 7) ? rest : { ...rest, month };
  }) };
}
/** A source's paycheck on a day, if it was logged (so it shows as received). A paycheck that came early and was
 *  moved into this month ("Count it in January") stands for the month's first payday from the same source. */
export const loggedPay = (plan: MoneyPlan, sourceId: string, date: string) => plan.incomeLog.find((e) => e.sourceId === sourceId && e.date === date && e.kind === "pay")
  ?? plan.incomeLog.find((e) => e.sourceId === sourceId && e.kind === "pay" && isMoved(e) && e.month === date.slice(0, 7) && (() => {
    const src = plan.sources.find((x) => x.id === sourceId);
    return !!src && paydays(src, date.slice(0, 7))[0] === date;
  })());
/** Tips by week for the last few weeks, and the average (so a server sees what a normal week brings). */
export function tipWeeks(plan: MoneyPlan, today: string, weeks = 8) {
  const out: { start: string; total: number }[] = [];
  const dow = fromDay(today).getDay();
  let start = addDaysTo(today, -((dow + 6) % 7)); // Monday
  for (let i = 0; i < weeks; i++) {
    const end = addDaysTo(start, 6);
    out.unshift({ start, total: cents(plan.incomeLog.filter((e) => e.kind === "tips" && e.date >= start && e.date <= end).reduce((t, e) => t + e.amount, 0)) });
    start = addDaysTo(start, -7);
  }
  const done = out.slice(0, -1).filter((w) => w.total > 0);
  return { weeks: out, average: done.length ? cents(done.reduce((t, w) => t + w.total, 0) / done.length) : 0 };
}

// ─── Bills ───
/** A bill's parts in a month: its own parts if split, otherwise the whole bill on its due day. */
export const partsOf = (b: PlanBill): BillPart[] => (b.parts && b.parts.length > 1 ? b.parts : [{ day: b.dueDay, amount: b.amount }]);
export const paidToward = (plan: MoneyPlan, billId: string, month: string) => cents(plan.payments.filter((p) => p.billId === billId && p.month === month).reduce((t, p) => t + p.amount, 0));
/** Still owed from last month: only when some of it was paid then (a bill never touched isn't counted as debt). */
export function carriedIn(plan: MoneyPlan, b: PlanBill, month: string): number {
  if (!plan.carryBills) return 0;
  const prev = shiftMonth(month, -1);
  if (b.paid.includes(prev)) return 0;
  const paid = paidToward(plan, b.id, prev);
  return paid > 0 && paid < b.amount ? cents(b.amount - paid) : 0;
}
/** `pending`: how much of what's paid hasn't cleared yet, and why (`pendingKind`). A bill paid in full stays "paid"
 *  while it's pending (so alerts, widgets and the watch agree); the Budget shows "Pending" on it until it clears. */
export type BillStatus = { owed: number; paid: number; left: number; carried: number; state: "paid" | "partial" | "late" | "soon" | "later"; nextDue: string; nextAmount: number; pending: number; pendingKind?: PendingKind };
/** Where a bill stands in a month: what's owed (with anything carried in), paid, left, and the next part due. */
export function billStatus(plan: MoneyPlan, b: PlanBill, month: string, today: string): BillStatus {
  const carried = carriedIn(plan, b, month);
  const owed = cents(b.amount + carried);
  const paid = b.paid.includes(month) ? owed : Math.min(owed, paidToward(plan, b.id, month));
  const left = cents(Math.max(0, owed - paid));
  // The part that's due next: walk the parts in order, and the first one not covered by what's paid.
  // Anything carried in from last month is due with the first part.
  let pool = paid, nextDue = "", nextAmount = 0;
  for (const [i, part] of partsOf(b).entries()) {
    const need = part.amount + (i === 0 ? carried : 0);
    if (pool >= need - 0.005) { pool -= need; continue; }
    nextDue = onDay(month, part.day); nextAmount = cents(need - Math.max(0, pool)); break;
  }
  if (!nextDue && left > 0) { nextDue = onDay(month, partsOf(b)[0].day); nextAmount = left; }
  const state = left <= 0 ? "paid" : nextDue && nextDue < today ? "late" : paid > 0 ? "partial" : nextDue && daysApart(today, nextDue) <= 7 ? "soon" : "later";
  const waiting = plan.payments.filter((p) => p.billId === b.id && p.month === month && p.pending);
  const pending = cents(waiting.reduce((t, p) => t + p.amount, 0));
  return { owed, paid: cents(paid), left, carried, state, nextDue, nextAmount, pending, ...(waiting.length ? { pendingKind: waiting[waiting.length - 1].pending } : {}) };
}
/** Records a payment toward a bill; once it's all paid the month is marked paid (so alerts and widgets agree). */
export function payBill(plan: MoneyPlan, bills: PlanBill[], billId: string, month: string, amount: number, date: string, id: string, pending?: PendingKind): { plan: MoneyPlan; bills: PlanBill[] } {
  const b = bills.find((x) => x.id === billId);
  if (!b || !(amount > 0)) return { plan, bills };
  const next: MoneyPlan = { ...plan, payments: [...plan.payments, { id, billId, month, amount: cents(amount), date, ...(pending ? { pending } : {}) }].slice(-MONEY_LIMITS.payments) };
  const status = billStatus(next, b, month, date);
  const nextBills = status.left <= 0 && !b.paid.includes(month) ? bills.map((x) => (x.id === billId ? { ...x, paid: [...x.paid, month].slice(-120) } : x)) : bills;
  return { plan: next, bills: nextBills };
}
/** The money paid toward a bill in a month has cleared (the ACH draft came out, the check was cashed). */
export function clearPending(plan: MoneyPlan, billId: string, month: string): MoneyPlan {
  return { ...plan, payments: plan.payments.map((p) => (p.billId === billId && p.month === month && p.pending ? (({ pending: _p, ...rest }) => rest)(p) : p)) };
}
/** Takes back everything paid toward a bill in a month (the "undo" on a paid bill). */
export function unpayBill(plan: MoneyPlan, bills: PlanBill[], billId: string, month: string) {
  return {
    plan: { ...plan, payments: plan.payments.filter((p) => !(p.billId === billId && p.month === month)) },
    bills: bills.map((x) => (x.id === billId ? { ...x, paid: x.paid.filter((m) => m !== month) } : x)),
  };
}

// ─── Plan by paycheck ───
export type PayPeriod = { start: string; end: string; amount: number; sources: { id: string; name: string; date: string; amount: number; received: boolean }[];
  bills: { bill: PlanBill; due: string; amount: number; paid: boolean }[]; billTotal: number; goalTotal: number; left: number };
/**
 * Each payday in the month, and the bill parts due before the next payday (what that check has to cover).
 * Parts due before the month's first payday are covered by last month's final check: they're shown first.
 */
export function payPeriods(plan: MoneyPlan, bills: PlanBill[], month: string, today: string): { before: PayPeriod | null; periods: PayPeriod[] } {
  const checks = plan.sources.flatMap((s) => paydays(s, month).map((date) => ({ s, date }))).sort((a, b) => a.date.localeCompare(b.date));
  const days = [...new Set(checks.map((c) => c.date))];
  const end = onDay(month, 31);
  const parts = bills.flatMap((b) => {
    const st = billStatus(plan, b, month, today);
    let pool = st.paid;
    return partsOf(b).map((p, i) => {
      // Anything carried in from last month is due with the first part.
      const amount = cents(p.amount + (i === 0 ? st.carried : 0));
      const paid = pool >= amount - 0.005; pool -= amount;
      return { bill: b, due: onDay(month, p.day), amount, paid };
    });
  }).sort((a, b) => a.due.localeCompare(b.due));
  const goalMonthly = plan.goals.reduce((t, g) => t + g.monthly, 0);
  const make = (start: string, stop: string, cs: typeof checks): PayPeriod => {
    const inside = parts.filter((p) => p.due >= start && p.due <= stop);
    const amount = cents(cs.reduce((t, c) => t + c.s.amount, 0));
    const billTotal = cents(inside.reduce((t, p) => t + p.amount, 0));
    const goalTotal = cs.length && days.length ? cents(goalMonthly / days.length) : 0;
    return { start, end: stop, amount, sources: cs.map((c) => ({ id: c.s.id, name: c.s.name, date: c.date, amount: c.s.amount, received: !!loggedPay(plan, c.s.id, c.date) })), bills: inside, billTotal, goalTotal, left: cents(amount - billTotal - goalTotal) };
  };
  if (!days.length) return { before: null, periods: [] };
  const before = parts.some((p) => p.due < days[0]) ? make(`${month}-01`, addDaysTo(days[0], -1), []) : null;
  const periods = days.map((d, i) => make(d, i + 1 < days.length ? addDaysTo(days[i + 1], -1) : end, checks.filter((c) => c.date === d)));
  return { before, periods };
}

// ─── The month at a glance ───
export const spentInMonth = (expenses: Expense[], month: string) => cents(expenses.filter((e) => e.date.startsWith(month)).reduce((t, e) => t + e.amount, 0));
/** Whether "Count expected pay" is off in this month. The old all-months switch counts for the current month only. */
export function onHandOnlyFor(plan: Pick<MoneyPlan, "onHandOnly" | "onHandMonths">, month: string, nowMonth: string): boolean {
  if (plan.onHandMonths?.includes(month)) return true;
  return !plan.onHandMonths && plan.onHandOnly === true && month === nowMonth;
}
/** "Count expected pay" turned on or off for one month only; every other month keeps its own setting. */
export function setOnHandOnlyFor<T extends MoneyPlan>(plan: T, month: string, on: boolean, nowMonth: string): T {
  const start = plan.onHandMonths ?? (plan.onHandOnly ? [nowMonth] : []);
  const months = on ? [...new Set([...start, month])] : start.filter((m) => m !== month);
  const { onHandOnly: _old, onHandMonths: _list, ...rest } = plan;
  return { ...rest, ...(months.length ? { onHandMonths: months.sort() } : {}) } as T;
}

export function monthPicture(plan: MoneyPlan, bills: PlanBill[], expenses: Expense[], budget: BudgetCategory[], month: string, today: string) {
  const expected = expectedIncome(plan, month);
  const received = receivedIn(plan, month);
  const statuses = bills.map((b) => billStatus(plan, b, month, today));
  const billsOwed = cents(statuses.reduce((t, s) => t + s.owed, 0));
  const billsPaid = cents(statuses.reduce((t, s) => t + s.paid, 0));
  const billsLeft = cents(billsOwed - billsPaid);
  const spent = spentInMonth(expenses, month);
  const budgeted = cents(budget.reduce((t, c) => t + c.limit, 0));
  const goals = cents(plan.goals.reduce((t, g) => t + g.monthly, 0));
  // Income to plan with: what's expected, or what's come in if that's more (a big tip week, a bonus).
  const income = Math.max(expected, received);
  const planned = cents(billsOwed + budgeted + goals + plan.cushion);
  const live = plan.onHand.some((o) => o.bank);
  // The bank's balance has pay that came early for next month in it: that money is next month's, not this one's.
  const onHand = cents(onHandTotal(plan) - (live ? heldForLater(plan, month) : 0));
  if (plan.onHandOnly) {
    // Only money in hand: it already has this month's pay and spending in it, so take off only what's still owed.
    const budgetLeft = cents(Math.max(0, budgeted - spent));
    return {
      expected, received, income: received, onHand, billsOwed, billsPaid, billsLeft, spent, budgeted, goals, planned, onHandOnly: true as const, live, coming: 0,
      unplanned: cents(onHand - billsLeft - budgetLeft - goals - plan.cushion),
      leftover: cents(onHand - billsLeft),
      late: statuses.filter((s) => s.state === "late").length,
    };
  }
  if (live) {
    // A connected bank (Dec 8, 2026): its balance already has the pay that came in and the spending so far in it, so
    // what's left is the balance, plus pay that hasn't reached the bank yet, less the bills still to pay.
    const coming = cents(Math.max(0, expected - received));
    const budgetLeft = cents(Math.max(0, budgeted - spent));
    return {
      expected, received, income, onHand, billsOwed, billsPaid, billsLeft, spent, budgeted, goals, planned, onHandOnly: false as const, live, coming,
      unplanned: cents(onHand + coming - billsLeft - budgetLeft - goals - plan.cushion),
      leftover: cents(onHand + coming - billsLeft),
      late: statuses.filter((s) => s.state === "late").length,
    };
  }
  return {
    expected, received, income, onHand, billsOwed, billsPaid, billsLeft, spent, budgeted, goals, planned, onHandOnly: false as const, live, coming: 0,
    /** Not given a job yet: income minus bills, spending budgets, goals and the cushion. Negative means over-planned. */
    unplanned: cents(income + onHand - planned),
    /** What's actually left this month after bills and spending so far. */
    leftover: cents(income + onHand - billsOwed - spent - goals),
    late: statuses.filter((s) => s.state === "late").length,
  };
}
/** Safe to spend until the next payday: this check, less its bills still to pay, its goal share and what's been spent since it came. */
export function safeToSpend(plan: MoneyPlan, bills: PlanBill[], expenses: Expense[], month: string, today: string) {
  if (plan.onHandOnly) return null; // counted from money on hand only: monthPicture's leftover
  const { periods } = payPeriods(plan, bills, month, today);
  const now = [...periods].reverse().find((p) => p.start <= today) ?? null;
  if (!now) return null;
  const spent = cents(expenses.filter((e) => e.date >= now.start && e.date <= today).reduce((t, e) => t + e.amount, 0));
  // Tips, gig pay, bonuses and other money logged since this check came in add to what's safe to spend.
  const extra = cents(plan.incomeLog.filter((e) => e.kind !== "pay" && e.date >= now.start && e.date <= today).reduce((t, e) => t + e.amount, 0));
  const nextDay = addDaysTo(now.end, 1);
  const held = plan.onHand.some((o) => o.bank) ? heldForLater(plan, month) : 0;
  return { amount: cents(now.amount + extra + onHandTotal(plan) - held - now.billTotal - now.goalTotal - spent), spent, extra, until: nextDay, days: Math.max(1, daysApart(today, nextDay)), period: now };
}

// ─── Goals ───
export const goalSaved = (plan: MoneyPlan, g: Goal) => cents(g.start + plan.goalMoves.filter((m) => m.goalId === g.id).reduce((t, m) => t + m.amount, 0));
export function goalProgress(plan: MoneyPlan, g: Goal, today: string) {
  const saved = goalSaved(plan, g);
  const left = cents(Math.max(0, g.target - saved));
  const percent = g.target > 0 ? Math.min(100, Math.round((saved / g.target) * 100)) : 0;
  const months = g.monthly > 0 ? Math.ceil(left / g.monthly) : 0;
  const finish = months ? shiftMonth(today.slice(0, 7), months) : "";
  // To make the date: how much a month it needs.
  const monthsToDue = g.due ? Math.max(1, (Number(g.due.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(g.due.slice(5, 7)) - Number(today.slice(5, 7))) : 0;
  const needed = monthsToDue ? cents(left / monthsToDue) : 0;
  return { saved, left, percent, finish, needed, onTrack: !g.due || !g.monthly || g.monthly >= needed - 0.5 };
}

// ─── Insights ───
export function monthsBack(plan: MoneyPlan, bills: PlanBill[], expenses: Expense[], month: string, count = 6) {
  return Array.from({ length: count }, (_, i) => shiftMonth(month, i - count + 1)).map((m) => {
    const mb = viewMonth(plan, bills, [], m).bills; // each month's own bills
    return {
      month: m,
      income: Math.max(receivedIn(plan, m), 0),
      spent: spentInMonth(expenses, m),
      bills: cents(plan.payments.filter((p) => p.month === m).reduce((t, p) => t + p.amount, 0) + mb.filter((b) => b.paid.includes(m) && !plan.payments.some((p) => p.billId === b.id && p.month === m)).reduce((t, b) => t + b.amount, 0)),
    };
  });
}
export function byCategory(expenses: Expense[], budget: BudgetCategory[], month: string) {
  const rowsOut = budget.map((c) => ({ id: c.id, name: c.name, limit: c.limit, spent: cents(expenses.filter((e) => e.categoryId === c.id && e.date.startsWith(month)).reduce((t, e) => t + e.amount, 0)) }));
  const other = cents(expenses.filter((e) => e.date.startsWith(month) && !budget.some((c) => c.id === e.categoryId)).reduce((t, e) => t + e.amount, 0));
  if (other > 0) rowsOut.push({ id: "", name: "Other", limit: 0, spent: other });
  return rowsOut.sort((a, b) => b.spent - a.spent);
}
/** A suggested split of what's left after bills (50/30/20 adjusted: needs first, then wants, then saving). */
export function suggestSpending(afterBills: number) {
  const base = Math.max(0, afterBills);
  const share = (p: number) => Math.round((base * p) / 5) * 5;
  return [
    { name: "Food", amount: share(0.4) }, { name: "Gas", amount: share(0.15) },
    { name: "Kids & school", amount: share(0.08) }, { name: "Personal & household", amount: share(0.1) }, { name: "Fun", amount: share(0.07) },
  ];
}

/** A CSV of the month (spending, income and bill payments) for a spreadsheet. */
export function monthCsv(plan: MoneyPlan, bills: PlanBill[], expenses: Expense[], budget: BudgetCategory[], month: string) {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = ["Date,Type,What,Category,Amount"];
  for (const e of incomeIn(plan, month)) lines.push([e.date, "Income", q(e.note || plan.sources.find((s) => s.id === e.sourceId)?.name || e.kind), q(e.kind), e.amount.toFixed(2)].join(","));
  for (const p of plan.payments.filter((x) => x.month === month)) lines.push([p.date, "Bill", q(bills.find((b) => b.id === p.billId)?.name || "Bill"), q(bills.find((b) => b.id === p.billId)?.category || ""), (-p.amount).toFixed(2)].join(","));
  for (const e of expenses.filter((x) => x.date.startsWith(month))) lines.push([e.date, "Spending", q(e.note), q(budget.find((c) => c.id === e.categoryId)?.name || "Other"), (-e.amount).toFixed(2)].join(","));
  return lines.sort((a, b) => (a.startsWith("Date") ? -1 : b.startsWith("Date") ? 1 : a.localeCompare(b))).join("\n");
}

/** Paydays this month that have come (on or before today) and aren't logged yet: "Did you get paid?". */
export function paydaysToConfirm(plan: MoneyPlan, month: string, today: string) {
  return plan.sources.flatMap((s) => paydays(s, month).filter((d) => d <= today && !loggedPay(plan, s.id, d)).map((date) => ({ source: s, date })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** One month exactly as the Budget screen shows it (components/family-hub/Money.tsx uses this too, so Arise
 *  Intelligence and the screen can never disagree): that month's own bills, income and limits (viewMonth), only that
 *  month's money on hand, its own "Count expected pay", and the same headline and fourth figure. */
export function budgetScreen(f: { money: MoneyPlan; bills: PlanBill[] | Bill[]; budget: BudgetCategory[]; expenses: Expense[]; income?: number }, month: string, today: string) {
  const nowMonth = today.slice(0, 7);
  const view = viewMonth(f.money, f.bills as PlanBill[], f.budget, month);
  const p0 = { ...view.plan, onHand: onHandIn(view.plan, month, nowMonth), onHandOnly: onHandOnlyFor(f.money, month, nowMonth) || undefined };
  const plan: MoneyPlan = p0.sources.length || !((f.income ?? 0) > 0) ? p0
    : { ...p0, sources: [{ id: "legacy-income", name: "Monthly income", kind: "other" as const, frequency: "irregular" as const, amount: f.income!, days: [], anchor: "" }] };
  const isNow = month === nowMonth;
  const ref = isNow ? today : month < nowMonth ? `${month}-31` : `${month}-01`;
  const pic = monthPicture(plan, view.bills, f.expenses, view.budget, month, ref);
  const safe = isNow && plan.style === "paycheck" && !pic.live ? safeToSpend(plan, view.bills, f.expenses, month, today) : null;
  const onlyHand = !!plan.onHandOnly;
  const label = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const headline = onlyHand || pic.live ? { label: "Left after the bills still due", value: pic.leftover }
    : safe ? { label: `Safe to spend until ${safe.until}`, value: safe.amount }
    : { label: isNow ? "Left to spend this month" : `Left in ${label}`, value: pic.leftover };
  const fourth = { label: pic.unplanned >= 0 ? "Not planned yet" : onlyHand ? "Short" : "Over-planned", value: Math.abs(pic.unplanned) };
  return { plan, bills: view.bills, budget: view.budget, ref, pic, safe, headline, fourth, label, isNow, onlyHand };
}

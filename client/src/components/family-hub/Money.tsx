// Budget & bills. Built around how this person gets paid (see BudgetSetup and shared/moneyPlan.ts):
// a plan by paycheck or by month, bills that can be split and paid a bit at a time (what's still owed carries over),
// tips, gigs and bonuses logged as they come, spending against limits, goals, and insights.
//
// Look: the LifeHub's own page header and white cards, like every other section. One quiet summary card (no dark
// banner), sentence-case labels, one accent color, green and red only where they mean money in or a problem, and
// numbers in tabular figures so columns line up. Built from the class names the hub's looks and night mode recolor.
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { BANK_UPDATED } from "@/lib/bankBridge";
import { scrollToFocus, useIntent } from "@/lib/deepLink";
import {
  AlertCircle, ArrowDownRight, ArrowUpRight, Wallet, Check, ChevronLeft, ChevronRight, CircleDollarSign, Download,
  CopyPlus, HandCoins, Pencil, PiggyBank, Plus, Receipt, Repeat2, RotateCcw, Settings2, Target, Trash2, Undo2, Clock, Repeat,
  Car, CreditCard, Droplets, Flame, Home, Play, Shield, Smartphone, Wifi, Zap, type LucideIcon } from "lucide-react";
import { fromDay, money, toDay, type Expense } from "@shared/familyHub";
import { BillCalendar, DebtsTab } from "./MoneyDebts";
import { monthAfter, payoffPlan } from "@shared/debtPlan";
import { IosBars, IosButton, IosCard, IosCheck, IosCircle, IosEmpty, IosGroup, IosHeader, IosLarge, IosMeter, IosPage, IosPill, IosRing, IosRow, IosSwitch, IosTabs, IosTile } from "@/components/ios/IosKit";
import {
  billEveryMonth, billStatus, byCategory, cents, editMonth, onHandIn, onHandOnlyFor, setOnHandOnlyFor, sameDayIn, payBillInMonth, unpayBillInMonth, clearBillInMonth, PENDING_KINDS, PENDING_LABEL, PENDING_SHORT, type PendingKind, viewMonth, expectedFrom, expectedIncome, FREQ_LABEL, goalProgress, monthCsv, onHandTotal, monthPicture, budgetScreen, monthsBack, payPeriods,
  paydays, paydaysToConfirm, receivedIn, editRecurringBills, countIncomeIn, moveMoneyIn, incomeIn, incomeMonth, isMoved, lastDayOf, safeToSpend, shiftMonth, tipWeeks, type Goal, type IncomeEntry, type IncomeSource, type OnHand, type PayFrequency, type PlanBill, type PlanStyle,
} from "@shared/moneyPlan";
import { Bar, Empty, Label, Modal, PageHead, Panel, Toggle, confirmed, danger, inputClass, plain, primary, shortDate, soft, type SectionProps } from "./ui";
import { ShareButton } from "./ShareLink";
import { billTarget, splitSpending, type SpendLine } from "@shared/bankFeed";
import { haptic } from "@/lib/haptics";
import BudgetSetup, { type SetupResult } from "./BudgetSetup";
import MonthCopy from "./MonthCopy";
import BankReview from "../bank/BankReview";

type Tab = "overview" | "paychecks" | "bills" | "spending" | "income" | "goals" | "debts" | "insights";
const STATE_STYLE = { paid: "bg-emerald-50 text-emerald-700", partial: "bg-sky-50 text-sky-700", late: "bg-rose-50 text-rose-600", soon: "bg-amber-50 text-amber-700", later: "bg-slate-100 text-slate-600" };
const STATE_WORD = { paid: "Paid", partial: "Part paid", late: "Past due", soon: "Due", later: "Due" };
const KIND_WORD: Record<IncomeEntry["kind"], string> = { pay: "Paycheck", tips: "Tips", bonus: "Bonus", other: "Other" };
const day = (d: string) => shortDate(d, { month: "short", day: "numeric" });
const blankBill = (id: string): PlanBill => ({ id, name: "", amount: 0, dueDay: 1, category: "", autopay: false, paid: [] });

/** One figure in the summary card: a plain label, the amount, and a line under it. Two to a row on a phone, four on a
 *  computer, divided by hairlines; nothing is cut off (the line under it wraps). */
const Figure = ({ label, value, sub, tone = "text-[#232139]", i }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; i: number }) =>
  <div className={`min-w-0 border-slate-100 py-3.5 ${i % 2 ? "border-l pl-4" : "pr-4"} ${i > 1 ? "border-t" : ""} lg:border-t-0 ${i ? "lg:border-l lg:pl-5" : "lg:pl-0"} lg:pr-5`} data-testid="budget-figure">
    <p className="text-[13px] font-medium text-slate-500">{label}</p>
    <p className={`mt-1 text-xl font-semibold tabular-nums tracking-tight sm:text-[22px] ${tone}`}>{value}</p>
    {sub && <div className="mt-0.5 text-xs leading-snug text-slate-500">{sub}</div>}
  </div>;
/** The tabs: one segmented control, like the ones in the budget's own dialogs. */
const tabClass = (on: boolean) => `inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg px-3.5 text-sm font-semibold transition ${on ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`;

const CAT_COLORS = ["#34C759", "#FF9500", "#0A84FF", "#FF375F", "#AF52DE", "#30B0C7", "#FFCC00", "#5856D6"];
export const BUDGET_ACCENT = { day: "#1E7F3C", night: "#30D158", onNight: "#000000" };
/** A bill's icon and color, from its name, like Apple's own lists: rent is a house, power a bolt. */
export function billLook(name: string): { Icon: LucideIcon; color: string } {
  const n = name.toLowerCase();
  if (/rent|mortgage|hoa|housing/.test(n)) return { Icon: Home, color: "#8E8E93" };
  if (/electric|power|energy/.test(n)) return { Icon: Zap, color: "#FF9500" };
  if (/gas|heat/.test(n) && !/gasoline/.test(n)) return { Icon: Flame, color: "#FF9500" };
  if (/water|sewer|trash/.test(n)) return { Icon: Droplets, color: "#0A84FF" };
  if (/internet|wifi|wi-fi|cable|comcast|xfinity|spectrum/.test(n)) return { Icon: Wifi, color: "#30B0C7" };
  if (/phone|mobile|verizon|t-mobile|at&t|cell/.test(n)) return { Icon: Smartphone, color: "#34C759" };
  if (/netflix|spotify|hulu|disney|youtube|hbo|max|apple tv|prime|music|stream/.test(n)) return { Icon: Play, color: "#FF3B30" };
  if (/insurance|geico|progressive|allstate|state farm/.test(n)) return { Icon: Shield, color: "#5856D6" };
  if (/car|auto|loan|vehicle/.test(n)) return { Icon: Car, color: "#0A84FF" };
  if (/card|visa|amex|mastercard|discover|credit/.test(n)) return { Icon: CreditCard, color: "#AF52DE" };
  return { Icon: Receipt, color: "#8E8E93" };
}
/** "August 2028" → "Aug 2028". */
const shortMonthYear = (s: string) => s.replace(/^(\w{3})\w*/, "$1");

/** Set when someone closes the first-time setup without finishing it, so it isn't asked again on every open. */
const SETUP_LATER = "arise-budget-setup-later";
/** Which month Money was left on, kept on this device. */
const MONTH_KEY = "arise-money-month";

export default function Money({ family, setFamily, today, makeId, say }: SectionProps) {
  const [billView, setBillView] = useState<"list" | "calendar">("list");
  // Before setup, the monthly income typed into the old Budget page still counts (it showed $0 coming in).
  // The month being looked at stays put when the app is closed and opened again, until it's changed.
  const [month, setMonthNow] = useState(() => { try { const m = localStorage.getItem(MONTH_KEY); if (m && /^\d{4}-\d{2}$/.test(m)) return m; } catch { /* first visit */ } return today.slice(0, 7); });
  const setMonth = (m: string) => { setMonthNow(m); try { localStorage.setItem(MONTH_KEY, m); } catch { /* this visit only */ } };
  // Each month has its own bills, income and spending limits once it has been changed (shared/moneyPlan.ts viewMonth),
  // so editing one month never touches another.
  // The month exactly as shown here, from shared/moneyPlan.ts budgetScreen: that month's own bills, income and limits
  // (viewMonth), only its own money on hand, and its own "Count expected pay". Arise Intelligence uses the same function.
  const screen = useMemo(() => budgetScreen({ money: family.money, bills: family.bills as PlanBill[], budget: family.budget, expenses: family.expenses, income: family.income }, month, today),
    [family.money, family.bills, family.budget, family.expenses, family.income, month, today]);
  const plan = screen.plan;
  /** This month's own income sources as set (without the old single income line), for the Income tab. */
  const view = useMemo(() => viewMonth(family.money, family.bills as PlanBill[], family.budget, month), [family.money, family.bills, family.budget, month]);
  // Opening Money gets the bank's balance right away, not at the next 2-minute check (Dec 14, 2026).
  useEffect(() => { window.dispatchEvent(new Event(BANK_UPDATED)); }, []);
  /** A day in the month being looked at, for anything new: today in this month, else the same day of that month. */
  const inMonth = month === today.slice(0, 7) ? today : sameDayIn(today, month);
  const bills = screen.bills;
  const budget = screen.budget;
  /** Changes this month's bills, income or limits only. */
  const editThisMonth = (edit: Parameters<typeof editMonth>[2], setUp?: boolean) => setFamily((f) => ({ ...f, ...editMonth({ money: f.money, bills: f.bills as PlanBill[], budget: f.budget }, month, edit, setUp) }));
  const [tab, setTab] = useState<Tab>(() => { try { return (sessionStorage.getItem("budget-tab") as Tab) || "overview"; } catch { return "overview"; } });
  const go = (t: Tab) => { setTab(t); try { sessionStorage.setItem("budget-tab", t); } catch { /* not kept */ } };
  // A bill reminder (shared/notifyLinks.ts billLink): the Bills tab, on that bill.
  useIntent("money", (i) => { if (i.focus?.startsWith("bill:")) { go("bills"); scrollToFocus(i.focus); } });
  /** The first time Money opens, it asks right away for the pay and bills that are the same every month (Dec 7, 2026).
   *  "Not now" leaves the Start card on the page. */
  const [setup, setSetup] = useState(() => { if (family.money.setUp) return false; try { return localStorage.getItem(SETUP_LATER) !== "1"; } catch { return false; } });
  // Just the recurring bills, without redoing the setup (Dec 27, 2026).
  const [recurring, setRecurring] = useState(false);
  const closeSetup = () => { setSetup(false); try { localStorage.setItem(SETUP_LATER, "1"); } catch { /* not kept */ } };
  /** What the budget was before the last setup, so it can be put back in one tap. */
  const [undo, setUndo] = useState<Pick<typeof family, "money" | "bills" | "budget" | "income"> | null>(null);
  const [editBill, setEditBill] = useState<PlanBill | null>(null);
  const [paying, setPaying] = useState<{ bill: PlanBill; amount: number } | null>(null);
  const [income, setIncome] = useState<Partial<IncomeEntry> | null>(null);
  const [source, setSource] = useState<IncomeSource | null>(null);
  const [held, setHeld] = useState<OnHand | null>(null);
  const [editExpense, setEditExpense] = useState<Expense | null>(null);
  /** The bills a charge on this day can go toward, with what's left on each that month. */
  const billsFor = (date: string): BillOption[] => {
    const m = (date || inMonth).slice(0, 7);
    const v = viewMonth(family.money, family.bills as PlanBill[], family.budget, m);
    return v.bills.map((b) => ({ id: b.id, name: b.name, left: billStatus(v.plan, b, m, date || inMonth).left }));
  };
  const [settings, setSettings] = useState(false);
  const [copying, setCopying] = useState(false);
  const [notYet, setNotYet] = useState<string[]>([]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [moving, setMoving] = useState<{ goal: Goal; out: boolean } | null>(null);
  const [expense, setExpense] = useState({ amount: "", categoryId: family.budget[0]?.id || "", note: "", date: today });
  const [newCat, setNewCat] = useState({ name: "", limit: "" });
  const [logging, setLogging] = useState(false);

  const label = fromDay(`${month}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const isNow = month === today.slice(0, 7);
  const ref = screen.ref;
  const pic = screen.pic;
  const safe = screen.safe;
  const periods = useMemo(() => payPeriods(plan, bills, month, ref), [plan, bills, month, ref]);
  const cats = useMemo(() => byCategory(family.expenses, budget, month), [family.expenses, budget, month]);
  const billRows = useMemo(() => bills.map((b) => ({ b, st: billStatus(plan, b, month, ref) })).sort((a, z) => (a.st.state === "paid" ? 1 : 0) - (z.st.state === "paid" ? 1 : 0) || (a.st.nextDue || "9").localeCompare(z.st.nextDue || "9")), [bills, plan, month, ref]);
  const over = cats.filter((c) => c.limit > 0 && c.spent > c.limit);
  const daysLeft = isNow ? Math.max(1, Number(`${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()}`.slice(8)) - Number(today.slice(8)) + 1) : 0;

  const shift = (n: number) => setMonth(shiftMonth(month, n));
  // New spending goes in the month being looked at.
  const [shownFor, setShownFor] = useState(month);
  if (shownFor !== month) { setShownFor(month); setExpense((x) => ({ ...x, date: month === today.slice(0, 7) ? today : sameDayIn(today, month) })); }
  const setMoney = (f: (m: typeof plan) => typeof plan) => setFamily((fam) => ({ ...fam, money: f(fam.money) }));
  const nextMonth = shiftMonth(month, 1);
  const monthWord = (m: string) => fromDay(`${m}-01`).toLocaleDateString(undefined, { month: "long" });
  // Money in counted in another month (Dec 27, 2026: the balance in December had January's early paycheck in it).
  const movedIn = family.money.moneyInMonth;
  const moveIn = (from: string, to: string) => {
    const { pay } = moveMoneyIn(family.money, from, to, today.slice(0, 7));
    setMoney((m) => moveMoneyIn(m, from, to, today.slice(0, 7)).plan);
    say(`Money in from ${monthWord(from)} now counts in ${monthWord(to)}${pay ? `, with the pay that came early` : ""}`);
  };
  /** A payment can wait before it clears (an ACH draft, a mailed check): the bill shows "Pending" until it's marked cleared.
   *  Quick pay uses the bill's own "usually waits" setting (the owner, Dec 12, 2026: "add a pending waiting for ach draft"). */
  const pay = (b: PlanBill, amount: number, date = inMonth, pending: PendingKind | undefined = b.pendsAs) => {
    setFamily((f) => ({ ...f, ...payBillInMonth({ money: f.money, bills: f.bills as PlanBill[], budget: f.budget }, month, b.id, amount, date, makeId(), pending) }));
    say(pending ? `${money(amount)} toward ${b.name} is pending (${PENDING_SHORT[pending].toLowerCase()})` : `${money(amount)} paid toward ${b.name}`);
  };
  const clear = (b: PlanBill) => { setFamily((f) => ({ ...f, ...clearBillInMonth({ money: f.money, bills: f.bills as PlanBill[], budget: f.budget }, month, b.id) })); say(`${b.name} cleared`); };
  const unpay = (b: PlanBill) => { setFamily((f) => ({ ...f, ...unpayBillInMonth({ money: f.money, bills: f.bills as PlanBill[], budget: f.budget }, month, b.id) })); say(`${b.name} marked unpaid for ${label}`); };
  const saveRecurring = (next: PlanBill[]) => {
    setUndo({ money: family.money, bills: family.bills, budget: family.budget, income: family.income });
    setFamily((f) => ({ ...f, ...editRecurringBills({ money: f.money, bills: f.bills as PlanBill[] }, next, today.slice(0, 7)) }));
    setRecurring(false); say("Bills saved for this month and every month after");
  };
  const doneSetup = (r: SetupResult) => {
    setUndo({ money: family.money, bills: family.bills, budget: family.budget, income: family.income });
    setFamily((f) => ({ ...f, money: { ...r.money, months: undefined }, bills: r.bills, budget: r.budget, income: r.income })); setSetup(false); go("overview"); say("Your budget is ready");
  };
  const addExpense = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(expense.amount);
    if (!(amount > 0) || !expense.date) { say("Enter an amount above zero."); return; }
    const row: Expense = { id: makeId(), categoryId: expense.categoryId, amount: cents(amount), date: expense.date, note: expense.note.trim().slice(0, 120) };
    // A bill picked as the category: the amount comes off what's left on it (Dec 11, 2026).
    if (row.categoryId.startsWith("bill:")) { setFamily((f) => splitSpending(f, { ...row, categoryId: "" }, [{ to: row.categoryId, amount: row.amount }])); setExpense({ ...expense, amount: "", note: "" }); say(`${money(row.amount)} paid toward ${bills.find((b) => b.id === row.categoryId.slice(5))?.name ?? "the bill"}`); return; }
    setFamily((f) => ({ ...f, expenses: [...f.expenses, row].slice(-8000) }));
    setExpense({ ...expense, amount: "", note: "" });
    say(`${money(row.amount)} added`);
  };
  const exportCsv = () => {
    const blob = new Blob([monthCsv(plan, bills, family.expenses, budget, month)], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `budget-${month}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // ───────── Summary ─────────
  const onlyHand = !!plan.onHandOnly;
  const setOnlyHand = (on: boolean) => { setMoney((m) => setOnHandOnlyFor(m, month, on, today.slice(0, 7))); say(on ? `Counting only the money on hand in ${label}` : `Counting expected pay again in ${label}`); };
  // A connected bank (Dec 8, 2026): Money in is the bank balance, so what's left is the balance, plus pay not in the bank yet, less the bills still due.
  const live = !!pic.live;
  const headline = onlyHand || live
    ? { label: "Left after the bills still due", value: pic.leftover, note: pic.leftover < 0 ? `You're ${money(-pic.leftover)} short for the bills still due` : `${money(pic.onHand)} ${live ? "in your bank" : "on hand"}${pic.coming > 0 ? ` + ${money(pic.coming)} pay still coming` : ""} · ${money(pic.billsLeft)} in bills still due` }
    : safe
    ? { label: `Safe to spend until ${day(safe.until)}`, value: safe.amount, note: `${safe.days} day${safe.days === 1 ? "" : "s"} · about ${money(Math.max(0, Math.floor(safe.amount / safe.days)))} a day` }
    : { label: isNow ? "Left to spend this month" : `Left in ${label}`, value: pic.leftover, note: isNow ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left · about ${money(Math.max(0, Math.floor(pic.leftover / Math.max(1, daysLeft))))} a day` : "" };
  // How much of the month's spending plan is used, for the thin bar under the headline.
  const usedPct = pic.budgeted > 0 ? Math.min(100, Math.round((pic.spent / pic.budgeted) * 100)) : 0;
  const alerts = [
    ...((onlyHand || live) && pic.leftover < 0 ? [<span key="short">You're {money(-pic.leftover)} short: {money(pic.onHand)} {live ? "in your bank" : "on hand"}, {money(pic.billsLeft)} in bills still due{pic.late ? " (some are past due)" : ""}.</span>] : []),
    ...(pic.late ? [<span key="late">{pic.late === 1 ? "1 bill is" : `${pic.late} bills are`} past due. <button type="button" className="underline" onClick={() => go("bills")}>See bills</button></span>] : []),
    ...(over.length ? [<span key="over">Over the limit: {over.map((c) => c.name).join(", ")}.</span>] : []),
  ];

  // Paydays that have come: did the money land? One tap logs it.
  const confirm = isNow ? paydaysToConfirm(plan, month, today).filter((c) => !notYet.includes(`${c.source.id}|${c.date}`)) : [];
  const logPay = (s: IncomeSource, date: string, amount: number) => {
    setMoney((m) => ({ ...m, incomeLog: [...m.incomeLog, { id: makeId(), sourceId: s.id, date, amount: cents(amount), kind: "pay" as const, note: "" }].slice(-4000) }));
    say(`${money(amount)} from ${s.name} logged`);
  };
  const checkIn = confirm.length > 0 && <div className="ios-stack" data-testid="budget-checkin">{confirm.slice(0, 3).map((c) => <IosCard key={c.source.id + c.date}>
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}><IosTile color="#34C759" size={40} radius={12}><Wallet size={19} /></IosTile>
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 600 }}>Did {c.source.name} pay you {money(c.source.amount)}?</div><div style={{ fontSize: 13, color: "var(--sec)" }}>Payday was {day(c.date)}</div></div></div>
    <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
      <IosPill kind="fill" onClick={() => logPay(c.source, c.date, c.source.amount)} testId="budget-checkin-yes">Yes</IosPill>
      <IosPill onClick={() => setIncome({ kind: "pay", sourceId: c.source.id, amount: c.source.amount, date: c.date })}>Different amount</IosPill>
      <IosPill onClick={() => setNotYet((n) => [...n, `${c.source.id}|${c.date}`])}>Not yet</IosPill>
    </div>
  </IosCard>)}</div>;

  // ───────── Tabs ─────────
  // Layout B (the owner's pick, Dec 31, 2026): Budget, Bills, Debts and Spending under the title; paychecks, income,
  // goals and insights open from the Budget page.
  const TABS: [Tab, string][] = [["overview", "Budget"], ["bills", "Bills"], ["debts", "Debts"], ["spending", "Spending"]];
  const shown: Tab = tab === "paychecks" && plan.style !== "paycheck" ? "overview" : tab;
  const inMore = shown === "paychecks" || shown === "income" || shown === "goals" || shown === "insights";

  /** A bill only in this month (a one-off cost), not one of the bills every month has. */
  const oneOff = (b: PlanBill) => !(family.bills as PlanBill[]).some((x) => x.id === b.id);
  /** "Today", "Tomorrow", "Mon, Jan 4". */
  const when = (d: string) => { const n = Math.round((fromDay(d).getTime() - fromDay(today).getTime()) / 86_400_000); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 0 ? `${day(d)}, past due` : n < 7 ? shortDate(d, { weekday: "short", month: "short", day: "numeric" }) : day(d); };
  const billRow = ({ b, st }: (typeof billRows)[number]) => {
    const look = billLook(b.name);
    const notes = [
      st.state === "paid" ? (st.pending > 0 ? "" : "Paid") : st.nextDue ? (st.state === "late" ? `Past due ${day(st.nextDue)}` : `Due ${when(st.nextDue)}`) : STATE_WORD[st.state],
      st.state === "partial" || (st.paid > 0 && st.left > 0) ? `${money(st.paid)} paid` : "",
      b.parts ? b.parts.map((p) => `${money(p.amount)} on the ${p.day}${["st", "nd", "rd"][((p.day + 90) % 100 - 10) % 10 - 1] || "th"}`).join(" + ") : "",
      st.carried > 0 ? `+${money(st.carried)} from last month` : "",
      oneOff(b) ? `Just ${label}` : "",
      b.autopay ? "Autopay" : "",
    ].filter(Boolean).join(" · ");
    const fromBank = plan.payments.some((p) => p.billId === b.id && p.month === month && p.id.startsWith("bank-"));
    return <div key={b.id} className="ios-row has-sub" data-testid="budget-bill" data-focus={`bill:${b.id}`}>
      <IosCheck on={st.state === "paid"} label={st.state === "paid" ? `Mark ${b.name} unpaid` : `Pay ${money(st.nextAmount || st.left)} toward ${b.name}`} onClick={() => (st.state === "paid" ? unpay(b) : pay(b, st.nextAmount || st.left))} />
      <span style={{ display: "flex", flex: "none" }}><IosTile color={look.color} size={32} radius={8}><look.Icon size={16} /></IosTile></span>
      <span className="ios-row-body">
        <button type="button" className="ios-row-text" style={{ textAlign: "left" }} onClick={() => setEditBill({ ...b })}>
          <span className="ios-row-title" style={{ display: "block", ...(st.state === "paid" ? { color: "var(--sec)", textDecoration: "line-through" } : {}) }}>{b.name}</span>
          <span className="ios-row-sub" style={{ display: "block", color: st.state === "late" ? "var(--red)" : undefined }}>
            {notes}
            {st.pending > 0 && <span data-testid="budget-bill-pending" style={{ color: "var(--orange)" }} title={st.pendingKind ? PENDING_LABEL[st.pendingKind] : "Pending"}>{notes ? " · " : ""}Pending{st.pendingKind ? ` · ${PENDING_SHORT[st.pendingKind]}` : ""}{st.state !== "paid" ? ` · ${money(st.pending)}` : ""}</span>}
            {fromBank && <span data-testid="budget-bill-bank" style={{ color: "var(--green)" }}> · {st.state === "paid" ? "Paid from your bank" : `${money(st.paid)} from your bank`}</span>}
          </span>
        </button>
        <span className="ios-row-end" style={{ color: "var(--label)", fontVariantNumeric: "tabular-nums" }}>{money(st.state === "paid" ? st.owed : st.left)}</span>
        {st.pending > 0 ? <button type="button" onClick={() => clear(b)} className="ios-pill" data-testid="budget-bill-clear" aria-label={`${b.name} cleared (the money came out)`}>Cleared</button>
          : st.state !== "paid" && <button type="button" onClick={() => setPaying({ bill: b, amount: st.nextAmount || st.left })} className="ios-pill is-tint">Pay</button>}
      </span>
    </div>;
  };

  // Spending
  const spendForm = <form onSubmit={addExpense} className="bud-form">
    <input type="number" inputMode="decimal" min={0} step="0.01" value={expense.amount} onChange={(e) => setExpense({ ...expense, amount: e.target.value })} placeholder="$0.00" aria-label="Amount" className="bud-field" />
    <select value={expense.categoryId} onChange={(e) => setExpense({ ...expense, categoryId: e.target.value })} aria-label="Category" className="bud-field">
      {bills.length > 0 && <optgroup label="Bills (comes off what's left)">{billsFor(expense.date).map((b) => <option key={b.id} value={billTarget(b.id)}>{b.name}</option>)}</optgroup>}
      <optgroup label="Categories">{budget.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">Other</option></optgroup>
    </select>
    <input value={expense.note} maxLength={120} onChange={(e) => setExpense({ ...expense, note: e.target.value })} placeholder="What for?" aria-label="Note" className="bud-field" style={{ gridColumn: "1 / -1" }} />
    <input type="date" value={expense.date} onChange={(e) => setExpense({ ...expense, date: e.target.value })} aria-label="Date" className="bud-field" />
    <button type="submit" className="ios-btn" style={{ height: 44 }}><Plus size={17} />Add</button>
  </form>;
  const monthExpenses = family.expenses.filter((x) => x.date.startsWith(month)).sort((a, z) => z.date.localeCompare(a.date));
  const catOf = (id: string) => budget.find((c) => c.id === id)?.name || family.budget.find((c) => c.id === id)?.name || "Other";
  const spending = <div data-testid="budget-spending">
    <IosHeader>Log spending</IosHeader>
    <div style={{ padding: "0 16px" }}>{spendForm}</div>
    <IosHeader>{`Limits · ${money(pic.spent)} of ${money(pic.budgeted)}`}</IosHeader>
    <IosGroup>{budget.map((c, i) => {
      const spent = cats.find((x) => x.id === c.id)?.spent || 0;
      const overBy = c.limit && spent > c.limit;
      return <div key={c.id} className="ios-row" style={{ alignItems: "stretch" }}>
        <span style={{ display: "flex", flex: "none", alignItems: "center" }}><IosTile color={CAT_COLORS[i % CAT_COLORS.length]} size={32} radius={8}><Receipt size={15} /></IosTile></span>
        <span className="ios-row-body" style={{ flexDirection: "column", alignItems: "stretch", justifyContent: "center", gap: 6, padding: "10px 16px 10px 0" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input value={c.name} maxLength={40} onChange={(e) => editThisMonth((v) => ({ ...v, budget: v.budget.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)) }))} onBlur={(e) => { if (!e.target.value.trim()) editThisMonth((v) => ({ ...v, budget: v.budget.map((x) => (x.id === c.id ? { ...x, name: "Untitled" } : x)) })); }} aria-label={`Rename ${c.name}`} className="bud-inline" />
            <span style={{ fontSize: 15, color: overBy ? "var(--red)" : "var(--sec)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{c.limit ? (overBy ? `${money(spent - c.limit)} over` : `${money(c.limit - spent)} left`) : money(spent)}</span>
          </span>
          <IosMeter value={c.limit ? spent / c.limit : 0} color={overBy ? "var(--red)" : CAT_COLORS[i % CAT_COLORS.length]} />
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--sec)" }}>{money(spent)} of
            <input type="number" min={0} value={c.limit || ""} placeholder="no limit" onChange={(e) => editThisMonth((v) => ({ ...v, budget: v.budget.map((x) => (x.id === c.id ? { ...x, limit: Math.max(0, Number(e.target.value) || 0) } : x)) }))} aria-label={`${c.name} monthly limit`} className="bud-inline" style={{ width: 90, fontSize: 13 }} />
            {!family.expenses.some((x) => x.categoryId === c.id) && <button type="button" onClick={() => editThisMonth((v) => ({ ...v, budget: v.budget.filter((x) => x.id !== c.id) }))} aria-label={`Remove ${c.name}`} style={{ marginLeft: "auto", color: "var(--ter)" }}><Trash2 size={15} /></button>}
          </span>
        </span>
      </div>;
    })}
      <form onSubmit={(e) => { e.preventDefault(); const name = newCat.name.trim(); if (!name) return; editThisMonth((v) => ({ ...v, budget: [...v.budget, { id: makeId(), name: name.slice(0, 40), limit: Math.max(0, Number(newCat.limit) || 0) }] })); setNewCat({ name: "", limit: "" }); }} className="ios-row">
        <span className="ios-row-body" style={{ gap: 8 }}>
          <Plus size={20} color="var(--a)" />
          <input value={newCat.name} maxLength={40} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} placeholder="New category" aria-label="New category" className="bud-inline" />
          <input type="number" min={0} value={newCat.limit} onChange={(e) => setNewCat({ ...newCat, limit: e.target.value })} placeholder="$ / month" aria-label="Monthly limit" className="bud-inline" style={{ width: 96 }} />
          <button type="submit" style={{ color: "var(--a)", fontWeight: 600 }} aria-label="Add category">Add</button>
        </span>
      </form>
    </IosGroup>
    <IosHeader>{`Spending in ${label}`}</IosHeader>
    {monthExpenses.length ? <IosGroup>{monthExpenses.slice(0, 80).map((x) => <IosRow key={x.id} chev={false} onClick={() => setEditExpense({ ...x })} testId="budget-expense"
      title={x.note || catOf(x.categoryId)} sub={`${x.note ? `${catOf(x.categoryId)} · ` : ""}${day(x.date)}`} end={<span style={{ color: "var(--label)", fontVariantNumeric: "tabular-nums" }}>{money(x.amount)}</span>} />)}</IosGroup>
      : <IosEmpty title="Nothing logged yet">Spending you log for {label} shows here{family.money.setUp ? ", and a connected bank fills it in by itself" : ""}.</IosEmpty>}
  </div>;

  // Budget (layout B): left to spend, the debt-free date, the bills coming up and six months of spending.
  const debts = family.money.debts ?? [];
  const debtMethod = family.money.debtMethod ?? "avalanche";
  const payoff = useMemo(() => (debts.length ? { fast: payoffPlan(debts, family.money.debtExtra ?? 0, debtMethod), slow: payoffPlan(debts, 0, debtMethod) } : null), [debts, family.money.debtExtra, debtMethod]);
  const owed = debts.reduce((t, d) => t + d.balance, 0);
  const nextView = useMemo(() => (isNow ? budgetScreen({ money: family.money, bills: family.bills as PlanBill[], budget: family.budget, expenses: family.expenses, income: family.income }, nextMonth, today) : null),
    [isNow, family.money, family.bills, family.budget, family.expenses, family.income, nextMonth, today]);
  const upcoming = [...billRows.filter((r) => r.st.state !== "paid").map((r) => ({ ...r, m: month })),
    ...(nextView ? nextView.bills.map((b) => ({ b, st: billStatus(nextView.plan, b, nextMonth, nextView.ref), m: nextMonth })).filter((r) => r.st.state !== "paid").sort((a, z) => (a.st.nextDue || "9").localeCompare(z.st.nextDue || "9")) : [])].slice(0, 3);
  const history = useMemo(() => monthsBack(plan, family.bills as PlanBill[], family.expenses, month), [plan, family.bills, family.expenses, month]);
  const lastSpent = history[history.length - 2]?.spent ?? 0, thisSpent = history[history.length - 1]?.spent ?? 0;
  const ringOf = pic.budgeted > 0 ? 1 - pic.spent / pic.budgeted : pic.income > 0 ? Math.max(0, headline.value) / pic.income : 0;
  const shortMonth = (m: string) => fromDay(`${m}-01`).toLocaleDateString(undefined, { month: "short" });
  const more = (t: Tab, Icon: typeof Wallet, color: string, title: string, sub: string, testId?: string) => <IosRow key={t} onClick={() => go(t)} lead={<IosTile color={color}><Icon size={16} /></IosTile>} title={title} sub={sub} testId={testId} />;
  const overview = <div data-testid="budget-overview">
    {checkIn}
    {alerts.length > 0 && <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard><div role="alert" style={{ display: "flex", gap: 10, color: "var(--red)", fontSize: 15 }}><AlertCircle size={18} style={{ flex: "none", marginTop: 2 }} /><div>{alerts.map((a, i) => <p key={i}>{a}</p>)}</div></div></IosCard></div>}
    <div className="ios-stack" style={{ paddingTop: 12 }}>
      <div className="ios-grid2">
        <IosCard testId="budget-summary">
          <div style={{ display: "grid", placeItems: "center" }}>
            <IosRing value={ringOf} size={112} stroke={11} color={headline.value < 0 ? "var(--red)" : "var(--a)"} label={`${headline.label}: ${money(headline.value)}`}>
              <div><div style={{ fontSize: headline.value >= 10_000 || headline.value <= -1_000 ? 17 : 20, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: headline.value < 0 ? "var(--red)" : undefined }} data-testid="budget-headline">{money(Math.round(headline.value))}</div><div style={{ fontSize: 12, color: "var(--sec)" }}>{headline.value < 0 ? "short" : "left"}</div></div>
            </IosRing>
          </div>
          <div style={{ fontSize: 12, color: "var(--sec)", textAlign: "center", marginTop: 8, lineHeight: 1.3 }}>{headline.label}</div>
        </IosCard>
        <IosCard testId="budget-debt-free" onClick={() => go("debts")}>
          {payoff ? <>
            <div style={{ fontSize: 13, color: "var(--sec)" }}>Debt-free date</div>
            <div style={{ fontSize: 22, fontWeight: 700, margin: "2px 0" }}>{payoff.fast.stuck ? "Never" : shortMonthYear(monthAfter(today, payoff.fast.months))}</div>
            {!payoff.fast.stuck && <div style={{ fontSize: 13, fontWeight: 600, color: "var(--a)", marginBottom: 8 }}>{payoff.slow.stuck ? "The extra ends it" : payoff.slow.months > payoff.fast.months ? `${payoff.slow.months - payoff.fast.months} months sooner` : "Minimums only"}</div>}
            {payoff.fast.stuck && <div style={{ fontSize: 13, color: "var(--red)", marginBottom: 8 }}>Payments don't cover the interest</div>}
            <IosMeter value={payoff.fast.stuck ? 0 : 1 - Math.min(1, payoff.fast.months / Math.max(payoff.fast.months, payoff.slow.stuck ? payoff.fast.months * 2 : payoff.slow.months, 1))} />
            <div style={{ fontSize: 12, color: "var(--sec)", marginTop: 6 }}>{money(owed)} owed · {money(payoff.fast.interest)} interest</div>
          </> : <>
            <div style={{ fontSize: 13, color: "var(--sec)" }}>Debt-free date</div>
            <div style={{ fontSize: 22, fontWeight: 700, margin: "2px 0 6px" }}>No debts</div>
            <div style={{ fontSize: 13, color: "var(--a)", fontWeight: 600 }}>Add a card or loan</div>
            <div style={{ fontSize: 12, color: "var(--sec)", marginTop: 6 }}>See the month you'll be free of it</div>
          </>}
        </IosCard>
      </div>
      <IosCard testId="budget-upcoming">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}><span style={{ fontSize: 17, fontWeight: 600 }}>Upcoming bills</span>
          <button type="button" onClick={() => { setBillView("calendar"); go("bills"); }} style={{ color: "var(--a)", fontSize: 15 }}>Calendar</button></div>
        {upcoming.length ? upcoming.map(({ b, st, m }) => { const look = billLook(b.name);
          return <button key={`${m}${b.id}`} type="button" onClick={() => (m === month ? setPaying({ bill: b, amount: st.nextAmount || st.left }) : (setMonth(m), go("bills")))} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "8px 0", textAlign: "left" }} data-testid="budget-upcoming-bill">
            <IosTile color={look.color} size={32} radius={8}><look.Icon size={16} /></IosTile>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 15 }}>{b.name}</span><span style={{ display: "block", fontSize: 13, color: st.state === "late" ? "var(--red)" : "var(--sec)" }}>{st.nextDue ? when(st.nextDue) : "This month"}{b.autopay ? " · autopay" : ""}</span></span>
            <span style={{ fontSize: 15, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{money(st.nextAmount || st.left)}</span>
          </button>; }) : <p style={{ fontSize: 15, color: "var(--sec)", padding: "6px 0" }}>{bills.length ? `Every bill is paid for ${label}.` : "No bills yet. Add rent, power and the phone under Bills."}</p>}
      </IosCard>
      <IosCard testId="budget-history">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}><span style={{ fontSize: 17, fontWeight: 600 }}>Spending</span>
          <span style={{ fontSize: 13, color: "var(--sec)" }}>{lastSpent || thisSpent ? `${money(Math.abs(lastSpent - thisSpent))} ${thisSpent <= lastSpent ? "less" : "more"} than ${monthWord(shiftMonth(month, -1))}` : "Nothing logged yet"}</span></div>
        <IosBars values={history.map((h) => Math.round(h.spent))} labels={history.map((h) => shortMonth(h.month))} hi={history.length - 1} height={90} label="Spending, last 6 months" />
      </IosCard>
    </div>
    <IosHeader>{label}</IosHeader>
    <div className="ios-stack"><div className="ios-grid2">
      {([[live ? "In your bank" : onlyHand ? "On hand" : "Coming in", live || onlyHand ? pic.onHand : pic.income, live ? (pic.coming > 0 ? `+ ${money(pic.coming)} pay still coming` : "updates from your bank") : onlyHand ? "expected pay not counted" : pic.expected || pic.received ? `${money(pic.received)} received so far` : "Add how you get paid", "var(--green)"],
        ["Bills left", pic.billsLeft, `of ${money(pic.billsOwed)} this month`, undefined],
        ["Spent", pic.spent, pic.budgeted ? `of ${money(pic.budgeted)} planned` : "this month", pic.budgeted && pic.spent > pic.budgeted ? "var(--red)" : undefined],
        [pic.unplanned >= 0 ? "Not planned yet" : onlyHand ? "Short" : "Over-planned", Math.abs(pic.unplanned), pic.goals ? `after ${money(pic.goals)} to goals` : "after bills and spending", pic.unplanned < 0 ? "var(--red)" : undefined]] as const)
        .map(([l, v, sub, color]) => <IosCard key={l} tight testId="budget-figure"><div style={{ fontSize: 13, color: "var(--sec)" }}>{l}</div><div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums", color, margin: "2px 0" }}>{money(v)}</div><div style={{ fontSize: 12, color: "var(--sec)", lineHeight: 1.3 }}>{sub}</div></IosCard>)}
    </div></div>
    <IosGroup style={{ marginTop: 12 }}>
      <label className="ios-row has-sub" data-testid="budget-count-expected">
        <span className="ios-row-body"><span className="ios-row-text"><span className="ios-row-title" style={{ display: "block" }}>Count expected pay</span>
          <span className="ios-row-sub" style={{ display: "block", whiteSpace: "normal" }}>{live ? (onlyHand ? "Off: only what's in your bank counts, less the bills still due." : "On: pay that hasn't reached your bank yet counts too.") : onlyHand ? "Off: only the money you have on hand counts, less the bills still due." : "Turn off if your pay has already come in and your money on hand is all you have."}</span></span>
          <IosSwitch on={!onlyHand} onChange={(v) => setOnlyHand(!v)} label="Count expected pay" /></span>
      </label>
      {movedIn?.from === month ? <div className="ios-row" data-testid="budget-money-in-away"><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1, minWidth: 0 }}>{label}'s money in counts in {monthWord(movedIn.to)}</span><button type="button" className="ios-pill" onClick={() => moveIn(movedIn.to, month)}>Count in {monthWord(month)}</button></span></div>
        : movedIn?.to === month ? <div className="ios-row" data-testid="budget-money-in-here"><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1, minWidth: 0 }}>Money in from {monthWord(movedIn.from)} counts here</span><button type="button" className="ios-pill" onClick={() => moveIn(month, movedIn.from)}>Count in {monthWord(movedIn.from)}</button></span></div>
        : isNow && (live || pic.onHand !== 0) && <button type="button" className="ios-row" onClick={() => moveIn(month, nextMonth)} data-testid="budget-money-in-next"><span className="ios-row-body"><span className="ios-row-title" style={{ color: "var(--a)" }}>Paid early? Count {live ? "your bank balance" : "money on hand"} in {monthWord(nextMonth)}</span></span></button>}
    </IosGroup>
    <IosHeader>More</IosHeader>
    <IosGroup>
      {plan.style === "paycheck" && more("paychecks", CircleDollarSign, "#34C759", "Paychecks", periods.periods.length ? `${periods.periods.length} this month · each covers the bills before the next` : "Plan each check", "budget-tab-paychecks")}
      {more("income", HandCoins, "#30B0C7", "Income", `${money(pic.received)} received in ${monthWord(month)}`, "budget-tab-income")}
      {more("goals", Target, "#FF9500", "Goals", plan.goals.length ? `${plan.goals.length} goal${plan.goals.length === 1 ? "" : "s"}` : "Save for something", "budget-tab-goals")}
      {more("insights", ArrowUpRight, "#5856D6", "Insights", "Money in and out, where it went", "budget-tab-insights")}
      <button type="button" className="ios-row" onClick={() => setCopying(true)} data-testid="budget-copy-months"><span style={{ display: "flex" }}><IosTile color="#8E8E93"><CopyPlus size={16} /></IosTile></span><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1 }}>Copy to Other Months</span><ChevronRight size={15} strokeWidth={2.6} className="ios-chev" /></span></button>
      <IosRow onClick={exportCsv} lead={<IosTile color="#8E8E93"><Download size={16} /></IosTile>} title={`Download ${label} (CSV)`} />
      {plan.setUp ? <button type="button" className="ios-row" onClick={() => setSettings(true)} data-testid="budget-settings"><span style={{ display: "flex" }}><IosTile color="#8E8E93"><Settings2 size={16} /></IosTile></span><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1 }}>Settings</span><ChevronRight size={15} strokeWidth={2.6} className="ios-chev" /></span></button>
        : <button type="button" className="ios-row" onClick={() => setSetup(true)} data-testid="budget-redo"><span style={{ display: "flex" }}><IosTile color="var(--a)"><Settings2 size={16} /></IosTile></span><span className="ios-row-body"><span className="ios-row-title" style={{ flex: 1 }}>Set Up My Budget</span><ChevronRight size={15} strokeWidth={2.6} className="ios-chev" /></span></button>}
    </IosGroup>
  </div>;

  // Bills
  const billsTab = <div data-testid="budget-bills">
    {bills.length ? <>
      <div style={{ padding: "12px 16px 0" }}><div role="radiogroup" aria-label="Show bills as" className="ios-seg">{(["list", "calendar"] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={billView === v} aria-pressed={billView === v} onClick={() => setBillView(v)} data-testid={`bills-${v}`}>{v === "list" ? "List" : "Calendar"}</button>)}</div></div>
      <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard tight>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--sec)", marginBottom: 8 }}><span>{money(pic.billsPaid)} paid</span><span>{money(pic.billsOwed)} in {monthWord(month)}</span></div>
        <IosMeter value={pic.billsOwed ? pic.billsPaid / pic.billsOwed : 0} color="#34C759" />
      </IosCard></div>
      {billView === "calendar" ? <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard><BillCalendar month={month} bills={billRows.map(({ b, st }) => ({ id: b.id, name: b.name, dueDay: b.dueDay, amount: b.amount, paid: st.state === "paid" }))} /></IosCard></div>
        : <><IosHeader>{`Bills for ${label}`}</IosHeader><IosGroup>{billRows.map((r) => billRow(r))}</IosGroup></>}
    </> : <IosEmpty title="No bills yet">Rent, utilities, phone, insurance. They repeat every month, and can be split into payments.</IosEmpty>}
    <IosGroup style={{ marginTop: 16 }}>
      <IosRow onClick={() => setEditBill(blankBill(makeId()))} chev={false} testId="budget-add-bill" title={<span style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", gap: 10 }}><Plus size={20} />Add a Bill</span>} />
      {plan.setUp && <button type="button" className="ios-row" onClick={() => setRecurring(true)} data-testid="budget-edit-recurring"><span className="ios-row-body"><span className="ios-row-title" style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "var(--a)" }}><Repeat size={19} />Edit Recurring Bills</span></span></button>}
      <div className="ios-row"><span className="ios-row-body"><ShareButton target="bills" title="Our bills" say={say} compact /></span></div>
    </IosGroup>
    {bills.length > 0 && <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>Tap the circle to pay the next amount due. Pay takes part of a bill; what's left stays due, and anything still owed at the end of the month carries into the next.</p>}
  </div>;

  // Paychecks
  const periodCard = (p: (typeof periods.periods)[number], before = false) => <section key={p.start} className="min-w-0 rounded-[1.5rem] border border-[#e7e8f0] bg-white p-4 shadow-[0_8px_28px_#17152b08] sm:p-5" data-testid="budget-period">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-[13px] font-medium text-slate-500">{before ? `Before ${day(addDay(p.end))}` : `${day(p.start)} – ${day(p.end)}`}</p>
        <h3 className="mt-0.5 text-lg font-semibold text-slate-900">{before ? "Paid from last month's check" : p.sources.map((s) => s.name).join(" + ")}</h3>
      </div>
      {!before && <div className="text-right"><p className="text-2xl font-semibold tabular-nums">{money(p.amount)}</p>
        {p.sources.map((s) => s.received ? <p key={s.id} className="text-xs font-medium text-emerald-700"><Check size={12} className="inline" /> {s.name} received</p>
          : <button key={s.id} type="button" onClick={() => setIncome({ kind: "pay", sourceId: s.id, amount: s.amount, date: s.date })} className="text-xs font-semibold text-violet-700 hover:underline">Mark as paid</button>)}</div>}
    </div>
    <ul className="mt-3 divide-y divide-slate-100">{p.bills.length ? p.bills.map((x, i) => <li key={x.bill.id + i} className="flex items-center gap-3 py-2.5 text-sm">
      <button type="button" disabled={x.paid} onClick={() => pay(x.bill, x.amount)} aria-label={x.paid ? `${x.bill.name} paid` : `Pay ${money(x.amount)} toward ${x.bill.name}`} className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${x.paid ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-transparent hover:border-[#6e5ae0]"}`}><Check size={14} strokeWidth={3} /></button>
      <span className={`min-w-0 flex-1 truncate font-medium ${x.paid ? "text-slate-400 line-through" : "text-slate-900"}`}>{x.bill.name}{x.bill.parts ? " (part)" : ""}</span>
      <span className="text-xs text-slate-500">{day(x.due)}</span>
      <span className="w-20 text-right font-semibold tabular-nums">{money(x.amount)}</span>
    </li>) : <li className="py-2 text-sm text-slate-500">No bills due in this stretch.</li>}</ul>
    {!before && <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-xs font-medium">
      <div><p className="text-slate-500">Bills</p><p className="text-base font-semibold tabular-nums">{money(p.billTotal)}</p></div>
      <div><p className="text-slate-500">Goals</p><p className="text-base font-semibold tabular-nums">{money(p.goalTotal)}</p></div>
      <div><p className="text-slate-500">To spend</p><p className={`text-base font-semibold tabular-nums ${p.left < 0 ? "text-rose-600" : "text-emerald-700"}`}>{money(p.left)}</p></div>
    </div>}
  </section>;
  const addDay = (d: string) => { const x = fromDay(d); x.setDate(x.getDate() + 1); return toDay(x); };
  const paychecks = periods.periods.length ? <div className="space-y-4">
    <p className="text-sm text-slate-600">Each check covers the bills due before the next one. Tap a bill when you pay it.</p>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{periods.before && periodCard(periods.before, true)}{periods.periods.map((p) => periodCard(p))}</div>
  </div> : <Empty icon={<Wallet size={24} />} title="No paydays set up" action={<button type="button" onClick={() => setSetup(true)} className={soft}><Settings2 size={16} /> Set up how you get paid</button>}>Tell us when you get paid and each check gets its own plan.</Empty>;

  // Income
  const tw = tipWeeks(plan, today);
  const hasTips = plan.sources.some((s) => s.kind === "tips") || plan.incomeLog.some((e) => e.kind === "tips");
  const monthIncome = incomeIn(plan, month).sort((a, z) => z.date.localeCompare(a.date));
  // Came this month but counted in another one ("Count it in January": pay that came early for a holiday).
  const movedOut = plan.incomeLog.filter((e) => e.date.startsWith(month) && incomeMonth(e) !== month).sort((a, z) => z.date.localeCompare(a.date));
  const countIn = (e: IncomeEntry, m: string) => { setMoney((x) => countIncomeIn(x, e.id, m)); say(m === e.date.slice(0, 7) ? `Counted in ${monthWord(m)} again` : `${money(e.amount)} now counts in ${monthWord(m)}`); };
  // Pay in a month's last ten days may be next month's, paid early for a holiday or a weekend.
  const lateInMonth = (e: IncomeEntry) => !isMoved(e) && Number(e.date.slice(8, 10)) > lastDayOf(month) - 10 && (e.kind === "pay" || e.kind === "other");
  const maxTip = Math.max(1, ...tw.weeks.map((w) => w.total));
  const incomeTab = <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="space-y-5">
      {checkIn}
      <Panel title={`Income for ${label}`} right={<button type="button" onClick={() => setIncome({ kind: hasTips ? "tips" : "pay", date: inMonth })} className={primary}><Plus size={16} /> Log income</button>}>
        <div className="mb-3 grid grid-cols-2 border-y border-slate-100">
          <Figure i={0} label="Received" value={money(receivedIn(plan, month))} tone="text-emerald-700" />
          <Figure i={1} label="Expected" value={money(expectedIncome(plan, month))} sub={onlyHand ? "not counted" : undefined} />
        </div>
        {monthIncome.length ? <ul className="divide-y divide-slate-100">{monthIncome.map((e) => <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm" data-testid="budget-income-row">
          <button type="button" onClick={() => setIncome({ ...e })} aria-label="Edit this income" className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="w-14 shrink-0 text-xs tabular-nums text-slate-500">{day(e.date)}</span>
          <span className="min-w-0 flex-1"><span className="block truncate"><span className="font-medium text-slate-900">{e.note || plan.sources.find((s) => s.id === e.sourceId)?.name || KIND_WORD[e.kind]}</span><span className="text-xs text-slate-500"> · {KIND_WORD[e.kind]}</span></span>
            {isMoved(e) && <span className="block text-xs text-slate-500" data-testid="budget-income-moved-in">Came {day(e.date)}, counted in {monthWord(month)}</span>}</span>
          <span className="font-semibold tabular-nums text-emerald-700">+{money(e.amount)}</span></button>
          {lateInMonth(e) && <button type="button" onClick={() => countIn(e, nextMonth)} className="shrink-0 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-100" data-testid="budget-income-count-next">Count in {monthWord(nextMonth)}</button>}
          <button type="button" onClick={() => { setMoney((m) => ({ ...m, incomeLog: m.incomeLog.filter((x) => x.id !== e.id) })); say("Removed"); }} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${money(e.amount)} from ${day(e.date)}`} data-testid="budget-income-delete"><Trash2 size={15} /></button>
        </li>)}</ul> : <p className="text-sm text-slate-500">{movedOut.length ? `Nothing counted in ${monthWord(month)}.` : "Nothing logged yet. Log paychecks, tips, gig pay and bonuses as they come in."}</p>}
        {movedOut.length > 0 && <div className="mt-3 rounded-2xl bg-slate-50 p-3" data-testid="budget-income-moved-out">
          <p className="text-xs font-semibold text-slate-500">Came in {monthWord(month)}, counted in another month</p>
          <ul className="mt-1 divide-y divide-slate-100">{movedOut.map((e) => <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="w-14 shrink-0 text-xs tabular-nums text-slate-500">{day(e.date)}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-700">{e.note || plan.sources.find((s) => s.id === e.sourceId)?.name || KIND_WORD[e.kind]}</span><span className="block text-xs text-slate-500">Counts in {monthWord(incomeMonth(e))} · {money(e.amount)}</span></span>
            <button type="button" onClick={() => countIn(e, month)} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100">Count in {monthWord(month)}</button>
          </li>)}</ul>
        </div>}
      </Panel>
    </div>
    <div className="space-y-5">
      {hasTips && <Panel title="Tips by week" right={<span className="text-right text-xs text-slate-500">This week <b className="text-base font-semibold tabular-nums text-slate-900">{money(tw.weeks[tw.weeks.length - 1]?.total || 0)}</b>{tw.average > 0 && <><br />Usual week {money(tw.average)}</>}</span>}>
        <div className="flex items-end gap-2" role="img" aria-label={`Tips for the last ${tw.weeks.length} weeks`}>{tw.weeks.map((w, i) => <div key={w.start} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-medium tabular-nums text-slate-500">{w.total ? `$${Math.round(w.total)}` : ""}</span>
          <span className="flex h-28 w-full items-end"><span className={`block w-full rounded-t-md ${i === tw.weeks.length - 1 ? "bg-[#6e5ae0]" : "bg-violet-200"}`} style={{ height: `${Math.max(3, (w.total / maxTip) * 100)}%` }} /></span>
          <span className="text-[10px] text-slate-500">{day(w.start)}</span>
        </div>)}</div>
        <button type="button" onClick={() => setIncome({ kind: "tips", date: inMonth })} className={soft + " mt-4 w-full"}><Plus size={16} /> Log tonight's tips</button>
      </Panel>}
      <Panel title="Income sources" right={<button type="button" onClick={() => setSource({ id: makeId(), name: "", kind: "paycheck", frequency: "biweekly", amount: 0, days: [], anchor: today })} className={soft} data-testid="budget-source-add"><Plus size={15} /> Add</button>}>
        {view.plan.sources.length ? <ul className="divide-y divide-slate-100">{view.plan.sources.map((s) => <li key={s.id} className="flex items-center gap-3 py-3 text-sm" data-testid="budget-source">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-violet-50 text-violet-700">{s.kind === "tips" ? <HandCoins size={16} /> : s.kind === "paycheck" ? <Wallet size={16} /> : <CircleDollarSign size={16} />}</span>
          <button type="button" onClick={() => setSource({ ...s })} className="min-w-0 flex-1 text-left"><span className="block truncate font-semibold text-slate-900">{s.name}</span><span className="block text-xs text-slate-500">{sourceLine(s, month)}</span></button>
          <span className="font-semibold tabular-nums">{money(expectedFrom(s, month))}</span>
          <button type="button" onClick={() => setSource({ ...s })} aria-label={`Edit ${s.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-violet-50 hover:text-violet-700"><Pencil size={15} /></button>
          <button type="button" onClick={() => { if (confirmed(`Remove "${s.name}" from your income? Money already logged from it stays.`)) { editThisMonth((v) => ({ ...v, sources: v.sources.filter((x) => x.id !== s.id) })); say(`${s.name} removed`); } }} aria-label={`Remove ${s.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" data-testid="budget-source-delete"><Trash2 size={15} /></button>
        </li>)}</ul> : <p className="text-sm text-slate-500">{family.income > 0 ? `Using ${money(family.income)} a month from before. Add how you get paid for a real plan.` : "Add how you get paid: a paycheck, tips, gig money or anything else."}</p>}
        <div className="mt-5 border-t border-slate-100 pt-4" data-testid="money-in">
          <div className="flex items-center justify-between gap-3">
            <div><h3 className="text-sm font-semibold text-slate-900">Money in</h3><p className="text-xs text-slate-500">Money you already have: cash, checking, savings you can spend. It counts toward what's left.</p></div>
            <button type="button" onClick={() => setHeld({ id: makeId(), name: "", amount: 0 })} className={soft} data-testid="money-in-add"><Plus size={15} /> Add</button>
          </div>
          {plan.onHand.length > 0 && <ul className="mt-2 divide-y divide-slate-100">{plan.onHand.map((o) => o.bank ? <li key={o.id} className="flex items-center gap-3 py-2.5 text-sm" data-testid="money-in-bank">
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-900">{o.name}</span><span className="block text-xs text-slate-500">{!o.month || o.month === today.slice(0, 7) ? "From your bank · updates by itself" : movedIn?.to === o.month && movedIn.from === today.slice(0, 7) ? `From your bank · ${monthWord(movedIn.from)}'s balance, counted here · updates by itself` : `From your bank · its balance in ${new Date(`${o.month}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" })}`}</span></span>
            <span className={`font-semibold tabular-nums ${o.amount < 0 ? "text-rose-600" : "text-emerald-700"}`}>{money(o.amount)}</span>
          </li> : <li key={o.id} className="flex items-center gap-3 py-2.5 text-sm" data-testid="money-in-row">
            <button type="button" onClick={() => setHeld({ ...o })} className="min-w-0 flex-1 truncate text-left font-semibold text-slate-900">{o.name}</button>
            <span className="font-semibold tabular-nums text-emerald-700">{money(o.amount)}</span>
            <button type="button" onClick={() => setHeld({ ...o })} aria-label={`Edit ${o.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-violet-50 hover:text-violet-700"><Pencil size={15} /></button>
            <button type="button" onClick={() => { setMoney((m) => ({ ...m, onHand: m.onHand.filter((x) => x.id !== o.id) })); say(`${o.name} removed`); }} aria-label={`Remove ${o.name}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></button>
          </li>)}</ul>}
          {plan.onHand.length > 0 && <p className="mt-2 flex justify-between text-sm font-semibold text-slate-900"><span>Total on hand</span><span className="tabular-nums" data-testid="money-in-total">{money(onHandTotal(plan))}</span></p>}
          {movedIn?.from === month ? <div className="mt-3 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 text-sm" data-testid="money-in-moved-away">
            <span className="min-w-0 flex-1 text-slate-600">{label}'s money in counts in {monthWord(movedIn.to)}{isNow ? ", and your bank's balance keeps going there this month" : ""}.</span>
            <button type="button" onClick={() => moveIn(movedIn.to, month)} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100">Count in {monthWord(month)}</button>
          </div> : movedIn?.to === month ? <div className="mt-3 flex items-center gap-3 rounded-2xl bg-violet-50 p-3 text-sm" data-testid="money-in-moved-here">
            <span className="min-w-0 flex-1 text-violet-900">Money in from {monthWord(movedIn.from)} counts here.</span>
            <button type="button" onClick={() => moveIn(month, movedIn.from)} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100">Count in {monthWord(movedIn.from)}</button>
          </div> : isNow && plan.onHand.length > 0 && <div className="mt-3 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 text-sm" data-testid="money-in-move">
            <span className="min-w-0 flex-1 text-slate-600">Paid early for next month? Count this money in {monthWord(nextMonth)} instead.</span>
            <button type="button" onClick={() => moveIn(month, nextMonth)} className="shrink-0 rounded-full bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700" data-testid="money-in-count-next">Count in {monthWord(nextMonth)}</button>
          </div>}
        </div>
      </Panel>
    </div>
  </div>;

  // Goals
  const goalsTab = <div className="space-y-4">
    <div className="flex justify-end"><button type="button" onClick={() => setGoal({ id: makeId(), name: "", kind: "save", target: 0, start: 0, due: "", monthly: 0, color: "#6e5ae0" })} className={primary}><Plus size={16} /> New goal</button></div>
    {plan.goals.length ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{plan.goals.map((g) => {
      const gp = goalProgress(plan, g, today);
      return <section key={g.id} className="rounded-[1.5rem] border border-[#e7e8f0] bg-white p-5 shadow-[0_8px_28px_#17152b08]" data-testid="budget-goal">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white" style={{ background: g.color }}>{g.kind === "debt" ? <Receipt size={19} /> : <PiggyBank size={19} />}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-base font-semibold text-slate-900">{g.name}</p><p className="text-[13px] text-slate-500">{g.kind === "debt" ? "Paying off" : "Saving"}{g.monthly ? ` · ${money(g.monthly)} a month` : ""}</p></div>
          <button type="button" onClick={() => setGoal({ ...g })} aria-label={`Edit ${g.name}`} className="rounded-lg p-1.5 text-slate-400 hover:text-violet-600"><Pencil size={15} /></button>
        </div>
        <p className="mt-4 text-[28px] font-semibold leading-none tabular-nums tracking-tight text-slate-900">{money(gp.saved)}<span className="text-base font-medium text-slate-500"> of {money(g.target)}</span></p>
        <div className="mt-3"><Bar value={gp.saved} max={g.target || 1} color={g.color} /></div>
        <p className="mt-2 text-xs text-slate-500">{gp.percent}% · {gp.left ? `${money(gp.left)} to go` : "Reached"}{gp.finish && gp.left ? ` · done by ${fromDay(`${gp.finish}-01`).toLocaleDateString(undefined, { month: "short", year: "numeric" })}` : ""}</p>
        {g.due && gp.left > 0 && <p className={`mt-1 text-xs font-medium ${gp.onTrack ? "text-emerald-700" : "text-amber-700"}`}>{gp.onTrack ? "On track" : `Needs ${money(gp.needed)} a month`} for {day(g.due)}</p>}
        <div className="mt-4 flex gap-2"><button type="button" onClick={() => setMoving({ goal: g, out: false })} className={soft + " flex-1"}><ArrowUpRight size={15} /> {g.kind === "debt" ? "Pay" : "Add"}</button>
          <button type="button" onClick={() => setMoving({ goal: g, out: true })} className={plain}><ArrowDownRight size={15} /> {g.kind === "debt" ? "Undo" : "Take out"}</button></div>
      </section>;
    })}</div> : <Empty icon={<Target size={24} />} title="No goals yet" action={<button type="button" onClick={() => setGoal({ id: makeId(), name: "Emergency fund", kind: "save", target: 1000, start: 0, due: "", monthly: 0, color: "#6e5ae0" })} className={soft}><Plus size={16} /> Start an emergency fund</button>}>Save for something, or pay down a debt. Bonuses and big tip weeks are a great place to start.</Empty>}
  </div>;

  // Insights
  const hist = monthsBack(family.money, family.bills as PlanBill[], family.expenses, month);
  const top = Math.max(1, ...hist.flatMap((h) => [h.income, h.spent + h.bills]));
  const catsTotal = cats.reduce((t, c) => t + c.spent, 0) || 1;
  const PALETTE = ["#6e5ae0", "#0ea5e9", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#14b8a6", "#f97316"];
  const insights = <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
    <Panel title={<>Money in and out <span className="text-sm font-normal text-slate-500">· last 6 months</span></>}>
      <div className="flex h-48 items-end gap-3" role="img" aria-label="Income and spending by month">{hist.map((h) => <div key={h.month} className="flex flex-1 flex-col items-center gap-1.5">
        <div className="flex h-40 w-full items-end justify-center gap-1">
          <span className="w-1/2 max-w-[18px] rounded-t-md bg-emerald-600" style={{ height: `${(h.income / top) * 100}%` }} title={`In ${money(h.income)}`} />
          <span className="w-1/2 max-w-[18px] rounded-t-md bg-[#6e5ae0]" style={{ height: `${((h.spent + h.bills) / top) * 100}%` }} title={`Out ${money(h.spent + h.bills)}`} />
        </div>
        <span className="text-[11px] text-slate-500">{fromDay(`${h.month}-01`).toLocaleDateString(undefined, { month: "short" })}</span>
      </div>)}</div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Money in (logged)</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#6e5ae0]" /> Bills + spending</span></div>
    </Panel>
    <Panel title={`Where it went in ${label}`}>
      {cats.some((c) => c.spent > 0) ? <>
        <div className="mb-4 flex h-3 gap-0.5 overflow-hidden rounded-full">{cats.filter((c) => c.spent > 0).map((c, i) => <span key={c.id || "o"} style={{ width: `${(c.spent / catsTotal) * 100}%`, background: PALETTE[i % PALETTE.length] }} title={c.name} />)}</div>
        <ul className="space-y-2">{cats.filter((c) => c.spent > 0).map((c, i) => <li key={c.id || "o"} className="flex items-center gap-2.5 text-sm"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} /><span className="min-w-0 flex-1 truncate font-medium text-slate-900">{c.name}</span><span className="text-xs font-bold text-slate-500">{Math.round((c.spent / catsTotal) * 100)}%</span><span className="w-20 text-right font-semibold tabular-nums">{money(c.spent)}</span></li>)}</ul>
      </> : <p className="text-sm text-slate-500">Log some spending to see where your money goes.</p>}
    </Panel>
    <Panel title="How the plan adds up" className="xl:col-span-2">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{[["Coming in", pic.income], ["Bills", pic.billsOwed], ["Spending limits", pic.budgeted], ["Goals", pic.goals], ["Cushion", plan.cushion]].map(([k, v]) =>
        <div key={k as string} className="rounded-2xl bg-slate-50 p-3.5"><p className="text-[13px] text-slate-500">{k}</p><p className="text-lg font-semibold tabular-nums">{money(v as number)}</p>{k !== "Coming in" && pic.income > 0 && <p className="text-[11px] font-semibold text-slate-500">{Math.round(((v as number) / pic.income) * 100)}% of income</p>}</div>)}</div>
      <button type="button" onClick={exportCsv} className={plain + " mt-4"}><Download size={15} /> Download {label} as a spreadsheet (CSV)</button>
    </Panel>
  </div>;

  return <IosPage accent={BUDGET_ACCENT} testId="budget-app">
    <style>{`.ios .bud-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ios .bud-field{height:44px;border-radius:10px;background:var(--card);border:0;padding:0 12px;font-size:17px;width:100%;min-width:0;color:var(--label)}.ios .bud-inline{flex:1;min-width:0;border:0;background:transparent;font-size:17px;color:var(--label);padding:2px 0;outline:none}.ios .bud-inline:focus{background:var(--fill);border-radius:6px}.ios [data-testid=budget-debts]{padding:12px 16px 0}`}</style>
    {copying && <MonthCopy family={family} setFamily={setFamily} month={month} now={today.slice(0, 7)} makeId={makeId} say={say} onClose={() => setCopying(false)} onDone={(to) => { setCopying(false); setMonth(to); }} />}
    <IosLarge title="Budget & bills" sub={<span style={{ display: "inline-flex", alignItems: "center", gap: 4 }} role="group" aria-label="Month">
      <button type="button" onClick={() => shift(-1)} aria-label="Previous month" style={{ color: "var(--sec)", display: "flex" }}><ChevronLeft size={17} /></button>
      <button type="button" onClick={() => setMonth(today.slice(0, 7))} title={isNow ? undefined : "Back to this month"} style={{ color: isNow ? "var(--sec)" : "var(--a)" }} data-testid="budget-month">{label}</button>
      <button type="button" onClick={() => shift(1)} aria-label="Next month" style={{ color: "var(--sec)", display: "flex" }}><ChevronRight size={17} /></button></span>}
      actions={<IosCircle label="Log spending or income" onClick={() => setLogging(true)} testId="budget-log"><Plus size={20} /></IosCircle>} />
    <IosTabs value={inMore ? ("" as Tab) : shown} onChange={go} label="Budget" tabs={TABS.map(([id, name]) => ({ id, label: name, testId: `budget-tab-${id}` }))} />

    {/* New bank purchases to confirm or deny, where a purchase notification opens (Dec 11, 2026). */}
    <div style={{ padding: "0 16px" }}><BankReview family={family} setFamily={setFamily} billsFor={billsFor} say={say} /></div>

    {!plan.setUp && <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard testId="budget-start">
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}><IosTile color="var(--a)" size={40} radius={12}><Wallet size={19} /></IosTile>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 600 }}>Set up a budget around how you get paid</div><div style={{ fontSize: 13, color: "var(--sec)" }}>Paychecks, the 1st and 15th, tips, gigs and rent paid in parts. About two minutes.</div></div></div>
      <div style={{ marginTop: 12 }}><IosButton onClick={() => setSetup(true)} testId="budget-start-button">Start</IosButton></div>
    </IosCard></div>}

    {undo && <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard testId="budget-undo">
      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15 }}><Check size={18} color="var(--green)" /><span style={{ flex: 1 }}>Your budget is set up.{undo.bills.length > bills.length ? ` ${undo.bills.length - bills.length} bill${undo.bills.length - bills.length === 1 ? " was" : "s were"} turned off.` : ""}</span></div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}><IosPill onClick={() => { setFamily((f) => ({ ...f, ...undo })); setUndo(null); say("Put back the way it was"); }}><Undo2 size={14} /> Undo setup</IosPill><IosPill onClick={() => setUndo(null)}>OK</IosPill></div>
    </IosCard></div>}

    <div role="tabpanel">
      {shown === "overview" && overview}
      {shown === "bills" && billsTab}
      {shown === "spending" && spending}
      {shown === "debts" && <DebtsTab plan={family.money} setPlan={(fn) => setFamily((f) => ({ ...f, money: fn(f.money) }))} today={today} makeId={makeId} />}
      {inMore && <>
        <div style={{ padding: "10px 16px 0" }}><button type="button" onClick={() => go("overview")} style={{ color: "var(--a)", fontSize: 17, display: "inline-flex", alignItems: "center" }}><ChevronLeft size={22} strokeWidth={2.4} />Budget</button></div>
        <div className="bud-legacy" style={{ padding: "8px 16px 0" }}>
          {shown === "paychecks" && paychecks}
          {shown === "income" && incomeTab}
          {shown === "goals" && goalsTab}
          {shown === "insights" && insights}
        </div>
      </>}
    </div>

    {logging && <Modal title={`Log for ${label}`} eyebrow="Budget & bills" onClose={() => setLogging(false)}>
      <div className="ios" style={{ margin: 0, padding: 0, background: "transparent" }}>{spendForm}</div>
      <button type="button" onClick={() => { setLogging(false); setIncome({ kind: plan.sources.some((s) => s.kind === "tips") ? "tips" : "pay", date: inMonth }); }} className={plain + " mt-4 w-full"}><HandCoins size={16} /> Log income instead</button>
    </Modal>}
    {setup && <BudgetSetup family={family} today={today} makeId={makeId} onDone={doneSetup} onClose={closeSetup} />}
    {recurring && <BudgetSetup family={family} today={today} makeId={makeId} onDone={doneSetup} onClose={() => setRecurring(false)} onBills={saveRecurring} />}
    {editBill && <BillEditor bill={editBill} isNew={!bills.some((b) => b.id === editBill.id)} oneOff={oneOff(editBill)} monthLabel={label} onClose={() => setEditBill(null)}
      onSave={(b, every) => { if (every) setFamily((f) => ({ ...f, ...billEveryMonth({ money: f.money, bills: f.bills as PlanBill[] }, b) })); else editThisMonth((v) => ({ ...v, bills: v.bills.some((x) => x.id === b.id) ? v.bills.map((x) => (x.id === b.id ? b : x)) : [...v.bills, b] })); setEditBill(null); say(every ? "Bill saved for every month" : `Bill saved for ${label}`); }}
      onDelete={(b) => { if (confirmed(`Remove the bill "${b.name}" from ${label}? Other months keep it.`)) { editThisMonth((v) => ({ ...v, bills: v.bills.filter((x) => x.id !== b.id) })); setEditBill(null); say(`Bill removed from ${label}`); } }} />}
    {paying && <PayDialog bill={paying.bill} status={billStatus(plan, paying.bill, month, ref)} month={label} today={inMonth} onClose={() => setPaying(null)}
      onPay={(amount, date, pending) => { pay(paying.bill, amount, date, pending); setPaying(null); }} onUndo={() => { unpay(paying.bill); setPaying(null); }} onClear={() => { clear(paying.bill); setPaying(null); }} />}
    {income && <IncomeDialog start={income} sources={view.plan.sources} goals={plan.goals} today={today} onClose={() => setIncome(null)}
      onDelete={income.id ? () => { setMoney((m) => ({ ...m, incomeLog: m.incomeLog.filter((x) => x.id !== income.id) })); setIncome(null); say("Removed"); } : undefined}
      onSave={(e, toGoal) => {
        const row: IncomeEntry = { id: income.id || makeId(), sourceId: e.sourceId || "", date: e.date, amount: cents(e.amount), kind: e.kind, note: e.note, ...(e.month && e.month !== e.date.slice(0, 7) ? { month: e.month } : {}) };
        setMoney((m) => ({ ...m, incomeLog: (m.incomeLog.some((x) => x.id === row.id) ? m.incomeLog.map((x) => (x.id === row.id ? row : x)) : [...m.incomeLog, row]).slice(-4000),
          goalMoves: toGoal ? [...m.goalMoves, { id: makeId(), goalId: toGoal.goalId, amount: cents(toGoal.amount), date: e.date }] : m.goalMoves }));
        setIncome(null); say(`${money(e.amount)} ${income.id ? "saved" : "logged"}${toGoal ? `, ${money(toGoal.amount)} to ${plan.goals.find((g) => g.id === toGoal.goalId)?.name}` : ""}`);
      }} />}
    {held && <OnHandDialog start={held} onClose={() => setHeld(null)}
      onSave={(o) => { const mine = { ...o, month: o.month ?? month }; setMoney((m) => ({ ...m, onHand: (m.onHand.some((x) => x.id === o.id) ? m.onHand.map((x) => (x.id === o.id ? mine : x)) : [...m.onHand, mine]).slice(-400) })); setHeld(null); say(`${o.name} saved`); }} />}
    {source && <SourceEditor start={source} isNew={!view.plan.sources.some((x) => x.id === source.id)} month={month} onClose={() => setSource(null)}
      onSave={(s2) => { editThisMonth((v) => ({ ...v, sources: v.sources.some((x) => x.id === s2.id) ? v.sources.map((x) => (x.id === s2.id ? s2 : x)) : [...v.sources, s2] }), true); setSource(null); say(`${s2.name} saved`); }}
      onDelete={(s2) => { if (confirmed(`Remove "${s2.name}" from your income? Money already logged from it stays.`)) { editThisMonth((v) => ({ ...v, sources: v.sources.filter((x) => x.id !== s2.id) })); setSource(null); } }} />}
    {editExpense && <ExpenseEditor start={editExpense} categories={budget} billsFor={billsFor} onClose={() => setEditExpense(null)}
      onSave={(x, lines) => {
        const real = lines.filter((l) => l.amount > 0.004);
        // One part, still a category: an ordinary edit. Otherwise the parts go where they say.
        if (real.length === 1 && !real[0].to.startsWith("bill:") && !x.id.startsWith("bank-")) setFamily((f) => ({ ...f, expenses: f.expenses.map((e) => (e.id === x.id ? { ...x, categoryId: real[0].to } : e)) }));
        else setFamily((f) => splitSpending(f, x, real));
        setEditExpense(null);
        haptic("success");
        say(real.some((l) => l.to.startsWith("bill:")) ? `Saved · ${real.filter((l) => l.to.startsWith("bill:")).map((l) => `${money(l.amount)} off ${bills.find((b) => b.id === l.to.slice(5))?.name ?? "the bill"}`).join(", ")}` : "Saved");
      }}
      onDelete={(x) => { setFamily((f) => ({ ...f, expenses: f.expenses.filter((e) => e.id !== x.id) })); setEditExpense(null); say("Removed"); }} />}
    {settings && <SettingsDialog style={plan.style} cushion={plan.cushion} carry={!!plan.carryBills} onClose={() => setSettings(false)} onRedo={() => { setSettings(false); setSetup(true); }} onBills={() => { setSettings(false); setRecurring(true); }}
      onSave={(style, cushion, carry) => { setMoney((m) => ({ ...m, style, cushion, carryBills: carry || undefined })); setSettings(false); say("Settings saved"); }} />}
    {goal && <GoalEditor goal={goal} isNew={!plan.goals.some((g) => g.id === goal.id)} onClose={() => setGoal(null)}
      onSave={(g) => { setMoney((m) => ({ ...m, goals: m.goals.some((x) => x.id === g.id) ? m.goals.map((x) => (x.id === g.id ? g : x)) : [...m.goals, g] })); setGoal(null); say("Goal saved"); }}
      onDelete={(g) => { if (confirmed(`Delete the goal "${g.name}"?`)) { setMoney((m) => ({ ...m, goals: m.goals.filter((x) => x.id !== g.id), goalMoves: m.goalMoves.filter((x) => x.goalId !== g.id) })); setGoal(null); } }} />}
    {moving && <AmountDialog title={moving.out ? `${moving.goal.kind === "debt" ? "Undo a payment on" : "Take money out of"} ${moving.goal.name}` : `${moving.goal.kind === "debt" ? "Pay toward" : "Add to"} ${moving.goal.name}`}
      start={moving.out ? 0 : moving.goal.monthly} onClose={() => setMoving(null)}
      onSave={(amount) => { setMoney((m) => ({ ...m, goalMoves: [...m.goalMoves, { id: makeId(), goalId: moving.goal.id, amount: cents(moving.out ? -amount : amount), date: inMonth }] })); setMoving(null); say("Goal updated"); }} />}
  </IosPage>;
}

// ───────── Dialogs ─────────
function BillEditor({ bill, isNew, oneOff, monthLabel, onSave, onDelete, onClose }: { bill: PlanBill; isNew: boolean; oneOff: boolean; monthLabel: string; onSave: (b: PlanBill, every: boolean) => void; onDelete: (b: PlanBill) => void; onClose: () => void }) {
  const [b, setB] = useState(bill);
  const [split, setSplit] = useState(!!bill.parts);
  /** A new bill repeats every month by default; "just this month" is a one-off cost for the month being looked at.
   *  A one-off can be made recurring later (Dec 7, 2026). */
  const [every, setEvery] = useState(isNew || !oneOff);
  const askOften = isNew || oneOff;
  const [parts, setParts] = useState(() => bill.parts ?? [{ day: 1, amount: cents(bill.amount / 2) }, { day: 15, amount: cents(bill.amount - cents(bill.amount / 2)) }]);
  const partSum = cents(parts.reduce((t, p) => t + p.amount, 0));
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!b.name.trim()) return;
    const amount = split ? partSum : Math.max(0, Number(b.amount) || 0);
    const cleanParts = split ? parts.filter((p) => p.amount > 0).map((p) => ({ day: Math.min(31, Math.max(1, Math.round(p.day) || 1)), amount: cents(p.amount) })).sort((x, y) => x.day - y.day) : [];
    const { parts: _drop, ...rest } = b;
    onSave({ ...rest, name: b.name.trim().slice(0, 80), amount, dueDay: cleanParts.length > 1 ? cleanParts[cleanParts.length - 1].day : Math.min(31, Math.max(1, Math.round(Number(b.dueDay)) || 1)), ...(cleanParts.length > 1 ? { parts: cleanParts } : {}) }, askOften ? every : false);
  };
  return <Modal title={isNew ? "Add a bill" : "Edit bill"} eyebrow="Budget" onClose={onClose}>
    <form onSubmit={save} className="space-y-4">
      <Label text="Bill"><input autoFocus required maxLength={80} value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} className={inputClass} placeholder="Rent" /></Label>
      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5"><span className="text-sm font-semibold">Pay it in parts (like the 1st and 15th)</span><Toggle on={split} label="Pay in parts" onChange={setSplit} /></div>
      {split ? <div className="space-y-2">
        {parts.map((p, i) => <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Label text={`Part ${i + 1}: day`}><input type="number" min={1} max={31} value={p.day} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, day: Number(e.target.value) } : x)))} className={inputClass} /></Label>
          <Label text="Amount"><input type="number" min={0} step="0.01" value={p.amount || ""} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x)))} className={inputClass} placeholder="$" /></Label>
          {parts.length > 2 ? <button type="button" onClick={() => setParts(parts.filter((_, j) => j !== i))} className="mb-1 rounded-lg p-2 text-slate-400 hover:text-rose-500" aria-label="Remove part"><Trash2 size={16} /></button> : <span className="w-8" />}
        </div>)}
        {parts.length < 4 && <button type="button" onClick={() => setParts([...parts, { day: 28, amount: 0 }])} className={plain}><Plus size={15} /> Add a part</button>}
        <p className="text-sm font-bold text-slate-700">Total: {money(partSum)} a month</p>
      </div> : <div className="grid grid-cols-2 gap-4">
        <Label text="Amount"><input type="number" min={0} step="0.01" value={b.amount || ""} onChange={(e) => setB({ ...b, amount: Number(e.target.value) })} className={inputClass} placeholder="$" /></Label>
        <Label text="Due on day"><input type="number" min={1} max={31} value={b.dueDay} onChange={(e) => setB({ ...b, dueDay: Number(e.target.value) })} className={inputClass} /></Label>
      </div>}
      {askOften && <div className="space-y-1.5" role="radiogroup" aria-label="How often">
        <p className="text-xs font-bold text-slate-600">How often</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" role="radio" aria-checked={every} onClick={() => setEvery(true)} className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${every ? "border-[#6e5ae0] bg-[#f3f1ff] text-[#4c3fb0]" : "border-slate-200 text-slate-600"}`}>Every month</button>
          <button type="button" role="radio" aria-checked={!every} onClick={() => setEvery(false)} className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${!every ? "border-[#6e5ae0] bg-[#f3f1ff] text-[#4c3fb0]" : "border-slate-200 text-slate-600"}`}>Just {monthLabel}</button>
        </div>
        <p className="text-[11px] text-slate-500">{every ? "Counted in every month, now and later." : `A one-off cost, counted only in ${monthLabel}.`}</p>
      </div>}
      <Label text="Type (optional)"><input maxLength={40} value={b.category} onChange={(e) => setB({ ...b, category: e.target.value })} className={inputClass} placeholder="Housing, utilities, subscription…" list="bill-types" /></Label>
      <datalist id="bill-types">{["Housing", "Utilities", "Phone & internet", "Insurance", "Car", "Subscription", "Childcare", "Loan"].map((t) => <option key={t} value={t} />)}</datalist>
      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5"><span className="text-sm font-semibold">Paid automatically (autopay)</span><Toggle on={b.autopay} label="Autopay" onChange={(on) => setB({ ...b, autopay: on })} /></div>
      <Label text="After I pay it">
        <select value={b.pendsAs || ""} onChange={(e) => { const v = e.target.value as PendingKind | ""; const { pendsAs: _o, ...rest } = b; setB(v ? { ...rest, pendsAs: v } : rest); }} className={inputClass} data-testid="bill-pends-as">
          <option value="">It's paid right away</option>
          {PENDING_KINDS.map((k) => <option key={k} value={k}>Pending: {PENDING_LABEL[k].toLowerCase()}</option>)}
        </select>
      </Label>
      {b.pendsAs && <p className="-mt-2 text-[11px] text-slate-500">Paying it marks it pending ({PENDING_SHORT[b.pendsAs].toLowerCase()}) until you tap Cleared. Pending isn't past due.</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <button type="submit" className={primary + " flex-1 px-5"}><Check size={17} /> Save bill</button>
        <button type="button" onClick={onClose} className={plain}>Cancel</button>
        {!isNew && <button type="button" onClick={() => onDelete(b)} className={danger} aria-label="Delete bill"><Trash2 size={17} /></button>}
      </div>
    </form>
  </Modal>;
}

function PayDialog({ bill, status, month, today, onPay, onUndo, onClear, onClose }: { bill: PlanBill; status: ReturnType<typeof billStatus>; month: string; today: string; onPay: (amount: number, date: string, pending?: PendingKind) => void; onUndo: () => void; onClear: () => void; onClose: () => void }) {
  const [amount, setAmount] = useState(String(status.nextAmount || status.left));
  const [date, setDate] = useState(today);
  const [pending, setPending] = useState<PendingKind | "">(bill.pendsAs || "");
  const options = [...new Set([status.nextAmount, status.left].filter((x) => x > 0))];
  return <Modal title={`Pay ${bill.name}`} eyebrow={month} onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); const n = Number(amount); if (n > 0) onPay(n, date, pending || undefined); }} className="space-y-4">
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center text-xs font-bold ring-1 ring-slate-200">
        <div><p className="text-slate-500">Owed</p><p className="text-base font-semibold tabular-nums">{money(status.owed)}</p></div>
        <div><p className="text-slate-500">Paid</p><p className="text-base font-semibold tabular-nums text-emerald-700">{money(status.paid)}</p></div>
        <div><p className="text-slate-500">Left</p><p className="text-base font-semibold tabular-nums">{money(status.left)}</p></div>
      </div>
      {status.carried > 0 && <p className="text-xs font-semibold text-rose-700">Includes {money(status.carried)} still owed from last month.</p>}
      {status.pending > 0 && <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900"><span>{money(status.pending)} pending{status.pendingKind ? ` · ${PENDING_LABEL[status.pendingKind].toLowerCase()}` : ""}</span><button type="button" onClick={onClear} className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-200">Cleared</button></div>}
      <div className="flex flex-wrap gap-2">{options.map((o) => <button key={o} type="button" onClick={() => setAmount(String(o))} className={`min-h-10 rounded-xl px-3 text-sm font-bold ${Number(amount) === o ? "bg-violet-600 text-white" : "bg-violet-50 text-violet-700"}`}>{o === status.left ? "All of it" : "This part"} · {money(o)}</button>)}</div>
      <div className="grid grid-cols-2 gap-3">
        <Label text="Amount paid"><input autoFocus type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} /></Label>
        <Label text="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} /></Label>
      </div>
      <Label text="Has it cleared?">
        <select value={pending} onChange={(e) => setPending(e.target.value as PendingKind | "")} className={inputClass} data-testid="pay-pending">
          <option value="">Yes, it's out of my account</option>
          {PENDING_KINDS.map((k) => <option key={k} value={k}>Pending: {PENDING_LABEL[k].toLowerCase()}</option>)}
        </select>
      </Label>
      <p className="text-xs leading-5 text-slate-500">Paying less is fine: the rest stays due, and if it isn't paid by the end of the month it carries into next month.</p>
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <button type="submit" className={primary + " flex-1"}><Check size={17} /> Record payment</button>
        {status.paid > 0 && <button type="button" onClick={onUndo} className={plain}><Undo2 size={15} /> Undo payments</button>}
      </div>
    </form>
  </Modal>;
}

function IncomeDialog({ start, sources, goals, today, onSave, onDelete, onClose }: { start: Partial<IncomeEntry>; sources: IncomeSource[]; goals: Goal[]; today: string;
  onSave: (e: { kind: IncomeEntry["kind"]; sourceId?: string; amount: number; date: string; note: string; month?: string }, toGoal: { goalId: string; amount: number } | null) => void; onDelete?: () => void; onClose: () => void }) {
  const editing = !!start.id;
  const [kind, setKind] = useState<IncomeEntry["kind"]>(start.kind || "pay");
  const [sourceId, setSourceId] = useState(start.sourceId || sources.find((s) => s.kind === (kind === "pay" ? "paycheck" : kind))?.id || "");
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : "");
  const [date, setDate] = useState(start.date || today);
  const [note, setNote] = useState(start.note || "");
  // The month it counts in: the month it came (the usual), the next one (pay that came early) or the one before.
  const [shift, setShift] = useState(start.month && start.date ? (start.month > start.date.slice(0, 7) ? 1 : -1) : 0);
  const cameIn = (date || today).slice(0, 7);
  const countsIn = shiftMonth(cameIn, shift);
  const mWord = (m: string) => fromDay(`${m}-01`).toLocaleDateString(undefined, { month: "long" });
  const [goalId, setGoalId] = useState("");
  const [goalAmount, setGoalAmount] = useState("");
  const scheduled = sources.filter((s) => s.kind !== "tips");
  return <Modal title={editing ? "Edit income" : "Log income"} eyebrow="Budget" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); const n = Number(amount); if (!(n > 0)) return; onSave({ kind, sourceId, amount: n, date, note: note.trim().slice(0, 120), ...(shift ? { month: countsIn } : {}) }, goalId && Number(goalAmount) > 0 ? { goalId, amount: Number(goalAmount) } : null); }} className="space-y-4">
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1">{(["pay", "tips", "bonus", "other"] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setSourceId(sources.find((s) => s.kind === (k === "pay" ? "paycheck" : k))?.id || ""); }}
        className={`min-h-10 rounded-xl text-sm font-bold ${kind === k ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}>{KIND_WORD[k]}</button>)}</div>
      <div className="grid grid-cols-2 gap-3">
        <Label text="Amount"><input autoFocus type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} placeholder="$" /></Label>
        <Label text="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} /></Label>
      </div>
      {(kind === "pay" || kind === "other") && scheduled.length > 0 && <Label text="From"><select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className={inputClass}>{scheduled.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="">Somewhere else</option></select></Label>}
      <div data-testid="budget-income-counts-in">
        <p className="mb-1.5 text-sm font-semibold text-slate-700">Counts in</p>
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1">{[-1, 0, 1].map((n) => <button key={n} type="button" aria-pressed={shift === n} onClick={() => setShift(n)}
          className={`min-h-10 rounded-xl text-sm font-bold ${shift === n ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}>{mWord(shiftMonth(cameIn, n))}</button>)}</div>
        <p className="mt-1.5 text-xs text-slate-500">{shift === 1 ? `Came early: it counts toward ${mWord(countsIn)}'s budget, not ${mWord(cameIn)}'s.` : shift === -1 ? `Came late: it counts toward ${mWord(countsIn)}'s budget.` : "Paid early for a holiday? Pick next month."}</p>
      </div>
      <Label text="Note (optional)"><input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder={kind === "tips" ? "Friday double" : kind === "bonus" ? "Holiday bonus" : ""} /></Label>
      {!editing && goals.length > 0 && (kind === "bonus" || kind === "tips" || kind === "other") && <div className="space-y-2 rounded-2xl bg-emerald-50 p-3">
        <p className="text-sm font-bold text-emerald-900">Put some toward a goal? (optional)</p>
        <div className="grid grid-cols-2 gap-2">
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label="Goal" className={inputClass}><option value="">No</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          <input type="number" min={0} step="0.01" value={goalAmount} onChange={(e) => setGoalAmount(e.target.value)} aria-label="Amount to goal" placeholder="$" className={inputClass} disabled={!goalId} />
        </div>
      </div>}
      <div className="flex gap-2"><button type="submit" className={primary + " flex-1"}><Check size={17} /> Save</button>
        {onDelete && <button type="button" onClick={onDelete} className={danger} aria-label="Delete this income" data-testid="budget-income-dialog-delete"><Trash2 size={17} /> Delete</button>}</div>
    </form>
  </Modal>;
}

/** How a source pays, in words: "Every 2 weeks · $1,100 a check · Nov 6, Nov 20". */
function sourceLine(s: IncomeSource, month: string) {
  const days = paydays(s, month);
  if (s.frequency === "once") return `One time · ${money(s.amount)}${s.anchor ? ` · ${day(s.anchor)}` : " · add the date"}`;
  if (s.kind === "tips") return `Tips · about ${money(s.amount)} a week`;
  if (s.frequency === "irregular") return `Changes · about ${money(s.amount)} a month`;
  return `${FREQ_LABEL[s.frequency]} · ${money(s.amount)} ${s.kind === "paycheck" ? "a check" : "each time"}${days.length ? ` · ${days.map(day).join(", ")}` : s.frequency === "weekly" || s.frequency === "biweekly" ? " · add a payday" : ""}`;
}

const SOURCE_KINDS: [IncomeSource["kind"], string][] = [["paycheck", "Paycheck"], ["tips", "Tips"], ["gig", "Gigs / shifts"], ["other", "Other money"]];
function SourceEditor({ start, isNew, month, onSave, onDelete, onClose }: { start: IncomeSource; isNew: boolean; month: string; onSave: (s: IncomeSource) => void; onDelete: (s: IncomeSource) => void; onClose: () => void }) {
  const [s, setS] = useState(start);
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : "");
  const set = (p: Partial<IncomeSource>) => setS((x) => ({ ...x, ...p }));
  const freq = (f: PayFrequency) => set({ frequency: f, days: f === "semimonthly" ? (s.days.length === 2 ? s.days : [1, 15]) : f === "monthly" ? [s.days[0] || 1] : [], ...(f === "once" && !s.anchor ? { anchor: `${month}-${String(new Date().getDate()).padStart(2, "0")}` } : {}) });
  /** One-time money (a bonus, a single tip, a one-off gig) on every kind (the owner, Dec 12, 2026). */
  const once = s.frequency === "once";
  const isTips = s.kind === "tips" && !once;
  const fixed = !isTips && s.frequency !== "irregular" && !once;
  const preview = { ...s, amount: Number(amount) || 0 };
  return <Modal title={isNew ? "Add income" : `Edit ${start.name || "income"}`} eyebrow="How you get paid" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (!s.name.trim()) return; onSave({ ...s, name: s.name.trim().slice(0, 60), amount: Math.max(0, Number(amount) || 0), anchor: s.anchor || "" }); }} className="space-y-4" data-testid="budget-source-editor">
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1 sm:grid-cols-4">{SOURCE_KINDS.map(([k, w]) => <button key={k} type="button" aria-pressed={s.kind === k}
        onClick={() => set({ kind: k, frequency: once ? "once" : k === "tips" || k === "gig" ? "irregular" : s.frequency === "irregular" ? (k === "paycheck" ? "biweekly" : "monthly") : s.frequency, days: k === "other" && s.frequency === "irregular" ? [1] : s.days })}
        className={`min-h-10 rounded-xl text-sm font-bold ${s.kind === k ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}>{w}</button>)}</div>
      <Label text="Name"><input autoFocus required maxLength={60} value={s.name} onChange={(e) => set({ name: e.target.value })} className={inputClass} placeholder={isTips ? "Tips" : s.kind === "paycheck" ? "My job" : s.kind === "gig" ? "DoorDash" : "Child support"} /></Label>
      {<Label text="How often does it come?">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{((s.kind === "tips" ? ["irregular", "once"] : ["weekly", "biweekly", "semimonthly", "monthly", "irregular", "once"]) as PayFrequency[]).map((f) =>
          <button key={f} type="button" aria-pressed={s.frequency === f} onClick={() => freq(f)} className={`min-h-10 rounded-xl px-2 text-sm font-bold ${s.frequency === f ? "bg-violet-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`} data-testid={`source-freq-${f}`}>{f === "semimonthly" ? "Twice a month" : f === "irregular" && s.kind === "tips" ? "Most weeks" : FREQ_LABEL[f]}</button>)}</div>
        {once && <p className="mt-1.5 text-[11px] text-slate-500">A bonus, a big tip, a one-off job: counted once, in the month it comes.</p>}
      </Label>}
      <div className="grid grid-cols-2 gap-3">
        <Label text={once ? "How much" : isTips ? "A normal week of tips" : fixed ? (s.kind === "paycheck" ? "Take-home each check" : "Each time") : "A usual (slow) month"}><input type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} placeholder="$" /></Label>
        {once && <Label text="The day it comes"><input type="date" required value={s.anchor} onChange={(e) => set({ anchor: e.target.value })} className={inputClass} data-testid="source-once-date" /></Label>}
        {(s.frequency === "weekly" || s.frequency === "biweekly") && !isTips && <Label text="A payday (any one)"><input type="date" value={s.anchor} onChange={(e) => set({ anchor: e.target.value })} className={inputClass} /></Label>}
        {s.frequency === "monthly" && !isTips && <Label text="Day of the month"><input type="number" min={1} max={31} value={s.days[0] ?? 1} onChange={(e) => set({ days: [Math.min(31, Math.max(1, Math.round(Number(e.target.value)) || 1))] })} className={inputClass} /></Label>}
        {s.frequency === "semimonthly" && !isTips && <Label text="Which days?"><div className="flex items-center gap-2">
          <input type="number" min={1} max={31} value={s.days[0] ?? 1} onChange={(e) => set({ days: [Math.round(Number(e.target.value)) || 1, s.days[1] ?? 15] })} className={inputClass} aria-label="First day" /><span className="text-slate-400">&</span>
          <input type="number" min={1} max={31} value={s.days[1] ?? 15} onChange={(e) => set({ days: [s.days[0] ?? 1, Math.round(Number(e.target.value)) || 15] })} className={inputClass} aria-label="Second day" /></div></Label>}
      </div>
      {Number(amount) > 0 && <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-900">About {money(expectedFrom(preview, month))} this month{paydays(preview, month).length ? ` · ${paydays(preview, month).map(day).join(", ")}` : ""}</p>}
      <div className="flex gap-2 border-t border-slate-100 pt-4">
        <button type="submit" className={primary + " flex-1"}><Check size={17} /> Save</button>
        {!isNew && <button type="button" onClick={() => onDelete(s)} className={danger} aria-label={`Remove ${s.name}`}><Trash2 size={17} /> Remove</button>}
      </div>
    </form>
  </Modal>;
}

/** A bill a charge can go toward: what's left to pay on it in the charge's month. */
type BillOption = { id: string; name: string; left: number };

/** Edit spending (Dec 11, 2026: "I should also be able to select category that exists in my bills … and also split"):
 *  each part goes to a bill (it comes off what's left to pay) or a category. The first part is the rest of the amount. */
function ExpenseEditor({ start, categories, billsFor, onSave, onDelete, onClose }: { start: Expense; categories: { id: string; name: string }[]; billsFor: (date: string) => BillOption[]; onSave: (x: Expense, lines: SpendLine[]) => void; onDelete: (x: Expense) => void; onClose: () => void }) {
  const [x, setX] = useState(start);
  const [amount, setAmount] = useState(String(start.amount));
  const [first, setFirst] = useState(start.categoryId);
  const [more, setMore] = useState<{ to: string; amount: string }[]>([]);
  const bills = billsFor(x.date);
  const total = cents(Number(amount) || 0);
  const parts = more.reduce((t, m) => t + (Number(m.amount) || 0), 0);
  const rest = cents(total - parts);
  const options = <>
    {bills.length > 0 && <optgroup label="Bills (comes off what's left)">{bills.map((b) => <option key={b.id} value={billTarget(b.id)}>{b.name}{b.left > 0 ? ` · ${money(b.left)} left` : " · paid"}</option>)}</optgroup>}
    <optgroup label="Categories">{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">Other</option></optgroup>
  </>;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!(total > 0) || !x.date) return;
    if (rest < 0) return;
    onSave({ ...x, amount: total, note: x.note.trim().slice(0, 120) }, [{ to: first, amount: rest }, ...more.map((m) => ({ to: m.to, amount: cents(Number(m.amount) || 0) }))]);
  };
  return <Modal title="Edit spending" eyebrow="Budget" onClose={onClose}>
    <form onSubmit={save} className="space-y-4" data-testid="expense-editor">
      <div className="grid grid-cols-2 gap-3">
        <Label text="Amount"><input autoFocus type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} /></Label>
        <Label text="Date"><input type="date" value={x.date} onChange={(e) => setX({ ...x, date: e.target.value })} className={inputClass} /></Label>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-semibold text-slate-700">{more.length ? "Split it" : "Goes to"}</p>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <select value={first} onChange={(e) => setFirst(e.target.value)} aria-label="Goes to" className={inputClass + " min-w-0 flex-1"} data-testid="expense-goes-to">{options}</select>
            {more.length > 0 && <span className={`w-24 shrink-0 text-right text-sm font-semibold tabular-nums ${rest < 0 ? "text-rose-600" : "text-slate-700"}`} aria-label="The rest">{money(rest)}<span className="block text-[11px] font-medium text-slate-500">the rest</span></span>}
          </div>
          {more.map((m, i) => <div key={i} className="flex items-center gap-2" data-testid="expense-split-line">
            <select value={m.to} onChange={(e) => setMore(more.map((v, j) => (j === i ? { ...v, to: e.target.value } : v)))} aria-label={`Part ${i + 2} goes to`} className={inputClass + " min-w-0 flex-1"}>{options}</select>
            <input type="number" inputMode="decimal" min={0} step="0.01" value={m.amount} onChange={(e) => setMore(more.map((v, j) => (j === i ? { ...v, amount: e.target.value } : v)))} placeholder="$0.00" aria-label={`Part ${i + 2} amount`} className={inputClass + " w-24 shrink-0"} />
            <button type="button" onClick={() => setMore(more.filter((_, j) => j !== i))} aria-label={`Remove part ${i + 2}`} className="grid h-10 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><Trash2 size={16} /></button>
          </div>)}
          <button type="button" onClick={() => setMore([...more, { to: bills[0] ? billTarget(bills[0].id) : categories[0]?.id ?? "", amount: "" }])} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-bold text-[#6e5ae0] hover:bg-violet-50" data-testid="expense-split"><Plus size={16} /> Split</button>
          {rest < 0 && <p className="text-xs font-medium text-rose-600">The parts add up to more than {money(total)}.</p>}
        </div>
      </div>
      <Label text="What for?"><input value={x.note} maxLength={120} onChange={(e) => setX({ ...x, note: e.target.value })} className={inputClass} /></Label>
      <div className="flex gap-2"><button type="submit" disabled={rest < 0} className={primary + " flex-1 disabled:opacity-50"}><Check size={17} /> Save</button><button type="button" onClick={() => onDelete(x)} className={danger}><Trash2 size={17} /> Delete</button></div>
    </form>
  </Modal>;
}

function SettingsDialog({ style, cushion, carry, onSave, onRedo, onBills, onClose }: { style: PlanStyle; cushion: number; carry: boolean; onSave: (style: PlanStyle, cushion: number, carry: boolean) => void; onRedo: () => void; onBills: () => void; onClose: () => void }) {
  const [st, setSt] = useState(style);
  const [cb, setCb] = useState(carry);
  const [c, setC] = useState(cushion ? String(cushion) : "");
  return <Modal title="Budget settings" eyebrow="Budget" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); onSave(st, Math.max(0, Number(c) || 0), cb); }} className="space-y-4" data-testid="budget-settings-dialog">
      <Label text="Plan">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">{(["paycheck", "monthly"] as PlanStyle[]).map((k) => <button key={k} type="button" aria-pressed={st === k} onClick={() => setSt(k)} className={`min-h-10 rounded-xl text-sm font-bold ${st === k ? "bg-white text-slate-900 shadow" : "text-slate-600"}`}>{k === "paycheck" ? "By paycheck" : "By month"}</button>)}</div>
      </Label>
      <p className="-mt-2 text-xs leading-5 text-slate-500">{st === "paycheck" ? "Each check pays the bills due before the next one, and the top shows what's safe to spend until payday." : "One plan for the month: what's left to spend after bills, limits and goals."}</p>
      <Label text="Cushion each month (kept aside for surprises)"><input type="number" min={0} step="0.01" value={c} onChange={(e) => setC(e.target.value)} className={inputClass} placeholder="$0" /></Label>
      <label className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3 text-sm" data-testid="budget-carry-bills">
        <input type="checkbox" checked={cb} onChange={(e) => setCb(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#6e5ae0]" />
        <span><span className="block font-semibold text-slate-900">Carry unpaid bills into next month</span><span className="block text-xs leading-5 text-slate-500">Off: each month is its own. On: what's left on a part-paid bill is added to next month's. To bring things over yourself, use Copy next to the month.</span></span>
      </label>
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <button type="submit" className={primary + " flex-1"}><Check size={17} /> Save</button>
        <button type="button" onClick={onBills} className={plain} data-testid="budget-settings-bills"><Repeat size={15} /> Edit recurring bills</button>
        <button type="button" onClick={onRedo} className={plain}><RotateCcw size={15} /> Redo setup questions</button>
      </div>
    </form>
  </Modal>;
}

function GoalEditor({ goal, isNew, onSave, onDelete, onClose }: { goal: Goal; isNew: boolean; onSave: (g: Goal) => void; onDelete: (g: Goal) => void; onClose: () => void }) {
  const [g, setG] = useState(goal);
  const COLORS = ["#6e5ae0", "#0f9f6e", "#e5793b", "#2f7de1", "#d6457a", "#0e7490"];
  return <Modal title={isNew ? "New goal" : "Edit goal"} eyebrow="Budget" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (g.name.trim()) onSave({ ...g, name: g.name.trim().slice(0, 60) }); }} className="space-y-4">
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">{(["save", "debt"] as const).map((k) => <button key={k} type="button" aria-pressed={g.kind === k} onClick={() => setG({ ...g, kind: k })} className={`min-h-10 rounded-xl text-sm font-bold ${g.kind === k ? "bg-white shadow" : "text-slate-600"}`}>{k === "save" ? "Save up" : "Pay off a debt"}</button>)}</div>
      <Label text="Name"><input autoFocus required maxLength={60} value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} className={inputClass} placeholder={g.kind === "debt" ? "Credit card" : "Emergency fund"} /></Label>
      <div className="grid grid-cols-2 gap-3">
        <Label text={g.kind === "debt" ? "Total owed" : "Goal"}><input type="number" min={0} step="0.01" value={g.target || ""} onChange={(e) => setG({ ...g, target: Number(e.target.value) || 0 })} className={inputClass} placeholder="$" /></Label>
        <Label text={g.kind === "debt" ? "Paid so far" : "Saved so far"}><input type="number" min={0} step="0.01" value={g.start || ""} onChange={(e) => setG({ ...g, start: Number(e.target.value) || 0 })} className={inputClass} placeholder="$" /></Label>
        <Label text="Each month"><input type="number" min={0} step="0.01" value={g.monthly || ""} onChange={(e) => setG({ ...g, monthly: Number(e.target.value) || 0 })} className={inputClass} placeholder="$" /></Label>
        <Label text="By (optional)"><input type="date" value={g.due} onChange={(e) => setG({ ...g, due: e.target.value })} className={inputClass} /></Label>
      </div>
      <div className="flex gap-2">{COLORS.map((c) => <button key={c} type="button" onClick={() => setG({ ...g, color: c })} aria-label="Colour" aria-pressed={g.color === c} className={`h-8 w-8 rounded-full ring-offset-2 ${g.color === c ? "ring-2 ring-slate-900" : ""}`} style={{ background: c }} />)}</div>
      <div className="flex gap-2 border-t border-slate-100 pt-4">
        <button type="submit" className={primary + " flex-1"}><Check size={17} /> Save goal</button>
        {!isNew && <button type="button" onClick={() => onDelete(g)} className={danger} aria-label="Delete goal"><Trash2 size={17} /></button>}
      </div>
    </form>
  </Modal>;
}

function OnHandDialog({ start, onSave, onClose }: { start: OnHand; onSave: (o: OnHand) => void; onClose: () => void }) {
  const [name, setName] = useState(start.name);
  const [v, setV] = useState(start.amount ? String(start.amount) : "");
  const n = Number(v);
  return <Modal title="Money in" eyebrow="Income" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); if (name.trim() && n > 0) onSave({ id: start.id, name: name.trim(), amount: cents(n) }); }} className="space-y-4">
      <Label text="Where is it?"><input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputClass} placeholder="Cash, checking, jar" data-testid="money-in-name" /></Label>
      <Label text="How much"><input type="number" inputMode="decimal" min={0} step="0.01" value={v} onChange={(e) => setV(e.target.value)} className={inputClass} placeholder="$" data-testid="money-in-amount" /></Label>
      <button type="submit" disabled={!name.trim() || !(n > 0)} className={primary + " w-full disabled:opacity-40"} data-testid="money-in-save"><Check size={17} /> Save</button>
    </form>
  </Modal>;
}
function AmountDialog({ title, start, onSave, onClose }: { title: string; start: number; onSave: (n: number) => void; onClose: () => void }) {
  const [v, setV] = useState(start ? String(start) : "");
  return <Modal title={title} eyebrow="Goals" onClose={onClose}>
    <form onSubmit={(e) => { e.preventDefault(); const n = Number(v); if (n > 0) onSave(n); }} className="space-y-4">
      <Label text="Amount"><input autoFocus type="number" inputMode="decimal" min={0} step="0.01" value={v} onChange={(e) => setV(e.target.value)} className={inputClass} placeholder="$" /></Label>
      <button type="submit" className={primary + " w-full"}><Check size={17} /> Save</button>
    </form>
  </Modal>;
}

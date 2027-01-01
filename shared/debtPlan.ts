// Budget & Bills' debt payoff planner (Dec 31, 2026, brought up to standard): each debt with its balance, interest
// rate and minimum payment, an extra amount each month, and the order to pay them off: snowball (smallest balance
// first) or avalanche (highest rate first). The plan says the debt-free month, the interest paid, and how much the
// extra saves against paying only the minimums. Plain math, month by month, tested.
export type Debt = { id: string; name: string; balance: number; apr: number; min: number };
export type DebtMethod = "snowball" | "avalanche";
export const MAX_DEBTS = 30;

const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const num = (v: unknown, lo: number, hi: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x * 100) / 100)) : lo; };
export function cleanDebts(raw: unknown): Debt[] {
  if (!Array.isArray(raw)) return [];
  const out: Debt[] = [], ids = new Set<string>();
  for (const r of raw) { const id = str(r?.id, 100), name = str(r?.name, 60); if (!id || !name || ids.has(id)) continue; ids.add(id); out.push({ id, name, balance: num(r.balance, 0, 100_000_000), apr: num(r.apr, 0, 100), min: num(r.min, 0, 10_000_000) }); if (out.length >= MAX_DEBTS) break; }
  return out;
}

/** The order debts get the extra money. */
export const payoffOrder = (debts: Debt[], method: DebtMethod) =>
  [...debts].filter((d) => d.balance > 0).sort((a, b) => (method === "snowball" ? a.balance - b.balance || b.apr - a.apr : b.apr - a.apr || a.balance - b.balance));

export type PayoffPlan = { months: number; interest: number; paidOffMonth: Record<string, number>; order: string[]; stuck: boolean };
/** Month by month: interest added, minimums paid, everything freed up (and the extra) rolls to the next debt in order. */
export function payoffPlan(debts: Debt[], extra: number, method: DebtMethod, maxMonths = 600): PayoffPlan {
  const order = payoffOrder(debts, method).map((d) => d.id);
  const bal = new Map(debts.map((d) => [d.id, d.balance]));
  const by = new Map(debts.map((d) => [d.id, d]));
  const paidOffMonth: Record<string, number> = {};
  let interest = 0, month = 0;
  const budget = debts.reduce((n, d) => n + (d.balance > 0 ? d.min : 0), 0) + Math.max(0, extra);
  while (order.some((id) => (bal.get(id) ?? 0) > 0.005) && month < maxMonths) {
    month++;
    for (const id of order) { const b = bal.get(id)!; if (b <= 0) continue; const i = b * (by.get(id)!.apr / 100 / 12); interest += i; bal.set(id, b + i); }
    let left = budget;
    for (const id of order) { const b = bal.get(id)!; if (b <= 0) continue; const pay = Math.min(b, by.get(id)!.min, left); bal.set(id, b - pay); left -= pay; }
    for (const id of order) { if (left <= 0) break; const b = bal.get(id)!; if (b <= 0) continue; const pay = Math.min(b, left); bal.set(id, b - pay); left -= pay; }
    for (const id of order) if ((bal.get(id) ?? 0) <= 0.005 && paidOffMonth[id] == null) { paidOffMonth[id] = month; bal.set(id, 0); }
  }
  const stuck = order.some((id) => (bal.get(id) ?? 0) > 0.005);
  return { months: month, interest: Math.round(interest * 100) / 100, paidOffMonth, order, stuck };
}

/** "March 2029": the month `n` months after `from` (YYYY-MM-DD). */
export function monthAfter(from: string, n: number): string {
  const d = new Date(`${from.slice(0, 7)}-01T12:00:00`); d.setMonth(d.getMonth() + n);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// ─── Bill calendar ───
/** The month's days in weeks (Sunday first), with what's due on each. */
export function billCalendar<T extends { day: number }>(month: string, due: T[]): { day: number | null; items: T[] }[][] {
  const first = new Date(`${month}-01T12:00:00`), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: { day: number | null; items: T[] }[] = [];
  for (let i = 0; i < first.getDay(); i++) cells.push({ day: null, items: [] });
  for (let d = 1; d <= days; d++) cells.push({ day: d, items: due.filter((x) => Math.min(x.day, days) === d) });
  while (cells.length % 7) cells.push({ day: null, items: [] });
  const weeks: { day: number | null; items: T[] }[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

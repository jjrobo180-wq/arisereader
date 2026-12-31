// Budget & Bills' Debts page and bill calendar (shared/debtPlan.ts, Dec 31, 2026). Debts: each card or loan with its
// balance, rate and minimum, an extra amount a month, snowball or avalanche, and the plan: the debt-free month, the
// interest, what the extra saves, and when each one is gone. The calendar: the month's bills on their due days.
import { useMemo, useState } from "react";
import { CalendarDays, Check, CreditCard, Plus, Trash2 } from "lucide-react";
import { money } from "@shared/familyHub";
import { billCalendar, monthAfter, payoffPlan, type Debt, type DebtMethod } from "@shared/debtPlan";
import type { MoneyPlan } from "@shared/moneyPlan";
import { Empty, Label, Modal, Panel, inputClass, plain, primary, soft } from "./ui";

export function DebtsTab({ plan, setPlan, today, makeId }: { plan: MoneyPlan; setPlan: (fn: (p: MoneyPlan) => MoneyPlan) => void; today: string; makeId: () => string }) {
  const debts = plan.debts ?? [];
  const method: DebtMethod = plan.debtMethod ?? "avalanche";
  const extra = plan.debtExtra ?? 0;
  const [edit, setEdit] = useState<Debt | null>(null);
  const withExtra = useMemo(() => payoffPlan(debts, extra, method), [debts, extra, method]);
  const minimums = useMemo(() => payoffPlan(debts, 0, method), [debts, method]);
  const other = useMemo(() => payoffPlan(debts, extra, method === "avalanche" ? "snowball" : "avalanche"), [debts, extra, method]);
  const total = debts.reduce((n, d) => n + d.balance, 0);
  const save = (d: Debt) => setPlan((p) => { const list = p.debts ?? []; return { ...p, debts: list.some((x) => x.id === d.id) ? list.map((x) => (x.id === d.id ? d : x)) : [...list, d], debtMethod: p.debtMethod ?? "avalanche" }; });

  return <div className="space-y-5" data-testid="budget-debts">
    {debts.length ? <>
      <Panel title="Your way out of debt" right={<span className="text-sm font-semibold tabular-nums">{money(total)} owed</span>}>
        {withExtra.stuck ? <p className="rounded-2xl bg-rose-50 p-3.5 text-sm font-medium text-rose-800">The payments don't cover the interest, so this never ends. Raise a minimum or the extra a month.</p>
          : <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="debt-summary">
            <div className="rounded-2xl bg-emerald-50 p-3.5"><p className="text-[13px] text-emerald-800">Debt-free</p><p className="text-lg font-semibold">{monthAfter(today, withExtra.months)}</p></div>
            <div className="rounded-2xl bg-slate-50 p-3.5"><p className="text-[13px] text-slate-500">Interest you'll pay</p><p className="text-lg font-semibold tabular-nums">{money(withExtra.interest)}</p></div>
            <div className="rounded-2xl bg-slate-50 p-3.5"><p className="text-[13px] text-slate-500">The extra saves</p><p className="text-lg font-semibold tabular-nums">{minimums.stuck ? "It ends it" : money(Math.max(0, minimums.interest - withExtra.interest))}</p><p className="text-xs text-slate-500">{minimums.stuck ? "Minimums alone never pay it off" : `and ${Math.max(0, minimums.months - withExtra.months)} months`}</p></div>
            <div className="rounded-2xl bg-slate-50 p-3.5"><p className="text-[13px] text-slate-500">{method === "avalanche" ? "Snowball instead" : "Avalanche instead"}</p><p className="text-lg font-semibold tabular-nums">{other.stuck ? "–" : `${other.interest > withExtra.interest ? "+" : ""}${money(other.interest - withExtra.interest)}`}</p><p className="text-xs text-slate-500">{other.stuck ? "" : `${other.months} months`}</p></div>
          </div>}
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div role="radiogroup" aria-label="How to pay them off" className="inline-flex rounded-xl bg-slate-100 p-1">
            {(["avalanche", "snowball"] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setPlan((p) => ({ ...p, debtMethod: m }))} data-testid={`debt-${m}`}
              className={`min-h-9 rounded-lg px-3.5 text-sm font-semibold ${method === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{m === "avalanche" ? "Avalanche · highest rate first" : "Snowball · smallest first"}</button>)}
          </div>
          <Label text="Extra each month"><input type="number" inputMode="decimal" min={0} value={extra || ""} placeholder="0" onChange={(e) => setPlan((p) => ({ ...p, debtExtra: Math.max(0, Number(e.target.value) || 0) }))} className={`${inputClass} w-32`} aria-label="Extra each month" data-testid="debt-extra" /></Label>
        </div>
      </Panel>
      <Panel title="In the order to pay them off" right={<button type="button" onClick={() => setEdit({ id: makeId(), name: "", balance: 0, apr: 0, min: 0 })} className={plain}><Plus size={15} /> Add a debt</button>}>
        <ol className="divide-y divide-slate-100">{withExtra.order.concat(debts.filter((d) => d.balance <= 0).map((d) => d.id)).map((id, i) => { const d = debts.find((x) => x.id === id)!; const m = withExtra.paidOffMonth[id];
          return <li key={id} className="flex items-center gap-3 py-3" data-testid="debt-row">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${d.balance <= 0 ? "bg-emerald-600 text-white" : "bg-violet-50 text-violet-700"}`}>{d.balance <= 0 ? <Check size={15} /> : i + 1}</span>
            <button type="button" onClick={() => setEdit({ ...d })} className="min-w-0 flex-1 text-left"><p className="truncate font-semibold text-slate-900">{d.name}</p>
              <p className="text-sm text-slate-500 tabular-nums">{money(d.balance)} · {d.apr}% · {money(d.min)} a month{d.balance > 0 && m ? ` · gone by ${monthAfter(today, m)}` : d.balance <= 0 ? " · paid off" : ""}</p></button>
          </li>; })}</ol>
      </Panel>
    </> : <Empty icon={<CreditCard size={24} />} title="No debts added" action={<button type="button" onClick={() => setEdit({ id: makeId(), name: "", balance: 0, apr: 0, min: 0 })} className={soft} data-testid="debt-add"><Plus size={16} /> Add a debt</button>}>
      Add each credit card and loan with what you owe, its interest rate and the minimum. See the month you'll be debt-free, and how much an extra amount saves.
    </Empty>}
    {edit && <DebtEditor debt={edit} isNew={!debts.some((d) => d.id === edit.id)} onClose={() => setEdit(null)} onSave={(d) => { save(d); setEdit(null); }}
      onDelete={() => { setPlan((p) => ({ ...p, debts: (p.debts ?? []).filter((x) => x.id !== edit.id) })); setEdit(null); }} />}
  </div>;
}

function DebtEditor({ debt, isNew, onClose, onSave, onDelete }: { debt: Debt; isNew: boolean; onClose: () => void; onSave: (d: Debt) => void; onDelete: () => void }) {
  const [d, setD] = useState(debt);
  const n = (k: keyof Debt) => (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: Math.max(0, Number(e.target.value) || 0) }));
  return <Modal title={isNew ? "Add a debt" : d.name || "Debt"} eyebrow="Debts" onClose={onClose}>
    <div className="space-y-3">
      <Label text="Name"><input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={60} placeholder="Visa, car loan, student loan" className={inputClass} autoFocus data-testid="debt-name" /></Label>
      <div className="grid grid-cols-3 gap-2">
        <Label text="Owed"><input type="number" inputMode="decimal" min={0} value={d.balance || ""} onChange={n("balance")} className={inputClass} data-testid="debt-balance" /></Label>
        <Label text="Rate %"><input type="number" inputMode="decimal" min={0} max={100} step={0.1} value={d.apr || ""} onChange={n("apr")} className={inputClass} data-testid="debt-apr" /></Label>
        <Label text="Minimum"><input type="number" inputMode="decimal" min={0} value={d.min || ""} onChange={n("min")} className={inputClass} data-testid="debt-min" /></Label>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => d.name.trim() && onSave({ ...d, name: d.name.trim() })} disabled={!d.name.trim()} className={primary} data-testid="debt-save">Save</button>
        {!isNew && <button type="button" onClick={onDelete} className={plain}><Trash2 size={15} /> Delete</button>}
      </div>
    </div>
  </Modal>;
}

/** The month's bills on their due days, green once paid. */
export function BillCalendar({ month, bills }: { month: string; bills: { id: string; name: string; dueDay: number; amount: number; paid: boolean }[] }) {
  const weeks = billCalendar(month, bills.map((b) => ({ ...b, day: b.dueDay })));
  return <div data-testid="bill-calendar">
    <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
    <div className="mt-1 grid gap-1">{weeks.map((w, i) => <div key={i} className="grid grid-cols-7 gap-1">{w.map((c, j) => <div key={j} className={`min-h-16 rounded-xl p-1 ${c.day ? "bg-slate-50" : ""}`}>
      {c.day && <span className="block text-[11px] font-semibold text-slate-500">{c.day}</span>}
      {c.items.map((b) => <span key={b.id} title={`${b.name} · ${money(b.amount)}`} className={`mt-0.5 block truncate rounded-md px-1 text-[10.5px] font-semibold ${b.paid ? "bg-emerald-100 text-emerald-800" : "bg-violet-100 text-violet-800"}`}>{b.name}</span>)}
    </div>)}</div>)}</div>
    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><CalendarDays size={13} /> Purple is still to pay, green is paid.</p>
  </div>;
}

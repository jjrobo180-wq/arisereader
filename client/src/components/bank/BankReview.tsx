// New bank purchases to confirm or deny (Dec 11, 2026). Each one is already counted in Money the moment the bank has
// it, so spending is never behind; a notification asks about it, and here it's confirmed in the right category (or a
// bill), or denied, which takes it back out. Server: server/plaidBank.ts reviewList / answerReview.
// Built from the hub's own classes (family-hub/ui.tsx), which its looks and night mode recolor.
import { useEffect, useState } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { money, toDay } from "@shared/familyHub";
import { billStatus, viewMonth, type PlanBill } from "@shared/moneyPlan";
import type { Family } from "@shared/familyHub";
import { billTarget, confirmCharge, denyCharge, newCategoryFor, suggestedFor, type BankTx } from "@shared/bankFeed";
import { useAuth } from "@/context/AuthContext";
import { useBankReview } from "@/lib/bankBridge";
import { Modal, Panel, Toggle, inputClass, plain, primary, shortDate, type SectionProps } from "../family-hub/ui";

type BillOption = { id: string; name: string; left: number };
type Props = {
  family: Family;
  setFamily: SectionProps["setFamily"];
  billsFor: (date: string) => BillOption[];
  say: (message: string) => void;
};

const dollars = (n: number) => money(Math.round(n * 100) / 100);
const when = (d: string) => shortDate(d, { weekday: "short", month: "short", day: "numeric" });

/** The bills a charge on this day can go toward, with what's left on each that month (the same as Money's own list). */
export function billsForDay(family: Family, date: string): BillOption[] {
  const m = (date || toDay(new Date())).slice(0, 7);
  const v = viewMonth(family.money, family.bills as PlanBill[], family.budget, m);
  return v.bills.map((b) => ({ id: b.id, name: b.name, left: billStatus(v.plan, b, m, date || `${m}-01`).left }));
}

type ListProps = Props & { items: { key: string; tx: BankTx }[]; answer: (key: string, action: "confirm" | "deny") => Promise<void> };

/** Each purchase with its category (or bill), Confirm and Deny. Used on the Money page and in the pop-up. */
function ReviewItems({ family, setFamily, billsFor, say, items, answer }: ListProps) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const confirm = async (key: string, t: BankTx, to: string) => {
    setBusy(key);
    setFamily((f) => confirmCharge(f, t, to));
    const where = to.startsWith("bill:") ? billsFor(t.date).find((b) => billTarget(b.id) === to)?.name : (family.budget.find((c) => c.id === to)?.name ?? newCategoryFor(family, t)?.name);
    say(`Added ${dollars(t.amount)} (${t.merchant || t.name}) to ${where || "Other"}`);
    try { await answer(key, "confirm"); } catch { /* it's in Money; the list catches up next time */ }
    setBusy("");
  };
  const deny = async (key: string, t: BankTx) => {
    setBusy(key);
    setFamily((f) => denyCharge(f, t));
    say(`Took ${dollars(t.amount)} (${t.merchant || t.name}) out of your spending`);
    try { await answer(key, "deny"); } catch { say("That didn't reach the server. Try again."); }
    setBusy("");
  };
  if (items.length === 0) return <p className="text-sm text-slate-500" data-testid="bank-review-empty">You're all caught up. New purchases show up here and count in your spending as soon as your bank has them.</p>;
  return <ul className="divide-y divide-slate-100" data-testid="bank-review-list">
    {items.map(({ key, tx }) => {
      const add = newCategoryFor(family, tx);
      const to = picked[key] ?? suggestedFor(family, tx);
      const bills = billsFor(tx.date);
      // Stacked (Dec 12, 2026): the name, date and amount on one line, the category and buttons below. Side by side,
      // the buttons squeezed the name away and the amount spilled over the category box.
      return <li key={key} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0" data-testid="bank-review-item">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900" data-testid="bank-review-name">{tx.merchant || tx.name || "Purchase"}</p>
            <p className="whitespace-nowrap text-xs text-slate-500">{when(tx.date)}{tx.pending ? " · Pending" : ""}</p>
          </div>
          <p className="shrink-0 whitespace-nowrap text-right text-base font-semibold tabular-nums text-slate-900" data-testid="bank-review-amount">{dollars(tx.amount)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <select value={to} onChange={(e) => setPicked({ ...picked, [key]: e.target.value })} aria-label={`Category for ${tx.merchant || tx.name || "this purchase"}`} className={inputClass + " min-w-0 flex-1 basis-full sm:basis-auto"}>
            {bills.length > 0 && <optgroup label="Bills (comes off what's left)">{bills.map((b) => <option key={b.id} value={billTarget(b.id)}>{b.name}</option>)}</optgroup>}
            <optgroup label="Categories">
              {family.budget.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              {add && !family.budget.some((c) => c.id === add.id) && <option value={add.id}>{add.name} (new)</option>}
              <option value="">Other</option>
            </optgroup>
          </select>
          <button type="button" disabled={busy === key} onClick={() => void confirm(key, tx, to)} className={primary} data-testid="bank-review-confirm"><Check size={16} /> Confirm</button>
          <button type="button" disabled={busy === key} onClick={() => void deny(key, tx)} className={plain} aria-label={`Deny ${tx.merchant || tx.name}`} data-testid="bank-review-deny"><X size={16} /> Deny</button>
        </div>
      </li>;
    })}
  </ul>;
}

/** "Check for new purchases": asks each bank, then says what came back. */
function useCheck(refresh: () => Promise<string>, say: (m: string) => void) {
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    try { say(await refresh()); } catch (e) { say(e instanceof Error ? e.message : "The bank couldn't be reached. Try again."); }
    finally { setChecking(false); }
  };
  const button = <button type="button" onClick={check} disabled={checking} className={plain} data-testid="bank-review-refresh"><RefreshCw size={15} className={checking ? "animate-spin" : ""} /> {checking ? "Checking…" : "Check for new purchases"}</button>;
  return button;
}

export default function BankReview({ family, setFamily, billsFor, say }: Props) {
  const { token } = useAuth();
  const { review, answer, setAlerts, refresh } = useBankReview(token);
  const checkButton = useCheck(refresh, say);
  if (!review?.on) return null;
  const items = review.items;
  return <Panel focus="bank-review" eyebrow="From your bank" title={items.length ? `${items.length} new ${items.length === 1 ? "purchase" : "purchases"} to check` : "New purchases"} right={checkButton}>
    <ReviewItems family={family} setFamily={setFamily} billsFor={billsFor} say={say} items={items} answer={answer} />
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
      <p className="text-sm text-slate-600">Notify me about each new purchase</p>
      <Toggle on={review.alerts} label="Notify me about each new purchase" onChange={(on) => { void setAlerts(on).catch(() => say("That didn't save. Try again.")); }} />
    </div>
  </Panel>;
}

/** The pop-up a purchase notification (or the notice in the hub) opens: confirm or deny each new purchase right
 *  there, whichever screen or Money tab was showing (Dec 12, 2026). Before, a tap only scrolled to Money's panel,
 *  which isn't drawn on the Arise Bank tab, so nothing seemed to happen. */
export function BankReviewSheet({ family, setFamily, say, onClose }: Omit<Props, "billsFor"> & { onClose: () => void }) {
  const { token } = useAuth();
  const { review, load, answer, refresh } = useBankReview(token);
  const checkButton = useCheck(refresh, say);
  useEffect(() => { void load(); }, [load]);
  const items = review?.items ?? [];
  const title = !review ? "New purchases" : items.length ? `${items.length} new ${items.length === 1 ? "purchase" : "purchases"} to check` : "No purchases to check";
  return <Modal title={title} eyebrow="From your bank" onClose={onClose}>
    <div data-testid="bank-review-sheet">
      {!review
        ? <p className="py-6 text-center text-sm font-semibold text-slate-500">Getting your new purchases…</p>
        : !review.on
          ? <p className="text-sm text-slate-600">No bank is connected yet. Connect one in Money › Arise Bank, and its purchases show up here.</p>
          : <ReviewItems family={family} setFamily={setFamily} billsFor={(d) => billsForDay(family, d)} say={say} items={items} answer={answer} />}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        {review?.on ? checkButton : <span />}
        <button type="button" onClick={onClose} className={primary} data-testid="bank-review-done">Done</button>
      </div>
    </div>
  </Modal>;
}

const SEEN = "arise-bank-review-seen";
const readSeen = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SEEN) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };

/** On the web (and in the app while it's open), a new purchase also shows as a small notice anywhere in the hub;
 *  tapping it opens Money's list to confirm or deny it. Closing it hides those purchases' notice, not the list. */
export function BankReviewBanner({ open, hidden }: { open: () => void; hidden?: boolean }) {
  const { token } = useAuth();
  const { review } = useBankReview(token);
  const [seen, setSeen] = useState<string[]>(readSeen);
  const fresh = (review?.on && review.alerts ? review.items : []).filter((i) => !seen.includes(i.key));
  if (!fresh.length || hidden) return null;
  const hide = () => {
    const next = [...seen, ...fresh.map((i) => i.key)].slice(-200);
    setSeen(next);
    try { localStorage.setItem(SEEN, JSON.stringify(next)); } catch { /* this visit only */ }
  };
  const t = fresh[0].tx;
  const total = fresh.reduce((s, i) => s + i.tx.amount, 0);
  return <div className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[680] mx-auto flex max-w-sm items-center gap-2 rounded-2xl border border-[#e7e8f0] bg-white p-2 pl-4 shadow-[0_12px_36px_#17152b26]" role="status" data-testid="bank-review-banner">
    <button type="button" onClick={() => { hide(); open(); }} className="min-w-0 flex-1 py-1.5 text-left">
      <span className="block text-sm font-semibold text-slate-900">{fresh.length === 1 ? `New purchase: ${dollars(t.amount)}` : `${fresh.length} new purchases: ${dollars(total)}`}</span>
      <span className="block truncate text-xs text-slate-500">{fresh.length === 1 ? `${t.merchant || t.name}. Tap to confirm or deny it.` : "Tap to confirm or deny them."}</span>
    </button>
    <button type="button" onClick={hide} aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><X size={18} /></button>
  </div>;
}

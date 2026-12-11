// New bank purchases to confirm or deny (Dec 11, 2026). Each one is already counted in Money the moment the bank has
// it, so spending is never behind; a notification asks about it, and here it's confirmed in the right category (or a
// bill), or denied, which takes it back out. Server: server/plaidBank.ts reviewList / answerReview.
// Built from the hub's own classes (family-hub/ui.tsx), which its looks and night mode recolor.
import { useState } from "react";
import { Check, RefreshCw, X } from "lucide-react";
import { money } from "@shared/familyHub";
import type { Family } from "@shared/familyHub";
import { billTarget, confirmCharge, denyCharge, newCategoryFor, suggestedFor, type BankTx } from "@shared/bankFeed";
import { useAuth } from "@/context/AuthContext";
import { useBankReview } from "@/lib/bankBridge";
import { Panel, Toggle, inputClass, plain, primary, shortDate, type SectionProps } from "../family-hub/ui";

type BillOption = { id: string; name: string; left: number };
type Props = {
  family: Family;
  setFamily: SectionProps["setFamily"];
  billsFor: (date: string) => BillOption[];
  say: (message: string) => void;
};

const dollars = (n: number) => money(Math.round(n * 100) / 100);
const when = (d: string) => shortDate(d, { weekday: "short", month: "short", day: "numeric" });

export default function BankReview({ family, setFamily, billsFor, say }: Props) {
  const { token } = useAuth();
  const { review, answer, setAlerts, refresh } = useBankReview(token);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [checking, setChecking] = useState(false);
  if (!review?.on) return null;
  const items = review.items;

  const check = async () => {
    setChecking(true);
    try { say(await refresh()); } catch (e) { say(e instanceof Error ? e.message : "The bank couldn't be reached. Try again."); }
    finally { setChecking(false); }
  };
  const confirm = async (key: string, t: BankTx, to: string) => {
    setBusy(key);
    setFamily((f) => confirmCharge(f, t, to));
    const where = to.startsWith("bill:") ? billsFor(t.date).find((b) => billTarget(b.id) === to)?.name : (family.budget.find((c) => c.id === to)?.name ?? newCategoryFor(family, t)?.name);
    say(`${dollars(t.amount)} at ${t.merchant || t.name} is in ${where || "Other"}`);
    try { await answer(key, "confirm"); } catch { /* it's in Money; the list catches up next time */ }
    setBusy("");
  };
  const deny = async (key: string, t: BankTx) => {
    setBusy(key);
    setFamily((f) => denyCharge(f, t));
    say(`${dollars(t.amount)} at ${t.merchant || t.name} is out of your spending`);
    try { await answer(key, "deny"); } catch { say("That didn't reach the server. Try again."); }
    setBusy("");
  };

  return <Panel focus="bank-review" eyebrow="From your bank" title={items.length ? `${items.length} new ${items.length === 1 ? "purchase" : "purchases"} to check` : "New purchases"}
    right={<button type="button" onClick={check} disabled={checking} className={plain} data-testid="bank-review-refresh"><RefreshCw size={15} className={checking ? "animate-spin" : ""} /> {checking ? "Checking…" : "Check for new purchases"}</button>}>
    {items.length === 0
      ? <p className="text-sm text-slate-500" data-testid="bank-review-empty">You're all caught up. New purchases show up here and count in your spending as soon as your bank has them.</p>
      : <ul className="divide-y divide-slate-100" data-testid="bank-review-list">
        {items.map(({ key, tx }) => {
          const add = newCategoryFor(family, tx);
          const to = picked[key] ?? suggestedFor(family, tx);
          const bills = billsFor(tx.date);
          return <li key={key} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center" data-testid="bank-review-item">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{tx.merchant || tx.name}</p>
              <p className="text-xs text-slate-500">{when(tx.date)}{tx.pending ? " · Pending" : ""}</p>
            </div>
            <p className="text-base font-semibold tabular-nums text-slate-900 sm:w-24 sm:text-right">{dollars(tx.amount)}</p>
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <select value={to} onChange={(e) => setPicked({ ...picked, [key]: e.target.value })} aria-label={`Category for ${tx.merchant || tx.name}`} className={inputClass + " sm:w-44"}>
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
      </ul>}
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
      <p className="text-sm text-slate-600">Notify me about each new purchase</p>
      <Toggle on={review.alerts} label="Notify me about each new purchase" onChange={(on) => { void setAlerts(on).catch(() => say("That didn't save. Try again.")); }} />
    </div>
  </Panel>;
}

const SEEN = "arise-bank-review-seen";
const readSeen = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SEEN) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };

/** On the web (and in the app while it's open), a new purchase also shows as a small notice anywhere in the hub;
 *  tapping it opens Money's list to confirm or deny it. Closing it hides those purchases' notice, not the list. */
export function BankReviewBanner({ open }: { open: () => void }) {
  const { token } = useAuth();
  const { review } = useBankReview(token);
  const [seen, setSeen] = useState<string[]>(readSeen);
  const fresh = (review?.on && review.alerts ? review.items : []).filter((i) => !seen.includes(i.key));
  if (!fresh.length) return null;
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

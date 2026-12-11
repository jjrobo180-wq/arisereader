// Arise Bank and the hub it's opened in (shared/bankFeed.ts). LifeHub, FamilyHub and your own hubs have Budget &
// bills; WorkHub doesn't, so there the Bank app shows balances, transactions and subscriptions without the budget parts.
import { createContext, useContext, useEffect } from "react";
import { API_BASE } from "@/lib/queryClient";
import { syncMoney, type BankCash, type BankTx } from "@shared/bankFeed";
import type { Bill, Family } from "@shared/familyHub";

export type BankBridge = { space: string; hubName: string; bills: Bill[]; addBill(bill: Omit<Bill, "id" | "paid">): void };
export const BankBridgeContext = createContext<BankBridge | null>(null);
export const useBankBridge = () => useContext(BankBridgeContext);

/** Tells the hub to check for new bank spending now (after connecting or refreshing a bank). */
export const BANK_UPDATED = "arise:bank-updated";

/** Keeps this hub's Money in step with the bank (shared/bankFeed.ts syncMoney): the balances as Money in, pay as income,
 *  bills paid by the charges that pay them, the rest as spending; a card purchase from the moment it shows up, even
 *  while it's pending (Dec 11, 2026). When it opens, every 2 minutes, when the app comes
 *  back to the front, and when the Bank app says so. */
export function useBankFeed(space: string, token: string | null, setFamily: (update: (f: Family) => Family) => void) {
  useEffect(() => {
    if (!token) return;
    let live = true;
    const run = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/bank/feed?hub=${encodeURIComponent(space)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const j = await res.json() as { on: boolean; tx: BankTx[]; cash?: BankCash[]; pendingIds?: string[] };
        if (!live || !j.on) return;
        const today = new Date().toLocaleDateString("en-CA");
        setFamily((f) => syncMoney(f, { tx: j.tx ?? [], cash: j.cash, pendingIds: j.pendingIds }, today).family);
        if (!j.tx?.length) return;
        // Every transaction sent is noted as taken, so one deleted from Money doesn't come back.
        await fetch(`${API_BASE}/api/bank/fed`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ hub: space, ids: j.tx.map((t) => t.id) }) });
      } catch { /* next time */ }
    };
    const first = window.setTimeout(() => void run(), 3000);
    const every = window.setInterval(() => { if (document.visibilityState === "visible") void run(); }, 2 * 60_000);
    const now = () => void run();
    const back = () => { if (document.visibilityState === "visible") void run(); };
    window.addEventListener(BANK_UPDATED, now);
    document.addEventListener("visibilitychange", back);
    return () => { live = false; window.clearTimeout(first); window.clearInterval(every); window.removeEventListener(BANK_UPDATED, now); document.removeEventListener("visibilitychange", back); };
  }, [space, token, setFamily]);
}

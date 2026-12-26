// Arise Bank and the hub it's opened in (shared/bankFeed.ts). LifeHub, FamilyHub and your own hubs have Budget &
// bills; WorkHub doesn't, so there the Bank app shows balances, transactions and subscriptions without the budget parts.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { syncCash, syncMoney, type BankCash, type BankItemView, type BankTx } from "@shared/bankFeed";
import type { Bill, Family } from "@shared/familyHub";

export type BankBridge = { space: string; hubName: string; bills: Bill[]; addBill(bill: Omit<Bill, "id" | "paid">): void };
export const BankBridgeContext = createContext<BankBridge | null>(null);
export const useBankBridge = () => useContext(BankBridgeContext);

/** This device's time zone, so the server can say when Plaid last got purchases in the person's own time. */
export const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } };

/** Tells the hub to check for new bank spending now (after connecting or refreshing a bank). */
export const BANK_UPDATED = "arise:bank-updated";

/** Keeps this hub's Money in step with the bank (shared/bankFeed.ts syncMoney): the balances as Money in, pay as income,
 *  bills paid by the charges that pay them, the rest as spending; a card purchase from the moment it shows up, even
 *  while it's pending (Dec 11, 2026). When it opens, every 2 minutes, when the app comes
 *  back to the front, and when the Bank app says so.
 *  `ready`: the hub's own copy has loaded. Before that, charges put in a blank copy were thrown away when the account's
 *  copy arrived, but were already noted as taken, so they never came back (Dec 11, 2026). */
export function useBankFeed(space: string, token: string | null, setFamily: (update: (f: Family) => Family) => void, ready: boolean, moneyOn = false) {
  useEffect(() => {
    if (!token || !ready) return;
    let live = true, tookOver = false;
    const run = async (): Promise<void> => {
      try {
        const res = await fetch(`${API_BASE}/api/bank/feed?hub=${encodeURIComponent(space)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const j = await res.json() as { on: boolean; tx: BankTx[]; cash?: BankCash[]; pendingIds?: string[]; connected?: boolean; feedHubs?: string[] };
        if (!live) return;
        // Money was moved here from the other hub (LifeHub ↔ FamilyHub) and the bank still fills that one (the owner,
        // Dec 13, 2026: "the amount in my bank updated on Arise Bank but didn't on the Money tab"): take the feed over.
        if (!j.on && j.connected && moneyOn && !tookOver && (space === "life" || space === "family")) {
          tookOver = true;
          if (await takeFeedOver(space, token, j.feedHubs ?? [])) return run();
        }
        const today = new Date().toLocaleDateString("en-CA");
        // A hub the bank doesn't fill with charges still gets the balances (the Bank app's own numbers), so Money in
        // is never an old copy (Dec 14, 2026); and none at all once no bank is connected.
        if (!j.on) { if (Array.isArray(j.cash)) { const cash = j.cash; setFamily((f) => syncCash(f, cash, today)); } return; }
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
  }, [space, token, setFamily, ready]);
}

/** The bank fills this hub's Money from now on; the other hub (LifeHub or FamilyHub) stops, if its Money is off.
 *  True when the bank's list of hubs changed. */
async function takeFeedOver(space: "life" | "family", token: string, feedHubs: string[]): Promise<boolean> {
  // Only when the bank fills the other hub and Money isn't there any more: a hub left out on purpose in Arise Bank's
  // "Which hubs" (with Money still in the other hub, or no hub at all) stays left out.
  const other = space === "life" ? "family" : "life";
  if (!feedHubs.includes(other)) return false;
  const got = await fetch(`${API_BASE}/api/${other === "family" ? "family-space" : "arise-todo"}/workspace`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!got?.workspace || got.workspace.family?.sections?.money === true) return false;
  return moveBankFeed(token, feedHubs, other, space);
}
/** Moves the bank's feed from one hub to another (Money moved between hubs). */
export async function moveBankFeed(token: string, feedHubs: string[] | null, from: string | null, to: string): Promise<boolean> {
  let hubs = feedHubs;
  if (!hubs) hubs = await fetch(`${API_BASE}/api/bank`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => (Array.isArray(j?.feedHubs) ? j.feedHubs : null)).catch(() => null);
  if (!hubs) return false;
  const next = [...hubs.filter((h) => h !== from && h !== to), to];
  if (next.length === hubs.length && hubs.includes(to)) return false;
  const put = await fetch(`${API_BASE}/api/bank/feed-hubs`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ hubs: next }) }).catch(() => null);
  return !!put?.ok;
}

// ─── New purchases to confirm or deny (server/plaidBank.ts reviewList, Dec 11, 2026) ───
export type BankReviewItem = { key: string; tx: BankTx };
export type BankReview = { on: boolean; alerts: boolean; items: BankReviewItem[] };
let reviewNow: BankReview | null = null;
const reviewListeners = new Set<(r: BankReview | null) => void>();
const setReviewNow = (r: BankReview | null) => { reviewNow = r; reviewListeners.forEach((fn) => fn(r)); };
const call = async <T,>(token: string, path: string, init: RequestInit = {}): Promise<T> => {
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String((j as any)?.message || "That didn't work. Try again."));
  return j as T;
};

/** The purchases waiting for an OK, shared by Money's list and the hub's banner: read when opened, every 2 minutes
 *  while the app is in front, when it comes back, and after the bank is checked. */
export function useBankReview(token: string | null) {
  const [review, setReview] = useState<BankReview | null>(reviewNow);
  const load = useCallback(async () => {
    if (!token) return;
    try { setReviewNow(await call<BankReview>(token, "/api/bank/review")); } catch { /* next time */ }
  }, [token]);
  useEffect(() => {
    reviewListeners.add(setReview);
    return () => { reviewListeners.delete(setReview); };
  }, []);
  useEffect(() => {
    if (!token) return;
    void load();
    const every = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 2 * 60_000);
    const back = () => { if (document.visibilityState === "visible") void load(); };
    const now = () => { window.setTimeout(() => void load(), 1500); };
    window.addEventListener(BANK_UPDATED, now);
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(every); window.removeEventListener(BANK_UPDATED, now); document.removeEventListener("visibilitychange", back); };
  }, [token, load]);
  /** Confirmed or denied: off the list at once, then told to the server. */
  const answer = useCallback(async (key: string, action: "confirm" | "deny") => {
    if (!token) return;
    if (reviewNow) setReviewNow({ ...reviewNow, items: reviewNow.items.filter((i) => i.key !== key) });
    await call(token, `/api/bank/review/${encodeURIComponent(key)}`, { method: "POST", body: JSON.stringify({ action }) });
    if (action === "deny") window.dispatchEvent(new Event(BANK_UPDATED));
  }, [token]);
  const setAlerts = useCallback(async (on: boolean) => {
    if (!token) return;
    if (reviewNow) setReviewNow({ ...reviewNow, alerts: on });
    await call(token, "/api/bank/alerts", { method: "PUT", body: JSON.stringify({ on }) });
  }, [token]);
  /** Asks each bank for its newest purchases (the same as Refresh in the Bank app), then Money catches up.
   *  Returns what to tell the person. */
  const refresh = useCallback(async (): Promise<string> => {
    if (!token) return "";
    const home = await call<{ items: BankItemView[] }>(token, "/api/bank");
    const notes = await Promise.all(home.items.filter((i) => !i.reconnect).map((i) => call<{ note?: string }>(token, `/api/bank/items/${encodeURIComponent(i.id)}/sync`, { method: "POST", body: JSON.stringify({ tz: timeZone() }) }).then((r) => r?.note || "", (e) => String(e?.message || "That bank couldn't be reached."))));
    window.dispatchEvent(new Event(BANK_UPDATED));
    return notes.find(Boolean) || "Up to date";
  }, [token]);
  return { review, load, answer, setAlerts, refresh };
}

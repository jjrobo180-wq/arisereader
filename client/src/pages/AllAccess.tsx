// Todo Super App Unlimited: one $10-a-month plan for every Arise app (shared/plans.ts "all_access", sold in
// server/plans.ts). Todo Super App Unlimited: every plugin (premium fitness and health ones too), AI, storage, Notes Plus and ad-free
// Podster. Sold on the website only; the iPhone apps show what's on the account, never a price.
import { useEffect, useRef, useState } from "react";
import { Check, Crown, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { NATIVE_NO_PURCHASE, isNativeApp } from "@/lib/nativeApp";
import AllAccessOffer from "@/components/AllAccessOffer";
import { appleStoreReady, manageAppleSubscription } from "@/lib/appleStore";
import { ALL_ACCESS, ALL_ACCESS_APPS } from "@shared/allAccess";
import { allAccessFor } from "@/lib/allAccessFor";

type Status = { live: boolean; admin: boolean; source?: "stripe" | "admin" | "apple" | null; priceCents: number; payment: boolean; endsAt: string | null; cancelAtPeriodEnd: boolean; canManage: boolean; canBuy: boolean; about?: string; trialDays?: number };

// What it includes, from one list (shared/allAccess.ts) so the website, the iPhone apps and the upgrade box agree.
const PERKS: [string, string][] = ALL_ACCESS.perks.map((p) => [p.app, p.detail]);

export default function AllAccessPage() {
  const { token } = useAuth();
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const confirmed = useRef(false);
  const native = isNativeApp();
  const app = allAccessFor();
  const brand = ALL_ACCESS_APPS[app];
  // The app they came from first in the list.
  // The app they came from first in the list. The iPhone app has no ad-free Podster.
  const list = native ? PERKS.filter(([t]) => t !== "Arise Podcasts") : PERKS;
  const perks = [...list.filter(([t]) => t === brand.perk), ...list.filter(([t]) => t !== brand.perk)];
  const call = (path: string, body?: unknown) => fetch(`${API_BASE}${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const load = () => call("/api/all-access").then((r) => r.json()).then(setS).catch(() => setNote("Your plan couldn't be loaded. Check your connection and try again."));
  useEffect(() => {
    if (!token) return;
    const id = new URLSearchParams(window.location.search).get("paid");
    if (id && /^cs_[A-Za-z0-9_]{8,200}$/.test(id) && !confirmed.current) {
      confirmed.current = true;
      try { const u = new URL(window.location.href); u.searchParams.delete("paid"); history.replaceState(null, "", u.toString()); } catch { /* keep the address */ }
      call("/api/billing/confirm", { sessionId: id })
        .then((r) => setNote(r.ok ? "Payment received. Todo Super App Unlimited is on." : "We couldn't confirm the payment yet. If your card was charged, Todo Super App Unlimited switches on within a few minutes."))
        .catch(() => setNote("We couldn't confirm the payment yet. If your card was charged, Todo Super App Unlimited switches on within a few minutes."))
        .finally(() => void load());
    } else void load();
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = async (path: string) => {
    setBusy(true); setNote("");
    try {
      const r = await call(path, { returnPath: "/all-access" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.url === "string" && d.url.startsWith("https://")) { window.location.href = d.url; return; }
      setNote(d.message || "That didn't work. Please try again.");
    } catch { setNote("That didn't work. Please check your connection and try again."); }
    setBusy(false);
  };
  const price = `$${((s?.priceCents ?? 1000) / 100).toFixed(0)}`;
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : "");
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10" data-testid="all-access">
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
        <div className="px-6 pb-6 pt-7 text-white" style={{ background: `linear-gradient(135deg, ${brand.from}, ${brand.to})` }} data-testid="all-access-brand" data-app={app}>
          {app !== "todo" && <p className="mb-2 text-[12px] font-bold uppercase tracking-[.14em] text-white/85">{brand.name}</p>}
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20"><Crown className="h-6 w-6" /></span>
          <h1 className="mt-3 text-2xl font-extrabold leading-tight">{s?.live ? "You have Todo Super App Unlimited" : "Todo Super App Unlimited"}</h1>
          <p className="mt-1.5 text-sm text-white/90">One plan for every Arise app.{!native && !s?.live ? ` ${price} a month.` : ""}</p>
          {!native && !s?.live && !!s?.trialDays && <p className="mt-2.5 inline-flex rounded-full bg-emerald-400 px-2.5 py-1 text-[11.5px] font-black uppercase tracking-wide text-emerald-950">{s.trialDays}-day free trial</p>}
        </div>
        <div className="px-6 py-5">
          <ul className="space-y-3">{perks.map(([t, d]) => <li key={t} className="flex gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" /><span><span className="block font-bold text-slate-900">{t}</span><span className="block text-sm text-slate-600">{d}</span></span></li>)}</ul>
          {note && <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700" role="status">{note}</p>}
          <div className="mt-5">
            {!s ? <div className="flex justify-center py-3"><Loader2 className="h-6 w-6 animate-spin text-violet-600" /></div>
              : s.live ? <>
                  <p className="text-sm text-slate-600">{s.admin ? "The admin account always has Todo Super App Unlimited." : s.endsAt ? `${s.cancelAtPeriodEnd ? "Ends" : "Renews"} ${date(s.endsAt)}.` : "On your account."}</p>
                  {app !== "todo" && !native && <p className="mt-2 rounded-xl px-3 py-2 text-sm font-semibold text-white" style={{ background: brand.from }} data-testid="all-access-back">Go back to the {brand.name} app. Todo Super App Unlimited is already on there.</p>}
                  {s.source === "apple" && (native && appleStoreReady()
                    ? <button type="button" onClick={() => void manageAppleSubscription()} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50">Manage subscription</button>
                    : <p className="mt-2 text-sm text-slate-600">Bought in the iPhone app. Change or cancel it in Settings › Apple ID › Subscriptions.</p>)}
                  {s.canManage && !native && <button type="button" disabled={busy} onClick={() => void go("/api/all-access/portal")} className="mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50">{busy ? "Opening…" : "Manage billing"}</button>}
                </>
              : native ? <AllAccessOffer app={app} note={NATIVE_NO_PURCHASE} authToken={token} onBought={() => void load()} />
              : !s.canBuy ? <p className="text-sm text-slate-600">Todo Super App Unlimited is for adult accounts. Ask a parent or teacher about it.</p>
              : !s.payment ? <p className="text-sm text-slate-600">Payments aren't switched on for this site yet.</p>
              : <button type="button" disabled={busy} onClick={() => void go("/api/all-access/checkout")} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-60" style={{ background: brand.from }} data-testid="all-access-buy">{busy ? "Opening checkout…" : s.trialDays ? `Start your ${s.trialDays}-day free trial` : `Get Todo Super App Unlimited · ${price} a month`}</button>}
            {s && !s.live && !native && s.canBuy && s.payment && !!s.trialDays && <p className="mt-2 text-center text-[13px] text-slate-600" data-testid="all-access-trial">Free for {s.trialDays} days, then {price} a month. Cancel before the trial ends and you pay nothing.</p>}
          </div>
          {!s?.live && <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[13px] leading-5 text-slate-600" data-testid="all-access-free"><b className="text-slate-800">Free stays free:</b> Home, Tasks, Calendar, Notes, Reminders, 3 plugins of your choice and {ALL_ACCESS.freeAiTries} free tries of the AI, like a calorie count from a photo of your meal.</p>}
          <p className="mt-4 text-xs text-slate-500">Cancel any time. Already paying for Todo Super App Unlimited, a Notes plan or Fit+? You keep it. If you switch to Todo Super App Unlimited, those end at the close of their current period so you're never charged twice.</p>
        </div>
      </div>
    </main>
  );
}

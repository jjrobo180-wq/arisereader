// Todo Super App's Free plan and the Todo Super App Unlimited upgrade ($10 a month, 3 days free the first time) in the hubs (rules in shared/todoPlan.ts):
//  - useTodoPlan: Free or Unlimited, apps added in each hub, and this month's AI, from the server.
//  - openUpgrade(...): opens the "Get Unlimited" box from anywhere (a 4th app, AI tapped on Free).
//  - appsBlocked(...): would a change add an app past Free's 3? (The hubs ask before saving.)
//  - <UpgradeHost>: the box itself. It also opens on its own when the server answers that the free
//    plan is full (any 402 with the plan's codes), and finishes a checkout when the page comes back.
//  - <PlanCard>: Free or Unlimited, and apps used, for the Customize panel and the App Store.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Infinity as InfinityIcon, Sparkles, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { NATIVE_NO_PURCHASE, isNativeApp } from "@/lib/nativeApp";
import AllAccessOffer from "@/components/AllAccessOffer";
import { PLUGIN_COUNT_LABEL } from "@shared/pluginStore";
import { ALL_ACCESS } from "@shared/allAccess";
import { AI_LIMIT, APPS_FULL, FREE_AI_TRIES, FREE_APPS, growsPastFree } from "@shared/todoPlan";
import { AUTOMATIONS_FULL, FREE_AUTOMATIONS } from "@shared/automations";

export type TodoPlan = {
  unlimited: boolean; via: string | null; endsAt: string | null; apps: { work: number; life: number; limit: number | null };
  ai: { limit: number; used: number; left: number }; priceCents: number; yearlyCents: number | null; payment: boolean; paidByYou: boolean; paidProduct: "unlimited" | "unlimited_year" | "all_access" | null; allAccess?: boolean; fairUse: string;
  /** The website's free trial this account can still start (0 = none). */ trialDays?: number;
  /** Automations switched on in each hub (shared/automations.ts); limit null on Unlimited. */ automations?: { work: number; life: number; limit: number | null };
};
type Reason = "apps" | "ai" | "plan" | "automations";

const OPEN = "arise-upgrade";
const REFRESH = "arise-plan:refresh";
export const openUpgrade = (reason: Reason = "plan") => window.dispatchEvent(new CustomEvent(OPEN, { detail: { reason } }));
export const refreshTodoPlan = () => window.dispatchEvent(new Event(REFRESH));

/** Free or Unlimited for the signed-in person. `null` while loading (or offline): nothing is blocked then; the server still checks. */
export function useTodoPlan(): TodoPlan | null {
  const { token } = useAuth();
  const [plan, setPlan] = useState<TodoPlan | null>(null);
  const load = useCallback(() => {
    if (!token) return;
    fetch(`${API_BASE}/api/todo-plan`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && typeof d.unlimited === "boolean") setPlan(d); }).catch(() => {});
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    window.addEventListener(REFRESH, load);
    return () => window.removeEventListener(REFRESH, load);
  }, [load]);
  return plan;
}

/**
 * Would this change add an app past Free's 3? `before` and `after` are this hub's app counts; the
 * other hub's comes from the plan. Before loading finishes, the local free allowance is enforced.
 */
export function appsBlocked(plan: TodoPlan | null, hub: "work" | "life", before: number, after: number): boolean {
  if (plan?.unlimited || after <= before) return false;
  // Before /api/todo-plan finishes, enforce the free allowance locally rather
  // than allowing unlimited installs during a slow initial request. Paid accounts
  // become unrestricted immediately when their entitlement is confirmed.
  const other = plan ? (hub === "work" ? plan.apps.life : plan.apps.work) : 0;
  return growsPastFree(before + other, after + other, plan?.apps.limit ?? FREE_APPS);
}
/** Is a free account already at its 3 apps (counting this hub's `here` apps now)? */
export function appsFull(plan: TodoPlan | null, hub: "work" | "life", here: number): boolean {
  if (plan?.unlimited) return false;
  // Do not treat "still loading" as Unlimited; otherwise a fast sequence of
  // installs can slip well beyond the three-app allowance before the plan loads.
  const other = plan ? (hub === "work" ? plan.apps.life : plan.apps.work) : 0;
  return here + other >= (plan?.apps.limit ?? FREE_APPS);
}

/** Watches every answer from the site: a "free plan is full" one opens the upgrade box. Installed once. */
let watching = false;
function watchForLimits() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const real = window.fetch.bind(window);
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const res = await real(...args);
    if (res.status === 402) {
      res.clone().json().then((d: any) => {
        if (d?.code === AI_LIMIT) { refreshTodoPlan(); openUpgrade("ai"); }
        else if (d?.code === APPS_FULL) { refreshTodoPlan(); openUpgrade("apps"); }
        else if (d?.code === AUTOMATIONS_FULL) { refreshTodoPlan(); openUpgrade("automations"); }
      }).catch(() => {});
    }
    return res;
  };
}

const usd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** The "Get Unlimited" box, for one hub. Put one in each hub page. */
export function UpgradeHost({ hub }: { hub: "work" | "life" }) {
  const { token } = useAuth();
  const plan = useTodoPlan();
  const [reason, setReason] = useState<Reason | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const confirmed = useRef(false);

  useEffect(() => { watchForLimits(); }, []);
  useEffect(() => {
    const open = (e: Event) => {
      // Never interrupt the first-run setup or the tour with a sales box.
      if (typeof document !== "undefined" && document.querySelector("[data-backdrop-hold], [data-testid=\"app-walkthrough\"]")) return;
      setNote(""); setReason(((e as CustomEvent).detail?.reason as Reason) || "plan"); };
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);

  // Back from Stripe's payment page: switch Unlimited on now rather than waiting for Stripe's message.
  useEffect(() => {
    if (!token || confirmed.current) return;
    const id = new URLSearchParams(window.location.search).get("paid");
    if (!id || !/^cs_[A-Za-z0-9_]{8,200}$/.test(id)) return;
    if (!window.location.hash.startsWith(hub === "work" ? "#/workhub" : "#/lifehub")) return;
    confirmed.current = true;
    const url = new URL(window.location.href); url.searchParams.delete("paid"); window.history.replaceState(null, "", url.toString());
    fetch(`${API_BASE}/api/billing/confirm`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: id }) })
      .then((r) => { setNote(r.ok ? "Payment received. You're on Todo Super App Unlimited." : "We couldn't confirm the payment yet. If your card was charged, Todo Super App Unlimited switches on within a few minutes."); })
      .catch(() => setNote("We couldn't confirm the payment yet. If your card was charged, Todo Super App Unlimited switches on within a few minutes."))
      .finally(() => { refreshTodoPlan(); setReason("plan"); });
  }, [token, hub]);

  const go = async (path: string, product: "unlimited" | "unlimited_year" | "all_access" = "unlimited") => {
    if (!token) return;
    setBusy(true); setNote("");
    try {
      const r = await fetch(`${API_BASE}${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ product, returnPath: hub === "work" ? "/workhub" : "/lifehub" }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.url === "string" && d.url.startsWith("https://")) { window.location.href = d.url; return; }
      setNote(d.message || "That didn't work. Please try again.");
    } catch { setNote("That didn't work. Please check your connection and try again."); }
    setBusy(false);
  };

  if (!reason) return null;
  const native = isNativeApp();
  const price = usd(plan?.priceCents ?? 1000);
  const yearly = plan?.yearlyCents ?? null;
  const saves = yearly && plan ? Math.round((1 - yearly / (plan.priceCents * 12)) * 100) : 0;
  const trial = !native && !plan?.unlimited ? plan?.trialDays ?? 0 : 0;
  const close = () => setReason(null);
  const title = plan?.unlimited ? "You have Todo Super App Unlimited"
    : reason === "apps" ? `You're using your ${FREE_APPS} free plugins`
    : reason === "ai" ? "AI comes with Todo Super App Unlimited"
    : reason === "automations" ? `You're using your ${FREE_AUTOMATIONS} free automations`
    : "Todo Super App Unlimited";
  const lead = plan?.unlimited ? "Everything below is on your account, in LifeHub, FamilyHub and WorkHub."
    : reason === "apps" ? `Free includes ${FREE_APPS} plugins. Remove one to make room, or get every one of the ${PLUGIN_COUNT_LABEL} with Todo Super App Unlimited.`
    : reason === "ai" ? `You've used your ${FREE_AI_TRIES} free tries. Arise Intelligence, Add with AI and meal estimates are part of Todo Super App Unlimited, along with every plugin.`
    : reason === "automations" ? `Free includes ${FREE_AUTOMATIONS} automations switched on. Switch one off to make room, or get as many as you like with Todo Super App Unlimited.`
    : "One plan for everything in Todo Super App.";
  // On the iPhone the offer card (AllAccessOffer) lists what's included, with Apple's price and trial; on the website it's listed here.
  const perks = ALL_ACCESS.perks.filter((p) => !(native && p.app === "Arise Podcasts"));

  return (
    <div className="fixed inset-0 z-[900] flex items-center justify-center bg-slate-950/55 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] pt-[calc(var(--sat,env(safe-area-inset-top,0px))+12px)] backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="upgrade-title" data-testid="todo-upgrade" data-light-island="" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {/* A compact card in the middle of the screen, never taller than it: the close button always shows, the rest scrolls. */}
      <div className="relative flex max-h-[min(100%,640px)] w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl">
        {/* The header stays put (and its X with it); everything under it scrolls. */}
        <div className="relative shrink-0 bg-gradient-to-br from-violet-600 to-indigo-600 px-5 pb-3.5 pt-4 text-white">
          <button type="button" onClick={close} aria-label="Close" className="absolute right-2.5 top-2.5 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25" data-testid="todo-upgrade-close"><X className="h-5 w-5" /></button>
          <h2 id="upgrade-title" className="pr-11 text-[18px] font-extrabold leading-tight">{title}</h2>
          <p className="mt-1 text-[13px] leading-snug text-white/90">{lead}</p>
          {trial > 0 && <p className="mt-2.5 inline-flex rounded-full bg-emerald-400 px-2.5 py-1 text-[11.5px] font-black uppercase tracking-wide text-emerald-950" data-testid="todo-upgrade-trial-badge">{trial}-day free trial</p>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3" data-testid="todo-upgrade-body">
          {native
            ? <div data-testid="todo-plan-native"><AllAccessOffer compact note={NATIVE_NO_PURCHASE} authToken={token} onBought={refreshTodoPlan} /></div>
            : <>
              <p className="text-[12px] font-bold uppercase tracking-wide text-slate-500">What's included</p>
              <ul className="mt-2 space-y-1.5" data-testid="todo-upgrade-perks">{perks.map((p) => <li key={p.app} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" aria-hidden /><span className="min-w-0 text-[14px] font-bold leading-snug">{p.app}</span></li>)}</ul>
              <div className="mt-4 rounded-2xl bg-slate-50 px-3.5 py-3 text-[12.5px] leading-snug text-slate-600">
                <b className="text-slate-800">Free stays free:</b> Home, Tasks, Calendar, Notes, Reminders, {FREE_APPS} plugins of your choice shared by your hubs, and {FREE_AI_TRIES} tries of the AI. Nothing is ever deleted if you go back to Free.
              </div>
            </>}
          {note && <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700" role="status">{note}</p>}
          <div className="mt-4">
            {native
              ? <button type="button" onClick={close} className="flex min-h-11 w-full items-center justify-center rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-50">{plan?.unlimited ? "Done" : "Not now"}</button>
              : !plan
              ? <button type="button" onClick={refreshTodoPlan} className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-700" data-testid="todo-upgrade-check-plan">Checking your plan… Tap to retry</button>
              : plan.unlimited
              ? (plan.paidByYou
                ? <button type="button" disabled={busy} onClick={() => go("/api/billing/addon-portal", plan.paidProduct ?? "unlimited")} className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50" data-testid="todo-upgrade-manage">{busy ? "Opening…" : "Manage billing"}</button>
                : <button type="button" onClick={close} className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold text-white">Done</button>)
              : <div className="space-y-2">
                  {yearly && plan?.payment !== false && <button type="button" disabled={busy} onClick={() => go("/api/billing/addon-checkout", "unlimited_year")} className="relative flex min-h-14 w-full flex-col items-center justify-center rounded-2xl bg-violet-600 px-3 py-2 text-sm font-bold text-white shadow-sm hover:bg-violet-700 disabled:opacity-60" data-testid="todo-upgrade-buy-year">
                    <span className="flex items-center gap-2"><Sparkles className="h-4 w-4" />{busy ? "Opening checkout…" : `${usd(yearly)} a year`}</span>
                    {!busy && <span className="text-[11px] font-semibold text-white/85">Save {saves}% vs. monthly</span>}
                  </button>}
                  <button type="button" disabled={busy || plan?.payment === false} onClick={() => go("/api/billing/addon-checkout", "unlimited")} className="flex min-h-[52px] w-full flex-col items-center justify-center rounded-2xl bg-violet-600 px-3 py-2 text-sm font-bold text-white shadow-sm hover:bg-violet-700 disabled:opacity-60" data-testid="todo-upgrade-buy">
                    <span className="flex items-center gap-2"><Sparkles className="h-4 w-4" />{busy ? "Opening checkout…" : plan?.payment === false ? "Payments aren't set up yet" : trial ? `Start your ${trial}-day free trial` : `Get it for ${price} a month`}</span>
                    {!busy && trial > 0 && plan?.payment !== false && <span className="text-[11.5px] font-semibold text-white/85">Then {price} a month. Cancel any time before and pay nothing.</span>}
                  </button>
                  <button type="button" onClick={close} className="flex min-h-11 w-full items-center justify-center rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-50" data-testid="todo-upgrade-later">Not now</button>
                </div>}
          </div>
          <details className="mt-3 text-xs text-slate-500">
            <summary className="cursor-pointer py-2 font-semibold">Fair use</summary>
            <p className="leading-5">{plan?.fairUse}</p>
          </details>
        </div>
      </div>
    </div>
  );
}
/** Free or Unlimited, with the apps added across both hubs, for the Customize panel and the App Store. `hubApps` is this hub's count now. */
export function PlanCard({ hub, hubApps }: { hub: "work" | "life"; hubApps: number }) {
  const plan = useTodoPlan();
  if (!plan) return null;
  if (plan.unlimited) {
    return <button type="button" onClick={() => openUpgrade("plan")} className="mb-3 flex w-full items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-3 text-left text-sm text-violet-900" data-testid="todo-plan-card">
      <InfinityIcon className="h-5 w-5 shrink-0" /><span className="min-w-0 flex-1"><span className="block font-bold">Todo Super App Unlimited</span><span className="block text-xs text-violet-700">Every plugin in the Plugin Store · {plan.ai.left} AI uses left this month</span></span>
    </button>;
  }
  const used = hubApps + (hub === "work" ? plan.apps.life : plan.apps.work);
  const limit = plan.apps.limit ?? FREE_APPS;
  const full = used >= limit;
  return <div className="mb-3 rounded-xl border border-slate-200 p-3 text-sm" data-testid="todo-plan-card">
    <div className="flex items-center justify-between gap-3">
      <span className="font-bold text-slate-900">Free plan</span>
      <button type="button" onClick={() => openUpgrade("plan")} className="min-h-10 rounded-xl bg-violet-600 px-3 text-xs font-bold text-white hover:bg-violet-700" data-testid="todo-plan-upgrade">Get Todo Super App Unlimited</button>
    </div>
    <div className="mt-2 flex items-center gap-2">
      <div className="flex flex-1 gap-1" aria-hidden>{Array.from({ length: limit }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < used ? (full ? "bg-amber-500" : "bg-violet-500") : "bg-slate-100"}`} />)}</div>
      <span className={`shrink-0 text-xs font-semibold ${full ? "text-amber-700" : "text-slate-600"}`}>{Math.min(used, 99)} of {limit} plugins</span>
    </div>
    <p className="mt-1.5 text-xs text-slate-500">{used > limit ? "You can keep every plugin you have. To add another, remove one or get Todo Super App Unlimited." : "Plugins from the Plugin Store, shared by WorkHub and LifeHub. Built-in sections are always free."} · {plan.ai.left > 0 ? `${plan.ai.left} of ${FREE_AI_TRIES} free AI tries left` : "Free AI tries used"}</p>
  </div>;
}

/** Is there room to switch on another automation in this hub? (`here`: switched on in this hub now.) FamilyHub's
 *  don't count. Before the plan loads, Free's allowance is kept locally; the server checks every save too. */
export function automationsRoom(plan: TodoPlan | null, hub: "work" | "life", here: number): boolean {
  if (plan?.unlimited) return true;
  const other = plan?.automations ? (hub === "work" ? plan.automations.life : plan.automations.work) : 0;
  return here + other < (plan?.automations?.limit ?? FREE_AUTOMATIONS);
}

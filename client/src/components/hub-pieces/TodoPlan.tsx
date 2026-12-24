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
import UnlimitedScreen from "@/components/UnlimitedScreen";
import { ICONS as STORE_ICONS } from "@/components/plugin-store/PluginStore";
import { IOS, IOS_CSS, IosClose, SymbolTile } from "@/components/setup/ios";
import { allAccessAppleOffer, appleStoreReady } from "@/lib/appleStore";
import { lockPageScroll } from "@/lib/scrollLock";
import { haptic, tapFeel } from "@/lib/haptics";
import { PLUGIN_COUNT_LABEL, type Plugin } from "@shared/pluginStore";
import { ALL_ACCESS } from "@shared/allAccess";
import { AI_LIMIT, APPS_FULL, FREE_AI_TRIES, FREE_APPS, appsBlockedFor, appsFullFor, otherHubApps, type PlanApps, type PlanHub } from "@shared/todoPlan";
import type { ComponentType } from "react";
import { AUTOMATIONS_FULL, FREE_AUTOMATIONS } from "@shared/automations";

export type TodoPlan = {
  unlimited: boolean; via: string | null; endsAt: string | null; apps: PlanApps;
  ai: { limit: number; used: number; left: number }; priceCents: number; yearlyCents: number | null; payment: boolean; paidByYou: boolean; paidProduct: "unlimited" | "unlimited_year" | "all_access" | null; allAccess?: boolean; fairUse: string;
  /** The website's free trial this account can still start (0 = none). */ trialDays?: number;
  /** Automations switched on in each hub (shared/automations.ts); limit null on Unlimited. */ automations?: { work: number; life: number; limit: number | null };
};
type Reason = "apps" | "ai" | "plan" | "automations";

const OPEN = "arise-upgrade";
const REFRESH = "arise-plan:refresh";
/** The plugin someone tried to add (shown on the "Make room" sheet). */
export type WantedPlugin = { id: string; name: string; color: string; icon: string };
export const openUpgrade = (reason: Reason = "plan", want?: WantedPlugin | null) =>
  window.dispatchEvent(new CustomEvent(OPEN, { detail: { reason, want: want ? { id: want.id, name: want.name, color: want.color, icon: want.icon } : null } }));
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

/** Plugins in the other hubs: Free's 3 are across WorkHub, LifeHub and FamilyHub together (shared/todoPlan.ts). */
export const otherApps = (plan: TodoPlan | null, hub: PlanHub) => otherHubApps(plan?.apps, hub);
/**
 * Would this change add an app past Free's 3? `before` and `after` are this hub's app counts; the
 * other hubs' come from the plan. Before loading finishes, the local free allowance is enforced
 * (never "still loading" as Unlimited, or a fast run of installs could slip past the 3).
 */
export const appsBlocked = (plan: TodoPlan | null, hub: PlanHub, before: number, after: number) => appsBlockedFor(plan, hub, before, after);
/** Is a free account already at its 3 apps (counting this hub's `here` apps now)? */
export const appsFull = (plan: TodoPlan | null, hub: PlanHub, here: number) => appsFullFor(plan, hub, here);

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
export function UpgradeHost({ hub, planHub, free }: { hub: "work" | "life";
  /** Which hub's plugins `free` lists: LifeHub, FamilyHub or WorkHub (defaults to `hub`). */ planHub?: PlanHub;
  /** This hub's plugins that use one of Free's 3, how many count here, and how to remove one or add the one wanted
   *  (the "Make room" sheet, prototype 2, Dec 24, 2026). */
  free?: { mine: Plugin[]; here: number; remove: (p: Plugin) => void; add: (id: string) => void };
}) {
  const { token } = useAuth();
  const plan = useTodoPlan();
  const [reason, setReason] = useState<Reason | null>(null);
  const [want, setWant] = useState<WantedPlugin | null>(null);
  const [unlimitedOpen, setUnlimitedOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const confirmed = useRef(false);

  useEffect(() => { watchForLimits(); }, []);
  useEffect(() => {
    const open = (e: Event) => {
      // Never interrupt the first-run setup or the tour with a sales box.
      if (typeof document !== "undefined" && document.querySelector("[data-backdrop-hold], [data-testid=\"app-walkthrough\"]")) return;
      const d = (e as CustomEvent).detail;
      setNote(""); setWant(d?.want && typeof d.want.id === "string" ? d.want : null); setReason((d?.reason as Reason) || "plan"); };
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

  const native = isNativeApp();
  if (unlimitedOpen) return <UnlimitedScreen token={token} onClose={() => setUnlimitedOpen(false)} onBought={refreshTodoPlan} />;
  if (!reason) return null;
  // A plugin past Free's 3: the "Make room" sheet, in every hub (the website's Get Unlimited opens the box below).
  if (reason === "apps" && !plan?.unlimited) return <MakeRoom hub={planHub ?? hub} plan={plan} want={want} free={free} onClose={() => setReason(null)}
    onUnlimited={() => { if (native) { setReason(null); setUnlimitedOpen(true); } else setReason("plan"); }} />;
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
    : reason === "apps" ? "Remove one to make room, or see what Unlimited adds."
    : reason === "ai" ? `You've used your ${FREE_AI_TRIES} free tries. Arise Intelligence, Add with AI and meal estimates are part of Todo Super App Unlimited, along with every plugin.`
    : reason === "automations" ? `Free includes ${FREE_AUTOMATIONS} automations switched on. Switch one off to make room, or get as many as you like with Todo Super App Unlimited.`
    : "One plan for everything in Todo Super App.";
  // On the iPhone the offer card (AllAccessOffer) lists what's included, with Apple's price and trial; on the website
  // the box compares Free with Unlimited (CompareTable, below).

  return (
    <div className="fixed inset-0 z-[900] flex items-center justify-center bg-slate-950/55 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] pt-[calc(var(--sat,env(safe-area-inset-top,0px))+12px)] backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="upgrade-title" data-testid="todo-upgrade" data-light-island="" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {/* A compact card in the middle of the screen, never taller than it: the close button always shows, the rest scrolls. */}
      <div className="relative flex max-h-[min(100%,640px)] w-full max-w-sm flex-col overflow-hidden rounded-3xl bg-white text-slate-900 shadow-2xl">
        {/* The header stays put (and its X with it); everything under it scrolls. (Prototype 3, "Free vs Unlimited", Dec 22, 2026.) */}
        <div className="relative shrink-0 px-5 pb-2 pt-5">
          <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200" data-testid="todo-upgrade-close"><X className="h-5 w-5" /></button>
          {trial > 0 && <p className="mb-2 inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-[11.5px] font-black uppercase tracking-wide text-emerald-800" data-testid="todo-upgrade-trial-badge">{trial}-day free trial</p>}
          <h2 id="upgrade-title" className="pr-11 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-slate-950">{title}</h2>
          <p className="mt-1.5 text-[14px] leading-snug text-slate-600">{lead}</p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3" data-testid="todo-upgrade-body">
          {native
            ? <div data-testid="todo-plan-native"><AllAccessOffer compact note={NATIVE_NO_PURCHASE} authToken={token} onBought={refreshTodoPlan} /></div>
            : <CompareTable reason={reason} unlimited={!!plan?.unlimited} />}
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
                  {yearly && plan?.payment !== false && <button type="button" disabled={busy} onClick={() => go("/api/billing/addon-checkout", "unlimited_year")} className="relative flex min-h-14 w-full flex-col items-center justify-center rounded-[18px] bg-[#5b4fe0] px-3 py-2 text-sm font-bold text-white shadow-sm hover:bg-violet-700 disabled:opacity-60" data-testid="todo-upgrade-buy-year">
                    <span className="flex items-center gap-2"><Sparkles className="h-4 w-4" />{busy ? "Opening checkout…" : `${usd(yearly)} a year`}</span>
                    {!busy && <span className="text-[11px] font-semibold text-white/85">Save {saves}% vs. monthly</span>}
                  </button>}
                  <button type="button" disabled={busy || plan?.payment === false} onClick={() => go("/api/billing/addon-checkout", "unlimited")} className="flex min-h-14 w-full flex-col items-center justify-center rounded-[18px] bg-[#5b4fe0] px-3 py-2 text-[15px] font-bold text-white shadow-sm hover:bg-[#4b40d0] disabled:opacity-60" data-testid="todo-upgrade-buy">
                    <span className="flex items-center gap-2"><Sparkles className="h-4 w-4" />{busy ? "Opening checkout…" : plan?.payment === false ? "Payments aren't set up yet" : trial ? `Start your ${trial}-day free trial` : `Get it for ${price} a month`}</span>
                    {!busy && trial > 0 && plan?.payment !== false && <span className="text-[11.5px] font-semibold text-white/85">Then {price} a month. Cancel any time before and pay nothing.</span>}
                  </button>
                  <button type="button" onClick={close} className="flex min-h-11 w-full items-center justify-center rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-50" data-testid="todo-upgrade-later">Stay on Free</button>
                  <p className="text-center text-[12px] leading-snug text-slate-500">Nothing is ever deleted if you go back to Free.</p>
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
/** Free next to Unlimited, row by row (prototype 3 of the upgrade box, Dec 22, 2026). The row for why the box opened
 *  (plugins, AI or automations) is picked out. */
type CompareRow = { id: string; label: string; free: string | boolean; unlimited: string | boolean; why?: Reason };
export const COMPARE_ROWS: CompareRow[] = [
  { id: "plugins", label: "Plugins", free: String(FREE_APPS), unlimited: PLUGIN_COUNT_LABEL, why: "apps" },
  { id: "ai", label: "Arise Intelligence", free: `${FREE_AI_TRIES} tries`, unlimited: "Unlimited", why: "ai" },
  { id: "storage", label: "Storage", free: "1 GB", unlimited: `${ALL_ACCESS.storageGb} GB` },
  { id: "automations", label: "Automations", free: String(FREE_AUTOMATIONS), unlimited: "Unlimited", why: "automations" },
  { id: "premium", label: "Premium fitness & food", free: false, unlimited: true },
  { id: "notes", label: "Notes Plus", free: false, unlimited: true },
  { id: "basics", label: "Tasks, calendar, notes", free: true, unlimited: true },
];
function CompareCell({ value, strong }: { value: string | boolean; strong?: boolean }) {
  if (value === true) return <Check className="mx-auto h-[18px] w-[18px]" strokeWidth={2.6} aria-label="Included" />;
  if (value === false) return <span aria-label="Not included" className="text-slate-400">—</span>;
  return <span className={strong ? "font-extrabold" : undefined}>{value}</span>;
}
function CompareTable({ reason, unlimited }: { reason: Reason; unlimited: boolean }) {
  return <table className="w-full border-separate border-spacing-0 text-[14px] text-slate-900" data-testid="todo-upgrade-compare">
    <thead><tr>
      <th scope="col" className="pb-2.5 text-left"><span className="sr-only">Feature</span></th>
      <th scope="col" className="w-[68px] pb-2.5 text-[13px] font-bold text-slate-500">Free</th>
      <th scope="col" className="w-[92px] rounded-t-[14px] bg-[#5b4fe0] py-2.5 text-[13px] font-extrabold text-white">{unlimited ? "You have" : "Unlimited"}</th>
    </tr></thead>
    <tbody>{COMPARE_ROWS.map((r, i) => {
      const hit = !unlimited && r.why === reason, last = i === COMPARE_ROWS.length - 1;
      return <tr key={r.id} data-testid={`compare-${r.id}`} data-why={hit ? "" : undefined}>
        <th scope="row" className={`border-t border-slate-100 py-2.5 pr-2 text-left font-semibold leading-snug ${hit ? "text-[#3f35c9]" : ""}`}>{r.label}{hit && <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-1.5 py-px align-middle text-[10.5px] font-bold uppercase tracking-wide text-amber-800">{r.why === "ai" ? "Used up" : "Full"}</span>}</th>
        <td className={`border-t border-slate-100 py-2.5 text-center ${r.free === true ? "text-[#3f35c9]" : "text-slate-500"}`}><CompareCell value={r.free} /></td>
        <td className={`bg-[#f1efff] py-2.5 text-center text-[#3f35c9] ${last ? "rounded-b-[14px]" : ""}`}><CompareCell value={r.unlimited} strong /></td>
      </tr>;
    })}</tbody>
  </table>;
}

/** Free or Unlimited, with the apps added across both hubs, for the Customize panel and the App Store. `hubApps` is this hub's count now. */
export function PlanCard({ hub, hubApps }: { hub: PlanHub; hubApps: number }) {
  const plan = useTodoPlan();
  if (!plan) return null;
  if (plan.unlimited) {
    return <button type="button" onClick={() => openUpgrade("plan")} className="mb-3 flex w-full items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-3 text-left text-sm text-violet-900" data-testid="todo-plan-card">
      <InfinityIcon className="h-5 w-5 shrink-0" /><span className="min-w-0 flex-1"><span className="block font-bold">Todo Super App Unlimited</span><span className="block text-xs text-violet-700">Every plugin in the Plugin Store · {plan.ai.left} AI uses left this month</span></span>
    </button>;
  }
  const used = hubApps + otherApps(plan, hub);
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

const HUB_NAMES: Record<PlanHub, string> = { life: "LifeHub", family: "FamilyHub", work: "WorkHub" };
/** A plugin's own symbol, white on its colour, the size of a Settings row's icon (or bigger for the sheet's top). */
function PluginTile({ p, size = 30, glyph = 17 }: { p: { color: string; icon: string }; size?: number; glyph?: number }) {
  const Icon = (STORE_ICONS[p.icon] ?? Sparkles) as ComponentType<any>;
  return <span aria-hidden="true" className="grid shrink-0 place-items-center text-white" style={{ width: size, height: size, borderRadius: size * 0.24, background: p.color || IOS.accent }}><Icon style={{ width: glyph, height: glyph }} strokeWidth={2.1} /></span>;
}
/** Free's 3 are full (prototype 2): a sheet over the dimmed hub. Remove one of your plugins right here to make room
 *  for the one you tapped, or get every plugin with Unlimited. */
function MakeRoom({ hub, plan, want, free, onClose, onUnlimited }: { hub: PlanHub; plan: TodoPlan | null; want: WantedPlugin | null; free?: { mine: Plugin[]; here: number; remove: (p: Plugin) => void; add: (id: string) => void };
  onClose: () => void; onUnlimited: () => void }) {
  useEffect(() => lockPageScroll(), []);
  const [closing, setClosing] = useState(false);
  const close = () => { if (closing) return; setClosing(true); window.setTimeout(onClose, 260); };
  const limit = plan?.apps.limit ?? FREE_APPS;
  const others = (["life", "family", "work"] as PlanHub[]).filter((h) => h !== hub).map((h) => ({ hub: h, n: (plan?.apps as any)?.[h] || 0 })).filter((o) => o.n > 0);
  const used = (free?.here ?? 0) + otherHubApps(plan?.apps, hub);
  const open = Math.max(0, limit - used);
  const name = want?.name || "a new plugin";
  // Apple's price and trial in the app; the website's otherwise.
  const [offer, setOffer] = useState<{ price: string; trial: number } | null>(null);
  useEffect(() => { if (isNativeApp() && appleStoreReady()) void allAccessAppleOffer().then((o) => { if (o?.price) setOffer({ price: o.price, trial: o.trialDays ?? 0 }); }); }, []);
  const webTrial = !isNativeApp() ? plan?.trialDays ?? 0 : 0;
  const sub = offer ? (offer.trial > 0 ? `Free for ${offer.trial} days, then ${offer.price}/month` : `${offer.price}/month`)
    : !isNativeApp() && plan ? (webTrial > 0 ? `Free for ${webTrial} days, then ${usd(plan.priceCents)}/month` : `${usd(plan.priceCents)}/month`) : "Every plugin, with no limits";
  const sep = IOS.sep;
  const rows = free?.mine ?? [];
  return <div onClickCapture={(e) => tapFeel(e.target)} className="kb-sheet fixed inset-0 z-[900] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={`${open ? "There’s room for" : "Make room for"} ${name}`} data-testid="todo-upgrade" data-reason="apps" data-light-island style={{ fontFamily: IOS.font, colorScheme: "light" }}>
    <style>{IOS_CSS}</style>
    <button type="button" aria-label="Close" data-haptic="none" onClick={close} className="ios-fade absolute inset-0 cursor-default" style={{ background: "rgba(0,0,0,.38)", opacity: closing ? 0 : 1, transition: "opacity .26s ease" }} />
    <div className="ios-sheet relative w-full max-w-[430px] rounded-t-[38px] bg-[#f2f2f7] sm:rounded-[38px] px-4 pb-[max(20px,env(safe-area-inset-bottom,0px))] pt-1.5 text-black" style={{ transform: closing ? "translateY(100%)" : undefined, transition: "transform .26s cubic-bezier(.32,.72,0,1)" }}>
      <div className="mx-auto h-[5px] w-9 rounded-[3px] bg-[rgba(60,60,67,.3)]" />
      <div className="mt-1 flex justify-end"><IosClose onClick={close} testId="todo-upgrade-close" /></div>
      <div className="flex flex-col items-center px-4 text-center">
        {want ? <PluginTile p={want} size={56} glyph={30} /> : <SymbolTile tint={IOS.accent} path="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM17 13v7M13.5 16.5h7" size={56} glyph={30} />}
        <h1 className="m-0 mt-3.5 text-[24px] font-bold leading-[1.2] tracking-[-.01em]">{open ? `There’s room for ${name}` : `Make room for ${name}`}</h1>
        <p className="mt-1.5 text-[15px] leading-[1.4]" style={{ color: IOS.soft }}>{open ? (want ? `You have a free spot. Add ${want.name} now, or keep exploring.` : "You have a free spot for another plugin.") : `Free includes ${limit} plugins. Remove one to add ${name}, or get every plugin with Unlimited.`}</p>
      </div>
      <p className="mx-4 mb-1.5 mt-[22px] text-[13px]" style={{ color: IOS.soft }}>YOUR FREE PLUGINS</p>
      <div className="duo-scroll max-h-[34dvh] overflow-y-auto overscroll-contain rounded-[12px] bg-white" data-testid="todo-free-plugins">
        {rows.map((p, k) => <div key={p.id} className="flex items-center gap-3.5 px-4">
          <PluginTile p={p} />
          <span className="flex min-h-[50px] min-w-0 flex-1 items-center" style={{ boxShadow: k < rows.length - 1 || others.length || open ? sep : "none" }}>
            <span className="min-w-0 flex-1 truncate text-[17px]">{p.name}</span>
            <button type="button" data-haptic="medium" onClick={() => { free?.remove(p); haptic("success"); refreshTodoPlan(); }} className="py-2 pl-2 text-[17px] text-[#ff3b30]" data-testid={`todo-remove-${p.id}`}>Remove</button>
          </span>
        </div>)}
        {others.map((o, k) => <div key={o.hub} className="flex items-center gap-3.5 px-4">
          <SymbolTile tint="#8e8e93" path="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />
          <span className="flex min-h-[50px] min-w-0 flex-1 items-center" style={{ boxShadow: k < others.length - 1 || open ? sep : "none" }}>
            <span className="min-w-0 flex-1 text-[17px]">{o.n} in {HUB_NAMES[o.hub]}</span>
            <span className="text-[15px]" style={{ color: IOS.soft }}>Remove there</span>
          </span>
        </div>)}
        {open > 0 && <div className="flex min-h-[50px] items-center gap-3.5 px-4" data-testid="todo-spot-open">
          <span className="h-[30px] w-[30px] shrink-0 rounded-[8px] border-[1.5px] border-dashed border-[#c7c7cc]" />
          <span className="flex-1 text-[17px]" style={{ color: IOS.soft }}>{open} {open === 1 ? "spot" : "spots"} open</span>
          {want && free && <button type="button" data-haptic="success" onClick={() => { free.add(want.id); onClose(); }} className="text-[17px] font-semibold" style={{ color: IOS.accent }} data-testid="todo-add-wanted">Add {want.name}</button>}
        </div>}
      </div>
      <button type="button" data-haptic="medium" onClick={onUnlimited} className="ios-press mt-4 flex h-14 w-full flex-col items-center justify-center rounded-[14px] text-white" style={{ background: IOS.accent }} data-testid="todo-get-unlimited">
        <span className="text-[17px] font-semibold tracking-[-.01em]">Get Unlimited</span><span className="mt-px text-[12px] opacity-85">{sub}</span>
      </button>
    </div>
  </div>;
}

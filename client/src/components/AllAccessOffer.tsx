// The Todo Super App Unlimited offer in the iPhone apps (shared/allAccess.ts), on sign-up and upgrade screens.
//  - With a free trial set in App Store Connect (3 days for To Do) and not used yet by this Apple ID, the
//    button starts the trial and says what it costs after.
//  - App builds with Apple in-app purchase (lib/appleStore.ts): subscribe in the app at Apple's price.
//  - US App Store: also the website price and a link to buy it on arisetodo.com.
//  - Elsewhere, without in-app purchase: what's included, no price or link (App Review 3.1.1).
import { useEffect, useState, type MouseEvent } from "react";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import { ALL_ACCESS, allAccessLink, type AllAccessApp, usRegion } from "@shared/allAccess";
import { LEGAL, isNativeApp, openOutside } from "@/lib/nativeApp";
import { API_BASE } from "@/lib/queryClient";
import { allAccessAppleOffer, appStoreCountry, appleStoreReady, buyAllAccessWithApple, restoreApplePurchases } from "@/lib/appleStore";

export default function AllAccessOffer({ dark = false, className = "", note, authToken, onBought, app = "todo", handoff, compact = false }: {
  dark?: boolean; className?: string; note?: string;
  /** In a pop-up: what's included as short lines (names only), so it fits on one screen. */ compact?: boolean;
  /** Which app this is in: the website page wears its name and colors. */
  app?: AllAccessApp;
  /** Makes the one-use sign-in code (Podster, whose accounts are its own). Left out: the Arise session's. */
  handoff?: () => Promise<string | null>;
  /** The signed-in account's session; without it (on sign-up) the in-app button asks them to make an account first. */
  authToken?: string | null; onBought?: () => void;
}) {
  const apple = appleStoreReady();
  const [applePrice, setApplePrice] = useState<string | null>(null);
  // The free trial this Apple ID can still start (App Store Connect's introductory offer), in days; 0 = none.
  const [trialDays, setTrialDays] = useState(0);
  // The trial new subscribers get (set in App Store Connect), even when this Apple ID has already had it.
  const [offerDays, setOfferDays] = useState(0);
  // With the store plugin, only the App Store country decides; the phone's region is the guess for builds without it.
  // The US website link only when the App Store storefront itself is the US one (never guessed from the
  // phone's language), so App Review sees exactly what customers in each storefront see.
  const [us, setUs] = useState(() => (apple || isNativeApp() ? false : usRegion()));
  const [busy, setBusy] = useState<"" | "buy" | "restore">("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!apple) return;
    void allAccessAppleOffer().then((o) => { setApplePrice(o?.price ?? null); setTrialDays(o?.trialDays ?? 0); setOfferDays(o?.offerDays ?? 0); });
    void appStoreCountry().then((c) => { if (c) setUs(c === "USA"); });
  }, [apple]);
  const buy = async () => {
    if (!authToken) return;
    setBusy("buy"); setMsg("");
    try {
      const r = await buyAllAccessWithApple(authToken);
      if (r.status === "purchased") { setMsg(r.live ? "You have Todo Super App Unlimited. Enjoy!" : "Purchase received. It switches on in a moment."); onBought?.(); }
      else if (r.status === "pending") setMsg("Waiting for approval. Todo Super App Unlimited switches on once it's approved.");
    } catch (e: any) { setMsg(e?.message || "The purchase didn't go through."); }
    setBusy("");
  };
  const restore = async () => {
    if (!authToken) return;
    setBusy("restore"); setMsg("");
    try { const r: any = await restoreApplePurchases(authToken); setMsg(r?.none ? "No Todo Super App Unlimited purchase was found for this Apple ID." : r?.live ? "Restored. You have Todo Super App Unlimited." : "Your Todo Super App Unlimited purchase has ended."); if (r?.live) onBought?.(); }
    catch (e: any) { setMsg(e?.message || "Couldn't restore purchases."); }
    setBusy("");
  };
  // Signed in: Safari opens the Todo Super App Unlimited page already signed in (a one-use code, never the password or
  // token). Signed out, or if the code can't be made: the plain link, where they sign in or make an account.
  const openSite = async (e: MouseEvent) => {
    if (!authToken && !handoff) return; // the plain link
    e.preventDefault();
    let code: string | null = null;
    try {
      if (handoff) code = await handoff();
      else {
        const r = await fetch(`${API_BASE}/api/auth/web-handoff/start`, { method: "POST", headers: { Authorization: `Bearer ${authToken}` }, cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (r.ok && typeof d.code === "string") code = d.code;
      }
    } catch { /* the plain link, where they sign in */ }
    openOutside(allAccessLink(app, code));
  };
  const ink = dark ? "text-white" : "text-[#111018]", soft = dark ? "text-white/65" : "text-[#6b6879]";
  const inApp = apple && !!applePrice;
  const shownPrice = inApp ? applePrice : us ? ALL_ACCESS.price : null;
  return <section data-testid="all-access-offer" className={`rounded-[16px] p-4 text-left ${dark ? "bg-white/[.06] ring-1 ring-white/10" : "bg-white ring-1 ring-black/[.06]"} ${className}`}>
    {inApp && trialDays > 0 && <p className="mb-2 inline-flex items-center rounded-full bg-emerald-500 px-2.5 py-1 text-[11.5px] font-bold uppercase tracking-wide text-white" data-testid="all-access-trial-badge">{trialDays}-day free trial</p>}
    <div className="flex items-baseline justify-between gap-3">
      <p className={`text-[16px] font-bold ${ink}`}>{ALL_ACCESS.name}</p>
      {shownPrice && <p className={`text-[15px] font-bold ${ink}`}>{shownPrice}<span className={`ml-1 text-[13px] font-medium ${soft}`}>{ALL_ACCESS.per}</span></p>}
    </div>
    <p className={`mt-0.5 text-[13px] ${soft}`}>Everything in Todo Super App. Signing up is free, with 3 plugins and {ALL_ACCESS.freeAiTries} free tries of the AI.</p>
    <ul className={compact ? "mt-2.5 grid grid-cols-1 gap-1.5" : "mt-3 space-y-2.5"} data-compact={compact ? "" : undefined}>{ALL_ACCESS.perks.filter((p) => !(isNativeApp() && p.app === "Arise Podcasts")).map((p) => isNativeApp() ? { ...p, detail: p.detail.replace(/, with a guest pass for a friend/, "") } : p).map((p) => <li key={p.app} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#5b4fe0]" aria-hidden /><span className="min-w-0"><span className={`block text-[14px] font-semibold leading-snug ${ink}`}>{p.app}</span>{!compact && <span className={`block text-[12px] leading-snug ${soft}`}>{p.detail}</span>}</span></li>)}</ul>
    {inApp && (authToken
      ? <>
          <button type="button" onClick={() => void buy()} disabled={!!busy} data-testid="all-access-apple-buy" className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-[#5b4fe0] text-[15px] font-semibold text-white active:opacity-80 disabled:opacity-60">{busy === "buy" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{trialDays ? `Start ${trialDays}-day free trial` : `Subscribe · ${applePrice} a month`}</button>
          {trialDays > 0 && <p className={`mt-1.5 text-center text-[12.5px] font-medium ${soft}`} data-testid="all-access-trial">Free for {trialDays} days, then {applePrice} a month. Cancel any time before then and you pay nothing.</p>}
          {!trialDays && offerDays > 0 && <p className={`mt-1.5 text-center text-[12.5px] ${soft}`} data-testid="all-access-trial-used">New subscribers get {offerDays} days free. This Apple ID has already had its free trial.</p>}
          <button type="button" onClick={() => void restore()} disabled={!!busy} className={`mt-1 h-9 w-full text-[13px] font-semibold ${dark ? "text-white/80" : "text-[#5b4fe0]"}`}>{busy === "restore" ? "Restoring…" : "Restore purchases"}</button>
        </>
      : <p className={`mt-3 text-[12.5px] ${soft}`}>Make your free account, then subscribe right in the app.</p>)}
    {us && <a href={allAccessLink(app)} target="_blank" rel="noreferrer" onClick={(e) => void openSite(e)} data-testid="all-access-offer-link" className={inApp ? `mt-1 flex h-10 w-full items-center justify-center gap-1.5 text-[13.5px] font-semibold ${dark ? "text-white/80" : "text-[#5b4fe0]"}` : "mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#5b4fe0] text-[15px] font-semibold text-white active:opacity-80"}>{inApp ? `Or get it on arisetodo.com for ${ALL_ACCESS.price}` : "Get it on arisetodo.com"}<ExternalLink className="h-4 w-4" aria-hidden /></a>}
    {!inApp && !us && <p className={`mt-3 text-[12.5px] ${soft}`}>{note ?? "Already have it? It works here when you sign in."}</p>}
    {msg && <p role="status" className={`mt-2 text-[13px] ${ink}`}>{msg}</p>}
    {inApp && <p className={`mt-2 text-[11px] leading-snug ${soft}`}>{trialDays > 0 ? `${trialDays}-day free trial, then ${applePrice} a month; cancel before the trial ends and you won't be charged. ` : ""}Renews monthly at {applePrice} until cancelled. Payment is charged to your Apple ID; cancel any time in Settings › Apple ID › Subscriptions at least 24 hours before it renews. <a href={LEGAL.terms} target="_blank" rel="noreferrer" className="underline">Terms of Use</a> · <a href={LEGAL.privacy} target="_blank" rel="noreferrer" className="underline">Privacy Policy</a></p>}
  </section>;
}

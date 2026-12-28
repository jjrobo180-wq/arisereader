// The Todo Super App Unlimited screen in the iPhone app (prototype 2, approved Dec 24, 2026): full screen, the real app
// on three iPhones, four lines of what it adds, Apple's price and trial, one button. Buying follows the same rules as
// everywhere else (components/AllAccessOffer.tsx):
//  - With Apple in-app purchase: Apple's price, and the free trial when this Apple ID can still start it.
//  - US App Store without in-app purchase: the website's price and a link to buy it on arisetodo.com.
//  - Elsewhere: what's included, with no price or link (App Review 3.1.1).
import { useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ALL_ACCESS, allAccessLink } from "@shared/allAccess";
import { PLUGIN_COUNT_LABEL } from "@shared/pluginCount";
import { LEGAL, NATIVE_NO_PURCHASE, openOutside } from "@/lib/nativeApp";
import { API_BASE } from "@/lib/queryClient";
import { allAccessAppleOffer, appStoreCountry, appleStoreReady, buyAllAccessWithApple, restoreApplePurchases } from "@/lib/appleStore";
import { lockPageScroll } from "@/lib/scrollLock";
import { BACKDROP_REFRESH, sendBackdrop } from "@/lib/nativeBackdrop";
import { haptic, tapFeel } from "@/lib/haptics";
import { IOS, IOS_CSS, IOS_PAGE, IosButton, IosClose } from "@/components/setup/ios";
import { trackStep } from "@/lib/userSteps";

// Three lines (the owner, Dec 24, 2026: "don't mention the Arise Notes Plus").
export const UNLIMITED_LINES = [`All ${PLUGIN_COUNT_LABEL} plugins, even premium`, "Unlimited Arise Intelligence", `${ALL_ACCESS.storageGb} GB of storage`];

export default function UnlimitedScreen({ token, onClose, onBought }: { token: string | null | undefined; onClose: () => void; onBought?: () => void }) {
  const apple = appleStoreReady();
  const [price, setPrice] = useState<string | null>(null);
  const [trialDays, setTrialDays] = useState(0);
  /** The free trial set in App Store Connect, whether or not this Apple ID can still start it. */
  const [offerDays, setOfferDays] = useState(0);
  const [us, setUs] = useState(false);
  const [busy, setBusy] = useState<"" | "buy" | "restore">("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!apple) return;
    void allAccessAppleOffer().then((o) => { setPrice(o?.price ?? null); setTrialDays(o?.trialDays ?? 0); setOfferDays(o?.offerDays ?? 0); });
    void appStoreCountry().then((c) => { if (c) setUs(c === "USA"); });
  }, [apple]);
  useEffect(() => lockPageScroll({ fixed: true }), []);
  // Where new users stop (shared/userSteps.ts).
  useEffect(() => { trackStep(null, "saw_unlimited"); }, []);
  useEffect(() => { sendBackdrop("#f5f3ff"); return () => { window.dispatchEvent(new Event(BACKDROP_REFRESH)); }; }, []);
  const inApp = apple && !!price;

  const buy = async () => {
    if (!token || busy) return;
    if (trialDays > 0) trackStep(null, "tapped_trial");
    setBusy("buy"); setMsg("");
    try {
      const r = await buyAllAccessWithApple(token);
      if (r.status === "purchased") { haptic("success"); setMsg(r.live ? "You have Todo Super App Unlimited. Enjoy!" : "Purchase received. It switches on in a moment."); onBought?.(); window.setTimeout(onClose, 1200); }
      else if (r.status === "pending") setMsg("Waiting for approval. Todo Super App Unlimited switches on once it's approved.");
    } catch (e: any) { haptic("error"); setMsg(e?.message || "The purchase didn't go through."); }
    setBusy("");
  };
  const restore = async () => {
    if (!token || busy) return;
    setBusy("restore"); setMsg("");
    try {
      const r: any = await restoreApplePurchases(token);
      setMsg(r?.none ? "No Todo Super App Unlimited purchase was found for this Apple ID." : r?.live ? "Restored. You have Todo Super App Unlimited." : "Your Todo Super App Unlimited purchase has ended.");
      if (r?.live) { haptic("success"); onBought?.(); }
    } catch (e: any) { haptic("error"); setMsg(e?.message || "Couldn't restore purchases."); }
    setBusy("");
  };
  // US App Store without in-app purchase: Safari opens the page already signed in (a one-use code, never the password).
  const openSite = async (e?: MouseEvent) => {
    e?.preventDefault();
    let code: string | null = null;
    try {
      const r = await fetch(`${API_BASE}/api/auth/web-handoff/start`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.code === "string") code = d.code;
    } catch { /* the plain link, where they sign in */ }
    openOutside(allAccessLink("todo", code));
  };

  const priceLine = inApp ? (trialDays > 0 ? `Free for ${trialDays} days, then ${price}/month` : `${price}/month`) : us ? `${ALL_ACCESS.price} ${ALL_ACCESS.per}` : "";
  const screen = <div onClickCapture={(e) => tapFeel(e.target)} role="dialog" aria-modal="true" aria-label={ALL_ACCESS.name} data-testid="unlimited-screen" data-light-island
    className="duo-scroll fixed inset-0 z-[950] overflow-y-auto overscroll-contain bg-white [color-scheme:light]" style={IOS_PAGE}>
    <style>{IOS_CSS}</style>
    <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col pb-[max(20px,env(safe-area-inset-bottom,0px))]">
      <div className="relative shrink-0 overflow-hidden bg-[#f5f3ff]" style={{ height: "clamp(240px, 38dvh, 318px)" }}>
        <img src="/setup2/hero-left.webp" alt="" aria-hidden="true" className="absolute left-[-36px] top-[29%] w-[170px] max-w-none" />
        <img src="/setup2/hero-right.webp" alt="" aria-hidden="true" className="absolute right-[-36px] top-[29%] w-[170px] max-w-none" />
        <img src="/setup2/life-fit-water.webp" alt="Todo Super App on iPhone" className="ios-rise absolute left-1/2 top-[14%] w-[200px] max-w-none -translate-x-1/2" />
        <div className="absolute inset-x-0 bottom-0 h-[110px]" style={{ background: "linear-gradient(to bottom, rgba(255,255,255,0), #ffffff 82%)" }} />
        <IosClose onClick={onClose} testId="unlimited-close" className="absolute right-4 top-[calc(var(--sat,env(safe-area-inset-top,0px))+10px)]" />
      </div>
      <div className="px-8 text-center">
        <h1 className="m-0 text-[28px] font-bold leading-[1.2] tracking-[-.015em]">{ALL_ACCESS.name}</h1>
        <p className="mt-1.5 text-[17px] leading-[1.4]" style={{ color: IOS.soft }}>Everything in the app, with no limits.</p>
      </div>
      <div className="mx-10 mt-[clamp(14px,2.6dvh,22px)] flex flex-col gap-[clamp(9px,1.6dvh,13px)]">
        {UNLIMITED_LINES.map((l) => <div key={l} className="flex items-center gap-3 text-[17px]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={IOS.accent} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0"><path d="M4.5 12.5l5 5L20 7" /></svg>{l}
        </div>)}
      </div>
      <div className="min-h-4 flex-1" />
      <div className="px-6 text-center">
        {priceLine && <p className="m-0 text-[17px] font-semibold" data-testid="unlimited-price">{priceLine}</p>}
        {/* Apple gives the free trial once per Apple ID: say so, so it's clear why it isn't offered. */}
        {inApp && trialDays === 0 && offerDays > 0 && <p className="mt-1 text-[13px]" style={{ color: IOS.soft }} data-testid="unlimited-trial-used">This Apple ID has already used its {offerDays}-day free trial.</p>}
        {inApp && token
          ? <IosButton onClick={() => void buy()} busy={busy === "buy"} className="mt-3.5" testId="unlimited-buy">{trialDays > 0 ? "Try It Free" : "Subscribe"}</IosButton>
          : us ? <IosButton onClick={() => void openSite()} className="mt-3.5" testId="unlimited-site">Get It on arisetodo.com</IosButton>
          : <p className="mt-3 text-[13px] leading-[1.45]" style={{ color: IOS.soft }}>{NATIVE_NO_PURCHASE}</p>}
        {msg && <p role="status" className="mt-2.5 text-[14px] leading-snug">{msg}</p>}
        {inApp && <p className="mt-3 text-[12px] leading-[1.45]" style={{ color: IOS.soft }}>{trialDays > 0 ? `After ${trialDays} days free, it renews` : "Renews"} for {price}/month until cancelled. Payment is charged to your Apple Account. Cancel at least 24 hours before it renews in Settings › Apple Account › Subscriptions.</p>}
        <p className="mt-3 text-[12px]" style={{ color: IOS.soft }}>
          {inApp && token && <><button type="button" onClick={() => void restore()} data-haptic="light" className="text-[#3c3c43]" data-testid="unlimited-restore">{busy === "restore" ? "Restoring…" : "Restore Purchases"}</button><span className="px-2">·</span></>}
          <a href={LEGAL.terms} target="_blank" rel="noreferrer" className="text-[#3c3c43]">Terms</a><span className="px-2">·</span>
          <a href={LEGAL.privacy} target="_blank" rel="noreferrer" className="text-[#3c3c43]">Privacy</a>
        </p>
      </div>
    </div>
  </div>;
  return createPortal(screen, document.body);
}

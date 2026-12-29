// The Todo Super App Unlimited pop-up in the iPhone apps (To Do, Fit, Notes, Podster). Sign-up screens no longer show
// Todo Super App Unlimited; instead, once a person has made their account and finished the app's tutorial, this pops up once
// per account on this phone. It is skipped for anyone who already has Todo Super App Unlimited. Buying inside it follows the
// same rules as everywhere else (components/AllAccessOffer.tsx: Apple in-app purchase, or the US website link). In
// Todo Super App it's the full-screen Unlimited screen (components/UnlimitedScreen.tsx).
import { useEffect, useState } from "react";
import { Crown, X } from "lucide-react";
import AllAccessOffer from "@/components/AllAccessOffer";
import type { AllAccessApp } from "@shared/allAccess";
import { NATIVE_NO_PURCHASE, isNativeApp } from "@/lib/nativeApp";
import { API_BASE } from "@/lib/queryClient";
import { tapFeel } from "@/lib/haptics";
import UnlimitedScreen from "@/components/UnlimitedScreen";

const SEEN = (id: unknown) => `arise-all-access-intro-v1:${id}`;
/** The phone's date this account first opened the app here (for `later`). */
const FIRST = (id: unknown) => `arise-first-open:${id}`;
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** True from the second day this account has opened the app on this phone. */
export function pastFirstDay(id: unknown): boolean {
  try {
    const first = localStorage.getItem(FIRST(id));
    if (!first) { localStorage.setItem(FIRST(id), todayStr()); return false; }
    return first !== todayStr();
  } catch { return true; }
}
const seen = (id: unknown) => { try { return localStorage.getItem(SEEN(id)) === "1"; } catch { return false; } };

export default function AllAccessPopup({ userId, token, ready, doneKey, dark = false, apiBase = API_BASE, intro, app = "todo", handoff, isMember, later = false }: {
  userId: unknown; token: string | null | undefined;
  /** The app's tutorial is finished (or pass doneKey: the localStorage key its tutorial sets when done). */
  ready?: boolean; doneKey?: string;
  dark?: boolean; apiBase?: string;
  /** One line about what the free version of this app includes. */
  intro?: string;
  /** Which app: the website page wears its name and colors. */
  app?: AllAccessApp;
  /** Podster: its own sign-in code maker, and its own "already a member?" check (its accounts are separate). */
  handoff?: () => Promise<string | null>;
  isMember?: () => Promise<boolean>;
  /** Not on the first day (Dec 28, 2026): the person uses the app first, and it shows on a later day's visit. Reaching a
   *  free limit still offers Unlimited at once (components/hub-pieces/TodoPlan.tsx). */
  later?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tutorialDone, setTutorialDone] = useState(false);
  useEffect(() => {
    if (!doneKey) return;
    const check = () => { try { if (localStorage.getItem(doneKey)) setTutorialDone(true); } catch { /* not yet */ } };
    check();
    const t = window.setInterval(check, 1500);
    return () => window.clearInterval(t);
  }, [doneKey]);
  const go = (ready ?? false) || tutorialDone;
  useEffect(() => {
    if (!go || !token || !userId || !isNativeApp() || seen(userId)) return;
    if (later && !pastFirstDay(userId)) return;
    let alive = true;
    const t = window.setTimeout(() => {
      (isMember ? isMember().then((m) => ({ live: m })) : fetch(`${apiBase}/api/all-access`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)))
        .then((s) => { if (alive && s && !(s.live || s.admin)) setOpen(true); })
        .catch(() => { /* try next time */ });
    }, 1200);
    return () => { alive = false; window.clearTimeout(t); };
  }, [go, token, userId, apiBase, later]);
  if (!open) return null;
  const close = () => { try { localStorage.setItem(SEEN(userId), "1"); } catch { /* shows once this visit */ } setOpen(false); };
  // Todo Super App: the full-screen Unlimited screen (prototype 2, Dec 24, 2026). The other apps keep the card.
  if (app === "todo" && !handoff) return <UnlimitedScreen token={token} onClose={close} />;
  return <div onClickCapture={(e) => tapFeel(e.target)} className="kb-sheet fixed inset-0 z-[700] flex items-end justify-center bg-black/45 p-3 pt-[calc(var(--sat,env(safe-area-inset-top,0px))+12px)] sm:items-center" role="dialog" aria-modal="true" aria-label="Todo Super App Unlimited" data-testid="all-access-popup">
    <div className={`max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-[22px] p-5 shadow-2xl ${dark ? "bg-[#17161d] text-white" : "bg-[#f5f4fb] text-[#111018]"}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white"><Crown className="h-6 w-6" /></span>
        <button type="button" onClick={close} aria-label="Close" className={`grid h-10 w-10 place-items-center rounded-full ${dark ? "text-white/70" : "text-[#6b6879]"}`}><X className="h-5 w-5" /></button>
      </div>
      <h2 className="mt-3 text-[22px] font-bold leading-tight">You're all set. Want more?</h2>
      <p className={`mt-1.5 text-[15px] leading-snug ${dark ? "text-white/70" : "text-[#6b6879]"}`}>{intro || "Everything you need is free to use. Todo Super App Unlimited unlocks the extras in every Arise app with one plan."}</p>
      <AllAccessOffer compact dark={dark} className="mt-4" note={NATIVE_NO_PURCHASE} authToken={handoff ? null : token} app={app} handoff={handoff} onBought={close} />
      <button type="button" onClick={close} className={`mt-3 h-11 w-full text-[15px] font-semibold ${dark ? "text-white/80" : "text-[#5b4fe0]"}`} data-testid="all-access-popup-later">Not now</button>
    </div>
  </div>;
}

// The one guide to Todo Super App (Nov 30, 2026: it replaces the separate card tour, the on-hub coach and the spotlight
// tour). It runs straight after first-run setup (DuoSetup) and carries on its count, then keeps going as people use
// the app:
//  1. The tour, on the real app: each step lights up the real thing on screen (the hub switch, the tab bar, +, AI,
//     Plugins, ⋯) with a short card at the thumb. Swipe or tap to move on. ⋯ → "How to use Todo Super App" starts it again.
//  2. Tips as you go (GuideTips, shared/guideTips.ts): the first time someone opens WorkHub or FamilyHub, the Plugin
//     Gallery, or any plugin, a small card says what it is and what to try first. "Turn off tips" stops them.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Bell, CalendarDays, Check, Columns2, HeartPulse, LayoutGrid, ListChecks, MoreHorizontal, Plus, Search, Sparkles, Users, X } from "lucide-react";
import { ICONS as STORE_ICONS } from "@/components/plugin-store/PluginStore";
import { pluginsFor } from "@shared/pluginStore";
import { cleanGuideState, tipFor, type GuideSpace, type GuideState, type GuideTip } from "@shared/guideTips";
import { IPHONE_SETUP_EVENT, WALKTHROUGH_EVENT } from "@/components/HubMoreMenu";
import { appleRemindersAvailable, appleRemindersOn, connectAppleReminders } from "@/lib/nativeAppleReminders";
import { iphoneCalendarAvailable } from "@/lib/nativeCalendar";
import { askHealthPermission, nativeHealthAvailable } from "@/lib/nativeHealth";
import { looksLikeDuoInner, useAriseDuo } from "@/lib/useAriseDuo";
import { isNativeApp } from "@/lib/nativeApp";
import { isSampleMode } from "@/lib/sampleMode";
import { TourArt } from "@/components/TourArt";
import { nativeRemindersAvailable, nativeRemindersOn, turnOnNativeReminders } from "@/lib/nativeReminders";
import { lockPageScroll } from "@/lib/scrollLock";
import { accountTips, fetchSeen, forgetAccountTips, markSeen, saveTips } from "@/lib/seenOnce";
import { haptic, tapFeel } from "@/lib/haptics";
import { aiOffNow } from "@/lib/aiOff";
import { PLUGIN_COUNT_LABEL } from "@shared/pluginCount";

const DONE_KEY = (id: number | string) => `arise-walkthrough-v1:${id}`;
/** The phone layout is showing (its tab bar, with You): settings live under You there, under ⋯ on a computer. */
export const phoneLayout = (): boolean => { try { return Array.from(document.querySelectorAll<HTMLElement>('[data-testid$="tab-you"]')).some((e) => e.getBoundingClientRect().width > 0); } catch { return false; } };
/** Where the settings menu is, in words: "You" on a phone, "⋯" on a computer. */
export const moreName = (): string => (phoneLayout() ? "You" : "⋯");
/** True once this person has finished (or skipped) the first-run walkthrough on this phone. */
export const walkthroughDone = (id: number | string): boolean => { try { return localStorage.getItem(DONE_KEY(id)) === "1"; } catch { return true; } };
type Step = { id: string; icon: ReactNode; tint: string; title: string; body: ReactNode; action?: { label: string; run: () => void | Promise<void> } };

/** Set by first-run setup as it hands over to the tour: how many setup pages came first, so the count carries on. */
export const SETUP_HANDOFF = "arise-setup-handoff";
const GUIDE_KEY = (id: number | string) => `arise-guide-v1:${id}`;
const START_KEY = (id: number | string) => `arise-guide-start-v1:${id}`;
const readGuide = (id: number | string): GuideState => { try { return cleanGuideState(JSON.parse(localStorage.getItem(GUIDE_KEY(id)) || "{}")); } catch { return { seen: [], off: false }; } };
const writeGuide = (id: number | string, g: GuideState) => { try { localStorage.setItem(GUIDE_KEY(id), JSON.stringify(g)); } catch { /* shown again next time */ } };

export default function AppWalkthrough({ userId, hub, space, place = "", arise, onGallery, onCustomize, onNotificationSettings, onConnectCalendar }: {
  userId: number | string; hub: "life" | "work";
  /** Which hub this is: LifeHub, FamilyHub (both hub="life") or WorkHub. */ space?: GuideSpace;
  /** Where the person is now, for tips: "home", "store", "section:<id>", "tab:<id>", "fit:<id>", "pro:<app>" or "kit:<id>". */ place?: string;
  /** A teacher or parent from Arise Reader (gets a card about Reader and Arise Learning). */ arise: boolean;
  onGallery: () => void; onCustomize: (tab?: string) => void; onNotificationSettings: () => void;
  /** Reads the iPhone's calendars into this hub's calendar (the app's setup page). Resolves with how many events. */
  onConnectCalendar?: () => Promise<number>;
}) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [note, setNote] = useState("");
  // How many setup pages came just before (the count carries on from them).
  const [before, setBefore] = useState(0);
  const here: GuideSpace = space ?? hub;
  const [, navigate] = useLocation();
  const duo = useAriseDuo();
  const isDuo = duo.isDuo || looksLikeDuoInner();
  // The first time, by itself (once for both hubs); and again whenever ⋯ → How to use is picked.
  useEffect(() => {
    let first = false;
    // Not in the homepage's sample viewer (the tour would cover the demo); it's still in its ⋯ menu.
    if (isSampleMode()) return;
    try { first = localStorage.getItem(DONE_KEY(userId)) !== "1"; } catch { first = false; }
    if (!first) return;
    // Once per account: if this account already went through it on another device, don't show it here.
    // In the iPhone app it opens straight after sign-in (the notification question comes first).
    let gone = false, t = 0;
    void fetchSeen().then((seen) => {
      if (gone) return;
      if (seen?.walkthrough) { try { localStorage.setItem(DONE_KEY(userId), "1"); } catch { /* asked again next time */ } return; }
      let handed = 0;
      try { handed = Number(sessionStorage.getItem(SETUP_HANDOFF)) || 0; sessionStorage.removeItem(SETUP_HANDOFF); } catch { /* no count */ }
      t = window.setTimeout(() => { setBefore(handed); setOpen(true); }, handed ? 150 : isNativeApp() ? 250 : 900);
    });
    return () => { gone = true; window.clearTimeout(t); };
  }, [userId]);
  // Only the iPhone setup page (⋯ → iPhone connections), not the whole tour.
  const [setupOnly, setSetupOnly] = useState(false);
  useEffect(() => {
    // Asked for again: the tour from the top, and the tips start over too.
    const show = () => { setI(0); setNote(""); setBefore(0); setSetupOnly(false); writeGuide(userId, { seen: [], off: false }); try { localStorage.removeItem(DAY_KEY(userId)); } catch { /* fine */ } saveTips({ tipsReset: true }); forgetAccountTips(); setOpen(true); };
    const setup = () => { setSetupOnly(true); setOpen(true); };
    window.addEventListener(WALKTHROUGH_EVENT, show);
    window.addEventListener(IPHONE_SETUP_EVENT, setup);
    return () => { window.removeEventListener(WALKTHROUGH_EVENT, show); window.removeEventListener(IPHONE_SETUP_EVENT, setup); };
  }, [userId]);
  const close = () => { setOpen(false); setSetupOnly(false); try { localStorage.setItem(DONE_KEY(userId), "1"); localStorage.setItem(START_KEY(userId), here); } catch { /* shown again next time */ } markSeen("walkthrough"); };
  if (!open) return <GuideTips userId={userId} space={here} place={place} />;

  // One short line each: the real thing is lit up on screen, and the picture (TourArt.tsx) shows the idea. Phones and
  // computers are told what they actually see (the owner, Dec 23, 2026: "make it accurate to the changes I made"):
  // on a phone the hubs are under the hub's name at the top, the bar has Quick add, and ⋯'s settings live under You.
  const native = isNativeApp();
  const phone = phoneLayout();
  const more = phone ? "You" : "⋯";
  const steps: Step[] = [
    { id: "welcome", icon: <Sparkles />, tint: "#6e5ae0", title: "Three hubs, one app",
      body: <><b>LifeHub</b> is yours, <b>FamilyHub</b> is shared with your family, and <b>WorkHub</b> is for work. {phone ? <>Tap the hub’s name at the top to switch.</> : <>Switch between them under <b>Hubs</b> in the menu.</>}</> },
    ...(phone ? [{ id: "tabs", icon: <LayoutGrid />, tint: "#4f46e5", title: "Everything, one tap away",
      body: <>Home, Tasks, <b>Quick add</b>, Plugins, AI and You live in the bar at the bottom.</> }] : []),
    { id: "add", icon: <Plus />, tint: "#7968e5", title: "Quick add anything",
      body: <>Just type it: “dentist tomorrow 3pm” lands on the right day, at the right time.</> },
    { id: "ai", icon: <Sparkles />, tint: "#5b4fe0", title: "Ari, your AI",
      body: <>Ask anything, or tell it what to do: “remind me to call Mom Friday at 5”. It knows your day. No signal? Switch Ari to <b>Offline</b> and it keeps working, right on your device. Free has {"5"} tries; Unlimited has no limit.</> },
    { id: "gallery", icon: <LayoutGrid />, tint: "#0f766e", title: "Only the plugins you want",
      body: <>{PLUGIN_COUNT_LABEL} plugins in the <b>Plugin Store</b>: budgets, meals, workouts, Docs, Email and more. Free includes 3; Unlimited unlocks every one, premium too.</>,
      action: { label: "Open the Plugin Store", run: () => { close(); onGallery(); } } },
    { id: "share", icon: <Users />, tint: "#0891b2", title: "Share with anyone",
      body: <>Share a to-do list, note, calendar or Kanban board with people, or a whole team from Chat. Comment with @mentions and see who changed what.</> },
    { id: "customize", icon: <MoreHorizontal />, tint: "#db2777", title: "Make it yours",
      body: <>Tap <b>Edit</b> on Home to move things around. <b>{more} → Customize</b> changes your look, menu and Home.</>,
      action: { label: "Open Customize", run: () => { close(); onCustomize("layout"); } } },
    { id: "connect", icon: <CalendarDays />, tint: "#0284c7", title: "Bring in your iPhone",
      body: <>Apple Health, your iPhone Calendar and Apple Reminders can show up right here: turn them on any time in <b>{more} → iPhone connections</b>.</> },
    { id: "notify", icon: <Bell />, tint: "#e11d48", title: "Reminders on your phone",
      body: <>A morning summary and a heads-up before anything's due.</>,
      action: native && nativeRemindersAvailable()
        ? { label: nativeRemindersOn(hub) ? "Reminders are on" : "Turn on reminders", run: async () => { try { await turnOnNativeReminders(hub); setNote("Reminders are on."); } catch (e: any) { setNote(e?.message || `That didn't work. Try again from ${more} → Notification settings.`); } } }
        : { label: "Notification settings", run: () => { close(); onNotificationSettings(); } } },
    { id: "split", icon: <Columns2 />, tint: "#292446", title: isDuo ? "Your iPhone Duo: two at once" : "Split screen: two at once",
      body: isDuo ? <>Open it flat for two pages, or use split screen for both hubs.</> : <>See two hubs side by side with split screen.</>,
      action: { label: "Try the split screen", run: () => { close(); navigate("/duo"); } } },
    ...(arise ? [{ id: "arise", icon: <Sparkles />, tint: "#6d28d9", title: "Arise Reader, in your hub",
      body: <>Arise Reader is a plugin now: open it from your menu, with the same username and password.</> }] : []),
    { id: "done", icon: <Search />, tint: "#16a34a", title: "You’re all set",
      body: <>The first time you open a hub or a plugin, a short tip shows what it does. See this tour again in <b>{more} → How to use Todo Super App</b>.</> },
  ];
  void looksLikeDuoInner;
  // The iPhone has no "notifications" card in the tour (App Review 5.1.1(iv)); the website has no iPhone card.
  // AI off (lib/aiOff.ts): the tour skips Arise Intelligence.
  const pages = steps.filter((st) => (native ? st.id !== "notify" : st.id !== "connect") && !(st.id === "ai" && aiOffNow()));
  if (setupOnly) return <NativeTour steps={pages} hub={hub} onClose={close} setupOnly onConnectCalendar={onConnectCalendar} before={0} note={note} />;
  return <NativeTour steps={pages} hub={hub} onClose={close} setupOnly={false} onConnectCalendar={onConnectCalendar} before={before} note={note} />;
}
/** The iPhone app's first run: full-screen pages like a native app's onboarding. The first page asks
 *  for notifications (the iOS permission prompt comes from its button); then the tour, one idea per
 *  page, swipeable, with dots, Skip, and a big button at the thumb. */
function NativeTour({ steps, hub, onClose, setupOnly, onConnectCalendar, before = 0, note = "" }: { steps: Step[]; hub: "life" | "work"; onClose: () => void; setupOnly: boolean; onConnectCalendar?: () => Promise<number>;
  /** Setup pages that came just before: the count carries on from them. */ before?: number; note?: string }) {
  // The setup page (notifications, iPhone Calendar, Apple Reminders) comes first; it replaces the
  // tour's own reminders step. From ⋯ → iPhone connections it's shown on its own.
  // App Review 5.1.1(iv), Nov 27, 2026: a page shown before iOS's permission prompts must always lead to
  // the prompt, never offer a way to put it off. So the first-run tour doesn't show the setup page at all: it opens
  // only when someone picks ⋯ → iPhone connections, and each row's button goes straight to iOS's prompt.
  const pages = steps.filter((st) => !(st.id === "ai" && aiOffNow()));
  const [asking, setAsking] = useState(setupOnly);
  const [i, setI] = useState(0);
  const touch = useRef<number | null>(null);
  const last = i >= pages.length - 1;
  const step = pages[Math.min(i, pages.length - 1)];
  const next = () => (last ? onClose() : setI((x) => x + 1));
  const back = () => setI((x) => Math.max(0, x - 1));

  const font = { fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif" };
  const shell = "fixed inset-0 z-[700] flex flex-col bg-white pb-[max(16px,env(safe-area-inset-bottom))] pt-[var(--sat,env(safe-area-inset-top,0px))] text-[#111018]";
  const primary = "flex h-[54px] w-full items-center justify-center gap-2 rounded-[16px] text-[17px] font-semibold text-white transition active:opacity-85 disabled:opacity-60";

  if (asking) return <IphoneSetup hub={hub} font={font} shell={shell} primary={primary} onConnectCalendar={onConnectCalendar}
    onDone={() => (setupOnly ? onClose() : setAsking(false))} doneLabel={setupOnly ? "Done" : "Continue"} />;

  return <LiveTour step={step} i={i} count={pages.length} before={before} last={last} next={next} back={back} onClose={onClose} font={font} note={note} />;
}

/** Where on the real screen each step points, most likely first: the phone layout's controls, then a computer's
 *  (checked against the real app, Dec 23, 2026). The tour is drawn over the real app, not a picture of it. */
const TARGETS: Record<string, string[]> = {
  welcome: ['[data-testid="phone-hub-line"]', '[data-testid="hub-todo-switch-list"]', '[data-testid="hub-todo-switch"]'],
  tabs: ['[data-testid$="tab-bar"]'],
  add: ['[data-testid$="tab-add"]', '[data-testid="life-add-button"]', '[data-testid="quick-add-event"]', '[data-testid="hub-add-button"]'],
  ai: ['[data-testid$="tab-ai"]', '[data-testid="quiet-ask-ai"]', '[data-testid="life-ai-open"]', '[data-testid="hub-ai-open"]'],
  gallery: ['[data-testid$="tab-apps"]', '[data-testid="life-store-top"]', '[data-testid="hub-store-top"]', '[data-testid="life-quiet-store"]', '[data-testid="hub-quiet-store"]', '[data-testid="lifehub-plugin-store"]', '[data-testid="hub-plugin-store"]'],
  customize: ['[data-testid="home-edit-top"]', '[data-testid="life-more"]', '[data-testid="hub-more"]'],
  done: ['[data-testid$="tab-you"]', '[data-testid="life-more"]', '[data-testid="hub-more"]'],
};
/** On a computer the hubs are listed in the menu, so that list comes first there (the hub's name at the top second). */
const targetFor = (id: string): HTMLElement | null => {
  let sels = TARGETS[id] ?? [];
  if (id === "welcome" && !phoneLayout()) sels = [sels[1], sels[0], sels[2]];
  for (const sel of sels) {
    let list: HTMLElement[] = [];
    try { list = Array.from(document.querySelectorAll<HTMLElement>(sel)); } catch { continue; }
    const el = list.find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; });
    if (el) return el;
  }
  return null;
};

/** Apple's spring-like curve, used for every move in the tour. */
const SPRING = "cubic-bezier(.32,.72,0,1)";
const TOUR_CSS = `
.wt-root{position:fixed;inset:0;z-index:700}
.wt-hole{position:fixed;border-radius:18px;pointer-events:none;box-shadow:0 0 0 200vmax rgba(14,13,22,.6);transition:left .6s ${SPRING},top .6s ${SPRING},width .6s ${SPRING},height .6s ${SPRING},border-radius .6s ${SPRING},opacity .4s ease}
.wt-ring{position:absolute;inset:-1px;border-radius:inherit;box-shadow:0 0 0 2.5px #fff,0 0 22px 4px rgba(255,255,255,.35);transition:opacity .35s ease}
.wt-ring::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:0 0 0 2px rgba(255,255,255,.9);animation:wt-pulse 2.2s ${SPRING} infinite}
@keyframes wt-pulse{0%{opacity:.85;transform:scale(1)}70%,100%{opacity:0;transform:scale(1.18)}}
.wt-card{position:fixed;left:0;right:0;margin:0 auto;width:min(92vw,26rem);border-radius:26px;background:rgba(255,255,255,.96);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);color:#111018;box-shadow:0 30px 80px -20px rgba(0,0,0,.45),0 0 0 .5px rgba(0,0,0,.06);overflow:hidden;
  transition:top .6s ${SPRING},height .55s ${SPRING},transform .55s ${SPRING},opacity .35s ease}
.wt-card.wt-drag{transition:top .6s ${SPRING},height .55s ${SPRING},opacity .35s ease}
.wt-pre .wt-card{opacity:0;transform:translateY(40px) scale(.94)}
.wt-pre .wt-hole{opacity:0}
.wt-out .wt-card{opacity:0;transform:translateY(18px) scale(.92);transition-duration:.42s}
.wt-out .wt-hole{opacity:0;transition-duration:.42s}
.wt-body>*{animation:wt-rise .55s ${SPRING} both}
.wt-body>*:nth-child(2){animation-delay:.04s}.wt-body>*:nth-child(3){animation-delay:.08s}.wt-body>*:nth-child(4){animation-delay:.12s}.wt-body>*:nth-child(n+5){animation-delay:.16s}
.wt-back .wt-body>*{animation-name:wt-fall}
@keyframes wt-rise{from{opacity:0;transform:translateY(12px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes wt-fall{from{opacity:0;transform:translateY(-12px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
.wt-dot{height:6px;border-radius:3px;transition:width .5s ${SPRING},background-color .4s ease}
.wt-press{transition:transform .18s ${SPRING},opacity .18s}
.wt-press:active{transform:scale(.96);opacity:.88}
@media (prefers-reduced-motion:reduce){.wt-hole,.wt-card,.wt-dot{transition:none!important}.wt-ring::after,.wt-body>*{animation:none!important}.wt-pre .wt-card{transform:none}}
`;

/** The tour on the live app: the real hub stays visible behind, the thing being explained is lit with a ring that
 *  glides from one thing to the next, and a short card sits at the thumb. The card rises in, moves and resizes
 *  smoothly between steps, follows a finger as it swipes, and you can feel each step (the owner, Dec 23, 2026:
 *  "apple quality with transitions, animations and haptic feedback"). */
function LiveTour({ step, i, count, before = 0, last, next, back, onClose, font, note = "" }: { step: Step; i: number; count: number; before?: number; last: boolean; next: () => void; back: () => void; onClose: () => void; font: CSSProperties; note?: string }) {
  const [phase, setPhase] = useState<"pre" | "in" | "out">("pre");
  const [dir, setDir] = useState<1 | -1>(1);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardH, setCardH] = useState(0);
  const [dx, setDx] = useState(0);
  const [, setVp] = useState(0);
  const inner = useRef<HTMLDivElement | null>(null);
  // The quiet looks draw the whole page at 90% (CSS zoom), so screen positions are turned into the tour's own
  // CSS pixels before the ring and the card are placed (otherwise the ring lands short of what it points at).
  const root = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>(() => ({ w: typeof window !== "undefined" ? window.innerWidth : 400, h: typeof window !== "undefined" ? window.innerHeight : 800 }));
  const touch = useRef<{ x: number; y: number; passed: boolean } | null>(null);
  // In with a spring the moment it opens; out the same way before it closes.
  useEffect(() => { const t = window.setTimeout(() => setPhase("in"), 30); return () => window.clearTimeout(t); }, []);
  const leave = (kind: "success" | "light") => { if (phase === "out") return; haptic(kind); setPhase("out"); window.setTimeout(onClose, 380); };
  const go = (d: 1 | -1) => { setDir(d); if (d > 0) { if (last) leave("success"); else next(); } else back(); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") leave("light"); else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft" && i > 0) go(-1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    const measure = () => {
      const el = targetFor(step.id), r = root.current;
      const z = r && r.offsetWidth ? r.getBoundingClientRect().width / r.offsetWidth || 1 : 1;
      const b = el ? el.getBoundingClientRect() : null;
      setRect(b ? new DOMRect(b.left / z, b.top / z, b.width / z, b.height / z) : null);
      setBox((o) => { const w = r?.offsetWidth || window.innerWidth, h = r?.offsetHeight || window.innerHeight; return o.w === w && o.h === h ? o : { w, h }; });
      setVp(window.innerHeight);
    };
    // The tour never needs a scroll: a target that is off screen is brought into view once, then the page holds still.
    const target = targetFor(step.id);
    if (target) { const r = target.getBoundingClientRect(); if (r.top < 0 || r.bottom > window.innerHeight) target.scrollIntoView({ block: "center" }); }
    measure();
    // A soft tick as the ring lands on the next thing (felt even when the page was swiped, not tapped).
    if (target) window.setTimeout(() => haptic("selection"), 380);
    const t = window.setInterval(measure, 400);
    window.addEventListener("resize", measure);
    return () => { window.clearInterval(t); window.removeEventListener("resize", measure); };
  }, [step.id]);
  // The card's height follows its content, so it grows and shrinks smoothly between steps.
  useLayoutEffect(() => {
    const el = inner.current; if (!el) return;
    const set = () => setCardH(el.offsetHeight);
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [step.id]);
  useEffect(() => lockPageScroll(), []);

  const vh = box.h;
  const pad = 8, gap = 14, edge = 16;
  const h = Math.min(cardH || 320, vh - edge * 2);
  // The card never covers what it's about: below a thing in the top half, above one in the bottom half.
  const high = !!rect && rect.top < vh / 2;
  const top = !rect ? vh - h - edge - 8
    : high ? Math.min(rect.bottom + pad + gap, vh - h - edge)
    : Math.max(edge, rect.top - pad - gap - h);
  // With nothing to point at, the hole closes to a point behind the card (the whole screen dims evenly).
  const hole = rect
    ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, borderRadius: Math.min(18, (rect.height + pad * 2) / 2) }
    : { left: box.w / 2, top: top + h / 2, width: 0, height: 0, borderRadius: 0 };

  return <div ref={root} className={`wt-root wt-${phase}${dir < 0 ? " wt-back" : ""}`} onClickCapture={(e) => tapFeel(e.target)} style={{ ...font, touchAction: "none" }} data-light-island role="dialog" aria-modal="true" aria-label="How to use Todo Super App" data-testid="app-walkthrough"
    onTouchStart={(e) => { const t = e.touches[0]; touch.current = t ? { x: t.clientX, y: t.clientY, passed: false } : null; }}
    onTouchMove={(e) => {
      const s = touch.current, t = e.touches[0]; if (!s || !t) return;
      const raw = t.clientX - s.x;
      // The card follows the finger, with more give the further it goes (and none past the first or last page).
      const room = (raw > 0 && i === 0) || (raw < 0 && last) ? 0.15 : 0.45;
      setDx(Math.sign(raw) * Math.min(90, Math.abs(raw) * room));
      const passed = Math.abs(raw) > 60;
      if (passed !== s.passed) { s.passed = passed; if (passed) haptic("selection"); }
    }}
    onTouchEnd={(e) => { const s = touch.current; touch.current = null; setDx(0); if (!s) return; const raw = (e.changedTouches[0]?.clientX ?? s.x) - s.x;
      if (raw < -60) { haptic(last ? "success" : "medium"); go(1); } else if (raw > 60 && i > 0) { haptic("light"); go(-1); } }}>
    <style>{TOUR_CSS}</style>
    <div aria-hidden className="wt-hole" style={hole}><div className="wt-ring" style={{ opacity: rect ? 1 : 0 }} /></div>
    <div className={`wt-card${dx ? " wt-drag" : ""}`} style={{ top, height: cardH ? h : undefined, transform: phase === "in" ? `translateX(${dx}px) rotate(${(dx / 90) * 1.2}deg)` : undefined }} data-testid="walkthrough-card">
      <div ref={inner} className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5">
        <div className="flex items-center justify-between">
          {/* One count for setup and the tour together: setup's pages come first, already done. */}
          <div className="flex items-center gap-1.5" aria-label={`Getting started, ${before + i + 1} of ${before + count}`} data-testid="walkthrough-progress">{Array.from({ length: before + count }, (_, k) => <span key={k} className={`wt-dot ${k === before + i ? "w-5 bg-[#111018]" : k < before + i ? "w-1.5 bg-[#5b4fe0]" : "w-1.5 bg-black/15"}`} />)}</div>
          {!last && <button type="button" data-haptic="none" onClick={() => leave("light")} className="wt-press h-9 px-1 text-[15px] font-medium text-[#6b6879]" data-testid="walkthrough-skip">Skip</button>}
        </div>
        <div key={step.id} className="wt-body">
          <div className="mt-3"><TourArt id={step.id} tint={step.tint} /></div>
          <h1 className="mt-3.5 text-[22px] font-bold leading-tight tracking-[-.015em]">{step.title}</h1>
          <p className="mt-1.5 text-[15px] leading-[1.45] text-[#6b6879] [&_b]:font-semibold [&_b]:text-[#111018]">{step.body}</p>
          {step.action && <div><button type="button" data-haptic="light" onClick={() => void step.action!.run()} className="wt-press mt-3 inline-flex h-10 items-center rounded-full bg-[#f1f0f7] px-4 text-[14px] font-semibold text-[#3f35c9]" data-testid={`walkthrough-action-${step.id}`}>{step.action.label}</button></div>}
          {note && step.id === "notify" && <p role="status" className="mt-2 text-[13px] text-[#3d3a4b]">{note}</p>}
        </div>
        <div className="mt-4 flex gap-2">
          {i > 0 && <button type="button" data-haptic="light" onClick={() => go(-1)} className="wt-press h-12 rounded-2xl bg-[#f1f0f7] px-5 text-[16px] font-semibold">Back</button>}
          <button type="button" data-haptic={last ? "none" : "medium"} onClick={() => go(1)} className="wt-press h-12 flex-1 rounded-2xl bg-[#111018] text-[16px] font-semibold text-white" data-testid="walkthrough-next">{last ? "Get started" : "Continue"}</button>
        </div>
      </div>
    </div>
  </div>;
}

/** The iPhone setup page: three things to connect, each with its own button and a check once it's on.
 *  Notifications raise iOS's prompt; Calendar and Reminders ask for their own permission when tapped. */
function IphoneSetup({ hub, font, shell, primary, onConnectCalendar, onDone, doneLabel }: {
  hub: "life" | "work"; font: CSSProperties; shell: string; primary: string;
  onConnectCalendar?: () => Promise<number>; onDone: () => void; doneLabel: string;
}) {
  type Row = "notify" | "health" | "calendar" | "reminders";
  const [on, setOn] = useState<Record<Row, boolean>>(() => ({
    notify: nativeRemindersOn(hub),
    health: (() => { try { return localStorage.getItem("arise-apple-health-asked") === "1"; } catch { return false; } })(),
    calendar: (() => { try { return localStorage.getItem("arise-iphone-calendar-on") === "1"; } catch { return false; } })(),
    reminders: appleRemindersOn(),
  }));
  const [busy, setBusy] = useState<Row | "">("");
  const [note, setNote] = useState<{ row: Row; text: string } | null>(null);
  const run = async (row: Row, fn: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(row); setNote(null);
    try { const text = await fn(); setOn((o) => ({ ...o, [row]: true })); if (text) setNote({ row, text }); }
    catch (e: any) { setNote({ row, text: e?.message || "That didn't work. You can try again any time from ⋯ → iPhone connections." }); }
    finally { setBusy(""); }
  };
  const rows: { id: Row; show: boolean; icon: ReactNode; tint: string; title: string; text: string; go: () => Promise<string | void> }[] = [
    { id: "notify", show: nativeRemindersAvailable(), icon: <Bell />, tint: "#e0465f", title: "Notifications", text: "A morning summary and a heads-up before tasks, events and bills.",
      go: async () => { await turnOnNativeReminders(hub); } },
    // Apple Health (HealthKit), named plainly so it's clear what the app reads (App Review 2.5.1).
    { id: "health", show: nativeHealthAvailable(), icon: <HeartPulse />, tint: "#ff2d55", title: "Apple Health", text: "Todo Super App uses Apple Health (HealthKit). It reads steps, activity, calories, weight, sleep and heart data for Food & fitness, Cooked Fitness and Life Score, and saves the weight, workouts and mindful minutes you log, only if you allow it. Health data is never used for ads or sold.",
      go: async () => { await askHealthPermission(); try { localStorage.setItem("arise-apple-health-asked", "1"); } catch { /* asked */ } return "Apple Health is connected. Your steps, active calories and weight show in Food & fitness. Change it any time in the Health app → Sharing → Apps → Todo Super App."; } },
    { id: "calendar", show: iphoneCalendarAvailable() && !!onConnectCalendar, icon: <CalendarDays />, tint: "#0a84ff", title: "iPhone Calendar", text: "Every calendar on your phone (iCloud, Google, Outlook, school), in your hub.",
      go: async () => { const n = await onConnectCalendar!(); try { localStorage.setItem("arise-iphone-calendar-on", "1"); } catch { /* still connected */ } return `${n} ${n === 1 ? "event" : "events"} brought in.`; } },
    { id: "reminders", show: appleRemindersAvailable(), icon: <ListChecks />, tint: "#f59e0b", title: "Apple Reminders", text: "Your reminders come into LifeHub → Tasks, and check-offs stay in step.",
      go: async () => { await connectAppleReminders(); } },
  ];
  const shown = rows.filter((r) => r.show);
  return <div onClickCapture={(e) => tapFeel(e.target)} className={shell} style={font} data-light-island role="dialog" aria-modal="true" aria-label="Set up your iPhone" data-testid="native-notify-ask">
    <div className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col px-6">
      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto py-6">
        <div className="text-center">
          <h1 className="text-[30px] font-bold leading-tight tracking-[-.02em] [text-wrap:balance]">Bring in your iPhone</h1>
          <p className="mx-auto mt-2 max-w-[20rem] text-[16px] leading-snug text-[#6b6879] [text-wrap:balance]">Turn on what you want. You can change any of it later in ⋯ → iPhone connections.</p>
        </div>
        <ul className="mt-7 divide-y divide-black/[.06] overflow-hidden rounded-[18px] bg-[#f6f5fb]">
          {shown.map((r) => <li key={r.id} className="px-4 py-3.5" data-testid={`setup-${r.id}`}>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] text-white [&_svg]:h-[22px] [&_svg]:w-[22px]" style={{ background: r.tint }}>{r.icon}</span>
              <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold leading-tight">{r.title}</span><span className="mt-0.5 block text-[13px] leading-snug text-[#6b6879]">{r.text}</span></span>
              {on[r.id]
                ? <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-3 text-[13px] font-semibold text-emerald-800" data-testid={`setup-${r.id}-on`}><Check className="h-4 w-4" strokeWidth={3} />On</span>
                : <button type="button" onClick={() => void run(r.id, r.go)} disabled={!!busy} className="inline-flex h-9 shrink-0 items-center rounded-full bg-[#5b4fe0] px-4 text-[14px] font-semibold text-white active:opacity-85 disabled:opacity-50" data-testid={`setup-${r.id}-go`}>{busy === r.id ? "…" : r.id === "notify" ? "Turn on" : "Connect"}</button>}
            </div>
            {note?.row === r.id && <p role="status" className="mt-2 pl-[3.25rem] text-[13px] leading-snug text-[#3d3a4b]">{note.text}</p>}
          </li>)}
        </ul>
      </div>
      <div className="shrink-0 space-y-2 pt-3">
        <button type="button" onClick={onDone} className={`${primary} bg-[#111018]`} data-testid="native-notify-later">{doneLabel}</button>
      </div>
    </div>
  </div>;
}

/** One tip at a time across every open copy of the app on this device (both sides of split screen): the time the last
 *  one showed. Another waits until it's been a while. */
const SHOWING_KEY = "arise-guide-showing";
/** Quick tips ever shown on an account before they stop by themselves. */
export const TIP_LIMIT = 3;
const DAY_KEY = (id: number | string) => `arise-guide-day-v1:${id}`;
const todayKey = () => new Date().toDateString();
const tippedToday = (id: number | string) => { try { return localStorage.getItem(DAY_KEY(id)) === todayKey(); } catch { return false; } };
const markTippedToday = (id: number | string) => { try { localStorage.setItem(DAY_KEY(id), todayKey()); } catch { /* fine */ } };
const tipShowingElsewhere = () => { try { return Date.now() - Number(localStorage.getItem(SHOWING_KEY) || 0) < 8000; } catch { return false; } };
const markTipShowing = () => { try { localStorage.setItem(SHOWING_KEY, String(Date.now())); } catch { /* fine */ } };

/** Things a tip must never cover: setup, the tour, a purchase or permission sheet, the AI chat. */
const BUSY = '[data-testid="duo-setup"], [data-testid="app-walkthrough"], [data-testid="native-notify-ask"], [data-testid="todo-upgrade"], [data-testid="all-access-popup"], [data-testid="ai-consent"], [data-chat-night], [data-testid="look-sheet"]';

/** Tips as you go: the first time someone opens WorkHub or FamilyHub, the Plugin Store or any plugin. One at a time,
 *  at the bottom (above the tab bar), never in the way: nothing behind it is covered or blocked. */
function GuideTips({ userId, space, place }: { userId: number | string; space: GuideSpace; place: string }) {
  const plugins = useMemo(() => pluginsFor(space === "work" ? "work" : "life", { teacher: true, arise: true, includeRetired: true }), [space]);
  const [tip, setTip] = useState<GuideTip | null>(null);
  useEffect(() => {
    setTip(null);
    if (isSampleMode() || !walkthroughDone(userId)) return;
    let start: GuideSpace = "life";
    try { const v = localStorage.getItem(START_KEY(userId)); if (v === "work" || v === "family" || v === "life") start = v; } catch { /* LifeHub */ }
    // The hub's own tip first (the first visit to it), then the place's. Read fresh each time: another hub or the
    // other side of split screen may have just shown it.
    const nextTip = () => {
      const g = readGuide(userId);
      if (g.off) return null;
      // Few, and not every day (Dec 2, 2026, the owner: tips kept coming back after closing them). One a day at most,
      // and only the first TIP_LIMIT ever on this account (seen on any device counts); after that they stop by
      // themselves. ⋯ → How to use starts them again.
      if (g.seen.length >= TIP_LIMIT || tippedToday(userId)) return null;
      return tipFor(space, "hub", plugins, g.seen, start) ?? (place ? tipFor(space, place, plugins, g.seen, start) : null);
    };
    if (!nextTip()) return;
    // A moment after arriving, and only once nothing else is up; it waits for those to close. The account's tips
    // (seen on another device) are merged in first, so a tip never shows twice.
    let t = 0, gone = false;
    const merge = (acct: Awaited<ReturnType<typeof accountTips>>) => {
      if (!acct) return;
      const g = readGuide(userId);
      writeGuide(userId, { seen: [...new Set([...g.seen, ...acct.tips])], off: g.off || acct.tipsOff });
    };
    const tryShow = async () => {
      if (gone) return;
      if (document.querySelector(BUSY) || document.querySelector('[data-testid="guide-tip"]') || tipShowingElsewhere()) { t = window.setTimeout(() => void tryShow(), 1500); return; }
      if (!nextTip()) return;
      // Just before showing, the account is asked again (fresh), so a tip seen on the phone, the computer or the other
      // side of split screen a minute ago doesn't show here too.
      merge(await accountTips(true));
      if (gone || tipShowingElsewhere()) return;
      const next = nextTip();
      if (!next) return;
      // Counted as seen the moment it shows, so leaving without tapping "Got it" doesn't bring it back.
      const g = readGuide(userId);
      writeGuide(userId, { seen: [...new Set([...g.seen, next.key])], off: g.off });
      markTipShowing();
      markTippedToday(userId);
      saveTips({ tips: [next.key] });
      setTip(next);
    };
    void accountTips().then((acct) => {
      if (gone) return;
      merge(acct);
      t = window.setTimeout(() => void tryShow(), 900);
    });
    return () => { gone = true; window.clearTimeout(t); };
  }, [userId, space, place, plugins]);
  if (!tip) return null;
  const done = (off = false) => {
    const g = readGuide(userId);
    writeGuide(userId, { seen: [...new Set([...g.seen, tip.key])], off: off || g.off });
    if (off) saveTips({ tipsOff: true });
    setTip(null);
  };
  const Icon = STORE_ICONS[tip.icon] ?? (tip.icon === "Users" ? Users : tip.icon === "Home" ? LayoutGrid : Sparkles);
  return <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+5.75rem)] z-[640] flex justify-center px-3 lg:bottom-6 lg:justify-end lg:px-6" data-light-island="">
    <div role="status" aria-live="polite" className="pointer-events-auto w-full max-w-sm rounded-[22px] bg-white p-4 text-[#111018] shadow-[0_18px_50px_rgba(17,16,24,.28)] ring-1 ring-black/[.06]" style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif" }} data-testid="guide-tip" data-tip={tip.key}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${tip.color}1a`, color: tip.color }} aria-hidden><Icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#77748a]">Quick tip</p>
          <p className="text-[16px] font-bold leading-tight">{tip.title}</p>
        </div>
        <button type="button" onClick={() => done()} aria-label="Close tip" className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#77748a] hover:bg-black/5"><X className="h-4 w-4" /></button>
      </div>
      <p className="mt-2 text-[14px] leading-snug text-[#4b4858]">{tip.body}</p>
      {tip.points.length > 0 && <ul className="mt-2 space-y-1">{tip.points.map((x) => <li key={x} className="flex gap-2 text-[13px] leading-snug text-[#4b4858]"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5b4fe0]" strokeWidth={3} aria-hidden />{x}</li>)}</ul>}
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={() => done(true)} className="h-10 px-1 text-[13px] font-semibold text-[#77748a]" data-testid="guide-tip-off">Turn off tips</button>
        <button type="button" onClick={() => done()} className="ml-auto h-10 rounded-xl bg-[#111018] px-5 text-[14px] font-semibold text-white active:opacity-85" data-testid="guide-tip-ok">Got it</button>
      </div>
    </div>
  </div>;
}

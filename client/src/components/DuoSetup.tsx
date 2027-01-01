// Todo Super App's first-run setup, after sign-in (Dec 24, 2026: the owner approved "prototype 2" and asked for it
// exactly, with haptics: "replace my old setup with this one ... make it exactly like the prototypes and make sure it
// works perfectly"). Full-screen pages in the style of Apple's own setup (components/setup/ios.tsx), then the tour:
//  1. Choose your look: a carousel of the real app in each look; the one in the middle is switched on right away.
//  2. What matters to you?: a grouped list of starting points; each one adds its goals (shared/lifePlan.ts focuses),
//     which decide the routine's reminders and which plugins are suggested first.
//  3. Set your schedule: wake, bed and work. "Create My Routine" makes the daily reminders (AI Reminders,
//     shared/lifePlan.ts builtinPlan), "Not Now" skips it.
//  4. Your routine is ready: a typical weekday from the routine just made.
//  5. Add your first plugins: cards with the real plugin, Free's 3 respected (every plugin counts, FamilyHub's too).
//  6. Never miss a thing (iPhone only, while notifications are off): its one button goes straight to iPhone's own
//     question (App Review 5.1.1(iv): no "Not Now" before a permission prompt).
//  7. Connect your iPhone (iPhone only): Apple Health, Calendar and Reminders, each switch asks iPhone itself.
// It always draws in day mode, on the page body outside the hub (the hub's night mode and theme never restyle it),
// and every tap is felt (lib/haptics.ts tapFeel; Continue "medium", picks "selection", the routine "success").
import { trackStep } from "@/lib/userSteps";
import { planWelcome } from "@/lib/welcomeNudges";
import { startAddPlugins } from "@/lib/addPlugins";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SETUP_LOOKS, onSetupLook, setMenuLook, setTheme, type AnyLayout, type MenuLook } from "@shared/hubLayout";
import type { HubThemeId } from "@shared/appThemes";
import { setLifePlugin, setLifeNotesApp, setLifeSheetsApp, setKitInstalled, type Plugin } from "@shared/pluginStore";
import { PLUGIN_COUNT_LABEL } from "@shared/pluginCount";
import { setFitInstalled } from "@shared/fitGroups";
import { countsAsApp } from "@shared/todoPlan";
import { builtinPlan, cleanPlanRequest, type LifePlan, type PlanArea, type PlanFocus, type PlanReminder, type PlanRequest } from "@shared/lifePlan";
import type { Family } from "@shared/familyHub";
import { BACKDROP_REFRESH, sendBackdrop } from "@/lib/nativeBackdrop";
import { lockPageScroll } from "@/lib/scrollLock";
import { markSeen } from "@/lib/seenOnce";
import { SETUP_HANDOFF } from "@/components/AppWalkthrough";
import { haptic, tapFeel } from "@/lib/haptics";
import { isNativeApp } from "@/lib/nativeApp";
import { nativeRemindersAvailable, nativeRemindersOn, turnOnNativeReminders } from "@/lib/nativeReminders";
import { askHealthPermission, nativeHealthAvailable } from "@/lib/nativeHealth";
import { iphoneCalendarAvailable } from "@/lib/nativeCalendar";
import { appleRemindersAvailable, appleRemindersOn, connectAppleReminders } from "@/lib/nativeAppleReminders";
import { IOS, IOS_CSS, IOS_PAGE, IosButton, IosNav, IosSwitch, IosTextButton, IosTitle, SymbolTile, Tick, clock, softTint } from "@/components/setup/ios";

// v2: the setup goes out once to every To Do account, including people who finished the first one.
const DONE_KEY = (id: number | string) => `arise-duo-setup-v2:${id}`;
export const duoSetupDone = (id: number | string) => { try { return localStorage.getItem(DONE_KEY(id)) === "1"; } catch { return true; } };
/** This device learns the account already did setup elsewhere (lib/seenOnce.ts). */
export const rememberDuoSetupDone = (id: number | string) => { try { localStorage.setItem(DONE_KEY(id), "1"); } catch { /* asked again next time */ } };

/** The looks, by the names the carousel shows (Title Case, like Apple's own pickers). */
const LOOK_NAMES: Record<string, string> = { quiet: "Quiet", lilac: "Lilac", rail: "Spaces Rail", side: "Side Hubs", spotlight: "Spotlight", simple: "Simple", launcher: "Arise OS", marquee: "Marquee", classic: "Original", desktop: "Desktop", tile: "Tile" };

/** Everyday plugins most people want first, in this order (the owner's list, Nov 30, 2026); each has a picture of
 *  the real plugin on an iPhone (client/public/setup2). */
const STARTER_APPS = ["life-fit-food", "life-fit-workouts", "life-fit-water", "life-fit-sleep", "life-chores", "life-office-doc", "life-moneyhub",
  "life-fit-meal-prep", "life-wiki", "life-atmosphere", "life-goals", "life-focushub", "life-office-sheet", "life-screen", "life-trips"];
/** Six cards: the ones that fit the goals first. */
const STARTER_COUNT = 6;
/** Which starters fit which goals. */
const FITS: Partial<Record<PlanFocus, string[]>> = {
  eat: ["life-fit-food", "life-fit-meal-prep"], weight: ["life-fit-food", "life-fit-workouts"], cook: ["life-fit-meal-prep"],
  move: ["life-fit-workouts"], stretch: ["life-fit-workouts"], sleep: ["life-fit-sleep", "life-atmosphere"],
  money: ["life-moneyhub"], home: ["life-moneyhub", "life-chores"], kids: ["life-chores"], family: ["life-chores"], journal: ["life-office-doc"], gratitude: ["life-office-doc"],
  organized: ["life-office-doc"], career: ["life-office-doc"], goals: ["life-goals"], create: ["life-office-doc"],
  read: ["life-wiki"], learn: ["life-wiki"], water: ["life-fit-water"], mornings: ["life-focushub"], screens: ["life-screen"],
};
/** The planner takes up to 12 goals (shared/lifePlan.ts cleanPlanRequest). */
const MAX_GOALS = 12;
/** Adds one plugin to LifeHub, whatever kind it is (the same as the Plugin Store's Add). */
function addLifePlugin(f: Family, p: Plugin): Family {
  const t = p.target;
  if (t.kind === "fitPart") return { ...f, fitInstalled: setFitInstalled(f.fitInstalled, p.id, true) };
  if (t.kind === "sheetsApp" || t.kind === "officeApp") return { ...f, sheetsInstalled: setLifeSheetsApp(f.sheetsInstalled, p, true) };
  if (t.kind === "notesApp") return { ...f, notesInstalled: setLifeNotesApp(f.notesInstalled, p, true) };
  if (t.kind === "kit") return { ...f, kitInstalled: setKitInstalled(f.kitInstalled, p, true) };
  return setLifePlugin(f, p, true) as Family;
}
/** The starting points: each one is a handful of the planner's goals, with its own symbol. */
const PRESETS: { id: string; name: string; blurb: string; tint: string; icon: string; focuses: PlanFocus[] }[] = [
  { id: "life", name: "A Better Life", blurb: "Sleep, food, movement and calm", tint: "#ff2d55", icon: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z", focuses: ["sleep", "eat", "move", "calm", "water", "family"] },
  { id: "fit", name: "Get Fit", blurb: "Workouts, water and good food", tint: "#ff9500", icon: "M13.5 4.5a1.5 1.5 0 1 0 0 .1M9 20l2-5.5 3 2.5v3M7 12.5l3-3 3.5 1 2 3H19", focuses: ["move", "weight", "eat", "water", "sleep"] },
  { id: "success", name: "More Success", blurb: "Focus, learning and money", tint: "#007aff", icon: "M4 17l5-5 4 4 7-8M15 8h5v5", focuses: ["organized", "career", "read", "money", "move", "sleep"] },
  { id: "family", name: "Family First", blurb: "Kids, partner and dinners together", tint: "#34c759", icon: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z", focuses: ["family", "kids", "partner", "cook", "organized"] },
  { id: "calm", name: "Calm and Rest", blurb: "Quiet time, sleep and family", tint: "#5856d6", icon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z", focuses: ["calm", "sleep", "family", "read"] },
  { id: "mornings", name: "Productive Days", blurb: "Mornings, focus and big goals", tint: "#ffcc00", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4", focuses: ["mornings", "organized", "career", "goals", "sleep"] },
  { id: "mind", name: "Mind and Mood", blurb: "Gratitude, journaling, less phone", tint: "#af52de", icon: "M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9z", focuses: ["gratitude", "journal", "screens", "calm", "outside"] },
  { id: "health", name: "Health Habits", blurb: "Meds, stretching, water and sleep", tint: "#30b0c7", icon: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z", focuses: ["meds", "stretch", "water", "sleep", "eat"] },
  { id: "home", name: "Home and Money", blurb: "A calm home and a budget that works", tint: "#00a86b", icon: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1zM4 7l11-3v3M16 13h1", focuses: ["home", "money", "cook", "organized"] },
  { id: "me", name: "Me Time", blurb: "Self-care, friends and creativity", tint: "#ff6482", icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01", focuses: ["selfcare", "friends", "create", "read", "outside"] },
];
/** The goals of the starting points picked (up to 12), in order. */
export const focusesFor = (ids: string[]): PlanFocus[] => [...new Set(PRESETS.filter((p) => ids.includes(p.id)).flatMap((p) => p.focuses))].slice(0, MAX_GOALS);
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Each reminder's symbol on "Your routine is ready", by what it's about. */
const AREA_ICON: Record<PlanArea, { tint: string; icon: string }> = {
  food: { tint: "#ff2d55", icon: "M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 0-3 2-3 6v4h3v8" },
  body: { tint: "#34c759", icon: "M13 4.5a1.5 1.5 0 1 0 0 .1M10 21l1.5-6 2.5 2v4M8 13l2-4 3 1 1.5 3" },
  sleep: { tint: "#3a3a8c", icon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" },
  mind: { tint: "#5856d6", icon: "M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9z" },
  family: { tint: "#ff6482", icon: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" },
  work: { tint: "#007aff", icon: "M4 17l5-5 4 4 7-8M15 8h5v5" },
  money: { tint: "#00a86b", icon: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1zM4 7l11-3v3M16 13h1" },
  learning: { tint: "#ff9500", icon: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20" },
  home: { tint: "#34c759", icon: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" },
  faith: { tint: "#af52de", icon: "M12 3v18M7 8h10" },
};
const WATER = { tint: "#30b0c7", icon: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" };
const iconFor = (r: PlanReminder) => (/water|drink|hydrat/i.test(r.title) ? WATER : AREA_ICON[r.area] ?? AREA_ICON.mind);
/** A typical weekday (a Tuesday): six reminders from morning to night, or all of them if there are fewer. */
export function typicalDay(plan: LifePlan | null): { shown: PlanReminder[]; more: number } {
  const all = (plan?.reminders ?? []).filter((r) => !r.off && r.days.includes(2)).sort((a, b) => a.time.localeCompare(b.time));
  if (all.length <= 6) return { shown: all, more: 0 };
  const pick = [0, 1, 2, 3, 4, 5].map((k) => Math.round((k * (all.length - 1)) / 5));
  return { shown: [...new Set(pick)].map((k) => all[k]), more: all.length - 6 };
}

type Page = "look" | "goals" | "schedule" | "routine" | "apps" | "widgets" | "notify" | "connect" | "first";

export default function DuoSetup({ userId, layout, setLayout, plugins, setFamily, unlimited, room, onConnectCalendar, onFirstTask, onClose }: {
  userId: number | string;
  layout: AnyLayout; setLayout: (l: any) => void;
  /** Every plugin LifeHub can add (pluginsFor("life", …)). */
  plugins: Plugin[]; setFamily: (fn: (f: Family) => Family) => void;
  /** On Unlimited: every plugin. */ unlimited: boolean;
  /** How many more plugins a free account can add right now (ignored on Unlimited). */ room: number;
  /** AI Reminders is already on. (Kept for callers.) */ lifeplanOn?: boolean;
  /** Reads the iPhone's calendars into the hub (the same as You › iPhone Connections). Resolves with how many events. */
  onConnectCalendar?: () => Promise<number>;
  /** The last page's answer, "one thing you need to do today": the hub puts it on Home as today's task. */
  onFirstTask?: (title: string) => void;
  onClose: () => void;
}) {
  const [history, setHistory] = useState<Page[]>(["look"]);
  const page = history[history.length - 1];
  const [dir, setDir] = useState<1 | -1>(1);
  const [presets, setPresets] = useState<string[]>([]);
  const focuses = useMemo(() => focusesFor(presets), [presets]);
  const [wake, setWake] = useState("07:00");
  const [bed, setBed] = useState("22:30");
  const [workFrom, setWorkFrom] = useState("09:00");
  const [workTo, setWorkTo] = useState("17:00");
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [plan, setPlan] = useState<LifePlan | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [leaving, setLeaving] = useState(false);
  const native = isNativeApp();

  // Day mode while it's open: the strips behind the clock and Home indicator match each page.
  const grouped = page === "goals" || page === "schedule" || page === "routine" || page === "connect";
  useEffect(() => { sendBackdrop(grouped ? IOS.grouped : "#ffffff"); }, [grouped]);
  useEffect(() => () => { window.dispatchEvent(new Event(BACKDROP_REFRESH)); }, []);
  // The app behind must not move: lock its scrolling and put it back exactly where it was after.
  useEffect(() => lockPageScroll({ fixed: true }), []);

  const byId = useMemo(() => new Map(plugins.map((p) => [p.id, p])), [plugins]);
  const starters = useMemo(() => {
    const out = STARTER_APPS.map((id) => byId.get(id)).filter((p): p is Plugin => !!p);
    const fit = new Set(focuses.flatMap((f) => FITS[f] ?? []));
    return [...out.filter((p) => fit.has(p.id)), ...out.filter((p) => !fit.has(p.id))].slice(0, STARTER_COUNT);
  }, [byId, focuses]);
  // Free's 3 plugins: shared/todoPlan.ts countsAsApp says which count (every plugin does since Dec 22, 2026).
  const uses = (p: Plugin) => !unlimited && countsAsApp("life", p);
  const usedNow = picked.map((id) => byId.get(id)).filter((p): p is Plugin => !!p && uses(p)).length;
  const roomLeft = unlimited ? Infinity : Math.max(0, room - usedNow);

  // iPhone only: the pages that ask iPhone for something, and only while there's something to ask.
  const askNotify = native && nativeRemindersAvailable() && !nativeRemindersOn("life");
  const connectRows = useConnectRows(onConnectCalendar);
  const askConnect = native && connectRows.some((r) => r.show);
  // Setup ends with their first real task (Dec 28, 2026: most new people left after three minutes without one).
  const order: Page[] = ["look", "goals", "schedule", "routine", "apps", "widgets", ...(askNotify ? ["notify" as const] : []), ...(askConnect ? ["connect" as const] : []), ...(onFirstTask ? ["first" as const] : [])];

  const finish = (first?: string) => {
    if (leaving) return;
    setLeaving(true);
    trackStep(userId, "setup");
    // The two welcome mornings (shared/welcomeNudges.ts), worded from what setup made.
    planWelcome(userId, { wake, ...(first ? { first } : {}), routine: !!plan });
    // "Add plugins" on Home for the next 3 days (components/AddPluginsCard.tsx).
    startAddPlugins(userId);
    window.setTimeout(() => {
      try { localStorage.setItem(DONE_KEY(userId), "1"); sessionStorage.setItem(SETUP_HANDOFF, String(history.length)); } catch { /* shown again next time */ }
      markSeen("setup"); onClose();
    }, 340);
  };
  const go = (next: Page) => { setDir(1); setHistory((h) => [...h, next]); };
  const back = () => { setDir(-1); setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)); };
  /** On to the page after this one (the routine page only follows a routine just made). */
  const onward = (from: Page) => {
    const rest = order.slice(order.indexOf(from) + 1).filter((p) => p !== "routine" || from === "schedule");
    if (rest[0]) go(rest[0]); else finish();
  };
  const addFirst = (title: string) => {
    const t = title.trim();
    if (t) { onFirstTask?.(t); trackStep(userId, "first_task"); haptic("success"); }
    finish(t || undefined);
  };
  const addPicked = () => {
    const chosen = picked.map((id) => byId.get(id)).filter((p): p is Plugin => !!p);
    if (chosen.length) setFamily((f) => chosen.reduce((acc, p) => addLifePlugin(acc, p), f));
  };

  const request = (): PlanRequest => cleanPlanRequest({ vision: "", focuses, wake, bed, workDays, busy: [{ label: "Work", from: workFrom, to: workTo, days: workDays }] });
  const makeRoutine = () => {
    const made = builtinPlan(request());
    const lifeplan = byId.get("life-lifeplan");
    setFamily((f) => { const withApp = lifeplan ? setLifePlugin(f, lifeplan, true) : f; return { ...withApp, lifePlan: made }; });
    setPlan(made);
    haptic("success");
    go("routine");
  };

  const body: ReactNode =
    page === "look" ? <LookPage layout={layout} setLayout={setLayout} onNext={() => onward("look")} />
    : page === "goals" ? <GoalsPage presets={presets} setPresets={setPresets} onBack={back} onNext={() => onward("goals")} />
    : page === "schedule" ? <SchedulePage onBack={back} wake={wake} setWake={setWake} bed={bed} setBed={setBed} workFrom={workFrom} setWorkFrom={setWorkFrom} workTo={workTo} setWorkTo={setWorkTo}
        workDays={workDays} setWorkDays={setWorkDays} onMake={makeRoutine} onSkip={() => go("apps")} />
    : page === "routine" ? <RoutinePage plan={plan} onEdit={back} onNext={() => onward("routine")} />
    : page === "apps" ? <AppsPage onBack={back} starters={starters} picked={picked} setPicked={setPicked} uses={uses} roomLeft={roomLeft} unlimited={unlimited} room={room}
        onNext={() => { addPicked(); onward("apps"); }} last={order[order.length - 1] === "apps"} />
    : page === "widgets" ? <WidgetsPage native={native} onBack={back} onNext={() => onward("widgets")} last={order[order.length - 1] === "widgets"} />
    : page === "notify" ? <NotifyPage onNext={() => onward("notify")} last={order[order.length - 1] === "notify"} />
    : page === "connect" ? <ConnectPage rows={connectRows} onBack={back} onNext={() => onward("connect")} />
    : <FirstTaskPage focuses={focuses} onAdd={addFirst} onSkip={() => finish()} />;

  const screen = <div onClickCapture={(e) => tapFeel(e.target)} data-backdrop-hold data-light-island role="dialog" aria-modal="true" aria-label="Set up Todo Super App" data-testid="duo-setup" data-page={page}
    className={`${leaving ? "duo-leaving " : ""}fixed inset-0 z-[9000] overflow-hidden [overflow:clip] [color-scheme:light]`} style={{ ...IOS_PAGE, background: grouped ? IOS.grouped : "#ffffff", transition: "background-color .35s ease" }}>
    <style>{IOS_CSS + DUO_CSS}</style>
    <div key={page} className={`duo-page${dir < 0 ? " duo-back" : ""} mx-auto flex h-full w-full max-w-[430px] flex-col [overflow-x:clip]`}>{body}</div>
  </div>;
  // On the page body, outside the hub, so the hub's night mode and theme never restyle it.
  return createPortal(screen, document.body);
}

/** Going on, the next page rises in; going back, the page drops in from above (never sideways). Setup eases away into
 *  the app as the tour starts. */
const DUO_CSS = `
@keyframes duo-page-in{from{opacity:0;transform:translateY(22px) scale(.985)}to{opacity:1;transform:none}}
@keyframes duo-page-back{from{opacity:0;transform:translateY(-22px) scale(.985)}to{opacity:1;transform:none}}
@keyframes duo-leave{to{opacity:0;transform:scale(1.03);filter:blur(6px)}}
.duo-page{animation:duo-page-in .42s cubic-bezier(.2,.8,.2,1) both}
.duo-back.duo-page{animation-name:duo-page-back}
.duo-leaving{animation:duo-leave .34s cubic-bezier(.32,.72,0,1) both}
.duo-look{transition:transform .55s cubic-bezier(.32,.72,0,1),opacity .4s ease}
.duo-dot{transition:width .4s cubic-bezier(.32,.72,0,1),background-color .3s}
@media (prefers-reduced-motion:reduce){.duo-page,.duo-look,.duo-dot{animation:none;transition:none}.duo-leaving{animation:none;opacity:0}}
`;
/** The safe areas: the top keeps clear of the clock, the bottom of the Home indicator. */
const TOP = "pt-[var(--sat,env(safe-area-inset-top,0px))]";
const BOTTOM = "pb-[max(20px,env(safe-area-inset-bottom,0px))]";

/** 1. Choose your look: the real app in each look, the picked one in the middle; swipe or tap a dot. */
function LookPage({ layout, setLayout, onNext }: { layout: AnyLayout; setLayout: (l: any) => void; onNext: () => void }) {
  const looks = SETUP_LOOKS;
  const [i, setI] = useState(() => Math.max(0, looks.findIndex((t) => onSetupLook(layout, t))));
  const pick = (k: number) => {
    const n = Math.max(0, Math.min(looks.length - 1, k));
    if (n === i) return;
    setI(n); haptic("selection");
    const t = looks[n];
    setLayout(t.kind === "menu" ? setMenuLook(layout, t.id as MenuLook) : setTheme(layout, t.id as HubThemeId));
  };
  const touch = useRef<number | null>(null);
  const t = looks[i];
  return <div className={`flex h-full flex-col ${TOP} ${BOTTOM}`}>
    <IosNav />
    <div className="px-8 pt-1.5"><IosTitle title="Choose your look" sub="You can change it any time in Settings." /></div>
    {/* The phone pictures are sized to the screen, so the page fits without scrolling on every iPhone. */}
    <div className="relative mt-[22px] shrink-0 overflow-visible" style={{ height: "clamp(250px, calc(100dvh - 440px), 420px)" }} role="radiogroup" aria-label="Looks" data-testid="setup-looks"
      onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (s == null) return; const dx = (e.changedTouches[0]?.clientX ?? s) - s; if (dx < -40) pick(i + 1); else if (dx > 40) pick(i - 1); }}>
      {looks.map((l, k) => {
        const o = k - i, a = Math.abs(o);
        return <button key={l.id} type="button" role="radio" aria-checked={o === 0} aria-label={LOOK_NAMES[l.id] ?? l.label} onClick={() => pick(k)} onMouseDown={(e) => e.preventDefault()} data-testid={`setup-theme-${l.id}`} data-haptic="none"
          className="duo-look absolute left-1/2 top-0 h-full border-0 bg-transparent p-0" style={{ aspectRatio: "560 / 939", transform: `translateX(-50%) translateX(${o * 84.5}%) scale(${o === 0 ? 1 : 0.8})`, opacity: a > 1 ? 0 : a === 1 ? 0.5 : 1, zIndex: 10 - a, pointerEvents: a > 1 ? "none" : "auto" }}>
          <img src={`/setup2/look-${l.id}.webp`} alt={`Todo Super App in the ${LOOK_NAMES[l.id] ?? l.label} look`} draggable={false} loading={a <= 1 ? "eager" : "lazy"} decoding="async" className="block h-full w-full select-none object-contain" />
        </button>;
      })}
    </div>
    <div className="px-8 pt-1 text-center" aria-live="polite">
      <p className="m-0 text-[17px] font-semibold" data-testid="setup-look-name">{LOOK_NAMES[t.id] ?? t.label}</p>
      <p className="mt-1 text-[15px] leading-[1.35]" style={{ color: IOS.soft }}>{t.tagline}</p>
    </div>
    <div className="mt-3 flex justify-center gap-0.5">
      {looks.map((l, k) => <button key={l.id} type="button" onClick={() => pick(k)} aria-label={`Show ${LOOK_NAMES[l.id] ?? l.label}`} data-haptic="none" className="grid h-7 w-5 place-items-center border-0 bg-transparent p-0">
        <span className="duo-dot block h-[7px] rounded-[4px]" style={{ width: k === i ? 18 : 7, background: k === i ? "#000000" : "#d1d1d6" }} />
      </button>)}
    </div>
    <div className="flex-1" />
    <div className="px-6"><IosButton onClick={onNext} testId="duo-setup-next">Continue</IosButton></div>
  </div>;
}

/** 2. What matters to you?: the starting points as a grouped list; Continue waits for at least one. */
function GoalsPage({ presets, setPresets, onBack, onNext }: { presets: string[]; setPresets: (v: string[]) => void; onBack: () => void; onNext: () => void }) {
  const n = presets.length;
  return <div className={`flex h-full flex-col ${TOP}`}>
    <IosNav onBack={onBack} />
    <div className="duo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-1.5">
      <div className="px-4"><IosTitle title="What matters to you?" sub="Pick a few. Your reminders and suggested plugins will match." /></div>
      <div className="mt-6 overflow-hidden rounded-[12px] bg-white" data-testid="setup-presets">
        {PRESETS.map((p, k) => { const on = presets.includes(p.id); return <button key={p.id} type="button" role="checkbox" aria-checked={on} data-testid={`setup-preset-${p.id}`}
          onClick={() => setPresets(on ? presets.filter((x) => x !== p.id) : [...presets, p.id])}
          className="ios-row flex min-h-[52px] w-full items-center gap-3.5 border-0 bg-white px-4 text-left">
          <SymbolTile tint={p.tint} path={p.icon} />
          <span className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch py-1.5" style={{ boxShadow: k < PRESETS.length - 1 ? IOS.sep : "none" }}>
            <span className="min-w-0 flex-1"><span className="block text-[17px] leading-[1.25]">{p.name}</span><span className="mt-px block text-[13px] leading-[1.3]" style={{ color: IOS.soft }}>{p.blurb}</span></span>
            {on && <Tick />}
          </span>
        </button>; })}
      </div>
    </div>
    <div className={`shrink-0 px-6 pt-3 ${BOTTOM}`} style={{ background: "rgba(242,242,247,.94)", boxShadow: "0 -0.5px 0 rgba(60,60,67,.2)" }}>
      <IosButton onClick={onNext} off={!n} testId="duo-setup-next">{n ? "Continue" : "Pick at Least One"}</IosButton>
    </div>
  </div>;
}

/** A time in a grey pill; tapping it opens iPhone's own time wheel (the real input sits on top, invisible). */
function TimePill({ value, set, label }: { value: string; set: (v: string) => void; label: string }) {
  return <span className="relative inline-flex h-[34px] items-center rounded-[7px] bg-[#eeeef0] px-[11px] text-[17px] text-black">
    {clock(value)}
    <input type="time" value={value} onChange={(e) => e.target.value && set(e.target.value)} aria-label={label} onFocus={() => haptic("selection")}
      className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 [font-size:17px]" />
  </span>;
}

/** 3. Set your schedule: sleep and work, then "Create My Routine". */
function SchedulePage(p: { onBack: () => void; wake: string; setWake: (v: string) => void; bed: string; setBed: (v: string) => void; workFrom: string; setWorkFrom: (v: string) => void;
  workTo: string; setWorkTo: (v: string) => void; workDays: number[]; setWorkDays: (v: number[]) => void; onMake: () => void; onSkip: () => void }) {
  const row = (name: string, value: string, set: (v: string) => void, label: string, sep = true) => <div className="flex min-h-12 items-center pl-4 pr-3" style={{ boxShadow: sep ? IOS.sep : "none" }}>
    <span className="flex-1 text-[17px]">{name}</span><TimePill value={value} set={set} label={label} />
  </div>;
  const head = (t: string, first = false) => <p className={`mx-4 mb-1.5 text-[13px] tracking-[.01em] ${first ? "" : "mt-6"}`} style={{ color: IOS.soft }}>{t}</p>;
  return <div className={`flex h-full flex-col ${TOP} ${BOTTOM}`}>
    <IosNav onBack={p.onBack} />
    <div className="duo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="flex flex-col items-center px-8 text-center">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke={IOS.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.6 1.6M5 4.5L3 6.5M19 4.5l2 2" /></svg>
        <IosTitle className="mt-3.5" title="Set your schedule" sub="Ari times your reminders around your day." />
      </div>
      <div className="px-4 pt-[26px]">
        {head("SLEEP", true)}
        <div className="overflow-hidden rounded-[12px] bg-white">
          {row("Wake Up", p.wake, p.setWake, "Wake up")}
          {row("Bedtime", p.bed, p.setBed, "Bedtime", false)}
        </div>
        {head("WORK")}
        <div className="overflow-hidden rounded-[12px] bg-white">
          {row("Starts", p.workFrom, p.setWorkFrom, "Work starts")}
          {row("Ends", p.workTo, p.setWorkTo, "Work ends")}
          <div className="px-4 pb-3.5 pt-3">
            <p className="mb-2.5 text-[17px]">Days</p>
            <div role="group" aria-label="Work days" className="flex justify-between">
              {DAYS.map((l, d) => { const on = p.workDays.includes(d); return <button key={d} type="button" aria-pressed={on} aria-label={DAY_NAMES[d]} onClick={() => p.setWorkDays(on ? p.workDays.filter((x) => x !== d) : [...p.workDays, d].sort())}
                className="ios-press h-[38px] w-[38px] rounded-[19px] border-0 text-[15px] font-semibold" style={{ background: on ? IOS.accent : "#eeeef0", color: on ? "#ffffff" : "#3c3c43" }}>{l}</button>; })}
            </div>
          </div>
        </div>
        <p className="mx-4 mt-2 text-[13px] leading-[1.4]" style={{ color: IOS.soft }}>You can change these, or turn off any reminder, in Tasks.</p>
      </div>
    </div>
    <div className="flex shrink-0 flex-col gap-1 px-6 pt-3">
      <IosButton onClick={p.onMake} haptic="none" testId="setup-build">Create My Routine</IosButton>
      <IosTextButton onClick={p.onSkip} testId="setup-skip-routine">Not Now</IosTextButton>
    </div>
  </div>;
}

/** 4. Your routine is ready: a typical weekday from the routine just made. */
function RoutinePage({ plan, onEdit, onNext }: { plan: LifePlan | null; onEdit: () => void; onNext: () => void }) {
  const { shown, more } = typicalDay(plan);
  return <div className={`flex h-full flex-col ${TOP} ${BOTTOM}`} data-testid="setup-built">
    <div className="duo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="flex flex-col items-center px-8 pt-[54px] text-center">
        <span className="ios-pop grid h-16 w-16 place-items-center rounded-[32px] bg-[#34c759]" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path className="ios-draw" d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
        <IosTitle className="mt-[18px]" title="Your routine is ready" sub="Here’s a typical weekday. Each reminder arrives as a notification." />
      </div>
      <div className="px-4 pt-[26px]">
        <div className="overflow-hidden rounded-[12px] bg-white" data-testid="setup-routine">
          {shown.map((r, k) => { const s = iconFor(r); return <div key={r.id} className="ios-in flex min-h-[52px] items-center gap-3.5 px-4" style={{ animationDelay: `${0.35 + k * 0.06}s` }}>
            <SymbolTile tint={s.tint} path={s.icon} glyph={17} />
            <span className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch" style={{ boxShadow: k < shown.length - 1 ? IOS.sep : "none" }}>
              <span className="min-w-0 flex-1 truncate text-[17px]">{r.title}</span>
              <span className="text-[15px] tabular-nums" style={{ color: IOS.soft }}>{clock(r.time)}</span>
            </span>
          </div>; })}
        </div>
        {more > 0 && <p className="mx-4 mt-2 text-[13px] leading-[1.4]" style={{ color: IOS.soft }}>And {more} more. See them all, or turn any off, in Tasks.</p>}
      </div>
    </div>
    <div className="flex shrink-0 flex-col gap-1 px-6 pt-3">
      <IosButton onClick={onNext} testId="duo-setup-next">Continue</IosButton>
      <IosTextButton onClick={onEdit} testId="setup-edit-routine">Edit Routine</IosTextButton>
    </div>
  </div>;
}

/** 5. Add your first plugins: the real plugin on a soft tint of its colour, with Add / Added. */
function AppsPage({ onBack, starters, picked, setPicked, uses, roomLeft, unlimited, room, onNext, last }: {
  onBack: () => void; starters: Plugin[]; picked: string[]; setPicked: (v: string[]) => void; uses: (p: Plugin) => boolean;
  roomLeft: number; unlimited: boolean; room: number; onNext: () => void; last: boolean;
}) {
  const n = picked.length;
  const count = unlimited ? (n ? `${n} added · Unlimited includes every plugin` : "Unlimited includes every plugin")
    : room <= 0 ? "Your 3 free plugins are already in use"
    : roomLeft > 0 ? `${n} of ${room} added · ${roomLeft} more included with Free`
    : `All ${room === 3 ? "3 free plugins" : `${room} free ${room === 1 ? "spot" : "spots"}`} added`;
  return <div className={`flex h-full flex-col ${TOP}`}>
    <IosNav onBack={onBack} />
    <div className="duo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-1.5">
      <div className="px-4"><IosTitle title="Add your first plugins" sub={unlimited ? `Picked for your goals. There are ${PLUGIN_COUNT_LABEL} in the Plugin Store.` : `Picked for your goals. Free includes 3, and there are ${PLUGIN_COUNT_LABEL} in the Plugin Store.`} /></div>
      <div className="mt-6 grid grid-cols-2 gap-3" data-testid="setup-apps">
        {starters.map((p) => { const on = picked.includes(p.id); const full = !on && uses(p) && roomLeft <= 0;
          return <div key={p.id} className="overflow-hidden rounded-[18px] bg-[#f5f5f7] transition-opacity duration-200" style={{ opacity: full ? 0.45 : 1 }}>
            <div className="relative h-[148px] overflow-hidden" style={{ background: softTint(p.color) }} aria-hidden="true">
              <img src={`/setup2/${p.id}.webp`} alt="" loading="lazy" decoding="async" className="absolute left-1/2 top-4 w-[136px] max-w-none -translate-x-1/2" />
            </div>
            <div className="flex flex-col gap-2 px-3 pb-3 pt-2.5">
              <span><span className="block text-[15px] font-semibold leading-[1.25]">{p.name}</span><span className="mt-0.5 line-clamp-2 block text-[12px] leading-[1.3]" style={{ color: IOS.soft }}>{p.tagline}</span></span>
              <button type="button" aria-pressed={on} aria-label={on ? `Remove ${p.name}` : `Add ${p.name}`} aria-disabled={full || undefined} data-testid={`setup-app-${p.id}`} data-haptic={on ? "light" : "medium"}
                onClick={() => { if (!full) setPicked(on ? picked.filter((x) => x !== p.id) : [...picked, p.id]); }}
                className="ios-press inline-flex h-[30px] items-center gap-[5px] self-start rounded-[15px] border-0 px-4 text-[14px] font-bold" style={{ background: on ? IOS.accent : "#e9e6fd", color: on ? "#ffffff" : IOS.accentDown }}>
                {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L20 7" /></svg>}{on ? "Added" : "Add"}
              </button>
            </div>
          </div>; })}
      </div>
    </div>
    <div className={`shrink-0 px-6 pt-2.5 ${BOTTOM}`} style={{ background: "rgba(255,255,255,.94)", boxShadow: "0 -0.5px 0 rgba(60,60,67,.2)" }}>
      <p className="mb-2.5 text-center text-[13px]" style={{ color: IOS.soft }} aria-live="polite" data-testid="setup-free-note">{count}</p>
      <IosButton onClick={onNext} haptic={last ? "success" : "medium"} testId="duo-setup-next">Continue</IosButton>
    </div>
  </div>;
}

/** The widgets (the owner, Dec 30, 2026: "during new user setup mention the huge collection of widgets"): four of them
 *  drawn the way they look (native/widget-extension/DuoPremium.swift), and how to add one. The numbers in them are examples. */
function WidgetsPage({ native, onBack, onNext, last }: { native: boolean; onBack: () => void; onNext: () => void; last: boolean }) {
  const card = "ios-drop rounded-[22px] bg-white p-3.5 text-left";
  const shadow = { boxShadow: "0 1px 1px rgba(0,0,0,.03), 0 8px 24px rgba(60,40,140,.10)" };
  const head = (name: string, color: string, path: string) => <span className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: IOS.soft }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>{name}</span>;
  const row = (t: string, d: string, done = false) => <span className="flex items-center gap-2 text-[13px] font-medium"><svg width="15" height="15" viewBox="0 0 16 16" className="shrink-0"><circle cx="8" cy="8" r="7" fill={done ? IOS.accent : "none"} stroke={done ? IOS.accent : "#b8b8bf"} strokeWidth="1.4" />{done && <path d="m5 8.2 2 2 4-4.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />}</svg><span className="min-w-0 flex-1 truncate">{t}</span><span className="text-[12px]" style={{ color: IOS.soft }}>{d}</span></span>;
  return <div className={`flex h-full flex-col ${BOTTOM}`} data-testid="setup-widgets">
    <div className="flex shrink-0 flex-col rounded-b-[36px] bg-[#eeeafd] pb-6 pt-[var(--sat,env(safe-area-inset-top,0px))]" style={{ height: "min(470px, 56dvh)" }}>
      <IosNav onBack={onBack} />
      <div className="mx-auto my-auto grid w-full max-w-[340px] grid-cols-2 gap-3 px-5" aria-hidden="true">
        <div className={`${card} flex aspect-square flex-col`} style={shadow}>{head("Budget & Money", "#059669", "M3 7h18v12H3zM3 7l3-3h12v3M16 13h2")}<span className="mt-auto text-[30px] font-bold leading-none">$482</span><span className="mt-1.5 text-[12px]" style={{ color: IOS.soft }}>left this month</span></div>
        <div className={`${card} flex aspect-square flex-col`} style={{ ...shadow, animationDelay: ".08s" }}>{head("Sleep Score", "#6366f1", "M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z")}<span className="mt-auto text-[30px] font-bold leading-none">84</span><span className="mt-2.5 flex h-9 items-end gap-1.5">{[62, 50, 78, 88, 58, 70, 80].map((h, i) => <span key={i} className="flex-1 rounded-[3px]" style={{ height: `${h}%`, background: "#6366f1", opacity: i === 6 ? 1 : 0.35 }} />)}</span></div>
        <div className={`${card} col-span-2 flex flex-col gap-2`} style={{ ...shadow, animationDelay: ".16s" }}>{head("Habit Goals", "#111113", "M4 9V8a3 3 0 0 1 3-3h11l-3-3M20 15v1a3 3 0 0 1-3 3H6l3 3")}{row("Read 10 pages", "12 days", true)}{row("Walk after dinner", "5 days")}{row("In bed by 10:30", "3 days")}</div>
      </div>
    </div>
    <div className="px-6 pt-7 [@media(max-height:700px)]:pt-5"><IosTitle size={28} title="A widget for everything" sub={native ? "More than 100 for your Home Screen and Lock Screen. Every premium plugin comes with its own." : "More than 100 for your Home page, and for your iPhone. Every premium plugin comes with its own."} /></div>
    <p className="mx-8 mt-3 text-center text-[13px] leading-[1.45]" style={{ color: IOS.soft }}>{native ? "To add one, touch and hold your Home Screen, tap Edit, then Add Widget." : "To add one, open the Plugin Store, add Widgets, then pick from the gallery on Home."}</p>
    <div className="flex-1" />
    <div className="px-6 pt-3"><IosButton onClick={onNext} haptic={last ? "success" : "medium"} testId="duo-setup-next">Continue</IosButton></div>
  </div>;
}

/** 6. Never miss a thing (iPhone): one button, straight to iPhone's own question, then on (whatever the answer). */
/** What they might type first, by what matters to them (the goals page), then for everyone. */
const FIRST_IDEAS: Record<string, string[]> = {
  move: ["Go for a walk"], weight: ["Work out for 20 minutes"], eat: ["Plan dinner"], water: ["Drink 8 glasses of water"], sleep: ["Be in bed by 10:30"],
  calm: ["Take 5 quiet minutes"], family: ["Call Mom"], organized: ["Clean the kitchen"], money: ["Pay a bill"], read: ["Read for 15 minutes"],
  career: ["Reply to emails"], mornings: ["Make my bed"], faith: ["Morning prayer"], screens: ["No phone after 9 PM"],
};
const EVERYONE_IDEAS = ["Buy groceries", "Call the dentist", "Pay a bill", "Go for a walk"];

/** The last page: one real thing to do today, on Home before they've even left setup (Dec 28, 2026). */
function FirstTaskPage({ focuses, onAdd, onSkip }: { focuses: string[]; onAdd: (title: string) => void; onSkip: () => void }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLInputElement>(null);
  // After the page has risen in, so the keyboard doesn't make it jump.
  useEffect(() => { const t = window.setTimeout(() => box.current?.focus({ preventScroll: true }), 480); return () => window.clearTimeout(t); }, []);
  const ideas = useMemo(() => [...new Set([...focuses.flatMap((f) => FIRST_IDEAS[f] ?? []), ...EVERYONE_IDEAS])].slice(0, 5), [focuses]);
  const ok = text.trim().length > 0;
  return <div className={`flex h-full flex-col ${TOP}`} data-testid="setup-first">
    <IosNav />
    <div className="duo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-2">
      <div className="flex flex-col items-center text-center">
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke={IOS.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12.2 2.6 2.6L16.2 9" /></svg>
        <IosTitle className="mt-3.5" title="What's one thing you need to do today?" sub="It goes on your Home screen, and Ari will remind you." />
      </div>
      <form className="mt-7" onSubmit={(e) => { e.preventDefault(); if (ok) onAdd(text); }}>
        <input ref={box} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="done" maxLength={140} aria-label="One thing to do today" placeholder="e.g. Call the dentist"
          className="block h-[52px] w-full rounded-[12px] border border-solid px-4 text-[17px] text-black outline-none placeholder:text-[#a1a1a6]" style={{ borderWidth: 1, WebkitAppearance: "none" }} data-testid="setup-first-input" />
      </form>
      <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Ideas">
        {ideas.map((i) => <button key={i} type="button" onClick={() => { setText(i); haptic("selection"); box.current?.focus({ preventScroll: true }); }} data-haptic="none"
          className="ios-press min-h-9 rounded-full border-0 px-3.5 text-[15px]" style={{ background: "#f2f0fe", color: IOS.accent }} data-testid="setup-first-idea">{i}</button>)}
      </div>
    </div>
    <div className="flex shrink-0 flex-col gap-1 px-6 pt-3 pb-[max(20px,var(--sab-live,env(safe-area-inset-bottom,0px)))] kb-pad-anim">
      <IosButton onClick={() => onAdd(text)} off={!ok} haptic="none" testId="setup-first-add">{ok ? "Add to Today" : "Type One Thing"}</IosButton>
      <IosTextButton onClick={onSkip} testId="setup-first-skip">Not Now</IosTextButton>
    </div>
  </div>;
}

function NotifyPage({ onNext, last }: { onNext: () => void; last: boolean }) {
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    if (busy) return;
    setBusy(true);
    try { await turnOnNativeReminders("life"); } catch { /* they said no, or iPhone couldn't ask: it's in You › Notifications */ }
    setBusy(false); onNext();
  };
  const note = (title: string, time: string, text: string, delay: number) => <div className="ios-drop flex items-start gap-2.5 rounded-[22px] px-3.5 py-3" style={{ animationDelay: `${delay}s`, background: "rgba(255,255,255,.86)", boxShadow: "0 1px 1px rgba(0,0,0,.03), 0 8px 24px rgba(60,40,140,.10)" }}>
    <img src={IOS.icon} alt="" className="h-[38px] w-[38px] shrink-0 rounded-[9px]" />
    <div className="min-w-0 flex-1"><div className="flex items-baseline justify-between gap-2"><span className="truncate text-[15px] font-semibold">{title}</span><span className="shrink-0 text-[13px]" style={{ color: IOS.soft }}>{time}</span></div><p className="mt-px text-[15px] leading-[1.3]">{text}</p></div>
  </div>;
  return <div className={`flex h-full flex-col ${BOTTOM}`} data-testid="setup-notify">
    <div className="flex shrink-0 flex-col justify-center gap-2 rounded-b-[36px] bg-[#eeeafd] px-4 pb-6 pt-[calc(var(--sat,env(safe-area-inset-top,0px))+24px)]" style={{ height: "min(452px, 54dvh)" }} aria-hidden="true">
      <p className="mb-1.5 text-center text-[15px] font-semibold text-[#5a4f8a]">Today</p>
      {note("Good morning", "7:00 AM", "4 things today. First up, a walk at 7:30.", 0)}
      {note("Dentist in 30 minutes", "2:30 PM", "Today at 3:00 PM", 0.12)}
      {note("Electric bill due Friday", "6:00 PM", "$84.20. Tap to mark it paid.", 0.24)}
    </div>
    <div className="px-8 pt-[34px]"><IosTitle title="Never miss a thing" sub="A summary each morning, and a heads-up before tasks, events and bills are due." /></div>
    <div className="flex-1" />
    {/* App Review 5.1.1(iv): the only way on is iPhone's own notification question. */}
    <div className="px-6"><IosButton onClick={() => void ask()} busy={busy} haptic={last ? "success" : "medium"} testId="setup-notify-go">Continue</IosButton></div>
  </div>;
}

type ConnectRow = { id: "health" | "calendar" | "reminders"; show: boolean; name: string; line: string; tile: { tint: string; path: string; edge?: string; fill?: string; stroke?: string }; on: () => boolean; go: () => Promise<string | void> };
/** The iPhone connections setup offers (the same ones as You › iPhone Connections), where this iPhone has them. */
function useConnectRows(onConnectCalendar?: () => Promise<number>): ConnectRow[] {
  return useMemo(() => [
    // Apple Health (HealthKit), named plainly so it's clear what the app reads (App Review 2.5.1).
    { id: "health", show: nativeHealthAvailable(), name: "Apple Health", line: "Steps, workouts, sleep and weight",
      tile: { tint: "#ffffff", edge: "inset 0 0 0 0.5px rgba(0,0,0,.14)", fill: "#ff2d55", stroke: "none", path: "M12 20.5s-8-4.9-8-11A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9c0 6.1-8 11-8 11z" },
      on: () => { try { return localStorage.getItem("arise-apple-health-asked") === "1"; } catch { return false; } },
      go: async () => { await askHealthPermission(); try { localStorage.setItem("arise-apple-health-asked", "1"); } catch { /* asked */ } } },
    { id: "calendar", show: iphoneCalendarAvailable() && !!onConnectCalendar, name: "Calendar", line: "Your events next to your tasks",
      tile: { tint: "#ff3b30", path: "M5 6h14v14H5zM5 10h14M9 3.5v4M15 3.5v4" },
      on: () => { try { return localStorage.getItem("arise-iphone-calendar-on") === "1"; } catch { return false; } },
      go: async () => { const n = await onConnectCalendar!(); try { localStorage.setItem("arise-iphone-calendar-on", "1"); } catch { /* still connected */ } return `${n} ${n === 1 ? "event" : "events"} brought in.`; } },
    { id: "reminders", show: appleRemindersAvailable(), name: "Reminders", line: "Your lists, in step both ways",
      tile: { tint: "#007aff", path: "M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" },
      on: () => appleRemindersOn(), go: async () => { await connectAppleReminders(); } },
  ], [onConnectCalendar]);
}

/** 7. Connect your iPhone: each switch asks iPhone itself; nothing is shared until iPhone has asked. */
function ConnectPage({ rows, onBack, onNext }: { rows: ConnectRow[]; onBack: () => void; onNext: () => void }) {
  const shown = rows.filter((r) => r.show);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(shown.map((r) => [r.id, r.on()])));
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const flip = async (r: ConnectRow) => {
    if (busy) return;
    // Once iPhone has been asked, the answer lives in iPhone's Settings (and You › iPhone Connections).
    if (on[r.id]) { setNote(`${r.name} is connected. You can change this any time in You › iPhone Connections.`); return; }
    setBusy(r.id); setNote("");
    try { const text = await r.go(); setOn((o) => ({ ...o, [r.id]: true })); haptic("success"); if (text) setNote(text); }
    catch (e: any) { haptic("error"); setNote(e?.message || `${r.name} couldn't connect. You can try again any time in You › iPhone Connections.`); }
    finally { setBusy(""); }
  };
  return <div className={`flex h-full flex-col ${TOP} ${BOTTOM}`} data-testid="setup-connect">
    <IosNav onBack={onBack} />
    <div className="duo-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="flex flex-col items-center px-8 text-center">
        <div className="flex items-center gap-2.5" aria-hidden="true">
          <img src={IOS.icon} alt="" className="h-[60px] w-[60px] rounded-[14px]" style={{ boxShadow: "0 4px 14px rgba(109,61,245,.2)" }} />
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c7c7cc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h14l-3-3M20 15H6l3 3" /></svg>
          <span className="grid h-[60px] w-[60px] place-items-center rounded-[14px] bg-white" style={{ boxShadow: "0 0 0 0.5px rgba(0,0,0,.08), 0 4px 14px rgba(0,0,0,.08)" }}><svg width="34" height="34" viewBox="0 0 24 24" fill="#ff2d55"><path d="M12 20.5s-8-4.9-8-11A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9c0 6.1-8 11-8 11z" /></svg></span>
        </div>
        <IosTitle className="mt-5" title="Connect your iPhone" sub="See your health, events and reminders right in your hubs." />
      </div>
      <div className="px-4 pt-7">
        <div className="overflow-hidden rounded-[12px] bg-white">
          {shown.map((r, k) => <div key={r.id} className="flex items-center gap-3.5 px-4" data-testid={`setup-${r.id}`}>
            <SymbolTile tint={r.tile.tint} path={r.tile.path} edge={r.tile.edge} fill={r.tile.fill} stroke={r.tile.stroke} />
            <span className="flex min-w-0 flex-1 items-center gap-3 py-3" style={{ boxShadow: k < shown.length - 1 ? IOS.sep : "none" }}>
              <span className="min-w-0 flex-1"><span className="block text-[17px]">{r.name}</span><span className="mt-0.5 block text-[13px] leading-[1.3]" style={{ color: IOS.soft }}>{r.line}</span></span>
              <IosSwitch on={!!on[r.id]} busy={busy === r.id} label={r.name} onClick={() => void flip(r)} testId={`setup-${r.id}-go`} />
            </span>
          </div>)}
        </div>
        <p className="mx-4 mt-2 text-[13px] leading-[1.4]" style={{ color: IOS.soft }} role="status">{note || "iPhone asks before sharing anything. You can change this any time in You › iPhone Connections."}</p>
      </div>
    </div>
    <div className="shrink-0 px-6 pt-3"><IosButton onClick={onNext} haptic="success" testId="duo-setup-next">Continue</IosButton></div>
  </div>;
}

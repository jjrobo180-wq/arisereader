// Todo Super App's first-run setup (Nov 2026): full-screen pages that actually set the app up, before the
// tour. Pick a look, pick goals, tell it your day (a routine of repeating reminders is made from it), then
// pick your first apps. It always draws in day mode (on the page body, outside the hub's night mode and
// theme), and nothing slides sideways. It respects Free's 3 plugins: every plugin counts, FamilyHub's too (Dec 22, 2026;
// only Calendar and Tasks come with the app; Reminders, the routine made here, is part of Tasks).
// Dec 23, 2026 (the owner: "apple quality with transitions, animations and hepatic feedback"): pages rise in from
// below going on and drop in from above going back, picks pop, the routine's check draws itself, and the whole
// screen eases away into the app as the tour starts; every tap is felt (lib/haptics.ts tapFeel).
//
// What each page does (Nov 30, 2026):
//  - Look: tapping a card switches the hub's theme right away (each card is a preview of the Tasks screen in it).
//  - Goals: a starting point adds its goals; the chips are the goals themselves (up to 12). The goals decide
//    which reminders the routine gets (shared/lifePlan.ts builtinPlan: a few reminders per goal, at times worked
//    out from wake, bed and work) and which plugins are suggested first on the plugins page.
//  - Your day: "Make my routine" turns the goals and times into daily reminders (AI Reminders), which notify you.
//  - Plugins: the picked ones are added to LifeHub's menu.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Apple, ArrowLeft, Check, Clapperboard, CloudSun, Droplets, Dumbbell, FileText, Globe, Loader2, Moon, Plane, Sparkles, Table, Target, Timer, UtensilsCrossed, Wallet, type LucideIcon } from "lucide-react";
import { SETUP_LOOKS, onSetupLook, setMenuLook, setTheme, type AnyLayout, type MenuLook } from "@shared/hubLayout";
import type { HubThemeId } from "@shared/appThemes";
import { PLUGIN_COUNT_LABEL, setLifePlugin, setLifeNotesApp, setLifeSheetsApp, setKitInstalled, type Plugin } from "@shared/pluginStore";
import { setFitInstalled } from "@shared/fitGroups";
import { countsAsApp } from "@shared/todoPlan";
import { PLAN_FOCUSES, builtinPlan, cleanLifePlan, cleanPlanRequest, type LifePlan, type PlanFocus, type PlanRequest } from "@shared/lifePlan";
import type { Family } from "@shared/familyHub";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { BACKDROP_REFRESH, sendBackdrop } from "@/lib/nativeBackdrop";
import { lockPageScroll } from "@/lib/scrollLock";
import { markSeen } from "@/lib/seenOnce";
import { SETUP_HANDOFF, moreName } from "@/components/AppWalkthrough";
import { haptic, tapFeel } from "@/lib/haptics";

/** Day mode, whatever the hub looks like: the page body can carry a theme's classes (so pop-ups match the
 *  hub), and their rules read these variables, so setting them here keeps every page of setup light. */
const SYSTEM_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif";
const SETUP_STYLE = {
  fontFamily: SYSTEM_FONT, colorScheme: "light", background: "#ffffff", color: "#111018",
  "--an-card": "#ffffff", "--an-card2": "#f4f3f8", "--an-ink": "#111018", "--an-muted": "#8e8ba0", "--an-line": "rgba(17,16,24,.1)",
  "--an-bg": "#ffffff", "--an-radius": "16px", "--an-serif": SYSTEM_FONT, "--an-font": SYSTEM_FONT, "--an-accent": "#5b4fe0",
  "--an-violet": "#5b4fe0", "--an-violet-ink": "#3f35c9", "--an-violet-soft": "#f4f2ff", "--an-on-accent": "#ffffff", "--an-edge": "rgba(17,16,24,.1)",
  "--an-border": "rgba(17,16,24,.1)", "--an-coral": "#e0465f", "--an-shadow": "none",
} as CSSProperties;

// v2: the new setup (day mode, one screen, app descriptions) goes out once to every To Do account,
// including people who finished the first one.
const DONE_KEY = (id: number | string) => `arise-duo-setup-v2:${id}`;
export const duoSetupDone = (id: number | string) => { try { return localStorage.getItem(DONE_KEY(id)) === "1"; } catch { return true; } };
/** This device learns the account already did setup elsewhere (lib/seenOnce.ts). */
export const rememberDuoSetupDone = (id: number | string) => { try { localStorage.setItem(DONE_KEY(id), "1"); } catch { /* asked again next time */ } };

/** Twelve looks to start from; the rest are in Customize. */
/** Classic isn't a Notes look, so its preview colors are its own. */
/** Everyday plugins most people want first, in this order (the owner's list, Nov 30, 2026). */
const STARTER_APPS: { id: string; icon: LucideIcon }[] = [
  { id: "life-fit-food", icon: Apple }, { id: "life-moneyhub", icon: Wallet },
  { id: "life-fit-meal-prep", icon: UtensilsCrossed }, { id: "life-office-doc", icon: FileText },
  { id: "life-fit-workouts", icon: Dumbbell }, { id: "life-fit-sleep", icon: Moon },
  { id: "life-wiki", icon: Globe }, { id: "life-atmosphere", icon: CloudSun },
  { id: "life-goals", icon: Target }, { id: "life-fit-water", icon: Droplets },
  { id: "life-focushub", icon: Timer }, { id: "life-office-sheet", icon: Table },
  { id: "life-screen", icon: Clapperboard }, { id: "life-trips", icon: Plane },
];
/** Which starters fit which goals: those come first, marked "Fits your goals". */
const FITS: Partial<Record<PlanFocus, string[]>> = {
  eat: ["life-fit-food", "life-fit-meal-prep"], weight: ["life-fit-food", "life-fit-workouts"], cook: ["life-fit-meal-prep"],
  move: ["life-fit-workouts"], stretch: ["life-fit-workouts"], sleep: ["life-fit-sleep", "life-atmosphere"],
  money: ["life-moneyhub"], home: ["life-moneyhub"], journal: ["life-office-doc"], gratitude: ["life-office-doc"],
  organized: ["life-office-doc"], career: ["life-office-doc"], goals: ["life-office-doc"], create: ["life-office-doc"],
  read: ["life-wiki"], learn: ["life-wiki"], water: ["life-fit-water"], mornings: ["life-focushub"],
};
/** How many favorites the step shows: the list above, topped up with the Plugin Store's featured ones
 *  (so the step is never empty if a plugin above is renamed or retired). */
const STARTER_COUNT = 14;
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
/** Quick starts: each one is a handful of the planner's focuses. */
const PRESETS: { id: string; name: string; blurb: string; focuses: PlanFocus[] }[] = [
  { id: "life", name: "A better life", blurb: "Sleep, food, movement and calm", focuses: ["sleep", "eat", "move", "calm", "water", "family"] },
  { id: "success", name: "More success", blurb: "Focus, learning and money", focuses: ["organized", "career", "read", "money", "move", "sleep"] },
  { id: "fit", name: "Get fit", blurb: "Workouts, water and good food", focuses: ["move", "weight", "eat", "water", "sleep"] },
  { id: "calm", name: "Calm & rest", blurb: "Quiet time, sleep and family", focuses: ["calm", "sleep", "family", "read"] },
  { id: "family", name: "Family first", blurb: "Kids, partner and dinners together", focuses: ["family", "kids", "partner", "cook", "organized"] },
  { id: "mind", name: "Mind & mood", blurb: "Gratitude, journaling, less phone", focuses: ["gratitude", "journal", "screens", "calm", "outside"] },
  { id: "mornings", name: "Productive days", blurb: "Mornings, focus and big goals", focuses: ["mornings", "organized", "career", "goals", "sleep"] },
  { id: "health", name: "Health habits", blurb: "Meds, stretching, water and sleep", focuses: ["meds", "stretch", "water", "sleep", "eat"] },
  { id: "home", name: "Home & money", blurb: "A calm home and a budget that works", focuses: ["home", "money", "cook", "organized"] },
  { id: "me", name: "Me time", blurb: "Self-care, friends and creativity", focuses: ["selfcare", "friends", "create", "read", "outside"] },
];
/** Faith isn't offered in setup; it's still in AI Reminders for anyone who wants it. */
const FOCUSES = PLAN_FOCUSES.filter((f) => f.id !== "faith");
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// Then the tour carries straight on, counting on from here (AppWalkthrough.tsx SETUP_HANDOFF).
const STEPS = ["theme", "goals", "day", "apps"] as const;
type StepId = (typeof STEPS)[number];

export default function DuoSetup({ userId, layout, setLayout, plugins, setFamily, unlimited, room, lifeplanOn, onClose }: {
  userId: number | string;
  layout: AnyLayout; setLayout: (l: any) => void;
  /** Every plugin LifeHub can add (pluginsFor("life", …)). */
  plugins: Plugin[]; setFamily: (fn: (f: Family) => Family) => void;
  /** On Unlimited: every app and AI. */ unlimited: boolean;
  /** How many more apps a free account can add right now (ignored on Unlimited). */ room: number;
  /** AI Reminders is already on. (Kept for callers; Reminders never uses a free plugin now.) */ lifeplanOn?: boolean;
  onClose: () => void;
}) {
  const { token } = useAuth();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [focuses, setFocuses] = useState<PlanFocus[]>([]);
  // The starting points picked (kept apart from the goals, so picking two that share a goal doesn't tick a third).
  const [presets, setPresets] = useState<string[]>([]);
  const [wake, setWake] = useState("07:00");
  const [bed, setBed] = useState("22:30");
  const [workFrom, setWorkFrom] = useState("09:00");
  const [workTo, setWorkTo] = useState("17:00");
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [vision, setVision] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [made, setMade] = useState(false);
  const step: StepId = STEPS[i];

  // Day mode while it's open: the strips behind the clock and Home indicator go white too.
  useEffect(() => { sendBackdrop("#ffffff"); return () => { window.dispatchEvent(new Event(BACKDROP_REFRESH)); }; }, []);

  const byId = useMemo(() => new Map(plugins.map((p) => [p.id, p])), [plugins]);
  const starters = useMemo(() => {
    const out = STARTER_APPS.map((a) => ({ ...a, p: byId.get(a.id) })).filter((a): a is { id: string; icon: LucideIcon; p: Plugin } => !!a.p);
    for (const p of plugins) {
      if (out.length >= STARTER_COUNT) break;
      if (p.featured && !p.teacherOnly && p.category !== "Arise apps" && p.category !== "For teachers" && !out.some((a) => a.id === p.id)) out.push({ id: p.id, icon: Sparkles, p });
    }
    // The ones that fit the goals picked come first, in the same order otherwise.
    const fit = new Set(focuses.flatMap((f) => FITS[f] ?? []));
    // The "Fits your goals" label only means something when it picks out a few.
    const label = out.filter((a) => fit.has(a.id)).length <= 4;
    return [...out.filter((a) => fit.has(a.id)), ...out.filter((a) => !fit.has(a.id))].map((a) => ({ ...a, fits: label && fit.has(a.id) }));
  }, [byId, plugins, focuses]);
  // Free's 3 plugins: shared/todoPlan.ts countsAsApp says which count (every plugin does since Dec 22, 2026).
  const uses = (p: Plugin) => !unlimited && countsAsApp("life", p);
  const usedNow = picked.map((id) => byId.get(id)).filter((p): p is Plugin => !!p && uses(p)).length;
  const roomLeft = unlimited ? Infinity : Math.max(0, room - usedNow);
  // Going back drops the page in from above; going on rises it from below (never sideways).
  const [dir, setDir] = useState<1 | -1>(1);
  const [leaving, setLeaving] = useState(false);
  const finish = (handOff = false) => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => finishNow(handOff), 340);
  };
  const finishNow = (handOff: boolean) => {
    try { localStorage.setItem(DONE_KEY(userId), "1"); if (handOff) sessionStorage.setItem(SETUP_HANDOFF, String(STEPS.length)); } catch { /* shown again next time */ }
    markSeen("setup"); onClose();
  };
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const back = () => { setDir(-1); setI((x) => Math.max(0, x - 1)); };
  const next = () => {
    if (step === "apps" && picked.length) {
      const chosen = picked.map((id) => byId.get(id)).filter((p): p is Plugin => !!p);
      setFamily((f) => chosen.reduce((acc, p) => addLifePlugin(acc, p), f));
    }
    if (i >= STEPS.length - 1) finish(true); else { setDir(1); setI(i + 1); }
  };

  const request = (): PlanRequest => cleanPlanRequest({ vision, focuses, wake, bed, workDays, busy: [{ label: "Work", from: workFrom, to: workTo, days: workDays }] });
  const save = (plan: LifePlan) => {
    const lifeplan = byId.get("life-lifeplan");
    setFamily((f) => { const withApp = lifeplan ? setLifePlugin(f, lifeplan, true) : f; return { ...withApp, lifePlan: plan }; });
    setMade(true);
    haptic("success");
  };
  const build = async (useAi: boolean) => {
    if (busy || (!focuses.length && !vision.trim())) return;
    setBusy(true); setNote("");
    const req = request();
    try {
      if (useAi) {
        const res = await fetch(`${API_BASE}/api/life-plan/build`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(req) });
        const body: any = await res.json().catch(() => null);
        const built = res.ok ? cleanLifePlan(body?.plan) : undefined;
        if (built) { save({ ...built, madeBy: "ai" } as LifePlan); return; }
        setNote("The AI is busy, so your routine was made from your choices instead.");
      }
      save(builtinPlan(req));
    } catch {
      save(builtinPlan(req));
      setNote("Couldn't reach the AI, so your routine was made from your choices instead.");
    } finally { setBusy(false); }
  };

  const head = (title: string, sub: ReactNode) => <div className="text-center">
    <h1 className="text-[26px] font-bold leading-tight tracking-[-.02em] text-[#111018] [text-wrap:balance]">{title}</h1>
    <p className="mx-auto mt-1.5 max-w-[22rem] text-[14.5px] leading-snug text-[#5d5a6b] [text-wrap:balance]">{sub}</p>
  </div>;
  const label = (t: string) => <p className="mb-2 mt-4 px-1 text-[12px] font-bold uppercase tracking-wide text-[#77748a]">{t}</p>;
  const timeRow = (name: string, value: string, set: (v: string) => void, last = false) => <label className={`flex min-h-[50px] items-center justify-between gap-3 px-4 ${last ? "" : "border-b border-black/[.06]"}`}>
    <span className="text-[16px] text-[#111018]">{name}</span>
    <input type="time" value={value} onChange={(e) => e.target.value && set(e.target.value)} className="duo-time" aria-label={name} />
  </label>;

  // What the big button at the bottom says and does on each page.
  const primary: { text: string; run: () => void; disabled?: boolean } =
    step === "day" && !made ? { text: "Skip the routine", run: next }
    : step === "apps" ? { text: picked.length ? `Add ${picked.length} ${picked.length === 1 ? "plugin" : "plugins"} and continue` : "Continue", run: next }
    : { text: "Continue", run: next };

  // The app behind the setup must not move: lock its scrolling (iPhone scrolls the page behind a
  // fixed screen otherwise) and put it back exactly where it was after.
  useEffect(() => {
    return lockPageScroll({ fixed: true });
  }, []);
  const page = <div onClickCapture={(e) => tapFeel(e.target)} data-backdrop-hold className={`${leaving ? "duo-leaving " : ""}fixed inset-0 z-[9000] flex flex-col overflow-hidden bg-white pb-[max(14px,env(safe-area-inset-bottom))] pt-[var(--sat,env(safe-area-inset-top,0px))] text-[#111018] [color-scheme:light]`}
    style={SETUP_STYLE} data-light-island role="dialog" aria-modal="true" aria-label="Set up Todo Super App" data-testid="duo-setup">
    <style>{`
      .duo-time { -webkit-appearance: none; appearance: none; display: block; box-sizing: border-box; width: 7.25rem; min-width: 0; height: 36px; padding: 0 10px; border: 0; border-radius: 10px; background: #ebeaf2; color: #111018; font: 600 16px/36px -apple-system, BlinkMacSystemFont, system-ui, sans-serif; text-align: center; }
      .duo-time::-webkit-date-and-time-value { text-align: center; }
      .duo-time::-webkit-calendar-picker-indicator { display: none; }
      /* Each page rises in, its parts one after another (never sideways). */
      @keyframes duo-page-in { from { opacity: 0; transform: translateY(22px) scale(.985); } to { opacity: 1; transform: none; } }
      @keyframes duo-part-in { from { opacity: 0; transform: translateY(14px); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
      @keyframes duo-page-back { from { opacity: 0; transform: translateY(-22px) scale(.985); } to { opacity: 1; transform: none; } }
      @keyframes duo-part-back { from { opacity: 0; transform: translateY(-14px); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
      @keyframes duo-pop { 0% { transform: scale(0); opacity: 0; } 60% { transform: scale(1.25); opacity: 1; } 100% { transform: scale(1); } }
      @keyframes duo-leave { to { opacity: 0; transform: scale(1.03); filter: blur(6px); } }
      @keyframes duo-draw { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
      .duo-back.duo-page { animation-name: duo-page-back; } .duo-back.duo-page > * { animation-name: duo-part-back; }
      .duo-pick svg, .duo-pop { animation: duo-pop .42s cubic-bezier(.32,.72,0,1) both; }
      .duo-pick { transition: transform .25s cubic-bezier(.32,.72,0,1), background-color .25s, border-color .25s, box-shadow .25s; }
      .duo-pick:active { transform: scale(.96); }
      .duo-go { transition: transform .2s cubic-bezier(.32,.72,0,1), opacity .2s, background-color .3s; }
      .duo-go:active { transform: scale(.97); }
      .duo-leaving { animation: duo-leave .34s cubic-bezier(.32,.72,0,1) both; }
      .duo-built svg path { stroke-dasharray: 24; animation: duo-draw .5s .15s cubic-bezier(.32,.72,0,1) both; }
      .duo-page { animation: duo-page-in .42s cubic-bezier(.2,.8,.2,1) both; }
      .duo-page > * { animation: duo-part-in .5s cubic-bezier(.2,.8,.2,1) both; }
      .duo-page > *:nth-child(2) { animation-delay: .06s; } .duo-page > *:nth-child(3) { animation-delay: .12s; }
      .duo-page > *:nth-child(4) { animation-delay: .18s; } .duo-page > *:nth-child(n+5) { animation-delay: .24s; }
      .duo-dots > span { transition: width .5s cubic-bezier(.32,.72,0,1), background-color .35s; }
      @media (prefers-reduced-motion: reduce) { .duo-page, .duo-page > *, .duo-pick svg, .duo-pop, .duo-leaving, .duo-built svg path { animation: none; } .duo-leaving { opacity: 0; } }
    `}</style>
    <div className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        {i > 0 ? <button type="button" data-haptic="light" onClick={back} className="grid h-11 w-11 place-items-center rounded-full text-[#5d5a6b] active:bg-black/5" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button> : <span className="h-11 w-11" />}
        <div className="duo-dots flex gap-1.5" aria-label={`Step ${i + 1} of ${STEPS.length}`}>{STEPS.map((s, k) => <span key={s} className={`h-1.5 rounded-full transition-all ${k === i ? "w-6 bg-[#111018]" : "w-1.5 bg-black/15"}`} />)}</div>
        <button type="button" data-haptic="light" onClick={() => finish(true)} className="h-11 w-11 text-[15px] font-medium text-[#5d5a6b]" data-testid="duo-setup-skip">Skip</button>
      </div>

      {/* Only up and down, never sideways; each page is laid out to fit without scrolling. */}
      <div className={`duo-page${dir < 0 ? " duo-back" : ""} min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pb-3 pt-1`} key={step}>
        {step === "theme" && <>
          {head("Pick your look", <>Todo Super App is the only app with themes like these. <b className="font-semibold text-[#111018]">New ones arrive every month</b>, and you can change yours any time.</>)}
          <div role="radiogroup" aria-label="Look" className="mt-5 grid grid-cols-2 gap-2.5">
            {SETUP_LOOKS.map((t) => { const on = onSetupLook(layout, t); return <button key={t.id} type="button" role="radio" aria-checked={on} data-testid={`setup-theme-${t.id}`}
              onClick={() => setLayout(t.kind === "menu" ? setMenuLook(layout, t.id as MenuLook) : setTheme(layout, t.id as HubThemeId))}
              className={`duo-pick min-w-0 rounded-2xl border p-2 text-left ${on ? "border-[#5b4fe0] bg-[#f4f2ff] ring-2 ring-[#5b4fe0]/25" : "border-black/10 bg-white"}`}>
              {/* A real screenshot of the hub in this look (script/setupLookShots.mjs), not a drawing of one. */}
              <span className="block overflow-hidden rounded-[12px] bg-[#f3f2f8] ring-1 ring-black/10"><img src={`/setup-looks/${t.id}.jpg`} alt={`LifeHub in the ${t.label} look`} loading={t.id === "quiet" || t.id === "lilac" ? "eager" : "lazy"} decoding="async" className="block aspect-[390/600] w-full object-cover object-top" /></span>
              <span className="mt-2 flex items-center justify-between gap-1 px-0.5 text-[15px] font-bold leading-tight">{t.label}{on && <Check className="h-4 w-4 shrink-0 text-[#5b4fe0]" strokeWidth={3} />}</span>
              <span className="mt-0.5 block px-0.5 text-[12px] leading-snug text-[#5d5a6b]">{t.id === "quiet" ? "The default. " : ""}{t.tagline}</span>
            </button>; })}
          </div>
          <p className="mt-3 text-center text-[13px] text-[#77748a]">Change it any time in {moreName()} → Customize → Look</p>
        </>}

        {step === "goals" && <>
          {head("What do you want more of?", "Pick a starting point or two, then add or remove goals. Your daily reminders and suggested plugins are built from them.")}
          <div className="mt-4 grid grid-cols-2 gap-2" data-testid="setup-presets">{PRESETS.map((p) => { const on = presets.includes(p.id); return <button key={p.id} type="button" aria-pressed={on} onClick={() => {
              if (on) {
                // Take off this starting point's goals, except ones another picked starting point also has.
                const others = new Set(PRESETS.filter((x) => x.id !== p.id && presets.includes(x.id)).flatMap((x) => x.focuses));
                setPresets(presets.filter((x) => x !== p.id)); setFocuses(focuses.filter((f) => !p.focuses.includes(f) || others.has(f)));
              } else { setPresets([...presets, p.id]); setFocuses([...new Set([...focuses, ...p.focuses])].slice(0, MAX_GOALS)); }
            }} data-testid={`setup-preset-${p.id}`}
            className={`duo-pick min-w-0 rounded-2xl border px-3 py-2.5 text-left ${on ? "border-[#5b4fe0] bg-[#f4f2ff]" : "border-black/10 bg-white"}`}>
            <span className="flex items-center justify-between gap-1 text-[15px] font-bold leading-tight">{p.name}{on && <Check className="h-4 w-4 shrink-0 text-[#5b4fe0]" strokeWidth={3} />}</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-[#5d5a6b]">{p.blurb}</span>
          </button>; })}</div>
          <div className="mb-2 mt-4 flex items-baseline justify-between px-1">
            <p className="text-[12px] font-bold uppercase tracking-wide text-[#77748a]">Your goals</p>
            <p className="text-[12px] font-semibold text-[#77748a]" data-testid="setup-goal-count">{focuses.length ? `${focuses.length} of ${MAX_GOALS}` : "None yet"}</p>
          </div>
          <div className="flex flex-wrap gap-2" data-testid="setup-focuses">{FOCUSES.map((f) => { const on = focuses.includes(f.id); const full = !on && focuses.length >= MAX_GOALS; return <button key={f.id} type="button" aria-pressed={on} disabled={full} onClick={() => setFocuses(toggle(focuses, f.id))}
            className={`duo-pick inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13.5px] font-semibold disabled:opacity-35 ${on ? "border-[#5b4fe0] bg-[#5b4fe0] text-white" : "border-black/10 bg-white text-[#111018]"}`}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{f.label}</button>; })}</div>
        </>}

        {step === "day" && <>
          {head("Tell us your day", "Reminders go off at the right times, every day, as notifications.")}
          <div className="mt-4 overflow-hidden rounded-2xl bg-[#f4f3f8]">
            {timeRow("Wake up", wake, setWake)}
            {timeRow("Bedtime", bed, setBed)}
            {timeRow("Work starts", workFrom, setWorkFrom)}
            {timeRow("Work ends", workTo, setWorkTo, true)}
          </div>
          {label("Work days")}
          <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Work days">{DAYS.map((l, d) => { const on = workDays.includes(d); return <button key={d} type="button" aria-pressed={on} aria-label={DAY_NAMES[d]} onClick={() => setWorkDays(toggle(workDays, d).sort())}
            className={`duo-pick h-10 min-w-0 rounded-xl text-[14px] font-bold ${on ? "bg-[#111018] text-white" : "bg-[#f4f3f8] text-[#77748a]"}`}>{l}</button>; })}</div>
          {made ? <p role="status" tabIndex={-1} className="duo-built duo-pop mt-5 rounded-2xl border-0 bg-emerald-50 px-4 py-3 outline-none ring-0 [-webkit-tap-highlight-color:transparent] text-[14px] font-semibold text-emerald-800" data-testid="setup-built"><Check className="mr-1 inline h-4 w-4" strokeWidth={3} />Your routine is ready. Reminders repeat every day.{note && <span className="mt-1 block font-normal text-emerald-900">{note}</span>}</p>
            : !focuses.length ? <p className="mt-5 text-center text-[13.5px] text-[#77748a]">Go back and pick at least one goal to build a routine.</p>
            : <div className="mt-5 space-y-2">
              <button type="button" disabled={busy} onClick={() => void build(false)} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#5b4fe0] text-[16px] font-semibold text-white disabled:opacity-60" data-testid="setup-build">
                {busy ? <><Loader2 className="h-5 w-5 animate-spin" />Building…</> : "Make my routine"}
              </button>
              <p className="text-center text-[12.5px] text-[#77748a]">{focuses.length} {focuses.length === 1 ? "goal" : "goals"}, a few reminders each. Reminders are included with every account.</p>
              {note && <p role="status" className="px-1 text-[13px] text-[#5d5a6b]">{note}</p>}
            </div>}
        </>}

        {step === "apps" && <>
          {head("Choose your first plugins", <>Here are favorites to start with. There are <b className="font-semibold text-[#111018]">{PLUGIN_COUNT_LABEL} plugins</b> in the Plugin Store whenever you want more.</>)}
          {!unlimited && <p className="mt-3 rounded-xl bg-[#f4f2ff] px-3 py-2 text-center text-[12.5px] text-[#3f35c9]" data-testid="setup-free-note">{roomLeft > 0 ? `Free includes 3 plugins. ${roomLeft} left to pick.` : "Your 3 free plugins are picked."} Unlimited unlocks every plugin.</p>}
          <div className="mt-3 grid grid-cols-2 gap-2" data-testid="setup-apps">
            {starters.map(({ id, icon: Icon, p, fits }) => { const on = picked.includes(id); const counts = uses(p); const full = !on && counts && roomLeft <= 0; return <button key={id} type="button" aria-pressed={on} disabled={full} onClick={() => setPicked(toggle(picked, id))} data-testid={`setup-app-${id}`}
              className={`duo-pick flex min-w-0 items-start gap-2.5 rounded-2xl border p-2.5 text-left disabled:opacity-40 ${on ? "border-[#5b4fe0] bg-[#f4f2ff]" : "border-black/10 bg-white"}`}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${p.color}18`, color: p.color }} aria-hidden="true"><Icon className="h-[21px] w-[21px]" strokeWidth={2} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-1 text-[14px] font-bold leading-tight">{p.name}{on && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#5b4fe0]" strokeWidth={3} />}</span>
                <span className="mt-0.5 block text-[11.5px] leading-snug text-[#5d5a6b]">{p.tagline}</span>
                {fits && <span className="mt-1 flex"><span className="rounded-full bg-[#5b4fe0]/10 px-1.5 py-px text-[10.5px] font-bold text-[#3f35c9]">Fits your goals</span></span>}
              </span>
            </button>; })}
          </div>
        </>}

      </div>

      <div className="shrink-0 px-5 pt-2">
        <button type="button" data-haptic={i >= STEPS.length - 1 ? "success" : "medium"} onClick={primary.run} disabled={primary.disabled} className={`duo-go flex h-[52px] w-full items-center justify-center rounded-2xl text-[16px] font-semibold active:opacity-85 ${step === "day" && !made ? "bg-transparent text-[#5d5a6b]" : "bg-[#111018] text-white"}`} data-testid="duo-setup-next">{primary.text}</button>
      </div>
    </div>
  </div>;
  // On the page body, outside the hub, so the hub's night mode and theme never restyle it.
  return createPortal(page, document.body);
}

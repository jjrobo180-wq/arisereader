// Cooked apps (shared/fitApps.ts): the Apps tab (the apps you've added, and the tab bar), the Arise
// Fit app library, and the apps that are new screens: Yoga, Breathe, Mobility, Intervals (with your own
// interval timers), Couch to 5K, Water, Steps, Recovery and Friends. Strength, Food, Fasting, Run,
// Sleep and the rest are the screens they always were (FitApp.tsx opens them).
import { MindExtras, YogaExtras } from "./FitYogaPlus";
import { ClipboardList as ClipboardListApp, Star, Trophy as TrophyApp } from "lucide-react";
import { useContext, useMemo, useRef, useState } from "react";
import { YogaIos } from "./YogaIos";
import { MindIos } from "./MindIos";
import { HiitIos } from "./HiitIos";
import { MobilityIos } from "./MobilityIos";
import { RunningIos } from "./RunningIos";
import {
  Apple, BarChart3, Bed, CalendarHeart, Pill, Check, ChefHat, CircleDot, ChevronDown, ChevronLeft, ChevronRight, Droplets, Dumbbell, Flower2, Footprints, HeartPulse, LayoutGrid, MapPin, Medal, Minus, Moon, Pencil,
  PersonStanding, Pin, PinOff, Plane, Play, Plus, Route, ScanFace, ScanLine, Search, Sparkles, Timer, Trash2, Undo2, UserCheck, Users, Utensils, Waves, Wind, X, Zap, type LucideIcon,
} from "lucide-react";
import { dayKey, uid, type FitData } from "@shared/fit";
import { FIT_APPS, FIT_APP_BY_ID, FIT_APP_CATEGORIES, TAB_MAX, addApp, appsOf, moveTab, removeApp, toggleTab, type FitApp, type FitAppId } from "@shared/fitApps";
import { SESSION_BY_ID, nextC25K, sessionMins, sessionsIn, type Session, type SessionCategory } from "@shared/fitSessions";
import { TIMER_PRESETS, timerSecs, timerSession, type IntervalTimer } from "@shared/fitTimers";
import { readiness } from "@shared/fitReadiness";
import { BODY_PARTS, PART_NAME, recovery } from "@shared/fitRecovery";
import { AppName, Btn, C, Card, Field, FitTitleCtx, Ring, Sheet, Title, display, fmtDur, fmtNum, haptic, inputCls, inputStyle, stagger } from "./fitUi";
import { CoverCard } from "./FitVideo";
import { SessionPlayer } from "./FitSession";
import { CounterCard, CounterScreen, FollowAlong } from "./FitMindExtras";
import { logSession } from "./FitTrain";
import { MiniBody, recColor } from "./FitBody";
import { useHealth } from "./FitHealth";
import { connectHealth, healthConnected, readHealth, type HealthSnapshot } from "./fitNative";
import { CircleCard } from "./FitCircle";
import { BuddyCard } from "./FitBuddy";
import { PlusTag } from "./FitPlus";
import type { ArtKind } from "./fitArt";
import type { Update } from "./fitStore";
import { isNativeApp } from "@/lib/nativeApp";
import { BOTTLES, bottleName, bottleSize, bottlesOf, bottlesToGo, customBottle, mainBottle, searchBottles, type WaterBottle } from "@shared/waterBottles";

export const APP_ICONS: Record<string, LucideIcon> = { Trophy: TrophyApp, ClipboardList: ClipboardListApp, Apple, BarChart3, Bed, CalendarHeart, Pill, ChefHat, CircleDot, Droplets, Dumbbell, Flower2, Footprints, HeartPulse, MapPin, Medal, Moon, PersonStanding, Plane, Route, ScanFace, ScanLine, Timer, UserCheck, Users, Utensils, Waves, Wind, Zap };

/** An app's icon: a rounded square in its own colors, like the Home Screen. */
export function AppTile({ app, size = 56 }: { app: FitApp; size?: number }) {
  const Icon = APP_ICONS[app.icon] ?? LayoutGrid;
  return <span aria-hidden className="relative grid shrink-0 place-items-center overflow-hidden" style={{ width: size, height: size, borderRadius: size * 0.28, background: `linear-gradient(145deg, ${app.tile[0]}, ${app.tile[1]})`, boxShadow: "inset 0 1px 0 rgba(255,255,255,.35), 0 6px 14px -6px rgba(0,0,0,.45)" }}>
    <span className="absolute inset-0" style={{ background: "radial-gradient(120% 80% at 20% 0%, rgba(255,255,255,.35), transparent 55%)" }} />
    <Icon className="relative" style={{ width: size * 0.48, height: size * 0.48, color: "#fff" }} strokeWidth={2.2} />
  </span>;
}

/** Today's row of your apps, ending in "All apps". */
export function YourAppsRow({ data, onOpen, onAll }: { data: FitData; onOpen: (id: FitAppId) => void; onAll: () => void }) {
  const a = appsOf(data.apps);
  const list = a.added.filter((id) => !a.tabs.includes(id)).map((id) => FIT_APP_BY_ID.get(id)!).filter(Boolean);
  return <><Title right={<button type="button" onClick={onAll} className="text-[14px] font-semibold" style={{ color: C.lime }}>All plugins</button>}>Your app plugins</Title>
    <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" data-testid="fit-your-apps">
      {list.map((app, i) => <button key={app.id} type="button" onClick={() => { haptic("light"); onOpen(app.id); }} className="fit-in flex w-[68px] shrink-0 flex-col items-center gap-1.5 active:scale-95" style={stagger(i, 0.03)} data-testid={`fit-app-${app.id}`}>
        <AppTile app={app} size={58} /><span className="w-full truncate text-center text-[12px] font-semibold">{app.name}</span></button>)}
      <button type="button" onClick={onAll} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 active:scale-95" data-testid="fit-app-more">
        <span className="grid h-[58px] w-[58px] place-items-center rounded-[16px]" style={{ background: C.card, boxShadow: `inset 0 0 0 1.5px ${C.line}` }}><Plus className="h-6 w-6" style={{ color: C.dim }} /></span>
        <span className="text-[12px] font-semibold" style={{ color: C.dim }}>Add</span></button>
    </div></>;
}

/** The Apps tab: what you've added, what's on the tab bar, and the way into the library. */
export function AppsTab({ data, update, say, onOpen }: { data: FitData; update: Update; say: (m: string) => void; onOpen: (id: FitAppId) => void }) {
  const a = appsOf(data.apps);
  const [store, setStore] = useState(false);
  const [help, setHelp] = useState(() => { try { return localStorage.getItem("arise-fit-plugins-help") !== "off"; } catch { return true; } });
  const added = a.added.map((id) => FIT_APP_BY_ID.get(id)!).filter(Boolean);
  const set = (fn: (x: typeof a) => typeof a) => update((d) => ({ ...d, apps: fn(appsOf(d.apps)) }));
  const notYet = FIT_APPS.filter((x) => !a.added.includes(x.id)).slice(0, 4);
  const pin = (app: FitApp) => {
    const was = a.tabs.includes(app.id), full = !was && a.tabs.length >= TAB_MAX;
    set((x) => toggleTab(x, app.id)); haptic("light");
    say(was ? `${app.name} is off your tab bar.` : full ? `${app.name} is on your tab bar, in place of ${FIT_APP_BY_ID.get(a.tabs[TAB_MAX - 1])?.name}.` : `${app.name} is on your tab bar.`);
  };
  const hideHelp = () => { setHelp(false); try { localStorage.setItem("arise-fit-plugins-help", "off"); } catch { /* fine */ } };
  return <Sheet inline title="Plugins" onClose={() => {}} testId="fit-apps">
    {/* What plugins are, in three steps (can be hidden once read). */}
    {help ? <Card className="!p-4" testId="fit-apps-help">
      <p className="text-[19px] leading-tight" style={display}>Plugins add tools to Arise</p>
      <p className="mt-1 text-[14px] leading-snug" style={{ color: C.dim }}>Yoga, Water, Steps, Intervals and more. Only add what you'll use: the app stays simple.</p>
      <ol className="mt-3 space-y-2.5">{([[Plus, "Add a plugin", "Browse the list and tap Add."], [Play, "Open it", "Tap it in Your plugins below, or on Today."], [Pin, "Pin your favorites", `Turn on "Tab bar" to put up to ${TAB_MAX} at the bottom of the screen for one tap.`]] as const).map(([Ic, t, d], n) =>
        <li key={t} className="flex items-start gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: C.tint, color: C.lime }}><Ic className="h-4 w-4" /></span>
          <span className="min-w-0"><span className="block text-[15px] font-bold">{n + 1}. {t}</span><span className="block text-[13px]" style={{ color: C.dim }}>{d}</span></span></li>)}</ol>
      <button type="button" onClick={hideHelp} className="mt-3 text-[13px] font-semibold" style={{ color: C.lime }}>Got it</button>
    </Card> : <button type="button" onClick={() => setHelp(true)} className="mb-1 px-1 text-[13px] font-semibold" style={{ color: C.dim }}>What are plugins?</button>}

    <Btn className="mt-3 w-full !min-h-[54px]" onClick={() => setStore(true)} testId="fit-apps-store"><LayoutGrid className="h-5 w-5" />Browse all {FIT_APPS.length} plugins</Btn>

    {/* The tab bar as it is now. */}
    <Card className="mt-4 !p-3" testId="fit-apps-tabbar">
      <p className="mb-2 flex items-center justify-between px-1 text-[13px] font-semibold"><span>Your tab bar</span><span style={{ color: C.dim }}>{a.tabs.length} of {TAB_MAX} pinned</span></p>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${TAB_MAX + 2}, minmax(0,1fr))` }}>
        <Slot label="Today" fixed />
        {Array.from({ length: TAB_MAX }, (_, i) => { const id = a.tabs[i]; const app = id ? FIT_APP_BY_ID.get(id) : undefined;
          return app ? <div key={i} className="flex flex-col items-center gap-1 rounded-[12px] py-2" style={{ background: C.card2 }}><AppTile app={app} size={30} /><span className="w-full truncate px-1 text-center text-[10.5px] font-semibold">{app.name}</span></div>
            : <div key={i} className="grid place-items-center rounded-[12px] px-1 py-2 text-center text-[10.5px] font-semibold" style={{ boxShadow: `inset 0 0 0 1.5px ${C.line}`, color: C.dim }}>Free<br />spot</div>; })}
        <Slot label="Plugins" fixed />
      </div>
      {a.tabs.length > 1 && <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Change the order">{a.tabs.map((id, i) => { const app = FIT_APP_BY_ID.get(id)!; return <span key={id} className="flex items-center gap-0.5 rounded-full py-0.5 pl-1 pr-2 text-[12px] font-semibold" style={{ background: C.card2 }}>
        <button type="button" aria-label={`Move ${app.name} left`} disabled={i === 0} onClick={() => set((x) => moveTab(x, id, -1))} className="grid h-7 w-7 place-items-center rounded-full disabled:opacity-25"><ChevronLeft className="h-4 w-4" /></button>
        {app.name}
        <button type="button" aria-label={`Move ${app.name} right`} disabled={i >= a.tabs.length - 1} onClick={() => set((x) => moveTab(x, id, 1))} className="grid h-7 w-7 place-items-center rounded-full disabled:opacity-25"><ChevronRight className="h-4 w-4" /></button></span>; })}</div>}
    </Card>

    <Title right={<span className="text-[13px]" style={{ color: C.dim }}>{added.length} added</span>}>Your plugins</Title>
    {added.length ? <div className="space-y-2" data-testid="fit-apps-added">{added.map((app, i) => { const pinned = a.tabs.includes(app.id);
      return <Card key={app.id} className="fit-in !p-3" style={stagger(i, 0.02)} testId={`fit-apps-${app.id}`}><div className="flex items-center gap-3">
        <button type="button" onClick={() => onOpen(app.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[.99]" aria-label={`Open ${app.name}`}>
          <AppTile app={app} size={46} />
          <span className="min-w-0"><span className="block truncate text-[16px] font-bold">{app.name}</span><span className="block truncate text-[12.5px]" style={{ color: C.dim }}>{app.blurb}</span></span>
        </button>
        {app.tab && <button type="button" role="switch" aria-checked={pinned} onClick={() => pin(app)} className="flex shrink-0 flex-col items-center gap-0.5" data-testid={`fit-apps-pin-${app.id}`}>
          <span className="relative h-6 w-10 rounded-full transition-colors" style={{ background: pinned ? C.lime : C.track }}><span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left: pinned ? 18 : 2 }} /></span>
          <span className="text-[10px] font-semibold" style={{ color: C.dim }}>Tab bar</span></button>}
      </div>
        <div className="mt-2 flex gap-2 pl-[58px]">
          <button type="button" onClick={() => onOpen(app.id)} className="h-8 rounded-full px-3.5 text-[13px] font-bold" style={{ background: C.lime, color: C.ink }}>Open</button>
          <button type="button" onClick={() => { set((x) => removeApp(x, app.id)); say(`${app.name} removed. Add it back any time.`); }} className="h-8 rounded-full px-3.5 text-[13px] font-semibold" style={{ background: C.card2, color: C.dim }} data-testid={`fit-apps-remove-${app.id}`}>Remove</button>
        </div></Card>; })}</div>
      : <Card className="!p-4 text-center"><p className="text-[15px] font-semibold">No plugins yet</p><p className="mt-1 text-[13px]" style={{ color: C.dim }}>Tap "Browse all plugins" to add your first one.</p></Card>}

    {notYet.length > 0 && <><Title>Suggested for you</Title>
      <div className="space-y-2">{notYet.slice(0, 3).map((app) => <StoreRow key={app.id} app={app} added={false} pinned={false} onAdd={() => { set((x) => addApp(x, app.id)); haptic("success"); say(`${app.name} added. It's in Your plugins.`); }} onOpen={() => onOpen(app.id)} />)}</div></>}
    {store && <AppStore data={data} update={update} say={say} onClose={() => setStore(false)} onOpen={(id) => { setStore(false); onOpen(id); }} />}
  </Sheet>;
}

const Slot = ({ label }: { label: string; fixed?: boolean }) => <div className="grid place-items-center rounded-[12px] py-2 text-[11px] font-bold uppercase tracking-[.06em]" style={{ background: C.tint, color: C.lime }}>{label}</div>;

function StoreRow({ app, added, pinned, onAdd, onOpen, onPin }: { app: FitApp; added: boolean; pinned: boolean; onAdd: () => void; onOpen: () => void; onPin?: () => void }) {
  return <Card className="!p-3.5" testId={`fit-store-${app.id}`}><div className="flex items-center gap-3">
    <button type="button" onClick={onOpen} aria-label={`Open ${app.name}`} className="shrink-0 active:scale-95"><AppTile app={app} size={52} /></button>
    <div className="min-w-0 flex-1"><p className="flex items-center text-[17px] font-bold leading-tight">{app.name}{app.plus && <PlusTag />}</p><p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug" style={{ color: C.dim }}>{app.blurb}</p></div>
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <button type="button" onClick={added ? onOpen : onAdd} className="h-8 w-[70px] rounded-full text-[13px] font-bold" style={added ? { background: C.card2, color: C.lime } : { background: C.lime, color: C.ink }} data-testid={`fit-store-add-${app.id}`}>{added ? "Open" : "Add"}</button>
      {added && app.tab && onPin && <button type="button" onClick={onPin} aria-pressed={pinned} className="flex h-7 items-center gap-1 rounded-full px-2 text-[11px] font-semibold" style={{ color: pinned ? C.lime : C.dim }}>{pinned ? <Pin className="h-3 w-3" /> : <PinOff className="h-3 w-3" />}{pinned ? "On tab bar" : "Tab bar"}</button>}
    </div></div></Card>;
}

/** The Arise app library. */
export function AppStore({ data, update, say, onClose, onOpen }: { data: FitData; update: Update; say: (m: string) => void; onClose: () => void; onOpen: (id: FitAppId) => void }) {
  const a = appsOf(data.apps);
  const [q, setQ] = useState("");
  const set = (fn: (x: typeof a) => typeof a) => update((d) => ({ ...d, apps: fn(appsOf(d.apps)) }));
  const hit = (x: FitApp) => !q.trim() || `${x.name} ${x.blurb}`.toLowerCase().includes(q.trim().toLowerCase());
  const featured: FitAppId[] = ["yoga", "mind", "sleep", "hiit"];
  return <Sheet title="All plugins" onClose={onClose} testId="fit-store">
    <p className="-mt-1 mb-2 px-1 text-[14px]" style={{ color: C.dim }}>Tap Add to put a plugin in Your plugins. Tap its picture to try it first.</p>
    <div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: C.dim }} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search plugins" className={`${inputCls} pl-10`} style={inputStyle} aria-label="Search plugins" data-testid="fit-store-search" /></div>
    {!q && <div className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{featured.map((id) => { const app = FIT_APP_BY_ID.get(id)!; const has = a.added.includes(id);
      return <button key={id} type="button" onClick={() => (has ? onOpen(id) : (set((x) => addApp(x, id)), haptic("success"), say(`${app.name} added.`)))} className="fit-in relative flex h-[150px] w-[230px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[18px] p-4 text-left text-white active:scale-[.98]" style={{ background: `linear-gradient(150deg, ${app.tile[0]}, ${app.tile[1]})` }}>
        <span className="absolute right-3 top-3 opacity-90"><AppTile app={app} size={44} /></span>
        <span className="absolute inset-0" style={{ background: "radial-gradient(90% 70% at 100% 0%, rgba(255,255,255,.3), transparent 60%)" }} />
        <span className="relative text-[11px] font-bold uppercase tracking-[.14em] opacity-85">Featured</span>
        <span className="relative text-[26px] leading-none" style={display}>{app.name}</span>
        <span className="relative mt-1 line-clamp-2 text-[12px] leading-snug opacity-90">{app.blurb}</span>
        <span className="relative mt-2 inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "rgba(255,255,255,.25)" }}>{has ? <><Check className="h-3.5 w-3.5" />Added</> : <><Plus className="h-3.5 w-3.5" />Add</>}</span>
      </button>; })}</div>}
    {FIT_APP_CATEGORIES.map((cat) => { const list = FIT_APPS.filter((x) => x.category === cat.id && hit(x)); if (!list.length) return null;
      return <div key={cat.id}><Title>{cat.name}</Title><div className="space-y-2">{list.map((app) => <StoreRow key={app.id} app={app} added={a.added.includes(app.id)} pinned={a.tabs.includes(app.id)}
        onAdd={() => { set((x) => addApp(x, app.id)); haptic("success"); say(`${app.name} added to Your plugins.`); }}
        onOpen={() => onOpen(app.id)}
        onPin={() => { const was = a.tabs.includes(app.id); const full = !was && a.tabs.length >= TAB_MAX; set((x) => toggleTab(x, app.id)); say(was ? `${app.name} is off the tab bar.` : full ? `${app.name} is on the tab bar, in place of ${FIT_APP_BY_ID.get(a.tabs[TAB_MAX - 1])?.name}.` : `${app.name} is on the tab bar.`); }} />)}</div></div>; })}
    {FIT_APPS.every((x) => !hit(x)) && <p className="mt-6 text-center text-[14px]" style={{ color: C.dim }}>No plugins match "{q}".</p>}
  </Sheet>;
}

// ——— Guided apps: Yoga, Breathe, Mobility, Intervals, Couch to 5K ——————————————————————————————————
type GuidedKind = "yoga" | "mind" | "mobility" | "hiit" | "c25k";
const KIND: Record<GuidedKind, { title: string; cat: SessionCategory; art: ArtKind; color: string; noun: string; intro: string }> = {
  yoga: { title: "Yoga", cat: "yoga", art: "yoga", color: "#c084fc", noun: "flows", intro: "Guided flows, a pose for every step and a calm voice that talks you through." },
  mind: { title: "Breathe", cat: "meditation", art: "meditation", color: "#2dd4bf", noun: "sessions", intro: "Slow down your breathing, settle your mind, sleep better. Saved as mindful minutes in Apple Health." },
  mobility: { title: "Mobility", cat: "mobility", art: "mobility", color: "#4ade80", noun: "routines", intro: "Timed stretches for stiff hips, backs, shoulders and long days at a desk." },
  hiit: { title: "Intervals", cat: "hiit", art: "hiit", color: "#fb7185", noun: "workouts", intro: "Treadmill HIIT with every speed and incline called out, and interval timers for any workout." },
  c25k: { title: "Couch to 5K", cat: "c25k", art: "c25k", color: "#fbbf24", noun: "runs", intro: "Three short runs a week for nine weeks, from zero to 30 minutes nonstop." },
};
/** The session that suits now: time of day and what you did today. */
function pick(kind: GuidedKind, data: FitData, list: Session[], done: Set<string>): Session | undefined {
  const h = new Date().getHours();
  const trainedToday = data.workouts.some((w) => w.date.slice(0, 10) === new Date().toISOString().slice(0, 10) && w.exercises.length > 0);
  const id = kind === "yoga" ? (h < 11 ? "yoga-morning" : h >= 20 ? "yoga-bedtime" : trainedToday ? "yoga-lifter" : "yoga-flex")
    : kind === "mind" ? (h >= 20 || h < 4 ? "med-478" : h < 11 ? "med-focus" : "med-sigh")
    : kind === "mobility" ? (trainedToday ? "mob-postlift" : h >= 9 && h < 18 ? "mob-desk" : "mob-full")
    : kind === "hiit" ? "hiit-30-30" : nextC25K(done)?.id;
  return list.find((x) => x.id === id) ?? list[0];
}

type GuidedProps = { kind: GuidedKind; data: FitData; update: Update; say: (m: string) => void; inline?: boolean; onClose: () => void };
/** Yoga on its own (a tracker in a hub) is the owner's pick: D as home, C as the menu (YogaIos.tsx, Dec 31, 2026). */
export function GuidedApp(props: GuidedProps) {
  const title = useContext(FitTitleCtx);
  if (props.kind === "yoga" && props.inline && title === "Yoga") return <YogaIos data={props.data} update={props.update} say={props.say} />;
  // Breathing & Meditation on its own is layout C (MindIos.tsx, Dec 31, 2026).
  if (props.kind === "mind" && props.inline && title === "Breathing & Meditation") return <MindIos data={props.data} update={props.update} say={props.say} />;
  // HIIT & Intervals is layout C, Running & Trails layout B (the owner's picks, Jan 1, 2027).
  if (props.kind === "hiit" && props.inline && title === "HIIT & Intervals") return <HiitIos data={props.data} update={props.update} say={props.say} />;
  if (props.kind === "c25k" && props.inline && title === "Running & Trails") return <RunningIos data={props.data} update={props.update} say={props.say} start="c25k" />;
  // Mobility & Stretching is Mobility A (MobilityIos.tsx, Jan 1, 2027).
  if (props.kind === "mobility" && props.inline && title === "Mobility & Stretching") return <MobilityIos data={props.data} update={props.update} say={props.say} />;
  return <GuidedSheet {...props} />;
}

function GuidedSheet({ kind, data, update, say, inline, onClose }: GuidedProps) {
  const k = KIND[kind];
  const list = sessionsIn(k.cat);
  const [len, setLen] = useState<"all" | "short" | "mid" | "long">("all");
  const [playing, setPlaying] = useState<Session | null>(null);
  const [poses, setPoses] = useState(false);
  const [counter, setCounter] = useState(false);
  const [timer, setTimer] = useState<IntervalTimer | null>(null);
  const prog = kind === "c25k" ? "c25k" : `session-${k.cat}`;
  const mine = data.workouts.filter((w) => w.programId === prog || (kind === "hiit" && w.programId === "session-timer"));
  const done = new Set(mine.map((w) => w.dayId!).filter(Boolean));
  const weekAgo = Date.now() - 7 * 864e5, monthAgo = Date.now() - 30 * 864e5;
  const week = mine.filter((w) => Date.parse(w.date) >= weekAgo).length;
  const minutes = Math.round(mine.filter((w) => Date.parse(w.date) >= monthAgo).reduce((a, w) => a + w.secs, 0) / 60);
  const days = new Set(mine.map((w) => dayKey(new Date(w.date))));
  // Days in a row with a session, counting back from today (or yesterday, if today isn't done yet).
  let streak = 0; { const d = new Date(); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); while (days.has(dayKey(d)) && streak < 366) { streak++; d.setDate(d.getDate() - 1); } }
  const today = pick(kind, data, list, done);
  // Yoga's favorites first (Dec 31, 2026).
  const favs = new Set(kind === "yoga" ? data.yoga?.favs ?? [] : []);
  const filtered = list.filter((x) => { const m = sessionMins(x); return len === "all" || (len === "short" ? m < 10 : len === "mid" ? m >= 10 && m <= 20 : m > 20); })
    .sort((a, b) => Number(favs.has(b.id)) - Number(favs.has(a.id)));
  const toggleFav = (id: string) => update((d) => { const f = new Set(d.yoga?.favs ?? []); if (f.has(id)) f.delete(id); else f.add(id); return { ...d, yoga: { ...(d.yoga ?? { favs: [] }), favs: [...f] } }; });
  // A course's session marks its day done when it's finished (Breathing & Meditation courses, Dec 31, 2026).
  const courseRef = useRef<{ id: string; day: number; session: string } | null>(null);
  const finish = (x: Session, secs: number) => {
    const c = courseRef.current; courseRef.current = null;
    if (c && c.session === x.id && secs >= 60) update((d) => ({ ...d, mind: { ...(d.mind ?? { courses: {} }), courses: { ...(d.mind?.courses ?? {}), [c.id]: [...new Set([...(d.mind?.courses?.[c.id] ?? []), c.day])] } } }));
    if (x.id.startsWith("timer-")) update((d) => ({ ...d, workouts: [...d.workouts, { id: uid(), date: new Date().toISOString(), name: x.name, programId: "session-timer", dayId: x.id, secs, exercises: [] }] }));
    else logSession(update, x, secs);
    setPlaying(null); haptic("success"); say("Saved to your history.");
  };
  const c25kDone = kind === "c25k" ? list.filter((x) => done.has(x.id)).length : 0;
  return <Sheet title={k.title} onClose={onClose} inline={inline} testId={`fit-guided-${kind}`}>
    <p className="-mt-1 mb-3 px-1 text-[14px]" style={{ color: C.dim }}>{k.intro}</p>
    {today && <CoverCard art={k.art} tall className="fit-in !p-5" testId={`fit-guided-${kind}-today`}>
      <span className="text-[12px] tracking-[.16em]" style={{ ...display, fontWeight: 700, color: `color-mix(in srgb, ${k.color} 70%, ${C.text})` }}>{kind === "c25k" ? `${c25kDone} of ${list.length} runs done` : "Right now"}</span>
      <span className="mt-1 block text-[30px] leading-none" style={display}>{today.name}</span>
      <span className="mt-1 block text-[14px]" style={{ color: C.steel }}>{today.blurb} {sessionMins(today)} min.</span>
      <Btn className="relative z-[1] mt-4 w-full" onClick={() => { haptic("medium"); setPlaying(today); }} testId={`fit-guided-${kind}-start`}><Play className="h-5 w-5" fill="currentColor" />Start</Btn>
    </CoverCard>}
    {kind === "c25k" && !today && <Card className="!p-5 text-center"><Medal className="mx-auto h-10 w-10" style={{ color: k.color }} /><p className="mt-2 text-[28px] leading-none" style={display}>You ran a 5K.</p><p className="mt-1 text-[14px]" style={{ color: C.dim }}>Keep going: three 30-minute runs a week.</p></Card>}

    {kind === "mind" && <MindExtras data={data} update={update} say={say} onPlay={(x, course) => { courseRef.current = course ? { ...course, session: x.id } : null; haptic("medium"); setPlaying(x); }} />}
    {kind === "yoga" && <YogaExtras data={data} update={update} say={say} doneDays={days} onPlay={(x) => { haptic("medium"); setPlaying(x); }} />}
    <div className="mt-3 grid grid-cols-3 gap-2">
      {([[String(week), "this week"], [fmtNum(minutes), "minutes, 30 days"], [String(streak), streak === 1 ? "day streak" : "day streak"]] as const).map(([v, l], i) => <Card key={l} className="!px-2 !py-3 text-center" style={stagger(i, 0.05)}><p className="text-[26px] leading-none tabular-nums" style={display}>{v}</p><p className="mt-1 text-[11px]" style={{ color: C.dim }}>{l}</p></Card>)}
    </div>

    {kind === "mind" && <><Title>Breathe now</Title><div className="grid grid-cols-3 gap-2">{([["med-sigh", "Calm", "3 min"], ["med-box", "Box", "5 min"], ["med-478", "Sleep", "3 min"]] as const).map(([id, l, t]) => { const x = SESSION_BY_ID.get(id); return x ? <button key={id} type="button" onClick={() => setPlaying(x)} className="flex flex-col items-center gap-1 rounded-[14px] py-4 active:scale-95" style={{ background: "linear-gradient(160deg, rgba(45,212,191,.22), rgba(45,212,191,.06))", boxShadow: "inset 0 0 0 1px rgba(45,212,191,.35)" }}>
      <Wind className="h-6 w-6" style={{ color: "#2dd4bf" }} /><span className="text-[18px] leading-none" style={display}>{l}</span><span className="text-[11px]" style={{ color: C.dim }}>{t}</span></button> : null; })}</div></>}

    {(kind === "yoga" || kind === "mind") && <CounterCard kind={kind} onOpen={() => setCounter(true)} />}

    {kind === "hiit" && <IntervalTimers data={data} update={update} onPlay={(t) => setPlaying(timerSession(t))} onEdit={setTimer} />}

    <Title right={kind !== "c25k" && <div className="flex gap-1 rounded-full p-0.5" style={{ background: C.card2 }}>{([["all", "All"], ["short", "<10"], ["mid", "10–20"], ["long", "20+"]] as const).map(([id, l]) => <button key={id} type="button" onClick={() => setLen(id)} aria-pressed={len === id} className="h-7 rounded-full px-2.5 text-[12px] font-semibold" style={len === id ? { background: C.card, color: C.text } : { color: C.dim }}>{l}</button>)}</div>}>{kind === "hiit" ? "Treadmill HIIT" : `All ${k.noun}`}</Title>
    <div className="space-y-2">{filtered.map((x, i) => <Card key={x.id} onClick={() => setPlaying(x)} className="!p-3.5" style={stagger(i, 0.03)} testId={`fit-session-${x.id}`}>
      <div className="flex items-center gap-3">
        {kind === "c25k" ? <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] text-[18px]" style={{ ...display, ...(done.has(x.id) ? { background: C.lime, color: C.ink } : { background: C.card2 }) }}>{done.has(x.id) ? <Check className="h-5 w-5" strokeWidth={3} /> : `${x.week}.${x.day}`}</span>
          : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] text-center" style={{ background: `linear-gradient(150deg, ${k.color}33, ${k.color}11)` }}><span className="text-[18px] leading-none tabular-nums" style={{ ...display, color: k.color }}>{sessionMins(x)}<span className="block text-[9px] tracking-[.1em]">MIN</span></span></span>}
        {kind === "yoga" && <button type="button" onClick={(e) => { e.stopPropagation(); toggleFav(x.id); }} aria-pressed={favs.has(x.id)} aria-label={favs.has(x.id) ? `Take ${x.name} out of favorites` : `Add ${x.name} to favorites`} className="order-last grid h-9 w-9 shrink-0 place-items-center" data-testid="fit-yoga-fav"><Star className="h-5 w-5" style={{ color: favs.has(x.id) ? C.lime : C.dim }} fill={favs.has(x.id) ? "currentColor" : "none"} /></button>}
        <div className="min-w-0 flex-1"><p className="truncate text-[18px] leading-tight" style={display}>{x.name}</p><p className="line-clamp-2 text-[12.5px] leading-snug" style={{ color: C.dim }}>{x.blurb}</p></div>
        <span className="flex shrink-0 flex-col items-end gap-1"><span className="text-[10px] uppercase tracking-[.08em]" style={{ color: C.dim }}>{kind === "c25k" ? `${sessionMins(x)} min` : x.level}</span>{done.has(x.id) && kind !== "c25k" && <Check className="h-4 w-4" style={{ color: C.green }} />}</span>
      </div></Card>)}</div>
    {!filtered.length && <p className="px-1 text-[14px]" style={{ color: C.dim }}>Nothing that long. Try another length.</p>}

    {(kind === "yoga" || kind === "mind") && <FollowAlong kind={kind} />}

    {kind === "yoga" && <><button type="button" onClick={() => setPoses(!poses)} className="mt-5 flex w-full items-center justify-between rounded-[12px] px-4 py-3.5 text-left" style={{ background: C.card }} aria-expanded={poses}><span className="text-[17px]" style={display}>Pose guide</span><ChevronDown className="h-5 w-5 transition-transform" style={{ transform: poses ? "rotate(180deg)" : "none", color: C.dim }} /></button>
      {poses && <PoseGuide list={list} />}</>}

    {mine.length > 0 && <><Title>Recent</Title><Card className="!p-2"><ul>{[...mine].reverse().slice(0, 6).map((w, i) => <li key={w.id} className="flex items-center gap-3 px-2 py-2.5 text-[14px]" style={{ borderTop: i ? `1px solid ${C.line}` : undefined }}>
      <Check className="h-4 w-4 shrink-0" style={{ color: k.color }} /><span className="min-w-0 flex-1 truncate font-semibold">{w.name}</span>
      <span style={{ color: C.dim }}>{new Date(w.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · {Math.max(1, Math.round(w.secs / 60))} min</span></li>)}</ul></Card></>}
    {playing && <SessionPlayer session={playing} onClose={() => setPlaying(null)} onDone={(secs) => finish(playing, secs)} />}
    {counter && (kind === "yoga" || kind === "mind") && <CounterScreen kind={kind} update={update} say={say} onClose={() => setCounter(false)} />}
    {timer && <TimerEditor timer={timer} update={update} onClose={() => setTimer(null)} onPlay={(t) => { setTimer(null); setPlaying(timerSession(t)); }} />}
  </Sheet>;
}

/** Every pose in the yoga flows, with how to do it. */
function PoseGuide({ list }: { list: Session[] }) {
  const poses = useMemo(() => { const m = new Map<string, string>(); for (const s of list) for (const p of s.phases) { const name = p.name.replace(/, (left|right)$/i, ""); if (p.cue && !m.has(name)) m.set(name, p.cue); } return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])); }, [list]);
  return <Card className="mt-2 !p-2" testId="fit-pose-guide"><ul>{poses.map(([n, cue], i) => <li key={n} className="px-2 py-2.5" style={{ borderTop: i ? `1px solid ${C.line}` : undefined }}><p className="text-[15px] font-semibold">{n}</p><p className="text-[13px]" style={{ color: C.dim }}>{cue}</p></li>)}</ul></Card>;
}

function IntervalTimers({ data, update, onPlay, onEdit }: { data: FitData; update: Update; onPlay: (t: IntervalTimer) => void; onEdit: (t: IntervalTimer) => void }) {
  const mine = data.timers ?? [];
  const row = (t: IntervalTimer, own: boolean) => <Card key={t.id} className="!p-3" testId={`fit-timer-${t.id}`}><div className="flex items-center gap-3">
    <button type="button" onClick={() => onPlay(t)} aria-label={`Start ${t.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: C.lime, color: C.ink }}><Play className="h-5 w-5" fill="currentColor" /></button>
    <div className="min-w-0 flex-1"><p className="truncate text-[16px] font-bold">{t.name}</p><p className="text-[12px]" style={{ color: C.dim }}>{t.sets > 1 ? `${t.sets} × ` : ""}{t.rounds} × {t.work}s on{t.rest ? ` / ${t.rest}s off` : ""} · {Math.round(timerSecs(t) / 60)} min</p></div>
    <button type="button" onClick={() => onEdit(own ? t : { ...t, id: uid(), name: `${t.name} (mine)` })} aria-label={own ? `Edit ${t.name}` : `Change ${t.name}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: C.card2 }}><Pencil className="h-4 w-4" /></button>
  </div></Card>;
  return <><Title right={<button type="button" onClick={() => onEdit({ id: uid(), name: "My timer", warm: 120, work: 30, rest: 15, rounds: 8, sets: 1, setRest: 60, cool: 60 })} className="flex items-center gap-1 text-[14px] font-semibold" style={{ color: C.lime }} data-testid="fit-timer-new"><Plus className="h-4 w-4" />New</button>}>Interval timers</Title>
    <div className="space-y-2">{mine.map((t) => row(t, true))}{TIMER_PRESETS.map((t) => row(t, false))}</div></>;
}

export function TimerEditor({ timer, update, onClose, onPlay }: { timer: IntervalTimer; update: Update; onClose: () => void; onPlay: (t: IntervalTimer) => void }) {
  const [t, setT] = useState(timer);
  const exists = !!timer.id && !timer.id.startsWith("preset-");
  const num = (k: keyof IntervalTimer, label: string, step: number, min: number, max: number, unit = "s") => <div className="flex items-center justify-between gap-2 py-2">
    <span className="text-[15px] font-semibold">{label}</span>
    <div className="flex items-center gap-2"><button type="button" aria-label={`Less ${label}`} onClick={() => setT({ ...t, [k]: Math.max(min, (t[k] as number) - step) })} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: C.card2 }}><Minus className="h-4 w-4" /></button>
      <span className="w-16 text-center text-[18px] tabular-nums" style={display}>{unit === "s" ? fmtDur(t[k] as number) : t[k]}</span>
      <button type="button" aria-label={`More ${label}`} onClick={() => setT({ ...t, [k]: Math.min(max, (t[k] as number) + step) })} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: C.card2 }}><Plus className="h-4 w-4" /></button></div></div>;
  const save = () => update((d) => ({ ...d, timers: [...(d.timers ?? []).filter((x) => x.id !== t.id), t].slice(-30) }));
  return <Sheet title="Interval timer" onClose={onClose} testId="fit-timer-editor">
    <Field label="Name"><input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value.slice(0, 40) })} className={inputCls} style={inputStyle} /></Field>
    <Card className="mt-3 !px-4 !py-1">{num("warm", "Warm up", 30, 0, 1800)}{num("work", "Work", 5, 5, 3600)}{num("rest", "Rest", 5, 0, 1800)}{num("rounds", "Rounds", 1, 1, 100, "x")}{num("sets", "Sets", 1, 1, 10, "x")}{t.sets > 1 && num("setRest", "Rest between sets", 15, 0, 900)}{num("cool", "Cool down", 30, 0, 1800)}</Card>
    <p className="mt-2 px-1 text-[14px] font-semibold">Total {fmtDur(timerSecs(t))}</p>
    <div className="mt-4 grid grid-cols-2 gap-2"><Btn kind="soft" onClick={() => { save(); onClose(); }}>Save</Btn><Btn onClick={() => { save(); onPlay(t); }}><Play className="h-5 w-5" fill="currentColor" />Start</Btn></div>
    {exists && <button type="button" onClick={() => { update((d) => ({ ...d, timers: (d.timers ?? []).filter((x) => x.id !== t.id) })); onClose(); }} className="mt-3 flex h-11 w-full items-center justify-center gap-2 text-[14px] font-semibold" style={{ color: C.red }}><Trash2 className="h-4 w-4" />Delete timer</button>}
  </Sheet>;
}

// ——— Water ————————————————————————————————————————————————————————————————————————————————————
export function WaterApp({ data, update, say, inline, onClose }: { data: FitData; update: Update; say: (m: string) => void; inline?: boolean; onClose: () => void }) {
  const kg = data.profile.units === "kg";
  const today = dayKey();
  const ml = data.water[today] ?? 0, goal = data.profile.waterGoalMl;
  const show = (x: number) => (kg ? `${fmtNum(Math.round(x))} ml` : `${fmtNum(Math.round(x / 29.5735))} oz`);
  const sizes: [string, number][] = kg ? [["Glass", 250], ["Mug", 350], ["Bottle", 500], ["Big bottle", 1000]] : [["Glass", 237], ["Can", 355], ["Bottle", 500], ["Big bottle", 946]];
  const [last, setLast] = useState<number[]>([]);
  const add = (x: number) => { haptic("light"); setLast((l) => [...l, x].slice(-10)); update((d) => ({ ...d, water: { ...d.water, [today]: Math.max(0, Math.round((d.water[today] || 0) + x)) } })); if (ml < goal && ml + x >= goal) { haptic("success"); say("Water goal reached. Nice."); } };
  const undo = () => { const x = last[last.length - 1]; if (!x) return; setLast((l) => l.slice(0, -1)); update((d) => ({ ...d, water: { ...d.water, [today]: Math.max(0, Math.round((d.water[today] || 0) - x)) } })); };
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); const k2 = dayKey(d); return { k: k2, v: data.water[k2] ?? 0, l: d.toLocaleDateString(undefined, { weekday: "narrow" }) }; });
  const pct = Math.min(1, ml / goal);
  const setGoal = (g: number) => update((d) => ({ ...d, profile: { ...d.profile, waterGoalMl: Math.min(8000, Math.max(500, Math.round(g))) } }));
  // Bottles (Dec 13, 2026): the ones someone drinks from, picked from the list or made, and their main one.
  const mine = data.bottles?.list ?? [], main = mainBottle(data.bottles);
  const [picking, setPicking] = useState(false);
  const setBottles = (list: WaterBottle[], mainId?: string) => update((d) => ({ ...d, bottles: list.length ? { list, ...(mainId && list.some((x) => x.id === mainId) ? { main: mainId } : {}) } : undefined }));
  const addBottle = (x: WaterBottle) => { if (!mine.some((y) => y.id === x.id)) setBottles([...mine, x].slice(0, 12), data.bottles?.main ?? (mine.length ? undefined : x.id)); setPicking(false); say(`${bottleName(x)} added.`); };
  return <Sheet title="Water Tracker" onClose={onClose} inline={inline} testId="fit-water">
    <Card className="!p-5"><div className="flex items-center gap-5">
      <div className="relative h-[150px] w-[96px] shrink-0 overflow-hidden rounded-b-[28px] rounded-t-[12px]" style={{ background: C.card2, boxShadow: `inset 0 0 0 2px ${C.line}` }} role="img" aria-label={`${Math.round(pct * 100)}% of today's water goal`}>
        <div className="absolute inset-x-0 bottom-0 transition-all duration-700" style={{ height: `${pct * 100}%`, background: "linear-gradient(180deg,#60a5fa,#1d4ed8)" }}><div className="absolute inset-x-0 top-0 h-2 opacity-60" style={{ background: "radial-gradient(60% 100% at 50% 0%, #bfdbfe, transparent)" }} /></div>
        <Droplets className="absolute left-1/2 top-3 h-6 w-6 -translate-x-1/2" style={{ color: pct > 0.85 ? "#fff" : "#60a5fa" }} /></div>
      <div className="min-w-0 flex-1"><p className="text-[12px] tracking-[.14em]" style={{ ...display, color: C.dim }}>Today</p>
        <p className="text-[40px] leading-none tabular-nums" style={display}>{show(ml)}</p>
        <p className="mt-1 text-[14px]" style={{ color: C.steel }}>of {show(goal)} · {ml >= goal ? "goal reached" : `${show(goal - ml)} to go`}</p>
        {main && <p className="mt-1 text-[13px] font-semibold" style={{ color: "#3b82f6" }} data-testid="fit-water-bottles">{bottlesOf(ml, main.ml)} × {bottleName(main)}{ml < goal ? ` · ${bottlesToGo(ml, goal, main.ml)} more` : ""}</p>}
        <button type="button" onClick={undo} disabled={!last.length} className="mt-3 flex items-center gap-1 text-[13px] font-semibold disabled:opacity-40" style={{ color: C.dim }}><Undo2 className="h-4 w-4" />Undo</button></div>
    </div></Card>
    {mine.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2" data-testid="fit-water-my-bottles">{mine.map((x) => <div key={x.id} className="rounded-[14px] p-2.5" style={{ background: C.card, boxShadow: `inset 0 0 0 ${x.id === main?.id ? 2 : 1}px ${x.id === main?.id ? "#3b82f6" : C.line}` }}>
      <p className="truncate text-[13px] font-bold">{bottleName(x)}</p><p className="text-[11px]" style={{ color: C.dim }}>{bottleSize(x.ml, kg ? "ml" : "oz")}{x.id === main?.id ? " · main" : ""}</p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button type="button" onClick={() => add(x.ml / 2)} className="min-h-[40px] rounded-[10px] text-[13px] font-bold active:scale-95" style={{ background: C.card2 }} aria-label={`Half of ${bottleName(x)}`}>+½</button>
        <button type="button" onClick={() => add(x.ml)} className="min-h-[40px] rounded-[10px] text-[13px] font-bold text-white active:scale-95" style={{ background: "#3b82f6" }} aria-label={`A whole ${bottleName(x)}`}>+1</button></div></div>)}</div>}
    <div className="mt-3 grid grid-cols-4 gap-2">{sizes.map(([n, x]) => <button key={n} type="button" onClick={() => add(x)} className="flex flex-col items-center gap-1 rounded-[14px] py-3 active:scale-95" style={{ background: C.card, boxShadow: `inset 0 0 0 1px ${C.line}` }} data-testid={`fit-water-${n.toLowerCase().replace(/ /g, "-")}`}>
      <Plus className="h-5 w-5" style={{ color: "#3b82f6" }} /><span className="text-[13px] font-bold">{n}</span><span className="text-[11px]" style={{ color: C.dim }}>{show(x)}</span></button>)}</div>
    <Title>My bottles</Title>
    <Card className="!p-4">
      {mine.length ? <ul className="space-y-1">{mine.map((x) => <li key={x.id} className="flex items-center gap-2">
        <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{bottleName(x)}</b><span className="text-[12px]" style={{ color: C.dim }}>{bottleSize(x.ml, kg ? "ml" : "oz")}</span></span>
        <button type="button" onClick={() => setBottles(mine, x.id)} aria-pressed={x.id === main?.id} className="min-h-[40px] rounded-[10px] px-3 text-[12px] font-bold" style={{ background: x.id === main?.id ? "#3b82f6" : C.card2, color: x.id === main?.id ? "#fff" : C.text }}>{x.id === main?.id ? "Main" : "Make main"}</button>
        <button type="button" onClick={() => setBottles(mine.filter((y) => y.id !== x.id), data.bottles?.main === x.id ? undefined : data.bottles?.main)} className="grid h-10 w-10 place-items-center" aria-label={`Remove ${bottleName(x)}`}><Trash2 className="h-4 w-4" style={{ color: C.dim }} /></button></li>)}</ul>
        : <p className="text-[13px]" style={{ color: C.steel }}>Pick the bottle you drink from (a Stanley, an Owala, a Hydro Flask, a case of Dasani…) and log it in one tap, a half or a whole. Your main bottle shows on the Water widget.</p>}
      <Btn kind="soft" className="mt-3 w-full" onClick={() => setPicking(true)}><Plus className="h-4 w-4" />Add a bottle</Btn></Card>
    {picking && <BottlePicker kg={kg} have={mine.map((x) => x.id)} onPick={addBottle} onClose={() => setPicking(false)} />}
    <Title>This week</Title>
    <Card className="!p-4"><div className="flex h-24 items-end gap-2">{week.map((d) => <div key={d.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
      <div className="fit-bar w-full rounded-t-[5px]" style={{ height: `${Math.max(4, Math.min(100, (d.v / goal) * 100))}%`, background: d.v >= goal ? "linear-gradient(180deg,#60a5fa,#1d4ed8)" : "#93c5fd", opacity: d.v ? 1 : 0.35, transformOrigin: "bottom" }} />
      <span className="text-[10px]" style={{ color: d.k === today ? C.text : C.dim }}>{d.l}</span></div>)}</div>
      <p className="mt-2 text-[12px]" style={{ color: C.dim }}>{week.filter((d) => d.v >= goal).length} of 7 days at goal</p></Card>
    <Title>Daily goal</Title>
    <Card className="!p-4"><div className="flex items-center justify-between">
      <Btn kind="soft" className="!min-h-10 !px-4" onClick={() => setGoal(goal - (kg ? 250 : 237))}>−</Btn>
      <p className="text-[26px] tabular-nums" style={display}>{show(goal)}</p>
      <Btn kind="soft" className="!min-h-10 !px-4" onClick={() => setGoal(goal + (kg ? 250 : 237))}>+</Btn></div>
      <p className="mt-2 text-[12px]" style={{ color: C.dim }}>A good start is about {kg ? "35 ml per kg" : "half an ounce per pound"} of body weight, more on training days and in the heat.</p></Card>
  </Sheet>;
}

/** Bottles by brand, size or kind, or one of your own. */
function BottlePicker({ kg, have, onPick, onClose }: { kg: boolean; have: string[]; onPick: (x: WaterBottle) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [size, setSize] = useState("");
  const found = searchBottles(q, BOTTLES).filter((x) => !have.includes(x.id)).slice(0, 60);
  const mine = customBottle(name, Number(size), kg ? "ml" : "oz");
  return <Sheet title="Add a bottle" onClose={onClose} testId="fit-bottle-picker">
    <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: C.dim }} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Stanley, Owala, 32 oz, tumbler…" className={`${inputCls} pl-10`} style={inputStyle} aria-label="Search bottles" data-testid="fit-bottle-search" /></div>
    <ul className="mt-3">{found.map((x) => <li key={x.id}><button type="button" onClick={() => onPick(x)} className="flex min-h-[52px] w-full items-center gap-3 border-t py-2 text-left" style={{ borderColor: C.line }}>
      <Droplets className="h-5 w-5 shrink-0" style={{ color: "#3b82f6" }} /><span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{bottleName(x)}</b><span className="text-[12px] capitalize" style={{ color: C.dim }}>{x.kind}</span></span>
      <span className="text-[13px] font-semibold tabular-nums" style={{ color: C.steel }}>{bottleSize(x.ml, kg ? "ml" : "oz")}</span></button></li>)}
      {!found.length && <li className="py-3 text-[13px]" style={{ color: C.dim }}>No bottle by that name. Make your own below.</li>}</ul>
    <Title>Your own</Title>
    <Card className="!p-4 space-y-2">
      <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="My blue bottle" className={inputCls} style={inputStyle} maxLength={40} /></Field>
      <Field label={`Holds (${kg ? "ml" : "oz"})`}><input value={size} onChange={(e) => setSize(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder={kg ? "750" : "24"} className={inputCls} style={inputStyle} /></Field>
      <Btn className="w-full" disabled={!mine} onClick={() => mine && onPick(mine)}>Add my bottle</Btn></Card>
  </Sheet>;
}

// ——— Steps ————————————————————————————————————————————————————————————————————————————————————
export function StepsApp({ data, update, say, inline, onClose }: { data: FitData; update: Update; say: (m: string) => void; inline?: boolean; onClose: () => void }) {
  const cached = useHealth(update);
  const [fresh, setFresh] = useState<HealthSnapshot | null>(null);
  const snap = fresh ?? cached;
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState(healthConnected());
  const goal = data.profile.stepsGoal;
  const native = isNativeApp();
  const today = dayKey();
  const steps = snap?.steps[today] ?? 0;
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); const k2 = dayKey(d); return { k: k2, v: snap?.steps[k2] ?? 0, l: d.toLocaleDateString(undefined, { weekday: "narrow" }) }; });
  const week = days.slice(-7);
  const avg = Math.round(week.reduce((a, d) => a + d.v, 0) / 7);
  let streak = 0; for (let i = days.length - 1; i >= 0; i--) { if (days[i].v >= goal) streak++; else if (i === days.length - 1) continue; else break; }
  const km = steps * (data.profile.heightCm ? data.profile.heightCm * 0.00415 : 0.75) / 1000;
  const connect = async () => { setBusy(true); try { await connectHealth(); setLinked(true); setFresh(await readHealth()); say("Connected. Your steps come from Apple Health."); } catch (e: any) { say(e.message); } finally { setBusy(false); } };
  return <Sheet title="Steps" onClose={onClose} inline={inline} testId="fit-steps-app">
    {!linked || !native ? <Card className="!p-5 text-center"><Footprints className="mx-auto h-10 w-10" style={{ color: "#22c55e" }} />
      <p className="mt-2 text-[26px] leading-none" style={display}>Steps from Apple Health</p>
      <p className="mt-2 text-[14px]" style={{ color: C.steel }}>{native ? "Your iPhone and Apple Watch count your steps. Connect Apple Health to see them here." : <>Steps come from Apple Health in the <AppName /> iPhone app.</>}</p>
      {native && <Btn className="mt-4 w-full" onClick={() => void connect()} disabled={busy}>{busy ? "Connecting…" : "Connect Apple Health"}</Btn>}</Card>
      : <Card className="!p-5"><div className="flex items-center gap-5">
          <Ring value={steps} goal={goal} size={130} stroke={12} color="#22c55e"><div><p className="text-[30px] leading-none tabular-nums" style={display}>{fmtNum(steps)}</p><p className="mt-0.5 text-[10px] uppercase tracking-[.08em]" style={{ color: C.dim }}>steps</p></div></Ring>
          <div className="min-w-0 flex-1 space-y-2">
            <div><p className="text-[20px] leading-none tabular-nums" style={display}>{steps >= goal ? "Goal hit" : fmtNum(goal - steps)}</p><p className="text-[12px]" style={{ color: C.dim }}>{steps >= goal ? `of ${fmtNum(goal)}` : "to your goal"}</p></div>
            <div><p className="text-[20px] leading-none tabular-nums" style={display}>{data.profile.units === "kg" ? `${km.toFixed(1)} km` : `${(km * 0.621).toFixed(1)} mi`}</p><p className="text-[12px]" style={{ color: C.dim }}>about</p></div>
            {snap?.active[today] ? <div><p className="text-[20px] leading-none tabular-nums" style={display}>{fmtNum(snap.active[today])}</p><p className="text-[12px]" style={{ color: C.dim }}>active calories</p></div> : null}
          </div></div></Card>}
    <div className="mt-3 grid grid-cols-2 gap-2"><Card className="!p-3 text-center"><p className="text-[24px] leading-none tabular-nums" style={display}>{fmtNum(avg)}</p><p className="mt-1 text-[11px]" style={{ color: C.dim }}>daily average, 7 days</p></Card>
      <Card className="!p-3 text-center"><p className="text-[24px] leading-none tabular-nums" style={display}>{streak}</p><p className="mt-1 text-[11px]" style={{ color: C.dim }}>days in a row at goal</p></Card></div>
    <Title>Two weeks</Title>
    <Card className="!p-4"><div className="flex h-28 items-end gap-1">{days.map((d) => <div key={d.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
      <div className="fit-bar w-full rounded-t-[4px]" style={{ height: `${Math.max(3, Math.min(100, (d.v / Math.max(goal * 1.4, ...days.map((x) => x.v))) * 100))}%`, background: d.v >= goal ? "#22c55e" : C.card2, transformOrigin: "bottom" }} />
      <span className="text-[9px]" style={{ color: d.k === today ? C.text : C.dim }}>{d.l}</span></div>)}</div></Card>
    <Title>Daily goal</Title>
    <div className="grid grid-cols-4 gap-2">{[6000, 8000, 10000, 12000].map((g) => <Btn key={g} kind={goal === g ? "primary" : "soft"} className="!px-1 text-[14px]" onClick={() => update((d) => ({ ...d, profile: { ...d.profile, stepsGoal: g } }))}>{g / 1000}k</Btn>)}</div>
  </Sheet>;
}

// ——— Recovery ——————————————————————————————————————————————————————————————————————————————————
export function ReadinessRing({ data, size = 110 }: { data: FitData; size?: number }) {
  const r = readiness(data);
  const color = r.score >= 80 ? "#22c55e" : r.score >= 60 ? "#84cc16" : r.score >= 40 ? "#f59e0b" : "#ef4444";
  return <Ring value={r.score} goal={100} size={size} stroke={Math.round(size / 10)} color={color}><div><p className="leading-none tabular-nums" style={{ ...display, fontSize: size * 0.3 }}>{r.score}</p><p className="mt-0.5 text-[10px] uppercase tracking-[.08em]" style={{ color: C.dim }}>ready</p></div></Ring>;
}
export function RecoveryApp({ data, inline, onClose, onBodyMap, onSleep, onYoga }: { data: FitData; inline?: boolean; onClose: () => void; onBodyMap: () => void; onSleep: () => void; onYoga: () => void }) {
  const r = readiness(data);
  const rec = useMemo(() => recovery(data.workouts), [data.workouts]);
  return <Sheet title="Workout Recovery" onClose={onClose} inline={inline} testId="fit-recovery">
    <Card className="!p-5" testId="fit-readiness"><div className="flex items-center gap-4"><ReadinessRing data={data} size={120} />
      <div className="min-w-0 flex-1"><p className="text-[12px] tracking-[.14em]" style={{ ...display, color: C.dim }}>Readiness today</p><p className="mt-0.5 text-[28px] leading-none" style={display}>{r.word}</p><p className="mt-1.5 text-[13px] leading-snug" style={{ color: C.steel }}>{r.advice}</p></div></div>
      <div className="mt-4 space-y-2">{r.parts.map((p) => <div key={p.label}><div className="flex items-center gap-2 text-[13px]"><span className="w-[120px] shrink-0 font-semibold">{p.label}</span>
        <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: C.track }}><span className="fit-bar block h-full rounded-full" style={{ width: `${(p.got / p.of) * 100}%`, background: C.lime }} /></span>
        <span className="w-10 text-right tabular-nums" style={{ color: C.dim }}>{p.got}/{p.of}</span></div><p className="ml-[128px] text-[11px]" style={{ color: C.dim }}>{p.note}</p></div>)}</div></Card>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Card onClick={onSleep} className="!p-3.5"><Moon className="h-5 w-5" style={{ color: "#818cf8" }} /><p className="mt-2 text-[17px] leading-tight" style={display}>Sleep</p><p className="text-[12px]" style={{ color: C.dim }}>The biggest part of recovery</p></Card>
      <Card onClick={onYoga} className="!p-3.5"><Flower2 className="h-5 w-5" style={{ color: "#c084fc" }} /><p className="mt-2 text-[17px] leading-tight" style={display}>Recovery yoga</p><p className="text-[12px]" style={{ color: C.dim }}>Easy flows for sore days</p></Card>
    </div>
    <Card className="mt-3 flex items-center gap-4 !py-3" onClick={onBodyMap} testId="fit-recovery-body">
      <MiniBody rec={rec} height={150} />
      <div className="min-w-0 flex-1"><p className="text-[12px] tracking-[.14em]" style={{ ...display, color: C.dim }}>Muscles</p>
        <p className="text-[24px] leading-none" style={display}>{BODY_PARTS.filter((p) => rec[p].pct >= 85).length} of {BODY_PARTS.length} fresh</p>
        <div className="mt-2 space-y-1.5">{[...BODY_PARTS].sort((a, b) => rec[a].pct - rec[b].pct).slice(0, 4).map((p) => <div key={p} className="flex items-center gap-2 text-[12px]">
          <span className="w-[68px] shrink-0 truncate font-semibold">{PART_NAME[p]}</span>
          <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: C.track }}><span className="block h-full rounded-full" style={{ width: `${rec[p].pct}%`, background: recColor(rec[p].pct) }} /></span>
          <span className="w-8 text-right tabular-nums" style={{ color: C.dim }}>{rec[p].pct}%</span></div>)}</div>
        <p className="mt-2 flex items-center gap-1 text-[13px] font-semibold" style={{ color: C.lime }}>Open body map <ChevronRight className="h-4 w-4" /></p></div></Card>
    <p className="mt-4 px-1 text-[12px]" style={{ color: C.dim }}>Readiness weighs last night's sleep, this week's sleep debt, how recovered your muscles are and how much you trained in the last three days. A guide, not a medical measure.</p>
  </Sheet>;
}

// ——— Friends ———————————————————————————————————————————————————————————————————————————————————
export function FriendsApp({ token, inline, onClose, onCircle, onBuddy }: { token: string | null; inline?: boolean; onClose: () => void; onCircle: () => void; onBuddy: () => void }) {
  return <Sheet title="Friends" onClose={onClose} inline={inline} testId="fit-friends">
    <p className="-mt-1 mb-1 px-1 text-[14px]" style={{ color: C.dim }}>Training is easier together. Share your week with a circle of friends, or get matched with a buddy at your level.</p>
    <CircleCard token={token} onOpen={onCircle} />
    <BuddyCard token={token} onOpen={onBuddy} />
    <Card className="mt-3 flex items-start gap-3 !p-4"><Sparkles className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.lime }} /><p className="text-[13px] leading-snug" style={{ color: C.steel }}>Invite friends with a link from your circle. You can leave a circle or end a buddy match at any time.</p></Card>
  </Sheet>;
}

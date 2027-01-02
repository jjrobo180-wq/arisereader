// Arise Water: the whole screen is an ocean with your pet in it (the owner, Jan 1–2, 2027).
// Jan 2, 2027: "get rid of the customize tide it will just be water with water animals - simplify the menu and get rid
// of stupid settings that aren't useful add percentage and a easy way to switch [bottles] ... the font is horrible ...
// get rid of the scroll line on the right of the screen half and full bottle button is touching the menu at the bottom
// get rid of the liquid theme". So:
//  - One screen: "Water" with History, your pet and Settings at the top; today's amount and percentage in the sky;
//    the ocean below (it rises to the top as you drink, the number turning white where the water reaches it).
//  - At the bottom, above the hub's menu bar with room to spare: the bottle's name (tap it to switch bottles in one
//    tap, or add one), a toy, Swim, and Half / Full bottle. Each pour can be undone from its note, or from History.
//  - Settings holds only what's useful: the daily goal, water reminders (Health & Fitness's own), and haptics.
//  - Every sheet sits above the hub's menu bar (useBarRoom), so nothing is cut off; no scroll bars while Water is open.
//  - The phone's own letters (WATER_FONT). The animals and the play are in WaterPet.tsx; the rules in shared/waterPet.ts.
// Jan 2, 2027, later (the owner: "I can't SEE THE WORDS ... it's TOUCHING THE MENU ... WHERE IS THE DELETE AND OR UNDO
// BUTTON IF SOMEONE FORGOT TO TRACK"): the line under the number is a solid white pill with dark words at every water
// level; the menu bar is measured properly and everything keeps BAR_GAP above it; Undo sits beside Half and Full
// bottle; History lists the last week's pours, each with Delete, and "Add a drink I forgot" logs one at the time it
// happened, today or yesterday. The water itself is WebGL now (WaterScene.ts).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Fish, History, Minus, Pencil, Plus, RotateCcw, Settings, Trash2, Waves, X } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { bottleName, bottleSize, mainBottle, type WaterBottle } from "@shared/waterBottles";
import {
  BAR_GAP, STATUS_PILL, addDays, cleanWaterLog, cleanWaterPrefs, forgotAt, forgotDefaultTime, forgotEntry, lastEntry, recentDays, unloggedMl,
  withEntry, withoutEntry, type DrinkId, type WaterLogEntry, type WaterPrefs,
} from "@shared/waterTide";
import { PET_BY_ID, PETS, TOYS, TOY_BY_ID, petsToday, unlockedToys, type ToyId } from "@shared/waterPet";
import { haptic as nativeHaptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";
import { ART, Ocean, PetSheet, RestCard, WATER_CSS, WATER_FONT, useBarRoom, useReducedMotion, useWaterPet } from "./WaterPet";
import { applyReminders, canUseNative, readReminders } from "./fitNative";
import { fmtNum } from "./fitUi";

const PREFS_KEY = "arise-water-tide-prefs-v1";
const LOG_KEY = (day: string) => `arise-water-tide-log-v1:${day}`;

function loadPrefs(): WaterPrefs {
  try { return cleanWaterPrefs(JSON.parse(localStorage.getItem(PREFS_KEY) || "null")); } catch { return cleanWaterPrefs(null); }
}
function savePrefs(p: WaterPrefs) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* storage full / private mode */ }
}
function loadLog(day: string): WaterLogEntry[] {
  try { return cleanWaterLog(JSON.parse(localStorage.getItem(LOG_KEY(day)) || "[]")); } catch { return []; }
}
function saveLog(day: string, list: WaterLogEntry[]) {
  try { localStorage.setItem(LOG_KEY(day), JSON.stringify(list.slice(0, 40))); } catch { /* ignore */ }
}

/** A tap you can feel (the app's haptics, with a short buzz on phones' web as a fallback), when haptics are on. */
function feel(enabled: boolean, kind: "selection" | "light" | "medium" | "heavy" | "success") {
  if (!enabled) return;
  try { nativeHaptic(kind); } catch { /* noop */ }
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(kind === "success" ? [12, 40, 20] : kind === "heavy" ? 18 : kind === "medium" ? 12 : 6);
  } catch { /* noop */ }
}

function dayName(day: string) {
  try { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }); } catch { return day; }
}

function formatTime(ms: number) {
  try { return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); } catch { return ""; }
}

function useIsDark(): boolean {
  const read = () => {
    try {
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      return document.documentElement.classList.contains("dark") || document.body.classList.contains("dark") || /^#(0|1|2)/.test(bg) || !!document.querySelector(".todo-night, .hub-night, [data-quiet-night], .fit-dark");
    } catch { return false; }
  };
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** The top safe area (the phone's clock and notch), in points. */
function useSafeTop(): number {
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:var(--sat, env(safe-area-inset-top, 0px))";
    document.body.appendChild(el);
    setTop(el.getBoundingClientRect().height || 0);
    el.remove();
  }, []);
  return top;
}

function useViewHeight(): number {
  const [h, setH] = useState(() => (typeof window !== "undefined" ? window.innerHeight : 844));
  useEffect(() => {
    const f = () => setH(window.innerHeight);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return h;
}

type SheetKind = "none" | "history" | "pet" | "settings" | "bottles" | "forgot";
type Tray = null | "bottles" | "toys";

export function TideWater({
  data, addMl, removeMl, setGoalMl, setBottles, openPicker, say,
}: {
  data: FitData;
  /** Adds water to `day` (today when left out). */
  addMl: (ml: number, label: string, drinkId: DrinkId, day?: string) => void;
  /** Takes water off `day` (today when left out). */
  removeMl: (ml: number, day?: string) => void;
  setGoalMl: (g: number) => void;
  setBottles: (list: WaterBottle[], mainId?: string) => void;
  openPicker: () => void;
  onClose: () => void;
  inline?: boolean;
  say: (m: string) => void;
}) {
  const dark = useIsDark();
  const reduced = useReducedMotion();
  const kg = data.profile.units === "kg";
  const today = dayKey();
  const ml = data.water[today] ?? 0;
  const goal = Math.max(500, data.profile.waterGoalMl || 2500);
  const mine = data.bottles?.list ?? [];
  const main = mainBottle(data.bottles);

  const [prefs, setPrefsState] = useState<WaterPrefs>(loadPrefs);
  const [sheet, setSheet] = useState<SheetKind>("none");
  const [tray, setTray] = useState<Tray>(null);
  const days = useMemo(() => recentDays(today, 7), [today]);
  const [logs, setLogs] = useState<Record<string, WaterLogEntry[]>>(() => Object.fromEntries(recentDays(today, 7).map((d) => [d, loadLog(d)])));
  const log = logs[today] ?? [];
  const setDayLog = useCallback((day: string, f: (prev: WaterLogEntry[]) => WaterLogEntry[]) => {
    setLogs((all) => { const next = f(all[day] ?? loadLog(day)); saveLog(day, next); return { ...all, [day]: next }; });
  }, []);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [pourTick, setPourTick] = useState(0);
  const [forgot, setForgot] = useState<{ which: "today" | "yesterday"; time: string; size: "half" | "full" | "custom"; custom: number }>(() => ({ which: "today", time: forgotDefaultTime("today"), size: "full", custom: 0 }));
  const [toy, setToy] = useState<ToyId | null>(null);
  const [swim, setSwim] = useState(false);
  const [remind, setRemind] = useState(() => readReminders().water);
  const [remindNote, setRemindNote] = useState("");

  const pet = useWaterPet(data.water, goal, today);
  // A fish swims from the very first visit; the fish button changes it.
  useEffect(() => { if (!pet.state) pet.adopt(PETS[0].id); }, [pet.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const boxRef = useRef<HTMLDivElement | null>(null);
  const room = useBarRoom(boxRef);
  const safeTop = useSafeTop();
  const vh = useViewHeight();
  const ctrlRef = useRef<HTMLDivElement | null>(null);
  const [ctrlH, setCtrlH] = useState(120);
  const numRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const [numH, setNumH] = useState(196);
  useLayoutEffect(() => {
    const h = ctrlRef.current?.offsetHeight; if (h && h !== ctrlH) setCtrlH(h);
    const n = headRef.current?.offsetHeight; if (n && n !== numH) setNumH(n);
  });

  // The full-screen water never lets the page behind it scroll.
  useEffect(() => lockPageScroll({ fixed: true }), []);

  const buzz = useCallback((kind: "selection" | "light" | "medium" | "heavy" | "success") => feel(prefs.haptics, kind), [prefs.haptics]);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((text: string, undo?: () => void) => {
    setToast({ text, undo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 4200 : 2000);
  }, []);
  useEffect(() => () => { if (toastTimer.current) window.clearTimeout(toastTimer.current); }, []);

  // A new animal or toy opened by the streak: a buzz and a note.
  const lastBest = useRef<number | null>(null);
  useEffect(() => {
    const best = pet.state?.best ?? null;
    if (best === null) return;
    const was = lastBest.current;
    lastBest.current = best;
    if (was === null || best <= was) return;
    const opened = PETS.filter((x) => x.unlock > was && x.unlock <= best);
    const toys = TOYS.filter((x) => x.unlock > was && x.unlock <= best);
    if (opened.length) { buzz("success"); showToast(`New pet unlocked: ${opened[opened.length - 1].species}`); }
    else if (toys.length) { buzz("success"); showToast(`New toy unlocked: ${toys[toys.length - 1].name}`); }
  }, [pet.state?.best, buzz, showToast]);

  const show = useCallback((x: number) => (kg ? `${fmtNum(Math.round(x))} ml` : `${fmtNum(Math.round(x / 29.5735))} oz`), [kg]);
  const unit = kg ? "ml" : "oz";
  const amount = kg ? Math.round(ml) : Math.round(ml / 29.5735);
  const pct = Math.round((ml / goal) * 100);
  const goalHit = ml >= goal;
  const halfMl = main ? main.ml / 2 : kg ? 250 : 237;
  const fullMl = main ? main.ml : 500;

  const pour = (rawMl: number, label: string, kind: "medium" | "heavy") => {
    const add = Math.round(rawMl);
    const crossed = ml < goal && ml + add >= goal;
    buzz(crossed ? "success" : kind);
    const entry: WaterLogEntry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), ml: add, drinkId: "water", label };
    setDayLog(today, (prev) => withEntry(prev, entry));
    addMl(add, label, "water", today);
    setPourTick((n) => n + 1);
    const undoIt = () => remove(entry, today, true);
    if (crossed) { showToast("Goal reached", undoIt); say("Water goal reached. Nice."); }
    else showToast(`Added ${show(add)}`, undoIt);
  };
  /** Takes a pour back (Undo, or Delete in History); its own Undo puts it back. */
  const remove = (entry: WaterLogEntry, day: string, quiet = false) => {
    buzz("light");
    setDayLog(day, (prev) => withoutEntry(prev, entry.id));
    removeMl(entry.ml, day);
    if (quiet) { showToast(`Removed ${show(entry.ml)}`); return; }
    showToast(`Deleted ${show(entry.ml)}`, () => { buzz("light"); setDayLog(day, (prev) => withEntry(prev, entry)); addMl(entry.ml, entry.label, entry.drinkId, day); showToast(`Put back ${show(entry.ml)}`); });
  };
  /** Water in a day's total that no pour explains (from before pours were logged): deleted as one. */
  const removeUnlogged = (amount: number, day: string) => {
    buzz("light");
    removeMl(amount, day);
    showToast(`Deleted ${show(amount)}`, () => { buzz("light"); addMl(amount, "Water", "water", day); showToast(`Put back ${show(amount)}`); });
  };
  const undoLast = () => { const e = lastEntry(log); if (e) remove(e, today, true); };
  const forgotMl = forgot.size === "half" ? halfMl : forgot.size === "full" ? fullMl : forgot.custom;
  const addForgotten = () => {
    const day = forgot.which === "today" ? today : addDays(today, -1);
    const at = forgotAt(day, forgot.time);
    const entry = at === null ? null : forgotEntry(forgotMl, at, main ? bottleName(main) : "Water");
    if (!entry) { buzz("light"); return; }
    buzz("medium");
    setDayLog(day, (prev) => withEntry(prev, entry));
    addMl(entry.ml, entry.label, "water", day);
    setSheet("history");
    showToast(`Added ${show(entry.ml)} ${forgot.which === "today" ? "at" : "yesterday at"} ${formatTime(entry.at)}`, () => remove(entry, day, true));
  };

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    return { k, v: data.water[k] ?? 0, l: d.toLocaleDateString(undefined, { weekday: "narrow" }) };
  }), [data.water]);
  const daysMet = week.filter((d) => d.v >= goal).length;
  const maxWeek = Math.max(goal * 1.15, ...week.map((d) => d.v), 1);

  const open = (kind: SheetKind) => { buzz("selection"); setTray(null); setSheet(kind); };
  const toggleTray = (t: Tray) => { buzz("selection"); setTray((x) => (x === t ? null : t)); };
  const dropToy = (t: ToyId) => { buzz("light"); setToy(t); setTray(null); setSheet("none"); };
  const startSwim = () => { buzz("medium"); setTray(null); setSheet("none"); setSwim(true); };

  const H = room.height || vh;
  const numberTop = safeTop + 72;
  const pill = pet.state && pet.health && !pet.state.died && (pet.health.status === "thirsty" || pet.health.status === "weak");
  const barGap = room.bar ? room.bar + BAR_GAP : 0; // BAR_GAP points between the buttons (and sheets) and the hub's menu bar
  const ctrlBottom = room.bar ? `${barGap}px` : "calc(env(safe-area-inset-bottom, 0px) + 20px)";
  const sheetBottom = room.bar ? `${barGap}px` : "calc(env(safe-area-inset-bottom, 0px) + 12px)";
  const belowCtrls = room.bar ? barGap : 20; // the buttons sit this far up from the bottom
  // Where the water reaches (the owner, Jan 2, 2027: "Water supposed to start at zero, why does zero water show the
  // water at half"). It used to start just under the number, about 60% of the screen, with nothing drunk. Now it's
  // the day's progress: with nothing drunk a shallow pool just above the menu bar, for the pet to swim in; it rises
  // evenly as you drink (half the goal, about half the screen) and fills the screen at the goal.
  const emptyLevel = Math.min(0.3, Math.max(0.12, (belowCtrls + 96) / H));
  const level = swim ? 1 : goalHit ? 0.985 : emptyLevel + Math.min(1, ml / goal) * (0.985 - emptyLevel);
  const surfaceY = H * (1 - level);
  const wetLine = Math.max(0, surfaceY - numberTop); // the number turns white below this line
  const headerWet = surfaceY < safeTop + 52;
  // The pet keeps above the buttons while there's room for it there; in a shallow pool it swims low, behind them.
  const roomAboveCtrls = H - (belowCtrls + ctrlH + 10) - surfaceY;
  const avoidBottom = swim ? (room.bar || 0) + 8 : roomAboveCtrls > 150 ? belowCtrls + ctrlH + 10 : belowCtrls + 6;

  const ink = dark ? "#f2f7fb" : "#123247", sub = dark ? "rgba(242,247,251,.7)" : "#4f6d80";
  const sheetBg = dark ? "#13202b" : "#ffffff", sheetInk = dark ? "#f2f7fb" : "#123247", sheetSub = dark ? "rgba(242,247,251,.65)" : "#5a7587";
  const sheetLine = dark ? "rgba(255,255,255,.08)" : "#eef4f7";
  const accent = "#1f7fb4";
  const petDef = pet.state && !pet.state.died ? PET_BY_ID[pet.state.petId] : null;
  const toysOpen = new Set(unlockedToys(pet.state?.best ?? 0));
  const bottlesLeft = main && !goalHit ? Math.max(1, Math.round((goal - ml) / main.ml)) : 0;

  /** The number, in dark letters above the water and white ones (with a soft shadow) in it. */
  const numberBlock = (wet: boolean) => <div className="flex flex-col items-center text-center" style={{ color: wet ? "#ffffff" : ink, textShadow: wet ? "0 1px 14px rgba(0,40,70,.5), 0 1px 3px rgba(0,40,70,.35)" : undefined }}>
    <p className="m-0 text-[15px] font-medium" style={{ color: wet ? "rgba(255,255,255,.92)" : sub }}>Today · goal {show(goal)}</p>
    <p className="m-0 mt-1 text-[92px] font-semibold leading-[96px] tracking-[-0.035em] tabular-nums">
      {fmtNum(amount)}<span className="ml-1 text-[26px] font-medium tracking-normal" style={{ color: wet ? "rgba(255,255,255,.92)" : sub }}>{unit}</span>
    </p>
  </div>;
  /** The line under it: a solid pill with dark words, readable over the sky and the water alike. */
  const statusPill = <div className="mt-2.5 flex flex-col items-center gap-2">
    <span className="inline-flex h-9 items-center gap-2 rounded-full pl-1.5 pr-3.5 text-[15px] font-semibold" data-testid="water-left-line"
      style={{ background: STATUS_PILL.bg, color: STATUS_PILL.ink, boxShadow: "0 6px 18px -8px rgba(0,40,70,.45), 0 0 0 1px rgba(15,42,61,.05)" }}>
      <b className="inline-flex h-6 min-w-[46px] items-center justify-center gap-0.5 rounded-full px-2 text-[14px] font-bold tabular-nums" data-testid="water-percent"
        style={{ background: STATUS_PILL.chip, color: STATUS_PILL.chipInk }}>{goalHit && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{pct}%</b>
      {goalHit ? `Goal reached · ${show(ml - goal)} over` : main ? `${show(goal - ml)} to go · ${bottlesLeft} more bottle${bottlesLeft > 1 ? "s" : ""}` : `${show(goal - ml)} to go`}
    </span>
    {pill && <span className="inline-flex h-8 items-center rounded-full px-3.5 text-[14px] font-semibold" data-testid="water-pet-line"
      style={{ background: STATUS_PILL.bg, color: pet.health!.status === "weak" ? "#b4321f" : "#8a5200", boxShadow: "0 6px 18px -8px rgba(0,40,70,.45)" }}>{pet.health!.line}</span>}
  </div>;

  /** What just happened, with Undo: above the buttons, or at the top of the screen over an open sheet. */
  const toastPill = toast && <div aria-live="polite" className="wp-in mx-auto flex h-10 w-fit max-w-full items-center gap-3 rounded-full pl-4 pr-1.5 text-[15px] font-medium" style={{ background: "rgba(6,30,50,.9)", color: "#ffffff", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)", boxShadow: "0 10px 24px -10px rgba(0,20,40,.5)" }}>
    <span className="truncate whitespace-nowrap">{toast.text}</span>
    {toast.undo ? <button type="button" onClick={() => { const u = toast.undo; setToast(null); u?.(); }} data-testid="water-toast-undo"
      className="h-7 shrink-0 rounded-full px-3 text-[14px] font-semibold active:scale-95" style={{ background: "#ffffff", color: accent }}>Undo</button> : <span className="w-2" />}
  </div>;

  const square = "grid h-11 w-11 place-items-center rounded-[14px] active:scale-95";
  // Over the water everything sits on frosted dark glass with white words, so it reads over bright shallows, light
  // shafts and deep water alike (Jan 2, 2027: the words were dark on blue, because the app's contrast guard couldn't
  // see the WebGL water and "fixed" white words to black; the Water screen is left out of it with data-cg-skip).
  const glass = { background: "rgba(4,26,44,.5)", backdropFilter: "blur(14px) saturate(1.4)", WebkitBackdropFilter: "blur(14px) saturate(1.4)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.2), 0 8px 22px -12px rgba(0,16,32,.55)", color: "#ffffff" };
  const squareStyle = headerWet ? glass : { background: dark ? "rgba(255,255,255,.1)" : "rgba(255,255,255,.8)", color: ink };
  const onWater = glass;
  const solid = { background: "#ffffff", color: "#123247" };
  const hide = (hidden: boolean) => ({ opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" as const : undefined, transition: reduced ? undefined : "opacity .3s ease" });

  return (
    <div ref={boxRef} data-testid="fit-water" data-cg-skip className="fixed inset-0 z-[44] overflow-hidden"
      style={{ background: dark ? "linear-gradient(180deg, #0d1a26 0%, #132a3a 100%)" : "linear-gradient(180deg, #f3f9fc 0%, #e3f0f6 100%)", color: ink, fontFamily: WATER_FONT, touchAction: "none", overscrollBehavior: "none" }}>
      <style>{WATER_CSS}</style>
      <Ocean level={level} pet={petDef} health={pet.health} name={pet.state?.name ?? ""} toy={toy} swim={swim}
        avoidBottom={avoidBottom} avoidTop={swim ? safeTop + 70 : numberTop + numH + 14} night={dark} reduced={reduced} buzz={buzz} onPet={() => pet.pet()} pour={pourTick} />

      {/* top: Water, History, your pet, Settings */}
      <div className="relative z-10 flex items-center gap-2 px-5" style={{ paddingTop: safeTop + 12, ...hide(swim) }}>
        <p className="m-0 flex-1 text-[22px] font-semibold tracking-[-0.02em]" style={{ color: headerWet ? "#ffffff" : ink, textShadow: headerWet ? "0 1px 10px rgba(0,40,70,.5)" : undefined }}>Water</p>
        <button type="button" onClick={() => open("history")} aria-label="History" data-testid="tide-open-history" className={square} style={squareStyle}><History className="h-5 w-5" strokeWidth={2} /></button>
        <button type="button" onClick={() => open("pet")} aria-label="Your water pet" data-testid="tide-open-pet" className={square} style={squareStyle}><Fish className="h-5 w-5" strokeWidth={2} /></button>
        <button type="button" onClick={() => open("settings")} aria-label="Settings" data-testid="tide-open-settings" className={square} style={squareStyle}><Settings className="h-5 w-5" strokeWidth={2} /></button>
      </div>

      {/* the number: dark above the water line, white below it */}
      <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: numberTop, ...hide(swim) }}>
        <div ref={headRef}>
          <div className="relative">
            <div ref={numRef} style={{ clipPath: `inset(0 0 calc(100% - ${wetLine.toFixed(1)}px) 0)`, transition: reduced ? undefined : "clip-path 1s cubic-bezier(.2,.8,.2,1)" }}>{numberBlock(false)}</div>
            <div aria-hidden className="absolute inset-x-0 top-0" style={{ clipPath: `inset(${wetLine.toFixed(1)}px 0 0 0)`, transition: reduced ? undefined : "clip-path 1s cubic-bezier(.2,.8,.2,1)" }}>{numberBlock(true)}</div>
          </div>
          {statusPill}
        </div>
        {pet.state?.died && <div className="pointer-events-auto mt-5 px-5"><RestCard state={pet.state} onChoose={() => open("pet")} /></div>}
      </div>

      {/* swimming: the whole screen is ocean; Done brings everything back */}
      {swim && <div className="absolute inset-x-0 z-20 flex items-center justify-center gap-2 wp-in" style={{ top: safeTop + 14 }}>
        <button type="button" onClick={() => toggleTray("toys")} aria-label="Toys" className="grid h-11 w-11 place-items-center rounded-full active:scale-95" style={onWater}>
          <img src={ART[TOY_BY_ID[toy ?? "ball"].art]} alt="" className="h-7 w-7" draggable={false} />
        </button>
        <button type="button" onClick={() => { buzz("light"); setSwim(false); setTray(null); }} data-testid="water-swim-done"
          className="h-11 rounded-full px-5 text-[16px] font-semibold active:scale-95" style={{ background: "#ffffff", color: accent }}>Done</button>
      </div>}
      {swim && tray === "toys" && <div className="absolute inset-x-4 z-20 wp-in" style={{ top: safeTop + 66 }}>{toyRow()}</div>}

      {/* bottom: the bottle, a toy, Swim, and Half / Full bottle, above the hub's menu bar */}
      <div ref={ctrlRef} className="absolute inset-x-4 z-10 flex flex-col gap-2.5" style={{ bottom: ctrlBottom, ...hide(swim) }} data-testid="water-controls">
        {toast && sheet === "none" ? toastPill : petDef && !tray && pet.state && petsToday(pet.state, today) === 0 ? (
          <p className="m-0 mx-auto w-fit max-w-full rounded-full px-3.5 py-1.5 text-center text-[13.5px] font-medium" style={{ ...glass, color: "rgba(255,255,255,.96)" }} data-testid="water-pet-hint">Tap {pet.state.name} to pet · drag to move · tap the water</p>
        ) : null}
        {tray === "bottles" && <div className="wp-in wp-noscroll -mx-4 flex gap-2 overflow-x-auto px-4" style={{ touchAction: "pan-x" }} data-testid="water-bottle-row">
          {mine.map((x) => {
            const on = x.id === main?.id;
            return <button key={x.id} type="button" aria-pressed={on} onClick={() => { buzz("selection"); setBottles(mine, x.id); setTray(null); showToast(`Now: ${bottleName(x)}`); }}
              className="flex h-12 shrink-0 flex-col items-start justify-center rounded-2xl px-3.5 text-left active:scale-95" style={on ? solid : onWater}>
              <span className="flex items-center gap-1 text-[14px] font-semibold leading-tight">{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{bottleName(x)}</span>
              <span className="text-[12px] leading-tight opacity-80">{bottleSize(x.ml, unit)}</span>
            </button>;
          })}
          <button type="button" onClick={() => { buzz("selection"); setTray(null); openPicker(); }} className="flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[14px] font-semibold active:scale-95" style={onWater}>
            <Plus className="h-4 w-4" strokeWidth={2.4} />Add a bottle
          </button>
          {mine.length > 0 && <button type="button" onClick={() => open("bottles")} aria-label="Edit bottles" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl active:scale-95" style={onWater}><Pencil className="h-4 w-4" /></button>}
        </div>}
        {tray === "toys" && !swim && toyRow()}
        <div className="flex h-11 items-center gap-2">
          <button type="button" onClick={() => (mine.length ? toggleTray("bottles") : openPicker())} aria-expanded={tray === "bottles"} data-testid="water-bottle-switch"
            className="flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-[14px] px-3.5 text-left text-[15.5px] font-semibold active:opacity-80" style={onWater}>
            <span className="truncate">{main ? bottleName(main) : "Pick your bottle"}</span>
            <ChevronDown className="h-4 w-4 shrink-0" strokeWidth={2.4} style={{ transform: tray === "bottles" ? "rotate(180deg)" : undefined, transition: "transform .2s" }} />
          </button>
          {petDef && <button type="button" onClick={() => toggleTray("toys")} aria-label="Toys" aria-expanded={tray === "toys"} data-testid="water-toys"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] active:scale-95" style={tray === "toys" ? solid : onWater}>
            <img src={ART[TOY_BY_ID[toy ?? "ball"].art]} alt="" className="h-7 w-7" draggable={false} />
          </button>}
          {petDef && <button type="button" onClick={startSwim} data-testid="water-swim" className="flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] px-3.5 text-[15px] font-semibold active:scale-95" style={onWater}>
            <Waves className="h-[18px] w-[18px]" strokeWidth={2.2} />Swim
          </button>}
        </div>
        <div className="grid grid-cols-[62px_1fr_1fr] gap-2.5">
          <button type="button" onClick={undoLast} disabled={!log.length} aria-label={log.length ? `Undo the last ${show(log[0].ml)}` : "Nothing to undo"} data-testid="water-undo"
            className="flex h-[62px] flex-col items-center justify-center gap-0.5 rounded-[20px] text-[12px] font-semibold active:scale-[.97] disabled:opacity-55 disabled:active:scale-100"
            style={onWater}>
            <RotateCcw className="h-5 w-5" strokeWidth={2.2} />Undo
          </button>
          <button type="button" onClick={() => pour(halfMl, main ? bottleName(main) : "Water", "medium")} aria-label={main ? `Half of ${bottleName(main)}` : "Add half a bottle"}
            className="flex h-[62px] flex-col items-center justify-center rounded-[20px] text-[17px] font-semibold active:scale-[.97]"
            style={onWater}>
            Half bottle<span className="text-[13px] font-medium opacity-90">+{show(halfMl)}</span>
          </button>
          <button type="button" onClick={() => pour(fullMl, main ? bottleName(main) : "Water", "heavy")} aria-label={main ? `A whole ${bottleName(main)}` : "Add a full bottle"}
            className="flex h-[62px] flex-col items-center justify-center rounded-[20px] text-[17px] font-semibold active:scale-[.97]" style={{ ...solid, boxShadow: "0 8px 20px -10px rgba(0,30,60,.45)" }}>
            Full bottle<span className="text-[13px] font-medium opacity-75">+{show(fullMl)}</span>
          </button>
        </div>
      </div>

      {toast && sheet !== "none" && <div className="absolute inset-x-4 z-[40]" style={{ top: safeTop + 8 }}>{toastPill}</div>}
      {sheet !== "none" && <Sheet title={sheet === "history" ? "History" : sheet === "forgot" ? "Add a drink I forgot" : sheet === "pet" ? (petDef ? "Your pet" : "Choose a pet") : sheet === "settings" ? "Settings" : "My bottles"}
        bottom={sheetBottom} safeTop={safeTop} bg={sheetBg} ink={sheetInk} line={sheetLine} onClose={() => { buzz("light"); setSheet("none"); }} testId={sheet === "bottles" ? "fit-water-my-bottles" : `water-sheet-${sheet}`}>
        {sheet === "history" && <>
          <div className="relative flex h-28 items-end gap-2">
            <div className="pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: `calc(${Math.min(100, (goal / maxWeek) * 100)}% * .82 + 22px)`, borderColor: "rgba(31,127,180,.5)" }} />
            {week.map((d) => <div key={d.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <div className="w-full max-w-[28px] rounded-full" style={{ height: `${Math.max(6, Math.min(100, (d.v / maxWeek) * 100)) * 0.82}%`, background: d.v >= goal ? "linear-gradient(180deg,#4fb0d8,#1a6a9c)" : d.k === today ? "#8fd4ea" : sheetLine }} />
              <span className="text-[12px] font-medium" style={{ color: d.k === today ? sheetInk : sheetSub }}>{d.l}</span>
            </div>)}
          </div>
          <p className="m-0 mt-2 text-[14px]" style={{ color: sheetSub }}>{daysMet} of 7 days at your goal of {show(goal)}</p>
          <button type="button" onClick={() => { buzz("selection"); setForgot({ which: "today", time: forgotDefaultTime("today"), size: "full", custom: Math.round(fullMl) }); setSheet("forgot"); }} data-testid="water-forgot"
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold active:scale-[.98]" style={{ background: "rgba(31,127,180,.1)", color: accent }}>
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.4} />Add a drink I forgot
          </button>
          {days.map((day) => {
            const list = logs[day] ?? [];
            const total = data.water[day] ?? 0;
            const other = unloggedMl(total, list);
            if (day !== today && !total && !list.length) return null;
            const label = day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : dayName(day);
            return <div key={day} data-testid={`water-day-${day}`}>
              <p className="mb-2 mt-5 flex items-baseline justify-between text-[13px] font-semibold" style={{ color: sheetSub }}><span>{label}</span><span className="tabular-nums">{show(total)}</span></p>
              {list.length || other ? <ul className="m-0 list-none rounded-2xl p-0" style={{ background: sheetLine }}>
                {list.map((item, i) => <li key={item.id} className="flex items-center gap-3 py-2 pl-4 pr-2" style={{ borderTop: i ? `1px solid ${dark ? "rgba(255,255,255,.06)" : "#e2ecf1"}` : "none" }}>
                  <span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold tabular-nums">+{show(item.ml)}</b><span className="block truncate text-[13px]" style={{ color: sheetSub }}>{formatTime(item.at)} · {item.label}</span></span>
                  <button type="button" onClick={() => remove(item, day)} aria-label={`Delete ${show(item.ml)} at ${formatTime(item.at)}`} data-testid="water-delete"
                    className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-[#c23a2b] active:scale-95" style={{ background: dark ? "rgba(255,90,70,.12)" : "#fdecea" }}>
                    <Trash2 className="h-4 w-4" strokeWidth={2.2} />Delete
                  </button>
                </li>)}
                {other > 0 && <li className="flex items-center gap-3 py-2 pl-4 pr-2" style={{ borderTop: list.length ? `1px solid ${dark ? "rgba(255,255,255,.06)" : "#e2ecf1"}` : "none" }}>
                  <span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold tabular-nums">+{show(other)}</b><span className="block truncate text-[13px]" style={{ color: sheetSub }}>Logged earlier, without a time</span></span>
                  <button type="button" onClick={() => removeUnlogged(other, day)} aria-label={`Delete ${show(other)}`} data-testid="water-delete-other"
                    className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-[#c23a2b] active:scale-95" style={{ background: dark ? "rgba(255,90,70,.12)" : "#fdecea" }}>
                    <Trash2 className="h-4 w-4" strokeWidth={2.2} />Delete
                  </button>
                </li>}
              </ul> : <p className="m-0 rounded-2xl px-4 py-5 text-center text-[14px]" style={{ background: sheetLine, color: sheetSub }}>Nothing yet today. Tap Half or Full bottle when you drink.</p>}
            </div>;
          })}
        </>}

        {sheet === "forgot" && <div data-testid="water-forgot-sheet">
          <p className="mb-2 mt-0 text-[13px] font-semibold" style={{ color: sheetSub }}>When</p>
          <div className="grid grid-cols-2 gap-1 rounded-2xl p-1" style={{ background: sheetLine }}>
            {(["today", "yesterday"] as const).map((w) => <button key={w} type="button" aria-pressed={forgot.which === w} onClick={() => { buzz("selection"); setForgot((f) => ({ ...f, which: w, time: forgotDefaultTime(w) })); }}
              className="h-10 rounded-xl text-[15px] font-semibold capitalize" style={forgot.which === w ? { background: sheetBg, color: sheetInk, boxShadow: "0 2px 8px -4px rgba(0,40,70,.35)" } : { color: sheetSub }}>{w}</button>)}
          </div>
          <label className="mt-3 flex items-center justify-between rounded-2xl px-4 py-2.5" style={{ background: sheetLine }}>
            <span className="text-[16px] font-semibold">Time</span>
            <input type="time" value={forgot.time} onChange={(e) => setForgot((f) => ({ ...f, time: e.target.value }))} data-testid="water-forgot-time"
              className="rounded-xl border-0 bg-transparent px-2 py-1.5 text-right text-[18px] font-semibold tabular-nums outline-none" style={{ color: accent, background: sheetBg }} />
          </label>
          <p className="mb-2 mt-5 text-[13px] font-semibold" style={{ color: sheetSub }}>How much</p>
          <div className="grid grid-cols-3 gap-2">
            {([["half", "Half bottle", halfMl], ["full", "Full bottle", fullMl], ["custom", "Other", forgot.custom]] as const).map(([k, l, v]) => (
              <button key={k} type="button" aria-pressed={forgot.size === k} onClick={() => { buzz("selection"); setForgot((f) => ({ ...f, size: k, custom: k === "custom" && !f.custom ? Math.round(fullMl) : f.custom })); }}
                className="flex h-[58px] flex-col items-center justify-center rounded-2xl text-[14px] font-semibold active:scale-[.97]"
                style={forgot.size === k ? { background: accent, color: "#ffffff" } : { background: sheetLine, color: sheetInk }}>
                {l}<span className="text-[12.5px] font-medium opacity-80">{k === "custom" ? "Pick" : `+${show(v)}`}</span>
              </button>))}
          </div>
          {forgot.size === "custom" && <div className="mt-3 flex items-center justify-between rounded-2xl px-3 py-2.5" style={{ background: sheetLine }}>
            <button type="button" onClick={() => { buzz("light"); setForgot((f) => ({ ...f, custom: Math.max(kg ? 50 : 29.5735, f.custom - (kg ? 50 : 59.147)) })); }} aria-label="Less" className="grid h-11 w-11 place-items-center rounded-full active:scale-95" style={{ background: sheetBg }}><Minus className="h-5 w-5" /></button>
            <b className="text-[24px] font-semibold tabular-nums" data-testid="water-forgot-amount">{show(forgot.custom)}</b>
            <button type="button" onClick={() => { buzz("light"); setForgot((f) => ({ ...f, custom: Math.min(5000, f.custom + (kg ? 50 : 59.147)) })); }} aria-label="More" className="grid h-11 w-11 place-items-center rounded-full active:scale-95" style={{ background: sheetBg }}><Plus className="h-5 w-5" /></button>
          </div>}
          <button type="button" onClick={addForgotten} data-testid="water-forgot-add" disabled={forgotAt(forgot.which === "today" ? today : addDays(today, -1), forgot.time) === null || forgotMl < 1}
            className="mt-5 flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold text-white active:scale-[.98] disabled:opacity-50" style={{ background: accent }}>
            <Plus className="h-5 w-5" strokeWidth={2.4} />Add {show(forgotMl)} {forgot.which === "today" ? "today" : "yesterday"}
          </button>
          <button type="button" onClick={() => { buzz("light"); setSheet("history"); }} className="mt-2 h-11 w-full rounded-2xl text-[15px] font-semibold" style={{ color: sheetSub }}>Back to History</button>
        </div>}

        {sheet === "pet" && <PetSheet state={pet.state} health={pet.health} today={today} best={pet.state?.best ?? 0} ink={sheetInk} sub={sheetSub} line={sheetLine} accent={accent}
          onAdopt={(id) => { buzz("success"); pet.adopt(id); setSheet("none"); showToast(`Welcome, ${PET_BY_ID[id].name}!`); }}
          onSwap={(id) => { buzz("selection"); pet.swap(id); }}
          onRename={(n) => pet.rename(n)} onToy={dropToy} onSwim={startSwim} />}

        {sheet === "settings" && <>
          <p className="mb-2 mt-0 text-[13px] font-semibold" style={{ color: sheetSub }}>Daily goal</p>
          <div className="flex items-center justify-between rounded-2xl px-3 py-3" style={{ background: sheetLine }}>
            <button type="button" onClick={() => { buzz("light"); setGoalMl(goal - (kg ? 250 : 236.6)); }} aria-label="Lower goal" className="grid h-11 w-11 place-items-center rounded-full active:scale-95" style={{ background: sheetBg }}><Minus className="h-5 w-5" /></button>
            <b className="text-[26px] font-semibold tabular-nums">{show(goal)}</b>
            <button type="button" onClick={() => { buzz("light"); setGoalMl(goal + (kg ? 250 : 236.6)); }} aria-label="Raise goal" className="grid h-11 w-11 place-items-center rounded-full active:scale-95" style={{ background: sheetBg }}><Plus className="h-5 w-5" /></button>
          </div>
          <div className="mt-3 overflow-hidden rounded-2xl" style={{ background: sheetLine }}>
            <Toggle label="Remind me to drink" sub="10 am, 1 pm, 4 pm and 7 pm" on={remind} line={dark ? "rgba(255,255,255,.06)" : "#e2ecf1"} subColor={sheetSub} testId="water-remind"
              onChange={async (v) => {
                setRemind(v); buzz("selection");
                try { await applyReminders({ ...readReminders(), water: v }); setRemindNote(v && !canUseNative() ? "Reminders ring on the iPhone app." : ""); }
                catch (e) { setRemind(!v); setRemindNote(e instanceof Error ? e.message : "Reminders didn't turn on."); }
              }} />
            <Toggle label="Haptics" sub="A light tap when you pour, pet or play" on={prefs.haptics} line={dark ? "rgba(255,255,255,.06)" : "#e2ecf1"} subColor={sheetSub} first={false} testId="water-haptics"
              onChange={(v) => { const next = { ...prefs, haptics: v }; setPrefsState(next); savePrefs(next); if (v) feel(true, "medium"); }} />
          </div>
          {remindNote && <p className="m-0 mt-2 text-[13px]" style={{ color: sheetSub }}>{remindNote}</p>}
        </>}

        {sheet === "bottles" && <>
          {mine.length ? <ul className="m-0 list-none space-y-2 p-0">
            {mine.map((x) => {
              const isMain = x.id === main?.id;
              return <li key={x.id} className="flex items-center gap-2 rounded-2xl py-2 pl-4 pr-2" style={{ background: sheetLine }}>
                <span className="min-w-0 flex-1"><b className="block truncate text-[15px] font-semibold">{bottleName(x)}</b><span className="text-[13px]" style={{ color: sheetSub }}>{bottleSize(x.ml, unit)}</span></span>
                <button type="button" onClick={() => { buzz("selection"); setBottles(mine, x.id); }} aria-pressed={isMain}
                  className="h-9 rounded-full px-3.5 text-[14px] font-semibold active:scale-95" style={{ background: isMain ? accent : sheetBg, color: isMain ? "#ffffff" : sheetInk }}>{isMain ? "Main" : "Make main"}</button>
                <button type="button" onClick={() => { buzz("light"); setBottles(mine.filter((y) => y.id !== x.id), data.bottles?.main === x.id ? undefined : data.bottles?.main); }}
                  aria-label={`Remove ${bottleName(x)}`} className="grid h-9 w-9 place-items-center rounded-full active:scale-95" style={{ color: sheetSub }}><Trash2 className="h-4 w-4" /></button>
              </li>;
            })}
          </ul> : <p className="m-0 text-[14px]" style={{ color: sheetSub }}>No bottles yet.</p>}
          <button type="button" onClick={() => { buzz("selection"); setSheet("none"); openPicker(); }} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold text-white active:scale-[.98]" style={{ background: accent }}>
            <Plus className="h-4 w-4" strokeWidth={2.4} />Add a bottle
          </button>
        </>}
      </Sheet>}
    </div>
  );

  function toyRow() {
    return <div className="wp-in wp-noscroll -mx-4 flex gap-2 overflow-x-auto px-4" style={{ touchAction: "pan-x" }} data-testid="water-toy-row">
      {TOYS.map((t) => {
        const on = toysOpen.has(t.id), here = toy === t.id;
        return <button key={t.id} type="button" disabled={!on} aria-pressed={here} onClick={() => dropToy(t.id)}
          className="flex h-12 shrink-0 items-center gap-2 rounded-2xl pl-2 pr-3.5 text-[14px] font-semibold active:scale-95 disabled:active:scale-100" style={here ? solid : onWater}>
          <img src={ART[t.art]} alt="" className="h-8 w-8" draggable={false} style={{ filter: on ? undefined : "grayscale(1) opacity(.5)" }} />
          {on ? t.name : `${t.name} · ${t.unlock} days`}
        </button>;
      })}
      {toy && <button type="button" onClick={() => { buzz("light"); setToy(null); setTray(null); }} className="flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-[14px] font-semibold active:scale-95" style={onWater}>
        <X className="h-4 w-4" strokeWidth={2.4} />Put away
      </button>}
    </div>;
  }
}

/** A sheet that floats above the hub's menu bar, so nothing in it is ever cut off. */
function Sheet({ title, children, bottom, safeTop, bg, ink, line, onClose, testId }: {
  title: string; children: ReactNode; bottom: string; safeTop: number; bg: string; ink: string; line: string; onClose: () => void; testId: string;
}) {
  return <>
    <div className="absolute inset-0 z-30 bg-[rgba(8,28,44,.38)] wp-in" onClick={onClose} aria-hidden />
    <section role="dialog" aria-modal="true" aria-label={title} data-testid={testId}
      className="kb-sheet wp-in wp-noscroll absolute inset-x-2 z-[31] overflow-y-auto rounded-[28px] px-5 pb-5 pt-4 shadow-2xl"
      style={{ bottom, maxHeight: `calc(100% - ${bottom} - ${safeTop + 56}px)`, background: bg, color: ink, touchAction: "pan-y", overscrollBehavior: "contain" }}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="m-0 text-[21px] font-semibold tracking-[-0.02em]">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full active:scale-95" style={{ background: line }}><X className="h-[18px] w-[18px]" /></button>
      </div>
      {children}
    </section>
  </>;
}

function Toggle({ label, sub, on, onChange, line, subColor, first = true, testId }: {
  label: string; sub: string; on: boolean; onChange: (v: boolean) => void; line: string; subColor: string; first?: boolean; testId: string;
}) {
  return <div className="flex items-center gap-3 px-4 py-3" style={{ borderTop: first ? "none" : `1px solid ${line}` }}>
    <span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold">{label}</b><span className="text-[13px]" style={{ color: subColor }}>{sub}</span></span>
    <button type="button" role="switch" aria-checked={on} aria-label={label} data-testid={testId} onClick={() => onChange(!on)}
      className="relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors" style={{ background: on ? "#34c759" : "rgba(120,120,128,.32)" }}>
      <span className="absolute top-[2px] h-[27px] w-[27px] rounded-full shadow transition-all" style={{ left: on ? 22 : 2, background: "#ffffff" }} />
    </button>
  </div>;
}

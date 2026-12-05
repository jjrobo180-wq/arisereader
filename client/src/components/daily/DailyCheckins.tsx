// Daily check-ins drawn as rows of LifeHub's task list (data: useDailyCheckins.ts, rules: shared/dailyCheckins.ts).
// A check-in row looks like a to-do: a circle, a title and one line under it, with the plugin it comes from.
// Tapping the row opens it right there in the list to do the thing: type what you ate (Arise's AI works out the
// calories) or snap a photo of it, log a workout, add water, weigh in, take or skip a dose, tick a routine's steps,
// or check off what someone asked for. Nothing opens over the list, and everything is saved to the plugin.
import { useRef, useState, type ReactNode } from "react";
import { BellOff, Camera, Check, ChevronRight, CircleCheck, Droplets, Dumbbell, Flower2, Home, ListChecks, Loader2, Minus, Moon, PersonStanding, Pill, Plus, Repeat, Scale, Settings2, Timer, Trash2, Users, Utensils, Wind, X } from "lucide-react";
import { estimateMeal, shrinkPhoto } from "@/lib/foodLookup";
import { NativeSheet, SheetGroup, SheetRow, SheetSwitch } from "@/components/NativeSheet";
import { SOURCE_NAMES, WORKOUT_TYPES, clock12, daysWords, type Checkin, type CheckinKind, type FoodIn } from "@shared/dailyCheckins";
import type { CustomCheckin } from "@shared/dailySettings";
import type { FoundFood } from "@shared/foodLookup";
import type { DailyApi } from "./useDailyCheckins";

const ICON: Record<CheckinKind, typeof Utensils> = { meal: Utensils, workout: Dumbbell, water: Droplets, weight: Scale, sleep: Moon, fast: Timer, yoga: Flower2, breathe: Wind, stretch: PersonStanding, med: Pill, pill: Pill, habit: Repeat, routine: ListChecks, acct: Users, chore: Home, custom: CircleCheck };
const TINT: Record<CheckinKind, string> = { meal: "#f97316", workout: "#6e5ae0", water: "#0ea5e9", weight: "#14b8a6", sleep: "#6366f1", fast: "#f59e0b", yoga: "#9333ea", breathe: "#0d9488", stretch: "#16a34a", med: "#ec4899", pill: "#ec4899", habit: "#22c55e", routine: "#0d9488", acct: "#0d9488", chore: "#ea580c", custom: "#6e5ae0" };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const pill = "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold transition active:scale-[.97] disabled:opacity-50";
const primary = `${pill} bg-[#6e5ae0] text-white`;
const soft = `${pill} bg-[#f2f2f7] text-slate-800 dark:bg-white/10 dark:text-white`;
const input = "min-h-11 w-full min-w-0 rounded-xl bg-[#f2f2f7] px-3 text-[16px] text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#6e5ae0]/40 dark:bg-white/10 dark:text-white";

/** One check-in as a row of the list. `open` is which row is opened (only one at a time). */
export function CheckinRow({ c, d, open, setOpen, dark = false, focus }: { c: Checkin; d: DailyApi; open: string | null; setOpen: (id: string | null) => void; dark?: boolean;
  /** What a tapped reminder scrolls to (lib/deepLink.ts). */ focus?: string }) {
  const Icon = ICON[c.kind];
  const isOpen = open === c.id;
  const tap = () => setOpen(isOpen ? null : c.id);
  const tick = () => { if (d.toggle(c) === "open") setOpen(c.id); };
  const late = !c.done && !!c.time && c.time < nowHm();
  return (
    <li className={`${dark ? "border-t border-white/10" : "border-t border-slate-100 dark:border-white/10"} first:border-t-0`} data-testid="checkin-row" data-checkin={c.id} data-focus={focus}>
      <div className="flex items-center gap-3 px-4 py-3">
        <label className="relative flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition"
          style={c.done ? { background: "#6e5ae0", borderColor: "#6e5ae0", color: "#fff" } : { borderColor: late ? "#e0a3a3" : dark ? "#5b587a" : "#c9c5dc", color: "transparent" }}>
          <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Done: ${c.title}`} checked={c.done} onChange={tick} data-testid="checkin-tick" />
          <Check className="h-[14px] w-[14px]" />
        </label>
        <button type="button" onClick={tap} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left" data-testid="checkin-open">
          <span className="min-w-0 flex-1">
            <span className={`flex items-center gap-1.5 text-[16px] font-semibold leading-snug ${c.done ? "text-slate-400 line-through" : dark ? "text-white" : "text-slate-900 dark:text-white"}`}>
              <Icon className="h-4 w-4 shrink-0" style={{ color: c.done ? "#94a3b8" : TINT[c.kind] }} aria-hidden="true" /><span className="truncate">{c.title}</span>
            </span>
            <span className={`mt-0.5 block truncate text-[13px] ${dark ? "text-white/60" : "text-slate-500 dark:text-white/60"}`}>
              <span className={late ? "font-semibold text-red-600" : ""}>{c.time ? `${late ? "Late · " : ""}${clock12(c.time)} · ` : ""}</span>{c.detail}
            </span>
            {c.progress && !c.done && <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" aria-hidden="true"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, (c.progress.now / Math.max(1, c.progress.goal)) * 100)}%`, background: TINT[c.kind] }} /></span>}
          </span>
          <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${dark ? "bg-white/10 text-white/70" : "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/60"}`}>{SOURCE_NAMES[c.source]}</span>
          <ChevronRight className={`h-4 w-4 shrink-0 text-slate-300 transition ${isOpen ? "rotate-90" : ""}`} aria-hidden="true" />
        </button>
      </div>
      {isOpen && <div className={`mx-3 mb-3 rounded-2xl p-3 ${dark ? "bg-white/5" : "bg-[#f8f7fd] dark:bg-white/5"}`} data-testid={`checkin-panel-${c.kind}`}><Panel c={c} d={d} close={() => setOpen(null)} /></div>}
    </li>
  );
}
const nowHm = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`; };

function OpenIn({ c, d, label }: { c: Checkin; d: DailyApi; label?: string }) {
  return <button type="button" onClick={() => d.open(c)} className="inline-flex min-h-10 items-center gap-1 px-1 text-[14px] font-semibold text-[#6e5ae0]">{label || `Open ${SOURCE_NAMES[c.source]}`}<ChevronRight className="h-4 w-4" /></button>;
}

function Panel({ c, d, close }: { c: Checkin; d: DailyApi; close: () => void }) {
  switch (c.kind) {
    case "meal": return <MealPanel c={c} d={d} />;
    case "workout": return <WorkoutPanel c={c} d={d} close={close} />;
    case "water": return <WaterPanel c={c} d={d} />;
    case "weight": return <WeightPanel c={c} d={d} close={close} />;
    case "med": case "pill": return <DosePanel c={c} d={d} close={close} />;
    case "routine": return <RoutinePanel c={c} d={d} />;
    case "acct": return <AcctPanel c={c} d={d} close={close} />;
    case "custom": return <CustomPanel c={c} d={d} close={close} />;
    default: return <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={c.done ? soft : primary} onClick={() => { d.toggle(c); close(); }}>{c.done ? "Not done" : "Mark done"}</button>
      <OpenIn c={c} d={d} />
    </div>;
  }
}

/** What you ate: typed ("2 eggs and toast") or a photo; Arise's AI estimates it, you look it over, it goes in Cooked. */
function MealPanel({ c, d }: { c: Checkin; d: DailyApi }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<FoundFood[] | null>(null);
  const [err, setErr] = useState("");
  const photo = useRef<HTMLInputElement>(null);
  const logged = d.fit.foods.filter((f) => f.date === d.date && f.meal === c.meal);
  const recent = d.fit.recentFoods.filter((r) => !logged.some((l) => l.name === r.name)).slice(0, 8);
  const ask = async (words: string, image: string | null) => {
    setBusy(true); setErr(""); setFound(null);
    try { const foods = await estimateMeal(d.token, words, image); if (foods.length) setFound(foods); else setErr("Nothing came back. Add it without calories, or try other words."); }
    catch (e: any) { setErr(e?.message || "That couldn't be worked out right now."); }
    finally { setBusy(false); }
  };
  const add = (foods: FoodIn[]) => { d.logMeal(c, foods); setText(""); setFound(null); setErr(""); };
  const asFood = (f: FoundFood): FoodIn => ({ name: f.brand ? `${f.name} (${f.brand})` : f.name, kcal: f.calories, p: f.protein, c: f.carbs, f: f.fat, serving: f.serving });
  return <div className="space-y-3">
    {logged.length > 0 && <ul className="space-y-1" aria-label={`${c.title} so far`}>{logged.map((f) => (
      <li key={f.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 dark:bg-white/10"><span className="min-w-0 flex-1 truncate text-[15px] font-medium">{f.name}</span><span className="text-[13px] tabular-nums text-slate-500">{fmt(f.kcal * f.servings)} cal</span>
        <button type="button" onClick={() => d.removeFood(f.id)} aria-label={`Take ${f.name} off`} className="-mr-1 grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></li>
    ))}</ul>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void ask(text.trim(), null); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={`What did you have for ${c.title.toLowerCase()}?`} aria-label={`What you had for ${c.title.toLowerCase()}`} className={input} data-testid="checkin-meal-text" />
      <button type="button" onClick={() => photo.current?.click()} aria-label="Take a photo of it" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f2f2f7] text-slate-700 dark:bg-white/10 dark:text-white"><Camera className="h-5 w-5" /></button>
      <button type="submit" disabled={!text.trim() || busy} className={primary} data-testid="checkin-meal-go">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Log"}</button>
      <input ref={photo} type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { void ask(text.trim(), await shrinkPhoto(f)); } catch (x: any) { setErr(x?.message || "That photo couldn't be opened."); } }} />
    </form>
    {busy && <p className="text-[13px] text-slate-500" role="status">Working out the calories…</p>}
    {found && <div className="rounded-xl bg-white p-2 dark:bg-white/10" data-testid="checkin-meal-found">
      <ul>{found.map((f, i) => <li key={`${i}-${f.name}`} className="flex items-center gap-2 px-1 py-1.5 text-[15px]"><span className="min-w-0 flex-1 truncate">{f.name}{f.serving ? <span className="text-slate-500"> · {f.serving}</span> : null}</span><span className="tabular-nums text-slate-500">{fmt(f.calories)} cal</span></li>)}</ul>
      <div className="mt-1 flex flex-wrap gap-2 px-1 pb-1"><button type="button" className={primary} onClick={() => add(found.map(asFood))} data-testid="checkin-meal-add">Add {found.length > 1 ? `all ${found.length}` : "it"} · {fmt(found.reduce((n, f) => n + f.calories, 0))} cal</button><button type="button" className={soft} onClick={() => setFound(null)}>Cancel</button></div>
    </div>}
    {err && <div className="flex flex-wrap items-center gap-2"><p className="text-[13px] text-rose-700" role="alert">{err}</p>{text.trim() && <button type="button" className={soft} onClick={() => add([{ name: text.trim(), kcal: 0 }])}>Add without calories</button>}</div>}
    {!found && recent.length > 0 && <div><p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Again</p>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">{recent.map((r) => <button key={r.name} type="button" onClick={() => add([{ ...r, servings: r.servings }])} className={`${soft} max-w-[14rem]`}><Plus className="h-3.5 w-3.5" /><span className="truncate">{r.name}</span></button>)}</div></div>}
    <div className="flex flex-wrap items-center justify-between gap-2">{!c.done && <button type="button" className="min-h-10 text-[14px] font-semibold text-slate-500" onClick={() => d.toggle(c)}>I ate, skip logging</button>}<OpenIn c={c} d={d} label="Search foods" /></div>
  </div>;
}

function WorkoutPanel({ c, d, close }: { c: Checkin; d: DailyApi; close: () => void }) {
  const [type, setType] = useState<string>("Walk");
  const [mins, setMins] = useState(30);
  const routines = d.fit.routines.slice(0, 4);
  return <div className="space-y-3">
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Kind of workout">{WORKOUT_TYPES.map((t) => <button key={t} type="button" role="radio" aria-checked={type === t} onClick={() => setType(t)} className={type === t ? primary : soft}>{t}</button>)}</div>
    <div className="flex items-center gap-2">
      <button type="button" className="grid h-11 w-11 place-items-center rounded-xl bg-[#f2f2f7] dark:bg-white/10" onClick={() => setMins((m) => Math.max(5, m - 5))} aria-label="5 minutes less"><Minus className="h-4 w-4" /></button>
      <p className="min-w-24 text-center text-[20px] font-bold tabular-nums" aria-live="polite">{mins} min</p>
      <button type="button" className="grid h-11 w-11 place-items-center rounded-xl bg-[#f2f2f7] dark:bg-white/10" onClick={() => setMins((m) => Math.min(300, m + 5))} aria-label="5 minutes more"><Plus className="h-4 w-4" /></button>
      <button type="button" className={`${primary} ml-auto`} onClick={() => { d.logWorkout(type, mins); close(); }} data-testid="checkin-workout-log">Log it</button>
    </div>
    {routines.length > 0 && <div><p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-500">Start one of yours</p><div className="flex flex-wrap gap-1.5">{routines.map((r) => <button key={r.id} type="button" className={soft} onClick={() => d.open(c)}>{r.name}</button>)}</div></div>}
    <div className="flex flex-wrap items-center justify-between gap-2">{!c.done && <button type="button" className="min-h-10 text-[14px] font-semibold text-slate-500" onClick={() => { d.toggle(c); close(); }}>Rest day</button>}<OpenIn c={c} d={d} label="Open workouts" /></div>
  </div>;
}

function WaterPanel({ c, d }: { c: Checkin; d: DailyApi }) {
  const p = c.progress!;
  return <div className="space-y-3">
    <div className="h-2.5 overflow-hidden rounded-full bg-white dark:bg-white/10"><div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${Math.min(100, (p.now / Math.max(1, p.goal)) * 100)}%` }} /></div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} onClick={() => d.addWater(250)} data-testid="checkin-water-add">+ 1 cup <span className="opacity-75">250 ml</span></button>
      <button type="button" className={soft} onClick={() => d.addWater(500)}>+ 500 ml</button>
      {p.now > 0 && <button type="button" className={soft} onClick={() => d.addWater(-250)} aria-label="Take a cup off"><Minus className="h-4 w-4" /></button>}
    </div>
    <p className="text-[13px] text-slate-500">{fmt(p.now)} of {fmt(p.goal)} ml{p.now < p.goal ? ` · ${fmt(p.goal - p.now)} to go` : " · goal reached"}</p>
  </div>;
}

function WeightPanel({ c, d, close }: { c: Checkin; d: DailyApi; close: () => void }) {
  const lb = d.fit.profile.units === "lb";
  const [v, setV] = useState("");
  return <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(v); if (n > 0) { d.logWeight(n); close(); } }}>
    <input type="number" inputMode="decimal" step="0.1" min="20" max="900" value={v} onChange={(e) => setV(e.target.value)} placeholder={lb ? "Weight in lb" : "Weight in kg"} aria-label={`Today's weight in ${lb ? "pounds" : "kilograms"}`} className={input} />
    <button type="submit" disabled={!(Number(v) > 0)} className={primary}>Log</button>
    <OpenIn c={c} d={d} label="Chart" />
  </form>;
}

function DosePanel({ c, d, close }: { c: Checkin; d: DailyApi; close: () => void }) {
  return <div className="flex flex-wrap items-center gap-2">
    {c.done ? <button type="button" className={soft} onClick={() => { d.dose(c, null); close(); }}>Undo</button> : <>
      <button type="button" className={primary} onClick={() => { d.dose(c, "taken"); close(); }} data-testid="checkin-dose-taken">Taken</button>
      <button type="button" className={soft} onClick={() => { d.dose(c, "skipped"); close(); }}>Skip</button></>}
    <OpenIn c={c} d={d} />
  </div>;
}

function RoutinePanel({ c, d }: { c: Checkin; d: DailyApi }) {
  const r = d.family?.routines.find((x) => x.id === c.ref);
  if (!r) return null;
  const doneSteps = r.doneDate === d.date ? r.doneSteps : [];
  return <div className="space-y-1">
    {r.steps.map((st) => { const on = doneSteps.includes(st.id); return (
      <label key={st.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-white px-3 dark:bg-white/10">
        <input type="checkbox" checked={on} onChange={() => d.routineStep(c, st.id, !on)} className="h-5 w-5 accent-[#6e5ae0]" /><span className={`text-[15px] ${on ? "text-slate-400 line-through" : ""}`}>{st.text}</span>
      </label>); })}
    {!r.steps.length && <p className="text-[13px] text-slate-500">No steps yet.</p>}
    <OpenIn c={c} d={d} />
  </div>;
}

function AcctPanel({ c, d, close }: { c: Checkin; d: DailyApi; close: () => void }) {
  return <div className="flex flex-wrap items-center gap-2">
    {!c.done && c.quick && <button type="button" className={primary} onClick={() => { d.toggle(c); close(); }}>Mark done</button>}
    {!c.done && !c.quick && <button type="button" className={primary} onClick={() => d.open(c)}>Do it in Accountability</button>}
    <OpenIn c={c} d={d} />
  </div>;
}

/** A hand-made check-in: tick it (in FamilyHub it says who), change it, or take it away. */
function CustomPanel({ c, d, close }: { c: Checkin; d: DailyApi; close: () => void }) {
  const [editing, setEditing] = useState(false);
  const mine = d.settings.custom.find((x) => x.id === c.ref);
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" className={c.done ? soft : primary} onClick={() => { d.toggle(c); close(); }}>{c.done ? "Not done" : "Mark done"}</button>
    <button type="button" className={soft} onClick={() => setEditing(true)}>Edit</button>
    {mine?.by && d.shared && <span className="text-[13px] text-slate-500">Added by {mine.by}</span>}
    {editing && mine && <CustomEditor d={d} start={mine} onClose={() => setEditing(false)} />}
  </div>;
}

/** Adding or changing a hand-made check-in: what, when, which days. */
export function CustomEditor({ d, start, onClose }: { d: DailyApi; start?: CustomCheckin; onClose: () => void }) {
  const [title, setTitle] = useState(start?.title ?? "");
  const [time, setTime] = useState(start?.time ?? "");
  const [days, setDays] = useState<number[]>(start?.days ?? [0, 1, 2, 3, 4, 5, 6]);
  const [track, setTrack] = useState<string | null>(null);
  const tracker = TRACKERS.find((t) => t.id === track);
  const save = () => {
    if (tracker) {
      // A Health & Fitness check-in: on in the list (and not hidden), at the time picked; it ticks itself off there.
      d.setSettings((x) => ({ ...x, extra: tracker.always ? x.extra : [...new Set([...x.extra, tracker.id])], off: x.off.filter((y) => y !== tracker.id),
        times: time ? { ...x.times, [tracker.id]: time } : x.times }));
      onClose(); return;
    }
    if (!title.trim()) return; d.saveCustom({ id: start?.id, title, time, days }); onClose();
  };
  const ideas = d.shared ? ["Walk the dog", "Feed the pets", "Take out the trash", "Kids' reading time", "Pack lunches", "Water the plants"] : ["Stretch", "Read 10 pages", "Plan tomorrow", "Inbox zero", "Call home", "Take a walk"];
  return <NativeSheet title={start ? "Edit Check-in" : "New Check-in"} onClose={onClose} onDone={save} doneLabel={start ? "Done" : "Add"} doneDisabled={!tracker && !title.trim()} testId="custom-checkin-editor">
    {!start && d.on.cooked && <SheetGroup caption="Track from Health & Fitness" note={tracker ? `${tracker.label} shows in your list every day and ticks itself off when you do it in Health & Fitness.` : "These tick themselves off when you do them in Health & Fitness."}>
      <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-5" role="radiogroup" aria-label="Track from Health & Fitness" data-testid="checkin-trackers">
        {TRACKERS.map((t) => { const on = track === t.id; const I = t.icon; return <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => { setTrack(on ? null : t.id); if (!on) { setTitle(""); setTime(d.settings.times[t.id] || ""); } }}
          className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[12.5px] font-semibold transition ${on ? "bg-[#6e5ae0] text-white" : "bg-[#f2f2f7] text-slate-700 dark:bg-white/10 dark:text-white"}`} data-testid={`checkin-track-${t.id.split(":")[1]}`}>
          <span className="grid h-8 w-8 place-items-center rounded-full text-white" style={{ background: on ? "rgba(255,255,255,.25)" : t.color }}><I className="h-4 w-4" /></span>{t.label}</button>; })}
      </div>
    </SheetGroup>}
    {!tracker && <>
    <SheetGroup note={d.shared ? "Everyone in the family sees it in Tasks each day, and anyone can tick it off. It says who did." : "It shows in Tasks on the days you pick, and ticks off like a to-do."}>
      <div className="px-4 py-3"><input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={d.shared ? "Walk the dog" : "Stretch"} aria-label="Check-in" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } }}
        className="block w-full bg-transparent text-[17px] font-semibold outline-none placeholder:text-slate-400" data-testid="custom-checkin-title" /></div>
    </SheetGroup>
    {!start && <div className="mt-3 flex flex-wrap gap-1.5 px-1">{ideas.map((x) => <button key={x} type="button" className="min-h-9 rounded-full bg-white px-3 text-[14px] font-medium text-slate-700 dark:bg-white/10 dark:text-white" onClick={() => setTitle(x)}>{x}</button>)}</div>}
    </>}
    <SheetGroup>
      <SheetRow label="Time" sub={time ? clock12(time) : undefined} right={<SheetSwitch on={!!time} label="At a time" onChange={(on) => setTime(on ? "08:00" : "")} />}>
        {time && <input type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} className="min-h-10 w-full rounded-[10px] bg-[#f2f2f7] px-3 text-[16px] outline-none dark:bg-white/10" />}
      </SheetRow>
      {!tracker && <>
      <SheetRow label="Days" sub={daysWords(days)}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days">{[1, 2, 3, 4, 5, 6, 0].map((x) => { const on = days.includes(x); return <button key={x} type="button" aria-pressed={on} onClick={() => setDays(on ? (days.length > 1 ? days.filter((y) => y !== x) : days) : [...days, x])}
          className={`h-9 w-11 rounded-full text-[14px] font-semibold ${on ? "bg-[#6e5ae0] text-white" : "bg-[#f2f2f7] text-slate-700 dark:bg-white/10 dark:text-white"}`}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][x]}</button>; })}</div>
      </SheetRow>
      </>}
    </SheetGroup>
    {start && <SheetGroup><button type="button" onClick={() => { d.removeCustom(start.id); onClose(); }} className="flex min-h-[44px] w-full items-center justify-center gap-2 text-[17px] text-[#ff3b30]"><Trash2 className="h-4 w-4" />Delete Check-in</button></SheetGroup>}
  </NativeSheet>;
}

/* ---------------- settings ---------------- */

const TIMED: CheckinKind[] = ["meal", "workout", "weight", "sleep", "habit", "routine", "water", "fast", "yoga", "breathe", "stretch", "chore"];
const EXTRAS: { id: string; label: string; sub: string }[] = [
  { id: "cooked:snack", label: "Snack", sub: "A snack row each day" },
  { id: "cooked:weight", label: "Weigh in", sub: "A weigh-in row each day" },
  { id: "cooked:sleep", label: "Sleep", sub: "Log last night's sleep each morning" },
  { id: "cooked:yoga", label: "Yoga", sub: "Ticks off when you do a yoga flow" },
  { id: "cooked:breathe", label: "Breathe or meditate", sub: "Ticks off after a breathing or meditation session" },
  { id: "cooked:stretch", label: "Stretch", sub: "Ticks off after a mobility routine" },
  { id: "cooked:fast", label: "Fasting", sub: "Ticks off when you finish a fast" },
];
/** What the New Check-in pop-up offers from Health & Fitness (Nov 25, 2026): each one ticks itself off there.
 *  Water and workouts are always in the list, so tapping them just turns them back on if they were hidden. */
const TRACKERS: { id: string; label: string; icon: typeof Utensils; color: string; always?: boolean }[] = [
  { id: "cooked:yoga", label: "Yoga", icon: Flower2, color: "#9333ea" },
  { id: "cooked:water", label: "Water", icon: Droplets, color: "#0ea5e9", always: true },
  { id: "cooked:sleep", label: "Sleep", icon: Moon, color: "#6366f1" },
  { id: "cooked:breathe", label: "Breathe", icon: Wind, color: "#0d9488" },
  { id: "cooked:stretch", label: "Stretch", icon: PersonStanding, color: "#16a34a" },
  { id: "cooked:workout", label: "Workout", icon: Dumbbell, color: "#6e5ae0", always: true },
  { id: "cooked:weight", label: "Weigh in", icon: Scale, color: "#14b8a6" },
  { id: "cooked:fast", label: "Fasting", icon: Timer, color: "#f59e0b" },
  { id: "cooked:snack", label: "Snack", icon: Utensils, color: "#f97316" },
];

/** Which check-ins show, their times and which ones remind, laid out like iPhone Settings. */
export function DailySettingsSheet({ d, onClose }: { d: DailyApi; onClose: () => void }) {
  const s = d.settings;
  const set = d.setSettings;
  const toggleIn = (key: "off" | "mute" | "extra", id: string, on: boolean) => set((x) => ({ ...x, [key]: on ? [...new Set([...x[key], id])] : x[key].filter((y) => y !== id) }));
  const [editing, setEditing] = useState<CustomCheckin | "new" | null>(null);
  const bySource = new Map<string, Checkin[]>();
  for (const c of d.all) { if (c.kind === "custom") continue; const k = SOURCE_NAMES[c.source]; bySource.set(k, [...(bySource.get(k) || []), c]); }
  return <NativeSheet title="Check-ins" onClose={onClose} cancelLabel="" doneLabel="Done" testId="daily-settings">
    <SheetGroup note={d.shared ? "The family's daily things (your own check-ins, chores, habits, routines and pills) sit in FamilyHub's task list for everyone. Anyone can tick one off, and it says who did." : "Your plugins' daily things (meals, workouts, water, medicines, habits, routines and what someone asked you to do) sit in your task list, and tick themselves when you do them anywhere."}>
      <SheetRow icon={<ListChecks />} color="#6e5ae0" label="Show in Tasks" right={<SheetSwitch on={s.on} label="Show check-ins in Tasks" onChange={(on) => set((x) => ({ ...x, on }))} testId="daily-on" />} />
      {<SheetRow icon={<BellOff />} color="#ff3b30" label={d.shared ? "Remind the family" : "Remind me"} sub={s.remind ? (d.shared ? "Everyone gets each one at its time, until someone ticks it off" : "At each check-in's time, until it's done") : undefined} right={<SheetSwitch on={s.remind} label="Remind me" onChange={(remind) => set((x) => ({ ...x, remind }))} testId="daily-remind" />} />}
    </SheetGroup>
    {s.on && <>
      <SheetGroup caption={d.shared ? "The family's check-ins" : "Your own check-ins"} note={d.shared ? "Anyone in the family can add, change and tick these." : undefined}>
        {s.custom.map((x) => <SheetRow key={x.id} icon={d.shared ? <Users /> : <CircleCheck />} color="#6e5ae0" label={x.title} sub={[daysWords(x.days), x.time ? clock12(x.time) : ""].filter(Boolean).join(" · ")} onClick={() => setEditing(x)} />)}
        <SheetRow icon={<Plus />} color="#34c759" label={<span className="text-[#6e5ae0]">New Check-in</span>} onClick={() => setEditing("new")} testId="daily-add-custom" />
      </SheetGroup>
      {d.on.cooked && <SheetGroup caption="Add more from Health & Fitness">{EXTRAS.map((e) => <SheetRow key={e.id} label={e.label} sub={e.sub} right={<SheetSwitch on={s.extra.includes(e.id)} label={e.label} onChange={(on) => toggleIn("extra", e.id, on)} />} />)}</SheetGroup>}
      {[...bySource.entries()].map(([source, list]) => (
        <SheetGroup key={source} caption={source}>{list.map((c) => {
          const Icon = ICON[c.kind];
          const canTime = TIMED.includes(c.kind);
          return <SheetRow key={c.id} icon={<Icon />} color={TINT[c.kind]} label={c.title}
            right={<span className="flex items-center gap-2">
              {canTime && <input type="time" aria-label={`Time for ${c.title}`} value={s.times[c.id] || c.time || ""} onChange={(e) => set((x) => { const times = { ...x.times }; if (e.target.value) times[c.id] = e.target.value; else delete times[c.id]; return { ...x, times }; })} className="min-h-9 w-[6.5rem] rounded-lg bg-[#f2f2f7] px-2 text-[15px] outline-none dark:bg-white/10" />}
              {s.remind && (c.time || c.kind === "chore") && canTime && c.kind !== "water" && <button type="button" aria-pressed={!s.mute.includes(c.id)} aria-label={`${s.mute.includes(c.id) ? "Turn on" : "Turn off"} the reminder for ${c.title}`} onClick={() => toggleIn("mute", c.id, !s.mute.includes(c.id))} className={`grid h-9 w-9 place-items-center rounded-lg ${s.mute.includes(c.id) ? "text-slate-300" : "text-[#6e5ae0]"}`}>{s.mute.includes(c.id) ? <BellOff className="h-4 w-4" /> : <BellIcon />}</button>}
              <SheetSwitch on={!s.off.includes(c.id)} label={`Show ${c.title}`} onChange={(on) => toggleIn("off", c.id, !on)} />
            </span>} />;
        })}</SheetGroup>
      ))}
      {!bySource.size && <SheetGroup note={d.shared ? "Chores, habits, routines and pills added to FamilyHub show up here for everyone too." : "Add Arise Health & Fitness, Habits, Routines, Pills, Chores or Accountability from the Plugin Store, and their daily things show up here."}><SheetRow label="Nothing from plugins yet" /></SheetGroup>}
    </>}
    {editing && <CustomEditor d={d} start={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
  </NativeSheet>;
}
const BellIcon = () => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;

/** For looks that don't mix check-ins into their own sections: one card of them, above or below the to-dos. */
export function DailySection({ d, dark = false, header }: { d: DailyApi; dark?: boolean; header?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  if (!d.settings.on) return null;
  return <section className={`overflow-hidden rounded-3xl ${dark ? "bg-white/5" : "bg-white shadow-[0_1px_3px_#1d1b330f] ring-1 ring-slate-100 dark:bg-[#151325] dark:ring-white/10"}`} aria-label="Your day" data-testid="daily-section">
    <div className="flex items-center gap-2 px-4 pt-3">
      <h3 className={`text-[13px] font-extrabold ${dark ? "text-white/60" : "text-slate-500"}`}>{header ?? (d.shared ? "The family's day" : "Your day")} <span className="tabular-nums">· {d.done} of {d.total}</span></h3>
      <DailySettingsButton d={d} open={settings} setOpen={setSettings} dark={dark} />
    </div>
    {d.items.length ? <ul>{d.items.map((c) => <CheckinRow key={c.id} c={c} d={d} open={open} setOpen={setOpen} dark={dark} focus={`checkin:${c.id}`} />)}</ul>
      : <p className={`px-4 pb-4 pt-2 text-[14px] ${dark ? "text-white/60" : "text-slate-500"}`}>{d.shared ? "Add the family's daily things (walk the dog, pack lunches) and anyone can tick them off." : "Nothing to check in today. Add one with Add."}</p>}
  </section>;
}

export function DailySettingsButton({ d, open, setOpen, dark = false }: { d: DailyApi; open: boolean; setOpen: (o: boolean) => void; dark?: boolean }) {
  const [adding, setAdding] = useState(false);
  return <>
    <button type="button" onClick={() => setAdding(true)} aria-label="Add a check-in" className={`ml-auto inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold ${dark ? "text-white/70 hover:bg-white/10" : "text-[#5b47d6] hover:bg-[#f4f2ff]"}`} data-testid="daily-add"><Plus className="h-4 w-4" />Add</button>
    {adding && <CustomEditor d={d} onClose={() => setAdding(false)} />}
    <button type="button" onClick={() => setOpen(true)} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold ${dark ? "text-white/70 hover:bg-white/10" : "text-[#5b47d6] hover:bg-[#f4f2ff]"}`} data-testid="daily-settings-open"><Settings2 className="h-4 w-4" />Check-ins</button>
    {open && <DailySettingsSheet d={d} onClose={() => setOpen(false)} />}
  </>;
}

/** The Tasks designs show check-ins as rows of the to-do list (Dec 5, 2026): tapping one opens it here to log it,
 *  with Add and Check-ins (the settings) at the top, since the separate "Your day" box is gone there. */
export function CheckinSheet({ d, id, onClose }: { d: DailyApi; id: string; onClose: () => void }) {
  const [settings, setSettings] = useState(false);
  const c = d.items.find((x) => x.id === id);
  if (!c) return null;
  return <NativeSheet title={c.title} onClose={onClose} cancelLabel="" doneLabel="Done" testId="checkin-sheet">
    <div className="flex items-center gap-2 pb-2"><span className="text-[13px] font-bold text-slate-500">{d.shared ? "The family's day" : "Your day"} · {d.done} of {d.total}</span>
      <DailySettingsButton d={d} open={settings} setOpen={setSettings} /></div>
    <ul className="overflow-hidden rounded-2xl bg-white dark:bg-white/5"><CheckinRow c={c} d={d} open={c.id} setOpen={(o) => { if (!o) onClose(); }} /></ul>
  </NativeSheet>;
}

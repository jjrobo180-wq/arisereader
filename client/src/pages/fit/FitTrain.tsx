// Cooked training: the exercise library, the live workout (sets, rest timer, records, what to lift
// next time), programs, routines and history.
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, ChevronRight, ClipboardList, Clock3, Dumbbell, Flame, History, MapPin, Minus, Pause, Play, PlayCircle, Plus, ScanEye, ScanLine, Search, Sparkles, Timer, Trash2, Trophy } from "lucide-react";
import {
  CATALOG, CATALOG_BY_ID, PROGRAMS, PROGRAM_BY_ID, dayKey, e1rm, fromKg, lastTime, newRecords, nextProgramDay, nextTime, pauseProgram, plates, records, repRange, runningProgram, startProgram, templateAfterWorkout, uid,
  type FitData, type FitExercise, type Program, type Routine, type Units, type Workout,
} from "@shared/fit";
import { videoFor } from "@shared/fitVideos";
import { enteredOneRm, workingWeight } from "@shared/fitMaxes";
import { TemplateEditor, startTemplate, templateFrom } from "./FitMaxes";
import { SESSION_BY_ID, nextC25K, sessionMins, sessionsIn, type Session, type SessionCategory } from "@shared/fitSessions";
import { BodyMap } from "./FitBody";
import { SmartWorkoutCard } from "./FitSmart";
import { programArt, type ArtKind } from "./fitArt";
import { SessionPlayer } from "./FitSession";
import { OutdoorHub } from "./FitRun";
import { FormCheck } from "./FitForm";
import { OverallStats } from "./FitStats";
import { ReadyCheck } from "./FitReady";
import { RestTimer, restFullPref, restSounds, setRestFullPref, useRestSounds } from "./FitRest";
import { formLiftFor } from "@shared/fitForm";
import { prescription } from "@shared/fitRecovery";
import { Debrief, GymSheet, ScanMachine, SwapSheet } from "./FitGym";
import { gymLabel } from "@shared/fitGym";
import { saveMindful, saveToHealth } from "./fitNative";
import type { LibraryExercise, Update } from "./fitStore";
import { CoverCard, VideoPlayer, VideoThumb } from "./FitVideo";
import { ProgramBrowser, ProgramNow } from "./FitProgramList";
import { DaysSheet, daysLine } from "./FitProgramDays";
import { fmtReps, programTag } from "@shared/fitPrograms";
import { PlusTag, usePlus } from "./FitPlus";
import { Btn, C, Card, Chips, FitPlainCtx, Sheet, Spark, Title, fmtDur, fmtNum, glowBg, inputCls, inputStyle, display, stagger, Layer, font, haptic} from "./fitUi";

export const libraryFallback = (): LibraryExercise[] => CATALOG.map((e) => ({ ...e, images: [], source: "arise" as const }));
/** Saves a finished guided session to history (and its calories, or mindful minutes, to Apple Health). */
export function logSession(update: Update, x: Session, secs: number) {
  const end = new Date(), start = new Date(Date.now() - secs * 1000);
  if (x.category === "meditation") saveMindful(start, end);
  else saveToHealth("calories", Math.round((secs / 60) * ({ hiit: 11, c25k: 9, yoga: 3.5, meditation: 0, mobility: 2.5 } as const)[x.category]), start);
  update((d) => ({ ...d, workouts: [...d.workouts, { id: uid(), date: end.toISOString(), name: x.name, programId: x.category === "c25k" ? "c25k" : `session-${x.category}`, dayId: x.id, secs, exercises: [] }] }));
}
const MUSCLES = ["all", "chest", "back", "shoulders", "biceps", "triceps", "abs", "quads", "hamstrings", "glutes", "calves", "full body", "cardio"] as const;
const EQUIP = ["any", "barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band"] as const;
const ACTIVE = "arise-fit-active";

/** The exercise's photos, cross-fading between positions so the movement shows. */
export function Demo({ ex, size = "lg" }: { ex: LibraryExercise; size?: "sm" | "lg" }) {
  const [i, setI] = useState(0);
  const video = size === "sm" && !!videoFor(ex.id);
  useEffect(() => {
    if (video || ex.images.length < 2 || size === "sm") return;
    const t = window.setInterval(() => setI((x) => (x + 1) % ex.images.length), 1100);
    return () => window.clearInterval(t);
  }, [ex.images.length, size]);
  if (video) return <VideoThumb exId={ex.id} />;
  const box = size === "sm" ? "h-14 w-14 rounded-[10px]" : "aspect-[4/3] w-full rounded-[14px]";
  if (!ex.images.length) return <div className={`${box} grid shrink-0 place-items-center`} style={{ background: `linear-gradient(150deg, ${C.card2}, #24243a)` }} aria-hidden>
    <Dumbbell className={size === "sm" ? "h-6 w-6" : "h-14 w-14"} style={{ color: C.lime }} />
  </div>;
  return <div className={`${box} relative shrink-0 overflow-hidden bg-white`} aria-label={`${ex.name} demonstration`} role="img">
    {ex.images.map((im, k) => <img key={im.url} src={im.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain transition-opacity duration-500" style={{ opacity: k === i ? 1 : 0 }} />)}
  </div>;
}

export function ExerciseDetail({ ex, data, onClose, onAdd }: { ex: LibraryExercise; data: FitData; onClose: () => void; onAdd?: () => void }) {
  const u = data.profile.units;
  const history = useMemo(() => data.workouts.filter((w) => w.exercises.some((e) => e.exId === ex.id)).map((w) => {
    const e = w.exercises.find((x) => x.exId === ex.id)!;
    return { date: w.date, best: Math.max(0, ...e.sets.filter((s) => s.done && !s.warm).map((s) => e1rm(s.weight, s.reps))), sets: e.sets.filter((s) => s.done) };
  }), [data.workouts, ex.id]);
  const rec = records(data.workouts).get(ex.id);
  return <Sheet title={ex.name} onClose={onClose} testId="fit-exercise" tall footer={onAdd ? <Btn onClick={onAdd} className="w-full" testId="fit-exercise-add"><Plus className="h-5 w-5" />Add to workout</Btn> : undefined}>
    {videoFor(ex.id) ? <VideoPlayer exId={ex.id} name={ex.name} /> : <><Demo ex={ex} /><VideoPlayer exId={ex.id} name={ex.name} className="mt-3" /></>}
    {!videoFor(ex.id) && ex.images[0] && <p className="mt-2 text-[11px]" style={{ color: C.dim }}>Photos: {[...new Set(ex.images.map((i) => i.credit))].join(", ")} · {ex.images[0].license} · via wger.de</p>}
    <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
      <span className="rounded-full px-3 py-1 font-semibold capitalize" style={{ background: C.card2, color: C.lime }}>{ex.muscle}</span>
      {ex.also.map((m) => <span key={m} className="rounded-full px-3 py-1 capitalize" style={{ background: C.card2 }}>{m}</span>)}
      <span className="rounded-full px-3 py-1 capitalize" style={{ background: C.card2 }}>{ex.equipment}</span>
    </div>
    {ex.cues.length > 0 && <><Title>How to do it</Title><Card><ol className="space-y-2.5">{ex.cues.map((c, k) => <li key={k} className="flex gap-3 text-[15px] leading-snug"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold" style={{ background: C.lime, color: "var(--fit-on-accent)" }}>{k + 1}</span>{c}</li>)}</ol></Card></>}
    {rec && <><Title>Your records</Title><div className="grid grid-cols-3 gap-2">
      <Card className="!p-3"><p className="text-[11px]" style={{ color: C.dim }}>Est. 1-rep max</p><p className="text-[20px] font-bold">{fmtNum(rec.e1rm)}<span className="text-[12px]" style={{ color: C.dim }}> {u}</span></p></Card>
      <Card className="!p-3"><p className="text-[11px]" style={{ color: C.dim }}>Heaviest</p><p className="text-[20px] font-bold">{fmtNum(rec.weight)}<span className="text-[12px]" style={{ color: C.dim }}> ×{rec.reps}</span></p></Card>
      <Card className="!p-3"><p className="text-[11px]" style={{ color: C.dim }}>Best volume</p><p className="text-[20px] font-bold">{fmtNum(rec.volume)}</p></Card>
    </div></>}
    {history.length > 1 && <><Title>Progress</Title><Card><Spark points={history.filter((h) => h.best).map((h) => ({ x: h.date.slice(5, 10), y: h.best }))} label={(y) => `${Math.round(y)} ${u}`} /></Card></>}
    {history.length > 0 && <><Title>History</Title><div className="space-y-2">{history.slice(-8).reverse().map((h) => <Card key={h.date} className="!p-3">
      <p className="text-[13px] font-semibold">{new Date(h.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</p>
      <p className="mt-0.5 text-[13px]" style={{ color: C.dim }}>{h.sets.map((s) => `${fmtNum(s.weight)}×${s.reps}`).join("  ·  ")}</p>
    </Card>)}</div></>}
  </Sheet>;
}

export function Library({ list, data, onClose, onPick, title = "Exercises" }: { list: LibraryExercise[]; data: FitData; onClose: () => void; onPick?: (e: LibraryExercise) => void; title?: string }) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<(typeof MUSCLES)[number]>("all");
  const [equip, setEquip] = useState<(typeof EQUIP)[number]>("any");
  const [videosOnly, setVideosOnly] = useState(false);
  const [open, setOpen] = useState<LibraryExercise | null>(null);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return list.filter((e) => (muscle === "all" || e.muscle === muscle || e.also.includes(muscle as never)) && (equip === "any" || e.equipment === equip) && (!t || e.name.toLowerCase().includes(t)) && (!videosOnly || !!videoFor(e.id)))
      .sort((a, b) => Number(b.source === "arise") - Number(a.source === "arise") || a.name.localeCompare(b.name)).slice(0, 300);
  }, [list, q, muscle, equip, videosOnly]);
  return <Sheet title={title} onClose={onClose} testId="fit-library" tall top={<div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: C.dim }} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${list.length} exercises`} className={`${inputCls} pl-10`} style={inputStyle} data-testid="fit-library-search" /></div>}>
    <div className="space-y-2 pt-3">
      <Chips label="Muscle" value={muscle} onChange={setMuscle} items={MUSCLES.map((m) => ({ id: m, label: m === "all" ? "All muscles" : m[0].toUpperCase() + m.slice(1) }))} />
      <Chips label="Equipment" value={equip} onChange={setEquip} items={EQUIP.map((m) => ({ id: m, label: m === "any" ? "Any equipment" : m[0].toUpperCase() + m.slice(1) }))} />
    </div>
    <div className="mb-2 mt-3 flex items-center justify-between">
      <p className="text-[12px]" style={{ color: C.dim }}>{shown.length === 300 ? "300+" : shown.length} exercises</p>
      <button type="button" onClick={() => setVideosOnly((v) => !v)} aria-pressed={videosOnly} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold" style={videosOnly ? { background: C.lime, color: "var(--fit-on-accent)" } : { background: C.card, color: C.text }} data-testid="fit-videos-only"><PlayCircle className="h-4 w-4" />With video</button>
    </div>
    <ul className="space-y-2">{shown.map((e) => <li key={e.id}>
      <div className="flex items-center gap-3 rounded-[12px] p-2" style={{ background: C.card }}>
        <button type="button" onClick={() => setOpen(e)} className="flex min-w-0 flex-1 items-center gap-3 text-left" data-testid={`fit-ex-${e.id}`}>
          <Demo ex={e} size="sm" />
          <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{e.name}</span><span className="block truncate text-[12px] capitalize" style={{ color: C.dim }}>{e.muscle} · {e.equipment}</span>{videoFor(e.id) && <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold" style={{ color: C.lime }}><PlayCircle className="h-3 w-3" />How-to video</span>}</span>
        </button>
        {onPick && <button type="button" onClick={() => onPick(e)} aria-label={`Add ${e.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: C.lime, color: "var(--fit-on-accent)" }}><Plus className="h-5 w-5" /></button>}
      </div>
    </li>)}</ul>
    {open && <ExerciseDetail ex={open} data={data} onClose={() => setOpen(null)} onAdd={onPick ? () => { onPick(open); setOpen(null); } : undefined} />}
  </Sheet>;
}

// ——— The live workout ——————————————————————————————————————————————————————————————————————————

/** `pausedMs`: time spent paused so far; `pausedAt`: when the current pause began (unset while going).
 *  Both are saved with the workout, so a pause survives closing the app. */
export type Active = { id: string; name: string; started: number; programId?: string; dayId?: string; /** The template it was started from (FitMaxes.tsx). */ routineId?: string; /** 2 and up when this is the rest of a workout that was split (shared/fitVacation.ts). */ part?: number; exercises: FitExercise[]; pausedMs?: number; pausedAt?: number | null;
  /** The pre-workout check-in, once answered or skipped (FitReady.tsx). */ checked?: boolean; check?: Workout["check"] };
/** Seconds of actual workout: from the start, leaving out any time paused. */
export const workoutSecs = (a: Pick<Active, "started" | "pausedMs" | "pausedAt">, now: number) => Math.max(0, ((a.pausedAt ?? now) - a.started - (a.pausedMs ?? 0)) / 1000);
export const readActive = (): Active | null => { try { return JSON.parse(localStorage.getItem(ACTIVE) || "null"); } catch { return null; } };
const saveActive = (a: Active | null) => { try { if (a) localStorage.setItem(ACTIVE, JSON.stringify(a)); else localStorage.removeItem(ACTIVE); } catch { /* kept in memory */ } };

/** A new workout's exercises, with the weight to start at filled in: the template's own weight if it
 *  has one, else what to lift after last time, else a working weight from their max (shared/fitMaxes.ts). */
export function planned(data: FitData, items: { exId: string; name?: string; sets: number; reps: string; rest: number; weight?: number; note?: string }[], list: LibraryExercise[]): FitExercise[] {
  return items.map((it) => {
    const ex = list.find((e) => e.id === it.exId) ?? CATALOG_BY_ID.get(it.exId);
    const last = lastTime(data.workouts, it.exId);
    const sug = nextTime(last, it.reps, data.profile.units, !!ex?.lower);
    const { hi, secs } = repRange(it.reps);
    const fromMax = workingWeight(enteredOneRm(data.maxes ?? [], it.exId, data.profile.units), hi === 99 ? 8 : hi, data.profile.units);
    const weight = it.weight && it.weight > 0 ? it.weight : sug?.weight ?? fromMax;
    return { exId: it.exId, name: it.name || ex?.name || it.exId, rest: it.rest, target: it.reps, ...(it.note ? { note: it.note } : {}),
      sets: Array.from({ length: it.sets }, () => ({ reps: secs ? secs : hi === 99 ? 0 : hi, weight, done: false })) };
  });
}

export function startWorkout(a: Omit<Active, "id" | "started">): Active { const w = { ...a, id: uid(), started: Date.now() }; saveActive(w); return w; }

/** The after-workout report: right after finishing, and again any time from History. */
export function WorkoutReport({ w, prs, data, update, onClose, closeLabel = "Done" }: { w: Workout; prs: ReturnType<typeof newRecords>; data: FitData; update: Update; onClose: () => void; closeLabel?: string }) {
  const saved = data.workouts.find((x) => x.id === w.id)?.note ?? w.note ?? "";
  const saveNote = (v: string) => { const t = v.trim().slice(0, 500); update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? { ...x, ...(t ? { note: t } : { note: undefined }) } : x)) })); };
  const { plus, ask } = usePlus();
  const u = data.profile.units;
  const vol = w.exercises.reduce((t, e) => t + e.sets.reduce((x, s) => x + s.reps * s.weight, 0), 0);
  const top = prs[0];
  const c = w.check;
  return <Layer><div className="fixed inset-0 z-[80] flex flex-col overflow-y-auto px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(20px,var(--sat,env(safe-area-inset-top,0px)))]" style={{ background: glowBg, backgroundColor: C.bg, color: C.text, ...font }} role="dialog" aria-modal="true" aria-label="Workout report" data-testid="fit-summary">
    <div className="flex flex-col items-center pt-4 text-center">
      <div className="fit-pop grid h-[84px] w-[84px] place-items-center rounded-full" style={{ background: C.lime, boxShadow: "0 0 50px rgba(var(--fit-accent-rgb),.5)" }}><Trophy className="h-[42px] w-[42px]" style={{ color: "var(--fit-on-accent)" }} /></div>
      <h2 className="fit-in mt-4 text-[52px] leading-none" style={{ ...display, animationDelay: ".2s" }}>Done.</h2>
      <p className="fit-in mt-1.5 text-[15px]" style={{ color: C.steel, animationDelay: ".3s" }}>{top ? `New record: ${top.name} ${fmtNum(top.value)} ${u}` : w.name}</p>
      <p className="text-[12.5px]" style={{ color: C.dim }}>{new Date(w.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</p>
      <div className="mt-4 grid w-full grid-cols-3 gap-2 text-center">
        <Card className="!p-3" style={stagger(0, 0, 0.4)}><p className="text-[26px] leading-none tabular-nums" style={display}>{fmtDur(w.secs)}</p><p className="mt-1 text-[11px] uppercase" style={{ color: C.dim }}>Time</p></Card>
        <Card className="!p-3" style={stagger(0, 0, 0.48)}><p className="text-[26px] leading-none tabular-nums" style={display}>{fmtNum(vol)}</p><p className="mt-1 text-[11px] uppercase" style={{ color: C.dim }}>{u} lifted</p></Card>
        <Card className="!p-3" style={stagger(0, 0, 0.56)}><p className="text-[26px] leading-none tabular-nums" style={display}>{w.exercises.reduce((t, e) => t + e.sets.length, 0)}</p><p className="mt-1 text-[11px] uppercase" style={{ color: C.dim }}>Sets</p></Card>
      </div>
      {c && <div className="mt-2 flex w-full flex-wrap justify-center gap-1.5 text-[12px] font-semibold" data-testid="fit-summary-check">
        <span className="rounded-full px-2.5 py-1" style={{ background: C.card2 }}>Ready {c.ready}</span>
        {c.adapted && <span className="rounded-full px-2.5 py-1" style={{ background: C.tint, color: C.lime }}>Ready Mode</span>}
        <span className="rounded-full px-2.5 py-1" style={{ background: C.card2 }}>{c.food === "meal" ? "After a meal" : c.food === "snack" ? "After a snack" : "Fasted"}</span>
        {c.stim !== "none" && <span className="rounded-full px-2.5 py-1" style={{ background: C.card2 }}>{c.stim === "coffee" ? "Coffee" : "Pre-workout"}</span>}
        {c.stretched && <span className="rounded-full px-2.5 py-1" style={{ background: C.card2 }}>Warmed up</span>}
      </div>}
    </div>
    <section className="mt-8 mb-2" aria-label="Workout reflection" data-testid="fit-workout-reflection">
      <h2 className="mb-3 px-1 text-[13px] tracking-[.16em]" style={{ ...display, color: C.dim }}>How did it go?</h2>
      <textarea defaultValue={saved} maxLength={500} rows={4}
        placeholder="What felt strong? Anything sore? Weights to change next time…"
        className="block w-full min-h-[136px] resize-y rounded-[14px] border px-4 py-3.5 text-[16px] leading-[1.5] outline-none focus:ring-2"
        style={{ ...inputStyle, height: 136, minHeight: 136, maxHeight: 280, borderColor: C.line, boxSizing: "border-box", WebkitAppearance: "none", overflowY: "auto" }}
        aria-label="Workout notes" onBlur={(e) => saveNote(e.target.value)} data-testid="fit-workout-note" />
    </section>
    {prs.length > 0 && <><Title>New records</Title><div className="space-y-2">{prs.map((p, k) => <Card key={p.exId + p.kind} className="flex items-center gap-3 !p-3" style={stagger(k, 0.08, 0.6)}><Trophy className="h-6 w-6" style={{ color: C.orange }} />
      <div><p className="font-semibold">{p.name}</p><p className="text-[13px]" style={{ color: C.dim }}>{p.kind === "e1rm" ? `Est. 1-rep max ${fmtNum(p.value)} ${u}` : p.kind === "weight" ? `Heaviest ${fmtNum(p.value)} ${u}` : `Most volume ${fmtNum(p.value)} ${u}`}</p></div></Card>)}</div></>}
    {plus ? <Debrief w={w} data={data} /> : <Card className="mt-6 !p-4" onClick={() => ask("debrief")} testId="fit-debrief-locked">
      <p className="text-[20px] leading-none" style={display}>Your after-workout report<PlusTag /></p>
      <p className="mt-1.5 text-[14px]" style={{ color: C.steel }}>See when you'll be sore, how much protein and carbs to eat and by when, water, and facts on creatine and pre-workout.</p></Card>}
    <Btn onClick={onClose} className="mt-8 w-full !min-h-[52px] !text-[19px]" testId="fit-summary-done">{closeLabel}</Btn>
  </div></Layer>;
}

export function LiveWorkout({ active, setActive, data, update, list, say }: { active: Active; setActive: (a: Active | null) => void; data: FitData; update: Update; list: LibraryExercise[]; say: (m: string) => void }) {
  const { plus, ask } = usePlus();
  const u: Units = data.profile.units;
  const [now, setNow] = useState(Date.now());
  const [rest, setRestRaw] = useState<{ until: number; total: number } | null>(null);
  const [restFull, setRestFull] = useState(restFullPref);
  // Starting a rest opens the big timer (unless it was shrunk last time); stopping closes it.
  const setRest: typeof setRestRaw = (v) => { if (typeof v !== "function" && v && !rest) { setRestFull(restFullPref()); restSounds.unlock(); } setRestRaw(v); };
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState<LibraryExercise | null>(null);
  const [plateFor, setPlateFor] = useState<number | null>(null);
  const [done, setDone] = useState<null | { w: Workout; prs: ReturnType<typeof newRecords> }>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [camFor, setCamFor] = useState<number | null>(null);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, []);
  const set = (fn: (a: Active) => Active) => { const n = fn(active); saveActive(n); setActive(n); };
  const paused = active.pausedAt != null;
  // While paused the rest timer stands still: `rest.until` is moved on by the pause when it ends.
  const left = rest ? Math.max(0, Math.ceil((rest.until - (paused ? active.pausedAt! : now)) / 1000)) : 0;
  const pause = () => { if (paused) return; set((a) => ({ ...a, pausedAt: Date.now() })); haptic("medium"); say("Workout paused"); };
  const resume = () => {
    if (!paused) return;
    const gap = Date.now() - active.pausedAt!;
    setRest((r) => r && { ...r, until: r.until + gap });
    set((a) => ({ ...a, pausedMs: (a.pausedMs ?? 0) + gap, pausedAt: null }));
    haptic("medium");
  };
  useRestSounds(left, !!rest && !paused);
  // At zero the big timer says "Go!" for a moment, then gets out of the way.
  useEffect(() => { if (!rest || left > 0 || paused) return; const t = window.setTimeout(() => setRestRaw(null), 2200); return () => window.clearTimeout(t); }, [rest, left, paused]);
  const nextUp = (() => { for (const e of active.exercises) { const k = e.sets.findIndex((x) => !x.done); if (k >= 0) return `${e.name} · set ${k + 1} of ${e.sets.length}${e.sets[k].weight ? ` · ${e.sets[k].weight} ${u}` : ""}`; } return "You're on your last set"; })();
  const buzzed = useRef(false);
  useEffect(() => { if (rest && left === 0 && !buzzed.current) { buzzed.current = true; navigator.vibrate?.([200, 100, 200]); say("Rest's over. Next set!"); } if (left > 0) buzzed.current = false; }, [left, rest, say]);

  const edit = (ei: number, si: number, patch: Partial<FitExercise["sets"][number]>) => set((a) => ({ ...a, exercises: a.exercises.map((e, k) => k !== ei ? e : { ...e, sets: e.sets.map((s, j) => j !== si ? s : { ...s, ...patch }) }) }));
  const tick = (ei: number, si: number) => {
    const s = active.exercises[ei].sets[si];
    edit(ei, si, { done: !s.done });
    if (!s.done) { const secs = active.exercises[ei].rest ?? 90; if (secs > 0) setRest({ until: Date.now() + secs * 1000, total: secs }); navigator.vibrate?.(30); haptic("medium"); }
  };
  /** An exercise set up the way the workout builder would (sets, reps, rest, last time's weight). */
  const fresh = (exId: string, like?: FitExercise) => {
    const ex = CATALOG_BY_ID.get(exId);
    const pr = ex ? prescription(data.profile.goal, ex, false) : { sets: 3, reps: "8-12", rest: 90 };
    return planned(data, [{ exId, name: ex?.name, sets: like ? Math.max(1, like.sets.filter((x) => !x.done).length || like.sets.length) : pr.sets, reps: like?.target || pr.reps, rest: like?.rest ?? pr.rest }], list)[0];
  };
  const addEx = (exId: string) => { set((a) => ({ ...a, exercises: [...a.exercises, fresh(exId)] })); say("Added."); };
  // A swap keeps the sets already done under the old exercise and moves the rest to the new one.
  const swapEx = (ei: number, exId: string) => set((a) => {
    const old = a.exercises[ei];
    const kept = old.sets.some((x) => x.done) ? [{ ...old, sets: old.sets.filter((x) => x.done) }] : [];
    return { ...a, exercises: [...a.exercises.slice(0, ei), ...kept, fresh(exId, old), ...a.exercises.slice(ei + 1)] };
  });
  /** Reps counted by the camera go into the next set that isn't done, and it's checked off. */
  const logCamera = (ei: number, r: { reps: number; clean: number; secs: number; faults: string[] }) => {
    const e = active.exercises[ei];
    const timed = !!(CATALOG_BY_ID.get(e.exId)?.timed || repRange(e.target || "").secs);
    let si = e.sets.findIndex((x) => !x.done);
    if (si < 0) { set((a) => ({ ...a, exercises: a.exercises.map((x, k) => k !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { reps: 0, weight: 0 }), done: false, warm: false }] }) })); si = e.sets.length; }
    const note = r.reps ? `Camera: ${r.clean} of ${r.reps} reps clean${r.faults.length ? `. Work on: ${r.faults.join("; ")}` : ""}.` : "";
    set((a) => ({ ...a, exercises: a.exercises.map((x, k) => k !== ei ? x : { ...x, ...(note ? { note } : {}), sets: x.sets.map((y, j) => j !== si ? y : { ...y, reps: timed ? r.secs : r.reps, done: true }) }) }));
    const secs = e.rest ?? 90; if (secs > 0) setRest({ until: Date.now() + secs * 1000, total: secs });
    haptic("medium"); say(timed ? `Logged ${r.secs} seconds.` : `Logged ${r.reps} reps.`);
  };
  const finish = () => {
    const exercises = active.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);
    if (!exercises.length) { if (window.confirm("No sets are checked off. Discard this workout?")) { saveActive(null); setActive(null); } return; }
    const w: Workout = { id: active.id, date: new Date(active.started).toISOString(), name: (active.part ?? 1) > 1 ? `${active.name.replace(/ \(part \d+\)$/, "")} (part ${active.part})` : active.name, ...(active.programId ? { programId: active.programId, dayId: active.dayId } : {}), ...(active.routineId ? { routineId: active.routineId } : {}), ...(active.check ? { check: active.check } : {}), secs: Math.round(workoutSecs(active, Date.now())), exercises };
    const prs = newRecords(data.workouts, w);
    // A workout from a template moves the template's own weights to what was lifted today, so next time starts there.
    const tpl = active.routineId ? data.routines.find((r) => r.id === active.routineId) : undefined;
    const synced = tpl ? templateAfterWorkout(tpl, w) : null;
    saveToHealth("calories", Math.round((w.secs / 60) * 6), new Date(active.started));
    update((d) => ({ ...d, workouts: [...d.workouts, w], ...(synced ? { routines: d.routines.map((r) => (r.id === synced.id ? templateAfterWorkout(r, w) ?? r : r)) } : {}), ...(d.program && active.programId === d.program.id && active.dayId ? { program: { ...d.program, done: [...d.program.done, `${active.dayId}@${w.date.slice(0, 10)}`] } } : {}) }));
    saveActive(null); haptic("success"); setDone({ w, prs });
    if (synced) say(`“${synced.name}” updated with today's weights.`);
  };
  /** Saves what's been done so far as its own workout and keeps the rest to finish later (from Today). */
  const savePart = () => {
    const exercises = active.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })).filter((e) => e.sets.length);
    const left = active.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => !x.done) })).filter((e) => e.sets.length);
    if (!exercises.length) { say("Check off a set first."); return; }
    if (!left.length) { finish(); return; }
    const part = active.part ?? 1;
    const base = active.name.replace(/ \(part \d+\)$/, "");
    // The program day isn't ticked off until the last part is done, so this saves without a program.
    const w: Workout = { id: active.id, date: new Date(active.started).toISOString(), name: `${base} (part ${part})`, secs: Math.round(workoutSecs(active, Date.now())), exercises };
    saveToHealth("calories", Math.round((w.secs / 60) * 6), new Date(active.started));
    update((d) => ({ ...d, workouts: [...d.workouts, w], splitLeft: { name: base, ...(active.programId ? { programId: active.programId, dayId: active.dayId } : {}), part: part + 1, date: dayKey(), exercises: left } }));
    saveActive(null); setActive(null); haptic("success");
    say(`Part ${part} saved. The rest is waiting on Today.`);
  };
  if (done) return <WorkoutReport w={done.w} prs={done.prs} data={data} update={update} onClose={() => setActive(null)} closeLabel="Back to today" />;
  // Before the first set: readiness, Ready Mode, warm-up and the food check-in (once per workout).
  if (!active.checked && !active.exercises.some((e) => e.sets.some((x) => x.done))) return <Layer><ReadyCheck data={data} name={active.name} exercises={active.exercises}
    onStart={(exercises, c) => set((a) => ({ ...a, exercises, checked: true, check: c, started: Date.now(), pausedMs: 0, pausedAt: null }))}
    onSkip={() => set((a) => ({ ...a, checked: true }))} /></Layer>;
  const allSets = active.exercises.reduce((t, e) => t + e.sets.length, 0);
  const doneSets = active.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
  return <Layer><div className="fit-sheet fixed inset-0 z-[70] flex flex-col" style={{ background: glowBg, backgroundColor: C.bg, color: C.text, ...font }} data-testid="fit-live">
    <div className="shrink-0 px-4 pb-2 pt-[max(10px,var(--sat,env(safe-area-inset-top,0px)))]">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1"><input value={active.name} onChange={(e) => set((a) => ({ ...a, name: e.target.value.slice(0, 80) }))} aria-label="Workout name" className="w-full bg-transparent text-[30px] leading-none outline-none" style={display} />
          <p className="mt-1 flex items-center gap-1 text-[13px] tabular-nums" style={{ color: C.dim }}><Clock3 className="h-3.5 w-3.5" />{fmtDur(workoutSecs(active, now))}{paused ? " · paused" : ""} · {doneSets} of {allSets} sets</p></div>
        <button type="button" onClick={() => { restSounds.unlock(); setRestFull(true); setRestFullPref(true); setRest({ until: Date.now() + 90_000, total: 90 }); }} aria-label="Start a rest timer" className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: C.card2 }} data-testid="fit-rest-start"><Timer className="h-5 w-5" /></button>
        <button type="button" onClick={paused ? resume : pause} aria-label={paused ? "Resume workout" : "Pause workout"} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: C.card2 }} data-testid="fit-pause">{paused ? <Play className="ml-0.5 h-5 w-5" fill="currentColor" /> : <Pause className="h-5 w-5" fill="currentColor" />}</button>
        <Btn onClick={finish} testId="fit-finish">Finish</Btn>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full" style={{ background: C.track }}><div className="h-full rounded-full" style={{ width: `${allSets ? (doneSets / allSets) * 100 : 0}%`, background: C.lime, transition: "width .4s ease" }} /></div>
      {doneSets > 0 && doneSets < allSets && <button type="button" onClick={savePart} className="mt-2 text-[13px] font-semibold underline" style={{ color: C.dim }} data-testid="fit-split">Save this part, finish the rest later today</button>}
    </div>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-40">
      {active.exercises.map((e, ei) => {
        const ex = list.find((x) => x.id === e.exId) ?? libraryFallback().find((x) => x.id === e.exId);
        const last = lastTime(data.workouts, e.exId);
        const sug = nextTime(last, e.target || "8-12", u, !!ex?.lower);
        const timed = !!ex && (CATALOG_BY_ID.get(e.exId)?.timed || repRange(e.target || "").secs);
        return <Card key={ei} className="!p-3" style={stagger(ei, 0.07, 0.1)}>
          <div className="flex items-start gap-3">
            {ex && <button type="button" onClick={() => setDetail(ex)} aria-label={`How to do ${e.name}`}><Demo ex={ex} size="sm" /></button>}
            <div className="min-w-0 flex-1"><p className="text-[20px] leading-tight" style={{ ...display, color: C.lime }}>{e.name}</p>
              {e.target && <p className="text-[12px]" style={{ color: C.dim }}>Target {e.target}{timed ? "" : " reps"} · rest {e.rest ?? 90}s</p>}
              {sug && <p className="mt-0.5 text-[12px]" style={{ color: C.text }}>{sug.why}</p>}
              {ex && videoFor(ex.id) && <button type="button" onClick={() => setDetail(ex)} className="mt-1.5 flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold" style={{ background: "rgba(var(--fit-accent-rgb),.12)", color: C.lime }} data-testid={`fit-live-video-${ei}`}><PlayCircle className="h-3.5 w-3.5" />Watch form</button>}</div>
            <div className="flex shrink-0 flex-col items-center gap-1">
              <button type="button" onClick={() => setSwapFor(ei)} aria-label={`Swap ${e.name}`} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: C.card2 }} data-testid={`fit-live-swap-${ei}`}><ArrowLeftRight className="h-4 w-4" /></button>
              {formLiftFor(e.exId) && <button type="button" onClick={() => (plus ? setCamFor(ei) : ask("camera-reps"))} aria-label={`Count ${e.name} reps with the camera`} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: C.card2, color: C.lime }} data-testid={`fit-live-cam-${ei}`}><ScanEye className="h-4 w-4" /></button>}
              <button type="button" onClick={() => set((a) => ({ ...a, exercises: a.exercises.filter((_, k) => k !== ei) }))} aria-label={`Remove ${e.name}`} className="grid h-9 w-9 place-items-center rounded-full" style={{ color: C.dim }}><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5 text-center text-[11px] font-semibold uppercase" style={{ color: C.dim }}>
            <span>Set</span><span>Last</span><span>{timed ? "Secs" : u}</span><span>{timed ? "" : "Reps"}</span><span />
          </div>
          {e.sets.map((s, si) => {
            const prev = last?.sets.filter((x) => !x.warm)[si];
            return <div key={si} className="mt-1.5 grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5 rounded-[10px] px-0.5 py-0.5 transition-colors duration-300" style={{ background: s.done ? "rgba(var(--fit-accent-rgb),.14)" : "transparent" }}>
              <button type="button" onClick={() => edit(ei, si, { warm: !s.warm })} className="text-center text-[14px] font-bold" style={{ color: s.warm ? C.orange : C.text }} aria-label={s.warm ? "Warm-up set" : `Set ${si + 1}`}>{s.warm ? "W" : si + 1}</button>
              <span className="truncate text-center text-[13px]" style={{ color: C.dim }}>{prev ? (timed ? `${prev.reps}s` : `${fmtNum(prev.weight)}×${prev.reps}`) : "—"}</span>
              {timed ? <input inputMode="numeric" value={s.reps || ""} onChange={(ev) => edit(ei, si, { reps: Number(ev.target.value.replace(/\D/g, "")) || 0 })} aria-label="Seconds" className="h-11 w-full min-w-0 rounded-[10px] text-center text-[17px] font-semibold outline-none" style={inputStyle} />
                : <input inputMode="decimal" value={s.weight || ""} placeholder="0" onChange={(ev) => edit(ei, si, { weight: Number(ev.target.value.replace(/[^\d.]/g, "")) || 0 })} onDoubleClick={() => setPlateFor(s.weight)} aria-label={`Weight in ${u}`} className="h-11 w-full min-w-0 rounded-[10px] text-center text-[17px] font-semibold outline-none" style={inputStyle} />}
              {timed ? <span /> : <input inputMode="numeric" value={s.reps || ""} placeholder="0" onChange={(ev) => edit(ei, si, { reps: Number(ev.target.value.replace(/\D/g, "")) || 0 })} aria-label="Reps" className="h-11 w-full min-w-0 rounded-[10px] text-center text-[17px] font-semibold outline-none" style={inputStyle} />}
              <button type="button" onClick={() => tick(ei, si)} aria-label={s.done ? "Mark not done" : "Mark done"} aria-pressed={s.done} data-testid={`fit-set-${ei}-${si}`}
                className="grid h-11 w-11 place-items-center rounded-[10px] transition-colors duration-200" style={s.done ? { background: C.lime, color: "var(--fit-on-accent)" } : { background: C.card2, color: C.dim }}><Check key={s.done ? "on" : "off"} className={`h-5 w-5 ${s.done ? "fit-tick" : ""}`} strokeWidth={3} /></button>
            </div>;
          })}
          <div className="mt-2 flex gap-2">
            <Btn kind="soft" className="flex-1 !min-h-10 text-[14px]" onClick={() => set((a) => ({ ...a, exercises: a.exercises.map((x, k) => k !== ei ? x : { ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { reps: 10, weight: 0 }), done: false, warm: false }] }) }))}><Plus className="h-4 w-4" />Add set</Btn>
            {e.sets.length > 1 && <Btn kind="soft" className="!min-h-10 text-[14px]" onClick={() => set((a) => ({ ...a, exercises: a.exercises.map((x, k) => k !== ei ? x : { ...x, sets: x.sets.slice(0, -1) }) }))}><Minus className="h-4 w-4" /></Btn>}
            {!timed && <Btn kind="soft" className="!min-h-10 text-[14px]" onClick={() => setPlateFor(Math.max(...e.sets.map((x) => x.weight), 0))}>Plates</Btn>}
          </div>
        </Card>;
      })}
      <div className="grid grid-cols-2 gap-2">
        <Btn kind="soft" onClick={() => setAdding(true)} className="w-full !px-3" testId="fit-add-exercise"><Plus className="h-5 w-5" />Add exercise</Btn>
        <Btn kind="soft" onClick={() => setScanning(true)} className="w-full !px-3" testId="fit-live-scan"><ScanLine className="h-5 w-5" />Scan machine</Btn>
      </div>
      <button type="button" onClick={() => { if (window.confirm("Discard this workout? Nothing will be saved.")) { saveActive(null); setActive(null); } }} className="h-12 w-full text-[15px] font-semibold" style={{ color: C.red }}>Discard workout</button>
    </div>
    {/* The paused screen is always dark, so its words are always light (the theme's text colors are dark in Light). */}
    {paused && <div className="fixed inset-0 z-[78] flex flex-col items-center justify-center px-6 text-center" style={{ background: "rgba(11,11,12,.94)", color: "#ffffff", ...font }} role="dialog" aria-modal="true" aria-label="Workout paused" data-testid="fit-paused">
      <p className="text-[13px] uppercase tracking-[.2em]" style={{ color: "rgba(255,255,255,.7)" }}>Paused</p>
      <p className="mt-2 text-[72px] leading-none tabular-nums" style={display}>{fmtDur(workoutSecs(active, now))}</p>
      <p className="mt-2 text-[14px]" style={{ color: "rgba(255,255,255,.82)" }}>{doneSets} of {allSets} sets done{rest && left > 0 ? ` · ${fmtDur(left)} rest left` : ""}. The clock is stopped.</p>
      <button type="button" onClick={resume} aria-label="Resume workout" className="mt-8 grid h-20 w-20 place-items-center rounded-full shadow-[0_10px_30px_rgba(var(--fit-accent-rgb),.4)]" style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-resume"><Play className="ml-1 h-9 w-9" fill="currentColor" /></button>
      <p className="mt-3 text-[13px]" style={{ color: "rgba(255,255,255,.7)" }}>Resume</p>
      <button type="button" onClick={finish} className="mt-8 inline-flex min-h-12 items-center justify-center rounded-[10px] px-6 text-[18px] uppercase tracking-[.04em]" style={{ background: "rgba(255,255,255,.14)", color: "#ffffff", fontFamily: display.fontFamily, fontWeight: 800 }} data-testid="fit-paused-finish">Finish workout</button>
    </div>}
    {rest && !paused && restFull && <RestTimer left={left} total={rest.total} next={nextUp}
      onAdd={(d) => setRest((r) => r && { ...r, until: Math.max(Date.now() + 1000, r.until + d * 1000), total: Math.max(5, r.total + (d > 0 ? d : 0)) })}
      onSet={(secs) => setRest({ until: Date.now() + secs * 1000, total: secs })} onStop={() => setRestRaw(null)} onMinimize={() => setRestFull(false)} />}
    {rest && left > 0 && !paused && !restFull && <div className="fit-up fixed inset-x-3 z-[75] rounded-[16px] p-3.5" style={{ bottom: "max(16px, env(safe-area-inset-bottom))", background: C.card2, boxShadow: "0 -10px 40px rgba(0,0,0,.6)" }} data-testid="fit-rest" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) return; setRestFull(true); setRestFullPref(true); }}>
      <div className="flex items-center gap-3"><Timer className="h-6 w-6" style={{ color: C.lime }} />
        <div className="min-w-0 flex-1"><p className="text-[12px] uppercase" style={{ color: C.dim }}>Rest</p><p className="text-[34px] leading-none tabular-nums" style={display}>{fmtDur(left)}</p></div>
        <Btn kind="soft" className="!min-h-10" onClick={() => setRest((r) => r && { ...r, until: r.until - 15000 })}>−15</Btn>
        <Btn kind="soft" className="!min-h-10" onClick={() => setRest((r) => r && { ...r, until: r.until + 15000, total: r.total + 15 })}>+15</Btn>
        <Btn className="!min-h-10" onClick={() => setRestRaw(null)}>Skip</Btn></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: C.track }}><div className="h-full rounded-full" style={{ width: `${(left / rest.total) * 100}%`, background: C.lime, transition: "width 1s linear" }} /></div>
    </div>}
    {adding && <Library list={list} data={data} title="Add exercise" onClose={() => setAdding(false)} onPick={(ex) => { set((a) => ({ ...a, exercises: [...a.exercises, ...planned(data, [{ exId: ex.id, name: ex.name, sets: 3, reps: ex.equipment === "bodyweight" ? "10-15" : "8-12", rest: 90 }], list)] })); setAdding(false); }} />}
    {detail && <ExerciseDetail ex={detail} data={data} onClose={() => setDetail(null)} />}
    {plateFor !== null && <PlateSheet units={u} start={plateFor} onClose={() => setPlateFor(null)} />}
    {swapFor !== null && active.exercises[swapFor] && <SwapSheet exId={active.exercises[swapFor].exId} data={data} exclude={active.exercises.map((x) => x.exId)}
      onPick={(id) => { swapEx(swapFor, id); setSwapFor(null); say("Swapped."); }} onScan={() => { setSwapFor(null); setScanning(true); }} onClose={() => setSwapFor(null)} />}
    {scanning && <ScanMachine data={data} update={update} onClose={() => setScanning(false)} onUse={addEx} useLabel="Add" />}
    {camFor !== null && active.exercises[camFor] && <FormCheck lift={formLiftFor(active.exercises[camFor].exId) ?? undefined} logLabel={`Log set ${Math.min(active.exercises[camFor].sets.filter((x) => x.done).length + 1, active.exercises[camFor].sets.length + 1)}`}
      onLog={(r) => logCamera(camFor, r)} onClose={() => setCamFor(null)} />}
  </div></Layer>;
}

function PlateSheet({ units, start, onClose }: { units: Units; start: number; onClose: () => void }) {
  const [total, setTotal] = useState(start || (units === "kg" ? 60 : 135));
  const p = plates(total, units);
  const COLORS: Record<number, string> = { 45: "#ff4d4d", 25: "#ff4d4d", 35: "#ffcc33", 20: "#5aa9ff", 15: "#ffcc33", 10: "#4ade80", 5: "#f4f4f7", 2.5: "#9a9aa8", 1.25: "#9a9aa8" };
  return <Sheet title="Plate calculator" onClose={onClose}>
    <input inputMode="decimal" value={total || ""} onChange={(e) => setTotal(Number(e.target.value.replace(/[^\d.]/g, "")) || 0)} aria-label={`Total weight in ${units}`} className={`${inputCls} mt-2 text-center !text-[28px] font-bold`} style={inputStyle} />
    <p className="mt-2 text-center text-[13px]" style={{ color: C.dim }}>Bar {units === "kg" ? 20 : 45} {units}. Each side:</p>
    <div className="mt-6 flex h-40 items-center justify-center gap-1">
      <div className="h-3 w-16 rounded-l" style={{ background: "#777" }} />
      {p.plates.map((w, i) => <div key={i} className="grid place-items-center rounded-[4px] text-[11px] font-bold" style={{ width: 22, height: 40 + Math.min(100, w * (units === "kg" ? 4 : 2.2)), background: COLORS[w] ?? "#ccc", color: "#111" }}>{w}</div>)}
    </div>
    {p.left > 0 && <p className="text-center text-[13px]" style={{ color: C.orange }}>{p.left} {units} can't be made with standard plates.</p>}
  </Sheet>;
}

// ——— Programs and routines ————————————————————————————————————————————————————————————————————

/** The exercise whose video stands for a program (its first day's first lift). */
export const programCover = (p: Program) => p.days[0]?.items.find((i) => videoFor(i.exId))?.exId;

export function ProgramDetail({ p, data, update, onClose, onStartDay, list }: { p: Program; data: FitData; update: Update; onClose: () => void; onStartDay: () => void; list: LibraryExercise[] }) {
  const on = data.program?.id === p.id;
  const [watch, setWatch] = useState<LibraryExercise | null>(null);
  const [pickDays, setPickDays] = useState(false);
  const find = (id: string) => list.find((e) => e.id === id) ?? libraryFallback().find((e) => e.id === id);
  const name = (id: string) => find(id)?.name ?? CATALOG_BY_ID.get(id)?.name ?? id;
  const videos = new Set(p.days.flatMap((d) => d.items.map((i) => i.exId)).filter((id) => videoFor(id))).size;
  const plain = useContext(FitPlainCtx);
  return <Sheet title={p.name} onClose={onClose} testId="fit-program">
    {plain ? <div className="-mt-2 px-1" data-testid="fit-program-about">
      <p className="text-[13.5px] font-medium" style={{ color: C.lime }}>{programTag(p)}</p>
      <p className="mt-1 text-[15px] leading-relaxed" style={{ color: C.steel }}>{p.blurb}</p>
    </div> : <CoverCard art={programArt(p)} tall className="!p-5">
      <span className="text-[12px] font-bold uppercase tracking-[.14em]" style={{ color: C.lime }}>{programTag(p)}</span>
      <span className="mt-1 block text-[26px] font-extrabold leading-tight tracking-tight" style={display}>{p.name}</span>
      <span className="mt-2 block text-[14px] leading-snug" style={{ color: C.steel }}>{p.blurb}</span>
    </CoverCard>}
    <div className="mt-3 grid grid-cols-4 gap-2 text-center">
      {([[p.daysPerWeek, "days / wk"], [p.weeks, "weeks"], [videos, "videos"], [p.days.length, "workouts"]] as const).map(([n, l]) => <Card key={l} className="!px-1 !py-3"><p className="text-[20px] font-bold">{n}</p><p className="text-[11px]" style={{ color: C.dim }}>{l}</p></Card>)}
    </div>
    <p className="mt-2 px-1 text-[12px]" style={{ color: C.dim }}>Equipment: {p.equipment}</p>
    {/* How to run it (the program library, Dec 11, 2026): warm-up, progression, deloads. */}
    {p.how?.length ? <><Title>How it works</Title><Card className="!p-4" testId="fit-program-how"><ol className="space-y-2.5">{p.how.map((h, k) => <li key={k} className="flex gap-3 text-[14px] leading-snug">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold" style={{ background: C.card2, color: C.lime }}>{k + 1}</span><span style={{ color: C.steel }}>{h}</span></li>)}</ol></Card></> : null}
    <p className="mt-3 px-1 text-[12.5px]" style={{ color: C.dim }}>Tap any exercise to watch its form video and read how to do it.</p>
    {p.days.map((d) => <div key={d.id}><Title>{d.name}</Title><Card className="!p-1.5"><ul>{d.items.map((it, k) => { const ex = find(it.exId); return <li key={k} style={k ? { borderTop: `1px solid ${C.line}` } : undefined}>
      <button type="button" disabled={!ex} onClick={() => ex && setWatch(ex)} className="flex w-full items-center gap-3 rounded-[10px] px-1.5 py-2 text-left active:bg-white/[.03]" data-testid={`fit-program-ex-${it.exId}`}>
        {videoFor(it.exId) ? <VideoThumb exId={it.exId} className="h-12 w-[76px] rounded-[10px]" /> : <span className="grid h-12 w-[76px] shrink-0 place-items-center rounded-[10px]" style={{ background: C.card2 }}><Dumbbell className="h-5 w-5" style={{ color: C.lime }} /></span>}
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{name(it.exId)}</span><span className="block text-[12px] tabular-nums" style={{ color: C.dim }}>{it.sets} × {fmtReps(it.reps)}{it.rest ? ` · rest ${it.rest}s` : ""}</span>{it.note && <span className="block truncate text-[12px]" style={{ color: C.steel }}>{it.note}</span>}</span>
        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.dim }} />
      </button></li>; })}</ul></Card></div>)}
    {watch && <ExerciseDetail ex={watch} data={data} onClose={() => setWatch(null)} />}
    <div className="sticky bottom-0 mt-6 space-y-2 pb-2 pt-3" style={{ background: C.bg }}>
      {on ? <>{data.program?.paused ? <Btn onClick={() => update((x) => pauseProgram(x, false))} className="w-full" testId="fit-program-resume"><Play className="h-5 w-5" />Resume this program</Btn>
          : <Btn onClick={onStartDay} className="w-full" testId="fit-program-next"><Play className="h-5 w-5" />Start next workout</Btn>}
        <div className="grid grid-cols-2 gap-2">
          {!data.program?.paused && <Btn kind="soft" className="w-full" onClick={() => update((x) => pauseProgram(x, true))} testId="fit-program-pause">Pause</Btn>}
          <Btn kind="danger" className={`w-full ${data.program?.paused ? "col-span-2" : ""}`} onClick={() => { if (window.confirm(`End ${p.name}? Your workouts stay in your history.`)) update((x) => ({ ...x, program: undefined })); }} testId="fit-program-end">End program</Btn>
        </div></>
        : <Btn onClick={() => { if (data.program && !window.confirm(`Switch to ${p.name}? ${PROGRAM_BY_ID.get(data.program.id)?.name ?? "Your current program"} ends; its workouts stay in your history.`)) return; setPickDays(true); }} className="w-full" testId="fit-program-start">{data.program ? "Switch to this program" : "Start this program"}</Btn>}
    </div>
    {on && data.program && <button type="button" onClick={() => setPickDays(true)} className="mt-3 flex w-full items-center justify-between rounded-[12px] px-4 py-3 text-left" style={{ background: C.card2 }} data-testid="fit-program-days">
      <span><span className="block text-[15px] font-semibold">Training days</span><span className="block text-[13px]" style={{ color: C.dim }}>{daysLine(data.program.days)}</span></span><span className="text-[14px] font-semibold" style={{ color: C.lime }}>Change</span></button>}
    {pickDays && <DaysSheet title={on ? "Training days" : `Start ${p.name}`} per={p.daysPerWeek} start={on ? data.program?.days : undefined} saveLabel={on ? "Save" : "Start this program"} onClose={() => setPickDays(false)}
      onSave={(days) => { update((x) => (on && x.program ? { ...x, program: { ...x.program, days, moves: undefined } } : startProgram(x, p.id, new Date(), days))); setPickDays(false); }} />}
  </Sheet>;
}

export function RoutineEditor({ routine, list, data, onSave, onClose, onDelete, title }: { routine: Routine; list: LibraryExercise[]; data: FitData; onSave: (r: Routine) => void; onClose: () => void; onDelete?: () => void; title?: string }) {
  const [r, setR] = useState(routine);
  const [adding, setAdding] = useState(false);
  return <Sheet title={title ?? (routine.exercises.length ? "Edit routine" : "New routine")} onClose={onClose} right={<Btn className="!min-h-10" disabled={!r.exercises.length || !r.name.trim()} onClick={() => onSave(r)}>Save</Btn>}>
    <input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value.slice(0, 60) })} placeholder="Routine name" aria-label="Routine name" className={`${inputCls} mt-2`} style={inputStyle} />
    <div className="mt-4 space-y-2">{r.exercises.map((e, i) => <Card key={i} className="!p-3"><div className="flex items-center gap-2"><p className="min-w-0 flex-1 truncate font-semibold">{e.name}</p>
      <button type="button" aria-label="Remove" onClick={() => setR({ ...r, exercises: r.exercises.filter((_, k) => k !== i) })} className="grid h-9 w-9 place-items-center" style={{ color: C.dim }}><Trash2 className="h-4 w-4" /></button></div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-[12px]" style={{ color: C.dim }}>
        <label>Sets<input inputMode="numeric" value={e.sets} onChange={(ev) => setR({ ...r, exercises: r.exercises.map((x, k) => k === i ? { ...x, sets: Math.max(1, Math.min(20, Number(ev.target.value) || 1)) } : x) })} className="mt-1 h-11 w-full rounded-[10px] text-center text-[17px] font-semibold outline-none" style={inputStyle} /></label>
        <label>Reps<input value={e.reps} onChange={(ev) => setR({ ...r, exercises: r.exercises.map((x, k) => k === i ? { ...x, reps: ev.target.value.slice(0, 12) } : x) })} className="mt-1 h-11 w-full rounded-[10px] text-center text-[17px] font-semibold outline-none" style={inputStyle} /></label>
        <label>Rest (s)<input inputMode="numeric" value={e.rest} onChange={(ev) => setR({ ...r, exercises: r.exercises.map((x, k) => k === i ? { ...x, rest: Math.max(0, Math.min(900, Number(ev.target.value) || 0)) } : x) })} className="mt-1 h-11 w-full rounded-[10px] text-center text-[17px] font-semibold outline-none" style={inputStyle} /></label>
      </div></Card>)}</div>
    <Btn kind="soft" className="mt-3 w-full" onClick={() => setAdding(true)}><Plus className="h-5 w-5" />Add exercise</Btn>
    {onDelete && <button type="button" onClick={onDelete} className="mt-6 h-12 w-full text-[15px] font-semibold" style={{ color: C.red }}>Delete routine</button>}
    {adding && <Library list={list} data={data} title="Add exercise" onClose={() => setAdding(false)} onPick={(ex) => { setR((x) => ({ ...x, exercises: [...x.exercises, { exId: ex.id, name: ex.name, sets: 3, reps: "8-12", rest: 90 }] })); setAdding(false); }} />}
  </Sheet>;
}

const TYPES: { id: SessionCategory | "body" | "outdoor" | "form"; label: string; sub: string; cover: ArtKind }[] = [
  { id: "body", label: "Muscle recovery", sub: "Body map · tap a muscle", cover: "body" },
  { id: "outdoor", label: "Run & trails", sub: "GPS map · US trails", cover: "trails" },
  { id: "form", label: "AI form check", sub: "Camera coaching", cover: "form" },
  { id: "hiit", label: "HIIT treadmill", sub: "Sprints, hills, Tabata", cover: "hiit" },
  { id: "c25k", label: "Couch to 5K", sub: "9 weeks to 30 minutes", cover: "c25k" },
  { id: "yoga", label: "Yoga", sub: "Mobility and recovery", cover: "yoga" },
  { id: "mobility", label: "Mobility", sub: "Stretching and flexibility", cover: "mobility" },
  { id: "meditation", label: "Breathe", sub: "Breathing and meditation", cover: "meditation" },
];
const CAT_TITLE: Record<SessionCategory, string> = { hiit: "HIIT treadmill", c25k: "Couch to 5K", yoga: "Yoga", meditation: "Breathe", mobility: "Mobility" };

/** A list of guided sessions in one category (Couch to 5K shows its 9 weeks with what's done). */
function SessionList({ cat, data, onClose, onPlay }: { cat: SessionCategory; data: FitData; onClose: () => void; onPlay: (s: Session) => void }) {
  const done = new Set(data.workouts.filter((w) => w.dayId && SESSION_BY_ID.has(w.dayId)).map((w) => w.dayId!));
  const list = sessionsIn(cat);
  const next = cat === "c25k" ? nextC25K(done) : undefined;
  return <Sheet title={CAT_TITLE[cat]} onClose={onClose} testId={`fit-sessions-${cat}`}>
    {cat === "c25k" && <CoverCard art="c25k" tall className="mt-1 !p-5">
      <span className="text-[12px] tracking-[.16em]" style={{ ...display, fontWeight: 700, color: C.lime }}>{done.size ? `${list.filter((x) => done.has(x.id)).length} of ${list.length} runs done` : "Start from zero"}</span>
      <span className="mt-1 block text-[28px] leading-none" style={display}>{next ? next.name : "You ran a 5K."}</span>
      <span className="mt-1 block text-[14px]" style={{ color: C.steel }}>{next ? `${next.blurb} About ${sessionMins(next)} minutes.` : "Keep going: three 30-minute runs a week."}</span>
      {next && <Btn className="mt-4 w-full" onClick={() => onPlay(next)} testId="fit-c25k-next"><Play className="h-5 w-5" />Start this run</Btn>}
    </CoverCard>}
    {cat === "hiit" && <p className="mt-1 px-1 text-[14px]" style={{ color: C.dim }}>The app calls out every speed and incline change. Set the treadmill as it tells you.</p>}
    <div className="mt-3 space-y-2">{list.map((x) => <Card key={x.id} onClick={() => onPlay(x)} className="!p-4" testId={`fit-session-${x.id}`}>
      <div className="flex items-center gap-3">
        {cat === "c25k" ? <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[8px] text-[18px]" style={{ ...display, ...(done.has(x.id) ? { background: C.lime, color: "var(--fit-on-accent)" } : { background: C.card2 }) }}>{done.has(x.id) ? <Check className="h-5 w-5" strokeWidth={3} /> : `${x.week}.${x.day}`}</span>
          : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[8px] text-[18px] tabular-nums" style={{ ...display, background: C.card2, color: C.lime }}>{sessionMins(x)}′</span>}
        <div className="min-w-0 flex-1"><p className="truncate text-[19px] leading-tight" style={display}>{x.name}</p><p className="line-clamp-2 text-[13px] leading-snug" style={{ color: C.dim }}>{x.blurb}</p></div>
        <span className="shrink-0 text-right text-[11px] uppercase tracking-[.08em]" style={{ color: C.dim }}>{cat === "c25k" ? `${sessionMins(x)} min` : x.level}</span>
      </div>
    </Card>)}</div>
  </Sheet>;
}

/** The rows of form videos on the Train tab. */
const FORM_GROUPS = [
  { id: "big", label: "The big lifts", ids: ["back-squat", "bench-press", "deadlift", "ohp", "barbell-row", "pull-up", "rdl", "hip-thrust"] },
  { id: "home", label: "At home", ids: ["push-up", "bodyweight-squat", "glute-bridge", "plank", "inverted-row", "pike-push-up", "lunge", "burpee", "dead-bug"] },
  { id: "dumbbell", label: "Dumbbells", ids: ["db-bench", "db-row", "goblet-squat", "db-shoulder-press", "db-rdl", "lateral-raise", "db-curl", "bulgarian-split-squat"] },
  { id: "core", label: "Core", ids: ["plank", "side-plank", "dead-bug", "hanging-leg-raise", "ab-wheel", "cable-crunch", "russian-twist", "bicycle-crunch"] },
  { id: "cardio", label: "Cardio", ids: ["rower", "run", "walk-incline", "bike", "jump-rope", "stairs", "kb-swing", "elliptical"] },
  { id: "mobility", label: "Mobility", ids: ["worlds-greatest", "hip-flexor-stretch", "hamstring-stretch", "cat-cow", "childs-pose"] },
] as const;

const QUICK = "fit-in inline-flex min-h-10 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-full px-3.5 text-[14px] font-semibold active:scale-[.97]";
const QUICK_STYLE = { background: C.card, boxShadow: `inset 0 0 0 1px ${C.line}` } as const;

export function TrainTab({ data, update, list, onStart, say, onCoach, onGyms, onMaxes, onTemplates, onAsk, after, goto }: { data: FitData; update: Update; list: LibraryExercise[]; onStart: (a: Active) => void; say: (m: string) => void; onCoach?: () => void; onGyms?: () => void; onMaxes?: () => void; onTemplates?: () => void; onAsk?: () => void; after?: ReactNode;
  /** Opened from Workouts' list in a hub (FitWeek.tsx): the part to show first (programs, types, videos, mytemplates, history, stats, extras). */ goto?: string }) {
  const [lib, setLib] = useState(false);
  const [prog, setProg] = useState<Program | null>(null);
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [past, setPast] = useState<Workout | null>(null);
  const [report, setReport] = useState<Workout | null>(null);
  const [watch, setWatch] = useState<LibraryExercise | null>(null);
  const [group, setGroup] = useState<(typeof FORM_GROUPS)[number]["id"]>("big");
  const [body, setBody] = useState(false);
  const [cat, setCat] = useState<SessionCategory | null>(null);
  const [playing, setPlaying] = useState<Session | null>(null);
  const [outdoor, setOutdoor] = useState(false);
  const [form, setForm] = useState(false);
  const [gymOpen, setGymOpen] = useState(false);
  const [scan, setScan] = useState(false);
  const saveSession = (x: Session, secs: number) => { logSession(update, x, secs); setPlaying(null); say("Saved to your history."); };
  const plain = useContext(FitPlainCtx);
  useEffect(() => { if (!goto || goto === "all") return; const t = window.setTimeout(() => document.getElementById(`fit-train-${goto}`)?.scrollIntoView({ block: "start" }), 60); return () => window.clearTimeout(t); }, [goto]);
  const find = (id: string) => list.find((e) => e.id === id) ?? libraryFallback().find((e) => e.id === id);
  const active = runningProgram(data) ? PROGRAM_BY_ID.get(data.program!.id) : undefined;
  const next = active && data.program ? nextProgramDay(active, data.program.done) : null;
  const startDay = () => { if (!active || !next) return; onStart(startWorkout({ name: `${active.name}: ${next.day.name}`, programId: active.id, dayId: next.day.id, exercises: planned(data, next.day.items, list) })); setProg(null); };
  // Workout programs on a page of their own (the owner, Jan 1, 2027: "give programs its own page and not a shared
  // one"): the one you're on, with Pause, Switch and End, then every program.
  if (goto === "programs") return <div data-testid="fit-programs-page">
    <ProgramNow data={data} update={update} onOpen={setProg} onStartDay={startDay} />
    <ProgramBrowser programs={PROGRAMS} data={data} onOpen={setProg} open />
    {prog && <ProgramDetail p={prog} data={data} update={update} list={list} onClose={() => setProg(null)} onStartDay={startDay} />}
  </div>;
  return <div>
    {/* Small buttons in one row, so today's workout below is on screen without scrolling (Nov 29, 2026):
        Ask Fit, your gym (workouts use only its equipment), scanning a machine, gyms near you, maxes, templates. */}
    <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="fit-train-quick">
      {onAsk && <button type="button" onClick={onAsk} className={QUICK} style={QUICK_STYLE} data-testid="fit-ask-card"><Sparkles className="h-4 w-4" style={{ color: C.lime }} />Ask Fit</button>}
      <button type="button" onClick={() => setGymOpen(true)} className={QUICK} style={QUICK_STYLE} data-testid="fit-my-gym"><Dumbbell className="h-4 w-4" style={{ color: C.lime }} />{data.profile.gym ? gymLabel(data.profile.gym) : "My gym"}</button>
      <button type="button" onClick={() => setScan(true)} className={QUICK} style={QUICK_STYLE} data-testid="fit-scan-machine"><ScanLine className="h-4 w-4" style={{ color: C.lime }} />Scan a machine</button>
      {onGyms && <button type="button" onClick={onGyms} className={QUICK} style={QUICK_STYLE} data-testid="fit-train-gyms"><MapPin className="h-4 w-4" style={{ color: C.lime }} />Gyms near me<PlusTag /></button>}
      {onMaxes && <button type="button" onClick={onMaxes} className={QUICK} style={QUICK_STYLE} data-testid="fit-train-maxes"><Trophy className="h-4 w-4" style={{ color: C.lime }} />My maxes</button>}
      {onTemplates && <button type="button" onClick={onTemplates} className={QUICK} style={QUICK_STYLE} data-testid="fit-train-templates"><ClipboardList className="h-4 w-4" style={{ color: C.lime }} />My templates{data.routines.length ? ` · ${data.routines.length}` : ""}</button>}
    </div>
    <SmartWorkoutCard data={data} list={list} onStart={onStart} testId="fit-train-smart" />
    <div id="fit-train-extras" className="scroll-mt-4">{after}</div>
    <div id="fit-train-program" className="scroll-mt-4" />
    {active && next && <Title>Your program</Title>}
    {active && next ? <CoverCard art={programArt(active)} className="!p-5" testId="fit-next-program">
      <span className="text-[12px] tracking-[.14em]" style={{ ...display, color: C.lime }}>{active.name} · Week {next.week}</span>
      <span className="mt-0.5 block text-[28px] leading-none" style={display}>{next.day.name}</span>
      <span className="mt-1 block text-[14px]" style={{ color: C.steel }}>{next.day.items.length} exercises · about {Math.round(next.day.items.reduce((t, i) => t + i.sets * (i.rest + 45), 0) / 60)} min</span>
      <Btn onClick={startDay} className="relative z-[1] mt-4 w-full" testId="fit-start-program-day"><Play className="h-5 w-5" />Start workout</Btn>
    </CoverCard> : null}
    {onCoach && <button type="button" onClick={onCoach} className="fit-in fit-shine mt-3 flex w-full items-center gap-3 rounded-[14px] p-4 text-left active:scale-[.98]" style={plain ? { background: C.card, boxShadow: `inset 0 0 0 1px ${C.line}` } : { background: `linear-gradient(150deg, ${C.emberSoft}, ${C.card})`, boxShadow: "inset 0 0 0 1px rgba(var(--fit-accent-rgb),.35)" }} data-testid="fit-train-coach">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px]" style={{ background: C.lime, color: "var(--fit-on-accent)" }}><Trophy className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1"><span className={`block leading-none ${plain ? "text-[17px] font-semibold" : "text-[22px]"}`} style={plain ? undefined : display}>Find a remote trainer</span><span className="mt-0.5 block text-[13px]" style={{ color: C.steel }}>A real person, not AI: in person, live video or online</span></span>
      <ChevronRight className="h-5 w-5" style={{ color: C.dim }} /></button>}
    <div id="fit-train-types" className="scroll-mt-4" />
    <Title>Train by type</Title>
    <div className="grid grid-cols-2 gap-2.5" data-testid="fit-types">{TYPES.map((t, k) => <CoverCard key={t.id} art={t.cover} onClick={() => (t.id === "body" ? setBody(true) : t.id === "outdoor" ? setOutdoor(true) : t.id === "form" ? setForm(true) : setCat(t.id))} className={`fit-in !min-h-[118px] !p-3 ${k === 0 ? "col-span-2" : ""}`} style={stagger(k, 0.05)} testId={`fit-type-${t.id}`}>
      <span className="block text-[20px] leading-none" style={display}>{t.label}</span>
      <span className="mt-1 block text-[12px]" style={{ color: C.dim }}>{t.sub}</span>
    </CoverCard>)}</div>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Btn kind="soft" className="!px-3 !text-[16px] whitespace-nowrap" onClick={() => onStart(startWorkout({ name: "Workout", exercises: [] }))} testId="fit-empty-workout"><Plus className="h-5 w-5 shrink-0" />Empty workout</Btn>
      <Btn kind="soft" className="!px-3 !text-[16px] whitespace-nowrap" onClick={() => setLib(true)} testId="fit-open-library"><Search className="h-5 w-5 shrink-0" />Exercises</Btn>
    </div>
    <div id="fit-train-programs" className="scroll-mt-4" />
    <ProgramBrowser programs={PROGRAMS} data={data} onOpen={setProg} open={goto === "programs"} />
    <div id="fit-train-videos" className="scroll-mt-4" />
    <Title right={<button type="button" onClick={() => setLib(true)} className="text-[14px] font-semibold" style={{ color: C.lime }}>See all</button>}>Form videos</Title>
    <Chips label="Video group" value={group} onChange={setGroup} items={FORM_GROUPS.map((g) => ({ id: g.id, label: g.label }))} />
    <div className="-mx-4 mt-3 flex snap-x scroll-pl-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" data-testid="fit-form-videos">{FORM_GROUPS.find((g) => g.id === group)!.ids.filter((id) => videoFor(id) && find(id)).map((id) => <button key={id} type="button" onClick={() => setWatch(find(id)!)} className="w-[180px] shrink-0 snap-start text-left active:scale-[.98]" data-testid={`fit-form-${id}`}>
      <VideoThumb exId={id} className="aspect-video w-full rounded-[12px]" />
      <span className="mt-2 block truncate px-0.5 text-[14px] font-semibold">{find(id)!.name}</span>
      <span className="block truncate px-0.5 text-[12px] capitalize" style={{ color: C.dim }}>{find(id)!.muscle} · {find(id)!.equipment}</span>
    </button>)}</div>
    <div id="fit-train-mytemplates" className="scroll-mt-4" />
    <Title right={<button type="button" onClick={() => setRoutine({ id: uid(), name: "", exercises: [] })} className="text-[14px] font-semibold" style={{ color: C.lime }} data-testid="fit-new-routine">New</button>}>My templates</Title>
    {data.routines.length ? <div className="space-y-2">{[...data.routines].sort((a, b) => (b.used ?? "").localeCompare(a.used ?? "")).map((r) => <Card key={r.id} className="flex items-center gap-3 !p-3">
      <button type="button" onClick={() => setRoutine(r)} className="min-w-0 flex-1 text-left"><p className="truncate font-semibold">{r.name}</p><p className="truncate text-[13px]" style={{ color: C.dim }}>{r.exercises.map((e) => e.name).join(", ")}</p></button>
      <Btn className="!min-h-10" onClick={() => onStart(startTemplate(r, data, list, update))}><Play className="h-4 w-4" /></Btn>
    </Card>)}</div> : <p className="px-1 text-[14px]" style={{ color: C.dim }}>Build your own workouts (or save one you did) and start them in one tap.</p>}
    <div id="fit-train-stats" className="scroll-mt-4" />
    <OverallStats data={data} />
    <div id="fit-train-history" className="scroll-mt-4" />
    <Title>History</Title>
    {data.workouts.length ? <div className="space-y-2">{data.workouts.slice(-20).reverse().map((w) => <Card key={w.id} onClick={() => (w.dayId && SESSION_BY_ID.has(w.dayId) && !w.exercises.length ? setPlaying(SESSION_BY_ID.get(w.dayId)!) : setPast(w))} className="!p-3">
      <div className="flex items-center gap-3"><History className="h-5 w-5 shrink-0" style={{ color: C.dim }} />
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{w.name}</p><p className="text-[13px]" style={{ color: C.dim }}>{new Date(w.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · {fmtDur(w.secs)} · {w.exercises.length ? `${w.exercises.length} exercises` : w.programId === "c25k" ? "Couch to 5K" : w.programId?.startsWith("session-") ? CAT_TITLE[w.programId.slice(8) as SessionCategory] ?? "Guided" : "Workout"}</p></div>
        <ChevronRight className="h-5 w-5" style={{ color: C.dim }} /></div></Card>)}</div>
      : <p className="px-1 text-[14px]" style={{ color: C.dim }}>Your finished workouts show up here.</p>}
    {lib && <Library list={list} data={data} onClose={() => setLib(false)} />}
    {watch && <ExerciseDetail ex={watch} data={data} onClose={() => setWatch(null)} />}
    {body && <BodyMap data={data} list={list} onClose={() => setBody(false)} onOpen={setWatch} onStart={(name, items) => { setBody(false); onStart(startWorkout({ name, exercises: planned(data, items, list) })); }} />}
    {outdoor && <OutdoorHub data={data} update={update} say={say} onClose={() => setOutdoor(false)} />}
    {form && <FormCheck onClose={() => setForm(false)} />}
    {gymOpen && <GymSheet data={data} update={update} onClose={() => setGymOpen(false)} />}
    {scan && <ScanMachine data={data} update={update} onClose={() => setScan(false)} useLabel="Start" onUse={(exId) => { const ex = CATALOG_BY_ID.get(exId); if (!ex) return; const pr = prescription(data.profile.goal, ex, true); onStart(startWorkout({ name: ex.name, exercises: planned(data, [{ exId, name: ex.name, ...pr }], list) })); }} />}
    {cat && <SessionList cat={cat} data={data} onClose={() => setCat(null)} onPlay={setPlaying} />}
    {playing && <SessionPlayer session={playing} onClose={() => setPlaying(null)} onDone={(secs) => saveSession(playing, secs)} />}
    {prog && <ProgramDetail p={prog} data={data} update={update} list={list} onClose={() => setProg(null)} onStartDay={startDay} />}
    {routine && <TemplateEditor routine={routine} list={list} data={data} onClose={() => setRoutine(null)}
      onSave={(r) => { update((d) => ({ ...d, routines: d.routines.some((x) => x.id === r.id) ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r] })); setRoutine(null); say("Template saved."); }}
      onDelete={data.routines.some((x) => x.id === routine.id) ? () => { update((d) => ({ ...d, routines: d.routines.filter((x) => x.id !== routine.id) })); setRoutine(null); } : undefined} />}
    {report && <WorkoutReport w={report} prs={newRecords(data.workouts.filter((x) => Date.parse(x.date) < Date.parse(report.date)), report)} data={data} update={update} onClose={() => setReport(null)} />}
    {past && <Sheet title={past.name} onClose={() => setPast(null)}>
      <p className="mt-1 text-center text-[13px]" style={{ color: C.dim }}>{new Date(past.date).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} · {fmtDur(past.secs)}</p>
      {past.note && <Card className="mt-3 !p-3"><p className="text-[12px] font-semibold uppercase tracking-[.1em]" style={{ color: C.dim }}>Your notes</p><p className="mt-1 whitespace-pre-wrap text-[15px]">{past.note}</p></Card>}
      <div className="mt-4 space-y-2">{past.exercises.map((e, i) => <Card key={i} className="!p-3"><p className="font-semibold" style={{ color: C.lime }}>{e.name}</p>
        <p className="mt-1 text-[14px]" style={{ color: C.dim }}>{e.sets.map((s) => `${fmtNum(s.weight)} ${data.profile.units} × ${s.reps}`).join("  ·  ")}</p></Card>)}</div>
      {past.exercises.length > 0 && <Btn className="mt-4 w-full" onClick={() => { setReport(past); setPast(null); }} testId="fit-past-report"><Trophy className="h-5 w-5" />See the workout report</Btn>}
      <Btn kind="soft" className="mt-4 w-full" onClick={() => { onStart(startWorkout({ name: past.name, exercises: past.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: false })) })) })); setPast(null); }}><Flame className="h-5 w-5" />Do this workout again</Btn>
      {past.exercises.length > 0 && <Btn kind="soft" className="mt-2 w-full" onClick={() => { setRoutine(templateFrom(past)); setPast(null); }} testId="fit-past-template"><ClipboardList className="h-5 w-5" />Save as a template</Btn>}
      <button type="button" onClick={() => { if (window.confirm("Delete this workout from your history?")) { update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== past.id) })); setPast(null); } }} className="mt-4 h-12 w-full text-[15px] font-semibold" style={{ color: C.red }}>Delete workout</button>
    </Sheet>}
  </div>;
}
export { fromKg };

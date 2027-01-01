// Sleep Score inside Todo Super App, in the To Do look (Dec 13, 2026): white pages, Inter, hairlines, black buttons,
// underlined tabs, charcoal at night (components/quiet-plugin). The same nights as the Cooked Sleep app
// (shared/fitSleep.ts) with more on top (shared/sleepInsights.ts): what helps and hurts your sleep from the tags you
// add, chronotype, social jet lag, regularity, sleep debt, a bedtime calculator from sleep cycles, a wind-down
// routine, a month calendar of scores, notes and dreams. Every setting is here too: goal, schedule and reminders,
// Apple Health, the phone-down guess and the routine. The standalone Arise app keeps its own look (FitSleep.tsx).
// The first thing it asks is how you want to track your sleep (TrackChooser, the owner's pick of the Jan 1, 2027
// prototype), and Last night shows only last night, how rested you feel and the one button your way of tracking needs.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BedDouble, Check, ChevronLeft, ChevronRight, Moon, Pause, Pencil, Play, Settings, Sun, Trash2, Watch, Waves, Wind } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { SLEEP_TRACKS, SOURCE_NAME, addNap, addNight, clockOf, emptySleep, lastDays, nightHours, rateNight, scoreWord, sleepScore, sleepStats, type Sleep, type SleepNight, type SleepTrack } from "@shared/fitSleep";
import { DEFAULT_ROUTINE, SLEEP_TAGS, bedtimesFor, bestWorst, chronotype, monthScores, regularity, routineStreak, routineToday, scoreTrend, setNightNote, sleepDebt,
  sleepWidget, socialJetLag, tagImpact, tagName, toggleNightTag, toggleRoutine, tonight, wakeTimesFrom, weekRead } from "@shared/sleepInsights";
import { QpBar, QpButton, QpCard, QpCheck, QpChips, QpEmpty, QpField, QpHead, QpIconButton, QpPage, QpRing, QpRow, QpSection, QpSheet, QpStat, QpSwitch, QpTabs, QpTag } from "@/components/quiet-plugin/QuietKit";
import { publishLifeWidgets } from "@/lib/duoBoard";
import { isNativeApp } from "@/lib/nativeApp";
import { applySleepReminders, connectHealth, healthConnected } from "./fitNative";
import { hm, nightFrom, okNight, phoneGuessOn, setPhoneGuessOn, syncHealthSleep, type SleepGuess } from "./FitSleep";
import { PillowTracker, SOUNDS, startSound } from "./FitSleepLab";
import { usePlus } from "./FitPlus";
import "./quietSleep.css";
import { haptic } from "./fitUi";
import type { Update } from "./fitStore";

// Three pages (the owner, Jan 1, 2027: "make the sleep plugin more simple … this entire plugin looks messy"): last
// night, the week (trends, insights and every night) and tonight.
type Tab = "today" | "week" | "tonight";
const pad = (n: number) => String(n).padStart(2, "0");
const toInput = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dow = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString([], { weekday: "short" });
const longDay = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
const hhmmMin = (v: string) => { const [h, m] = v.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const FACES = ["Awful", "Poor", "OK", "Good", "Great"];
const STAGES = [["deep", "Deep", "var(--q-strong)"], ["core", "Core", "var(--q-accent)"], ["rem", "REM", "var(--q-muted)"], ["awake", "Awake", "var(--q-warn)"]] as const;
const tone = (score: number) => (score >= 85 ? "ok" : score >= 70 ? "accent" : score >= 55 ? "warn" : "bad") as "ok" | "accent" | "warn" | "bad";
const GUESS_FROM: Record<SleepGuess["src"], string> = {
  phone: "A guess from when you last used the app last night and first this morning.",
  schedule: "A guess from your bedtime schedule.",
  iphone: "From your iPhone's time in bed (Sleep Focus), which is a guess too.",
};

export function QuietSleep({ data, update, say, onBreathe, guess, onSkipGuess, onClose }: {
  data: FitData; update: Update; say: (m: string) => void; onBreathe?: () => void;
  guess?: SleepGuess | null; onSkipGuess?: () => void; onClose?: () => void;
}) {
  const sleep = data.sleep ?? emptySleep();
  const [tab, setTab] = useState<Tab>("today");
  const [sheet, setSheet] = useState<"" | "log" | "nap" | "settings" | "sounds" | "pillow">("");
  const [editing, setEditing] = useState<SleepNight | null>(null);
  const [now, setNow] = useState(Date.now());
  const [syncing, setSyncing] = useState(false);
  const native = isNativeApp();
  useEffect(() => { if (!sleep.asleepAt) return; const t = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(t); }, [sleep.asleepAt]);
  // Opening Sleep fills in any nights Apple Health has.
  useEffect(() => {
    if (!healthConnected() || !native) return;
    setSyncing(true);
    syncHealthSleep(update).catch(() => {}).finally(() => setSyncing(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The Home Screen widget follows every change.
  useEffect(() => { publishLifeWidgets({ sleep: sleepWidget(data.sleep) }); }, [data.sleep]);

  const set = (f: (s: Sleep) => Sleep) => update((d) => ({ ...d, sleep: f(d.sleep ?? emptySleep()) }));
  const start = () => { haptic("light"); set((s) => ({ ...s, asleepAt: Date.now() })); say("Sleep timer started. Sleep well."); };
  const cancel = () => set((s) => ({ ...s, asleepAt: undefined }));
  const awake = () => {
    const at = sleep.asleepAt; if (!at) return;
    const end = Date.now();
    if (end - at < 30 * 60_000) { say("That was under 30 minutes, so it wasn't saved as a night."); cancel(); return; }
    haptic("success");
    update((d) => ({ ...d, sleep: addNight(d.sleep, at, end, undefined, { src: "button" }) }));
    say(`Good morning. You slept ${hm((end - at) / 3_600_000)}.`);
  };
  const { plus, ask } = usePlus();
  const lab = (w: "sounds" | "pillow") => { if (!plus) { ask("sleep-lab"); return; } setSheet(w); };

  const last = sleep.nights[sleep.nights.length - 1];
  const trend = scoreTrend(data.sleep, 7);
  const [choosing, setChoosing] = useState(false);
  const way = SLEEP_TRACKS.find((t) => t.id === sleep.track);
  /** Picking how to track: saved, and the way set up (Apple Health connected, the morning check-in on). */
  const pickTrack = async (t: SleepTrack) => {
    set((x) => ({ ...x, track: t }));
    setChoosing(false);
    if (t === "morning") setPhoneGuessOn(true);
    if (t === "watch" && native) {
      setSyncing(true);
      try { await connectHealth(); const n = await syncHealthSleep(update); say(n ? `Got ${n} night${n === 1 ? "" : "s"} from Apple Health.` : "Connected. Nights will come in from Apple Health."); }
      catch (e: any) { say(e?.message || "Couldn't connect Apple Health. You can try again in Settings."); } finally { setSyncing(false); }
    }
    if (t === "bed") lab("pillow");
  };

  // First: how do you want to track your sleep?
  if (!sleep.track && !sleep.nights.length) return <QpPage testId="quiet-sleep">
    {onClose && <QpHead title="Sleep" actions={<QpIconButton onClick={onClose} label="Back"><ChevronLeft size={18} /></QpIconButton>} />}
    <TrackChooser first onPick={(t) => void pickTrack(t)} />
    {sheet === "pillow" && <PillowTracker data={data} update={update} say={say} onClose={() => setSheet("")} />}
  </QpPage>;

  // The one main button, for the way you track.
  const main = sleep.asleepAt ? null
    : way?.id === "tap" || !way ? <QpButton kind="main" big wide onClick={start} testId="qs-start"><Moon size={16} />Going to bed</QpButton>
    : way.id === "bed" ? <QpButton kind="main" big wide onClick={() => lab("pillow")} testId="qs-pillow-start"><BedDouble size={16} />Start with my phone on the bed</QpButton>
    : way.id === "manual" ? <QpButton kind="main" big wide onClick={() => setSheet("log")} testId="qs-log-open">Log a night</QpButton>
    : null;
  return <QpPage testId="quiet-sleep">
    {/* Inside a hub, the hub's own title ("Sleep Score") is the only title (it said Sleep Score, then Sleep, twice):
        here is just how you track, with Change, and the settings. */}
    {(() => {
      const wayLine = <span data-testid="qs-way">Tracking with {way ? way.short : "the Going to bed button"} · <button type="button" className="qp-link" onClick={() => setChoosing(true)} data-testid="qs-way-change">Change</button></span>;
      const gear = <QpIconButton onClick={() => setSheet("settings")} label="Sleep settings" testId="qs-settings-open"><Settings size={17} /></QpIconButton>;
      return onClose ? <QpHead title="Sleep" sub={wayLine} actions={<><QpIconButton onClick={onClose} label="Back"><ChevronLeft size={18} /></QpIconButton>{gear}</>} />
        : <div className="qs-wayrow" style={{ display: "flex", alignItems: "center", gap: 10, margin: "2px 0 6px" }}><p className="qp-muted" style={{ flex: 1, margin: 0, fontSize: 15 }}>{wayLine}</p>{gear}</div>;
    })()}
    <QpTabs value={tab} onChange={setTab} label="Sleep pages" tabs={[
      { id: "today", label: "Last night", testId: "qs-tab-today" }, { id: "week", label: "Week", testId: "qs-tab-week" },
      { id: "tonight", label: "Tonight", testId: "qs-tab-tonight" }]} />

    {tab === "today" && <>
      {!sleep.asleepAt && guess && <CheckIn guess={guess} update={update} say={say} onSkip={() => onSkipGuess?.()} />}
      {sleep.asleepAt
        ? <QpCard className="qs-night" testId="qs-asleep">
            <Moon size={22} />
            <p className="qs-big">{hm(Math.max(0, now - sleep.asleepAt) / 3_600_000)}</p>
            <p className="qp-muted">Asleep since {clock(sleep.asleepAt)}</p>
            <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "center" }}>
              <QpButton kind="main" big onClick={awake} testId="qs-awake"><Sun size={16} />I'm up</QpButton>
              <QpButton big onClick={cancel}>Undo</QpButton>
            </div>
          </QpCard>
        : <LastNight night={last} sleep={sleep} update={update} onEdit={() => last && setEditing(last)} way={way?.id} />}
      {main && <div style={{ marginTop: 14 }}>{main}</div>}
      {!sleep.asleepAt && <p className="qs-more" style={{ marginTop: 12, display: "flex", gap: 16, justifyContent: "center", fontSize: 14 }}>
        {way?.id !== "manual" && <button type="button" className="qp-link" onClick={() => setSheet("log")} data-testid="qs-log-night">Log a night</button>}
        <button type="button" className="qp-link" onClick={() => setSheet("nap")} data-testid="qs-nap-open">Log a nap</button></p>}
      {syncing && <p className="qp-muted" style={{ marginTop: 8, fontSize: 12, textAlign: "center" }}>Checking Apple Health…</p>}
    </>}

    {/* The week: the numbers, trends and insights, then every night (they were three tabs). */}
    {tab === "week" && <>
      <div className="qp-grid is-4" style={{ marginTop: 14 }} data-testid="qs-week-stats">
        <QpStat label="7-night score" value={trend ? trend.now : "–"} note={trend?.before != null ? `${trend.now - trend.before >= 0 ? "+" : ""}${trend.now - trend.before} vs week before` : "average"} />
        <QpStat label="Average" value={(() => { const st = sleepStats(data.sleep, 7); return st.n ? hm(st.avg) : "–"; })()} note={`goal ${sleep.goalH}h`} />
        <QpStat label="Sleep debt" value={sleep.nights.length ? `${sleepDebt(data.sleep, 7)}h` : "–"} note="last 7 nights" />
        <QpStat label="Regularity" value={regularity(data.sleep) ?? "–"} note="out of 100" />
      </div>
      <Trends data={data} onPick={(n) => setEditing(n)} />
      <Insights data={data} />
      <QpSection title="Every night" testId="qs-history-section"><History sleep={sleep} onPick={setEditing} /></QpSection>
      <p className="qp-muted" style={{ fontSize: 12, marginTop: 24 }}>Most adults do best with 7 to 9 hours. The score weighs hours against your goal (60), deep and REM sleep or how rested you felt (25) and a steady bedtime (15). Not a medical measure.</p>
    </>}
    {tab === "tonight" && <>
      {!sleep.schedule && <button type="button" className="qp-note" style={{ marginTop: 14, width: "100%", textAlign: "left" }} onClick={() => setSheet("settings")} data-testid="qs-remind-setup">
        <b>Set a bedtime and wake time.</b> You'll get a wind-down nudge, a bedtime reminder and a one-tap check-in each morning.</button>}
      <Tonight data={data} set={set} onBreathe={onBreathe} onSounds={() => lab("sounds")} onPillow={() => lab("pillow")} plus={plus} />
    </>}

    {choosing && <QpSheet title="How you track" onClose={() => setChoosing(false)} testId="qs-way-sheet"><TrackChooser now={sleep.track} onPick={(t) => void pickTrack(t)} /></QpSheet>}
    {sheet === "log" && <NightSheet data={data} update={update} say={say} onClose={() => setSheet("")} />}
    {editing && <NightSheet night={editing} data={data} update={update} say={say} onClose={() => setEditing(null)} />}
    {sheet === "nap" && <NapSheet update={update} say={say} onClose={() => setSheet("")} />}
    {sheet === "settings" && <SettingsSheet data={data} update={update} say={say} onClose={() => setSheet("")} />}
    {sheet === "sounds" && <QuietSounds onClose={() => setSheet("")} />}
    {sheet === "pillow" && <PillowTracker data={data} update={update} say={say} onClose={() => setSheet("")} />}
  </QpPage>;
}

const TRACK_ICON: Record<SleepTrack, ReactNode> = { watch: <Watch size={19} />, tap: <Moon size={19} />, bed: <BedDouble size={19} />, morning: <Sun size={19} />, manual: <Pencil size={18} /> };
/** How do you want to track your sleep? Four ways in one plain sentence each, and typing nights in yourself. First on a new
 *  Sleep, and again from "Change" under the title (where the nights you have stay). */
function TrackChooser({ first, now, onPick }: { first?: boolean; now?: SleepTrack; onPick: (t: SleepTrack) => void }) {
  const [pick, setPick] = useState<SleepTrack>(now ?? "watch");
  const main = SLEEP_TRACKS.filter((t) => t.id !== "manual");
  const chosen = SLEEP_TRACKS.find((t) => t.id === pick)!;
  return <div className="qs-track" data-testid="qs-track">
    {first && <><p className="qp-label" style={{ margin: "4px 0 2px" }}>Welcome to Sleep</p>
      <h2 className="qs-track-q">How do you want to track your sleep?</h2></>}
    <p className="qp-muted" style={{ fontSize: 14, margin: "4px 0 12px" }}>{first ? "Pick one. Every way gives you a sleep score, and you can change it any time." : "Your nights stay when you switch. New nights come in the new way."}</p>
    <div role="radiogroup" aria-label="How to track your sleep" style={{ display: "grid", gap: 8 }}>
      {(first ? main : SLEEP_TRACKS).map((t) => <button key={t.id} type="button" role="radio" aria-checked={pick === t.id} onClick={() => { haptic("light"); setPick(t.id); }}
        className={`qs-way ${pick === t.id ? "is-on" : ""}`} data-testid={`qs-way-${t.id}`}>
        <span className="qs-way-icon" aria-hidden="true">{TRACK_ICON[t.id]}</span>
        <span className="qs-way-text"><span className="qs-way-name">{t.name}{t.tag && <span className="qs-way-tag">{t.tag}</span>}</span><span className="qs-way-line">{t.line}</span></span>
        <span className="qs-way-dot" aria-hidden="true">{pick === t.id && <Check size={14} strokeWidth={3} />}</span>
      </button>)}
    </div>
    {first && <p style={{ textAlign: "center", marginTop: 10 }}><button type="button" className="qp-link" onClick={() => onPick("manual")} data-testid="qs-way-type">Or type your nights in yourself</button></p>}
    <div className={first ? "qs-track-go" : ""} style={{ marginTop: 14 }}><QpButton kind="main" big wide onClick={() => onPick(pick)} testId="qs-way-continue">{first ? `Continue with ${chosen.name}` : `Use ${chosen.name}`}</QpButton></div>
  </div>;
}

/** This morning's check-in: last night as the app worked it out, to fix and save, or dismiss. */
function CheckIn({ guess, update, say, onSkip }: { guess: SleepGuess; update: Update; say: (m: string) => void; onSkip: () => void }) {
  const [bed, setBed] = useState(toInput(guess.bed)), [wake, setWake] = useState(toInput(guess.wake));
  const [q, setQ] = useState(0);
  const changed = bed !== toInput(guess.bed) || wake !== toInput(guess.wake);
  const t = changed ? nightFrom(dayKey(), bed, wake) : guess;
  const ok = okNight(t.bed, t.wake);
  const save = () => {
    if (!ok) { say("Those times don't look right. Sleep is between 30 minutes and 20 hours."); return; }
    haptic("success");
    update((d) => ({ ...d, sleep: addNight(d.sleep, t.bed, t.wake, q || undefined, { src: changed ? "manual" : guess.src === "iphone" ? "health" : guess.src }) }));
    say(`Saved ${hm((t.wake - t.bed) / 3_600_000)} of sleep.`);
  };
  return <QpCard raised testId="qs-checkin" className="qs-gap">
    <p className="qp-label" style={{ margin: 0 }}>Good morning · when did you sleep?</p>
    <p className="qs-big" style={{ textAlign: "left" }}>{ok ? hm((t.wake - t.bed) / 3_600_000) : "–"}</p>
    <p className="qp-muted" style={{ fontSize: 13 }}>{GUESS_FROM[guess.src]} Fix the times if they're off.</p>
    <div className="qp-grid is-2" style={{ marginTop: 12 }}>
      <QpField label="Fell asleep"><input type="time" className="qp-field" value={bed} onChange={(e) => e.target.value && setBed(e.target.value)} data-testid="qs-checkin-bed" /></QpField>
      <QpField label="Woke up"><input type="time" className="qp-field" value={wake} onChange={(e) => e.target.value && setWake(e.target.value)} data-testid="qs-checkin-wake" /></QpField>
    </div>
    <Rested q={q} setQ={setQ} />
    <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
      <QpButton kind="main" onClick={save} testId="qs-checkin-save">Save last night</QpButton>
      <QpButton kind="plain" onClick={onSkip}>Not now</QpButton>
    </div>
  </QpCard>;
}

function Rested({ q, setQ }: { q: number; setQ: (n: number) => void }) {
  return <div style={{ marginTop: 12 }}><p className="qp-label" style={{ margin: "0 0 6px" }}>How rested do you feel?</p>
    <QpChips value={q} onChange={(v) => { haptic("light"); setQ(v === q ? 0 : v); }} options={FACES.map((f, i) => [i + 1, f] as [number, ReactNode])} label="How rested" /></div>;
}

function StageBar({ n }: { n: SleepNight }) {
  if (!n.stages) return null;
  const s = n.stages, total = s.deep + s.rem + s.core + s.awake || 1;
  return <div style={{ marginTop: 14 }}>
    <div className="qs-stages" role="img" aria-label={`Deep ${s.deep} minutes, core ${s.core}, REM ${s.rem}, awake ${s.awake}`}>
      {STAGES.map(([k, , c]) => <span key={k} style={{ width: `${(s[k] / total) * 100}%`, background: c }} />)}</div>
    <div className="qp-grid is-4" style={{ marginTop: 8, gap: 6 }}>{STAGES.map(([k, name, c]) => <div key={k} style={{ fontSize: 12 }}>
      <span className="strong" style={{ fontWeight: 600 }}>{hm(s[k] / 60).replace(/^0h /, "")}</span>
      <span className="qp-muted" style={{ display: "flex", alignItems: "center", gap: 5 }}><i style={{ width: 8, height: 8, borderRadius: 4, background: c, display: "inline-block" }} />{name}</span></div>)}</div>
  </div>;
}

function TagPicker({ night, update }: { night: SleepNight; update: Update }) {
  return <div className="qp-chips is-wrap" role="group" aria-label="What happened" data-testid="qs-tags">
    {SLEEP_TAGS.map((t) => <button key={t.id} type="button" className="qp-chip" aria-pressed={!!night.tags?.includes(t.id)} data-testid={`qs-tag-${t.id}`}
      onClick={() => { haptic("light"); update((d) => ({ ...d, sleep: toggleNightTag(d.sleep ?? emptySleep(), night.date, t.id) })); }}>{t.name}</button>)}
  </div>;
}

const EMPTY_FOR: Record<SleepTrack, string> = {
  watch: "Wear your Apple Watch to bed tonight. The night comes in by itself in the morning.",
  tap: "Tap Going to bed tonight, and I'm up when you wake.",
  bed: "Tonight, start with your phone on the bed before you sleep.",
  morning: "Tomorrow morning we'll ask about your night. Just check the times.",
  manual: "Log last night's bedtime and wake time.",
};
function LastNight({ night, sleep, update, onEdit, way }: { night?: SleepNight; sleep: Sleep; update: Update; onEdit: () => void; way?: SleepTrack }) {
  const [tagging, setTagging] = useState(false);
  if (!night) return <div className="qs-gap" data-testid="qs-last"><QpEmpty title="No nights yet">{EMPTY_FOR[way ?? "tap"]}</QpEmpty></div>;
  const sc = sleepScore(night, sleep);
  const isToday = night.date === dayKey();
  return <QpCard className="qs-gap" testId="qs-last">
    <div className="qs-hero">
      <QpRing value={sc.score} total={100} size={104} color={`var(--q-${tone(sc.score) === "accent" ? "accent" : tone(sc.score)})`} text={String(sc.score)} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <p className="qp-label" style={{ margin: 0 }}>{isToday ? "Last night" : longDay(night.date)}</p>
        <p className="qs-big" style={{ textAlign: "left", margin: "2px 0" }}>{hm(nightHours(night))}</p>
        <p className="qp-muted" style={{ fontSize: 13 }}>{clock(night.bed)} to {clock(night.wake)}</p>
        <p style={{ marginTop: 6, display: "flex", gap: 6, flexWrap: "wrap" }}><QpTag tone={tone(sc.score)}>{scoreWord(sc.score)}</QpTag>{night.src && <QpTag>{SOURCE_NAME[night.src]}</QpTag>}</p>
      </div>
      <QpButton kind="plain" onClick={onEdit} testId="qs-last-edit">Edit</QpButton>
    </div>
    <StageBar n={night} />
    {!night.q && <Rested q={0} setQ={(q) => update((d) => ({ ...d, sleep: rateNight(d.sleep, night.date, q) }))} />}
    {/* What happened yesterday (caffeine, a late workout…): one small line until it's opened; Insights uses it. */}
    <div style={{ marginTop: 14 }}>
      <p className="qp-label" style={{ margin: "0 0 6px", display: "flex" }}>What happened yesterday<span className="qp-grow" /><button type="button" className="qp-link" onClick={() => setTagging(!tagging)} data-testid="qs-tags-open">{tagging ? "Done" : night.tags?.length ? "Change" : "Add"}</button></p>
      {tagging ? <TagPicker night={night} update={update} />
        : night.tags?.length ? <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{night.tags.map((t) => <QpTag key={t}>{tagName(t)}</QpTag>)}</p>
        : null}
      {night.note && <p style={{ marginTop: 8, fontSize: 13 }}>“{night.note}”</p>}
    </div>
  </QpCard>;
}

/** Hours slept per night, with the goal as a line. */
function Bars({ sleep, days }: { sleep: Sleep | undefined; days: number }) {
  const list = lastDays(sleep, days), goal = sleep?.goalH ?? 8;
  const top = Math.max(goal + 1.5, ...list.map((d) => d.h ?? 0));
  const labelEvery = days > 30 ? 15 : days > 7 ? 5 : 1;
  return <div className="qs-bars" role="img" aria-label={`Hours slept, last ${days} nights`} data-testid="qs-bars">
    <div className="qs-goal" style={{ bottom: `calc(16px + ${(goal / top) * 100}% - ${(goal / top) * 16}px)` }}><span>{goal}h</span></div>
    {list.map((d, i) => <div key={d.date} className="qs-bar-col">
      <i className={d.h == null ? "is-none" : d.h >= goal - 0.25 ? "is-met" : ""} style={{ height: d.h ? `${Math.max(4, (d.h / top) * 100)}%` : 3 }} title={d.h ? `${dow(d.date)}: ${hm(d.h)}` : `${dow(d.date)}: none`} />
      <span>{days <= 7 ? dow(d.date).slice(0, 1) : (days - 1 - i) % labelEvery === 0 ? new Date(`${d.date}T12:00:00`).getDate() : ""}</span>
    </div>)}
  </div>;
}

function Trends({ data, onPick }: { data: FitData; onPick: (n: SleepNight) => void }) {
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const st = sleepStats(data.sleep, range);
  const [month, setMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const scores = useMemo(() => monthScores(data.sleep, month.y, month.m), [data.sleep, month]);
  const first = new Date(month.y, month.m, 1), daysIn = new Date(month.y, month.m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const step = (by: number) => setMonth(({ y, m }) => { const d = new Date(y, m + by, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const byDate = new Map((data.sleep?.nights ?? []).map((n) => [n.date, n]));
  return <>
    <QpSection title="Hours slept" end={<QpChips value={range} onChange={setRange} options={[[7, "7 days"], [30, "30 days"], [90, "90 days"]]} label="Range" />}>
      <QpCard><Bars sleep={data.sleep} days={range} /></QpCard>
    </QpSection>
    <div className="qp-grid is-3 qs-after">
      <QpStat label="Average" value={st.n ? hm(st.avg) : "–"} note={`${st.n} nights logged`} />
      <QpStat label="At goal" value={`${st.hit}/${st.n}`} note={`${data.sleep?.goalH ?? 8}h or more`} />
      <QpStat label="Sleep debt" value={st.n ? hm(st.debt) : "–"} note={`last ${range} days`} />
      <QpStat label="Usual bedtime" value={st.avgBed != null ? clockOf(st.avgBed) : "–"} />
      <QpStat label="Usual wake" value={st.avgWake != null ? clockOf(st.avgWake) : "–"} />
      <QpStat label="Bedtime moves" value={st.n > 1 ? `±${st.bedSpread} min` : "–"} note={st.n > 1 ? (st.bedSpread <= 30 ? "Steady" : st.bedSpread <= 60 ? "Fair" : "All over") : ""} />
    </div>
    <QpSection title="Calendar" end={<span style={{ display: "flex", gap: 4, alignItems: "center" }}>
      <QpIconButton onClick={() => step(-1)} label="Last month"><ChevronLeft size={16} /></QpIconButton>
      <span style={{ fontSize: 13, minWidth: 110, textAlign: "center" }}>{first.toLocaleDateString([], { month: "long", year: "numeric" })}</span>
      <QpIconButton onClick={() => step(1)} label="Next month"><ChevronRight size={16} /></QpIconButton></span>}>
      <QpCard testId="qs-calendar"><div className="qs-cal">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <b key={i}>{d}</b>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: daysIn }, (_, i) => {
          const k = `${month.y}-${pad(month.m + 1)}-${pad(i + 1)}`, sc = scores.get(k), n = byDate.get(k);
          return <button key={k} type="button" disabled={!n} onClick={() => n && onPick(n)} className={`${sc != null ? `is-${tone(sc)}` : ""} ${k === dayKey() ? "is-today" : ""}`} aria-label={sc != null ? `${longDay(k)}: score ${sc}` : longDay(k)}>
            <span>{i + 1}</span>{sc != null && <em>{sc}</em>}</button>;
        })}
      </div></QpCard>
    </QpSection>
  </>;
}

function Insights({ data }: { data: FitData }) {
  const s = data.sleep;
  const chrono = chronotype(s), jet = socialJetLag(s), reg = regularity(s), impact = tagImpact(s), bw = bestWorst(s), debt14 = sleepDebt(s, 14);
  return <>
    <QpSection title="This week"><p className="qp-note" data-testid="qs-week-read">{weekRead(s)}</p></QpSection>
    <div className="qp-grid is-2" style={{ marginTop: 14 }}>
      <QpCard testId="qs-chronotype"><p className="qp-label" style={{ margin: 0 }}>Chronotype</p>
        <p className="qs-mid">{chrono ? chrono.label : "–"}</p>
        <p className="qp-muted" style={{ fontSize: 13 }}>{chrono ? `The middle of your sleep is about ${chrono.mid}${chrono.free ? " on days off" : ""}. ${chrono.label === "Night owl" ? "Morning light and a steady wake time pull your clock earlier." : chrono.label === "Early bird" ? "Your body likes early nights. Guard your bedtime." : "Your clock sits in the middle, like most people's."}` : "Shows after five nights."}</p></QpCard>
      <QpCard testId="qs-jetlag"><p className="qp-label" style={{ margin: 0 }}>Social jet lag</p>
        <p className="qs-mid">{jet != null ? `${jet}h` : "–"}</p>
        <p className="qp-muted" style={{ fontSize: 13 }}>{jet == null ? "How far your sleep moves on days off. Shows after a couple of weekends." : jet >= 1 ? "Your weekends shift your sleep like flying a time zone away. Keeping wake time within an hour helps Mondays." : "Weekends and weekdays line up well."}</p></QpCard>
      <QpCard testId="qs-regularity"><p className="qp-label" style={{ margin: 0 }}>Regularity</p>
        <p className="qs-mid">{reg ?? "–"}<span className="qp-muted" style={{ fontSize: 14 }}>{reg != null ? " / 100" : ""}</span></p>
        {reg != null && <QpBar value={reg / 100} tone={reg >= 75 ? "ok" : reg >= 50 ? "warn" : "bad"} label="Regularity" />}
        <p className="qp-muted" style={{ fontSize: 13, marginTop: 6 }}>How steady your bedtime and wake time are over two weeks.</p></QpCard>
      <QpCard testId="qs-debt"><p className="qp-label" style={{ margin: 0 }}>Sleep debt</p>
        <p className="qs-mid">{debt14}h</p>
        <p className="qp-muted" style={{ fontSize: 13 }}>{debt14 >= 5 ? `Short over the last two weeks. An extra 30 minutes a night pays it back in about ${Math.ceil(debt14 / 0.5)} nights.` : "Over the last two weeks. You're close to even."}</p></QpCard>
    </div>
    <QpSection title="What changes your sleep" testId="qs-impact">
      {impact.length ? <QpCard tight><div className="qp-list">{impact.map((x) => <QpRow key={x.tag} title={x.name} sub={`${x.n} nights tagged · ${x.with} with, ${x.without} without`}
        end={<QpTag tone={x.diff <= -3 ? "bad" : x.diff >= 3 ? "ok" : ""}>{x.diff > 0 ? "+" : ""}{x.diff} points</QpTag>} />)}</div></QpCard>
        : <QpEmpty title="Tag a few nights">Tag what happened (caffeine, alcohol, a late meal, reading) on at least three nights each, and this shows how each one moves your score.</QpEmpty>}
    </QpSection>
    {bw && <QpSection title="Last 30 days"><div className="qp-grid is-2">
      <QpCard><p className="qp-label" style={{ margin: 0 }}>Best night</p><p className="qs-mid">{bw.bestScore}</p><p className="qp-muted" style={{ fontSize: 13 }}>{longDay(bw.best.date)} · {hm(nightHours(bw.best))}{bw.best.tags?.length ? ` · ${bw.best.tags.map(tagName).join(", ")}` : ""}</p></QpCard>
      <QpCard><p className="qp-label" style={{ margin: 0 }}>Hardest night</p><p className="qs-mid">{bw.worstScore}</p><p className="qp-muted" style={{ fontSize: 13 }}>{longDay(bw.worst.date)} · {hm(nightHours(bw.worst))}{bw.worst.tags?.length ? ` · ${bw.worst.tags.map(tagName).join(", ")}` : ""}</p></QpCard>
    </div></QpSection>}
  </>;
}

function Tonight({ data, set, onBreathe, onSounds, onPillow, plus }: { data: FitData; set: (f: (s: Sleep) => Sleep) => void; onBreathe?: () => void; onSounds: () => void; onPillow: () => void; plus: boolean }) {
  const s = data.sleep;
  const t = tonight(s);
  const [wake, setWake] = useState(s?.schedule?.wake ?? "06:30");
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const today = dayKey();
  const routine = s?.routine?.length ? s.routine : null;
  const done = routineToday(s, today);
  const streak = routineStreak(s, today);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  return <>
    {t && <QpCard className="qs-gap" testId="qs-tonight"><div className="qp-grid is-2">
      <div><p className="qp-label" style={{ margin: 0 }}>Wind down at</p><p className="qs-mid">{t.windDown}</p></div>
      <div><p className="qp-label" style={{ margin: 0 }}>In bed by</p><p className="qs-mid">{t.bedtime}</p></div></div>
      <p className="qp-muted" style={{ fontSize: 13, marginTop: 6 }}>From your schedule. For {s?.goalH ?? 8} hours before your {clockOf(hhmmMin(s!.schedule!.wake))} wake-up, be asleep by {t.ideal}.</p></QpCard>}

    <QpSection title="Wind-down routine" end={routine ? <span className="qp-muted" style={{ fontSize: 12 }}>{streak ? `${streak} night${streak === 1 ? "" : "s"} in a row` : ""}</span> : null} testId="qs-routine">
      {!routine ? <QpEmpty title="Build a wind-down routine" action={<QpButton kind="main" onClick={() => set((x) => ({ ...x, routine: DEFAULT_ROUTINE }))} testId="qs-routine-start">Start with a simple one</QpButton>}>
          A few steps each evening tell your body it's time to sleep. Tick them off as you go.</QpEmpty>
        : <QpCard tight><div className="qp-list">
            {routine.map((step, i) => <QpRow key={i} title={step} done={done.includes(i)}
              start={<QpCheck on={done.includes(i)} round label={step} onClick={() => { haptic("light"); set((x) => toggleRoutine(x, today, i)); }} testId={`qs-routine-${i}`} />}
              end={editing ? <QpIconButton onClick={() => set((x) => ({ ...x, routine: (x.routine ?? []).filter((_, j) => j !== i), routineDone: [] }))} label={`Remove ${step}`}><Trash2 size={15} /></QpIconButton> : undefined} />)}
          </div>
          {editing && <form style={{ display: "flex", gap: 8, padding: "10px 12px" }} onSubmit={(e) => { e.preventDefault(); const v = draft.trim(); if (!v) return; set((x) => ({ ...x, routine: [...(x.routine ?? []), v.slice(0, 60)].slice(0, 12) })); setDraft(""); }}>
            <input className="qp-field" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a step" maxLength={60} data-testid="qs-routine-new" />
            <QpButton type="submit" kind="main">Add</QpButton></form>}
          <div style={{ padding: "6px 12px 10px", display: "flex", justifyContent: "space-between" }}>
            <span className="qp-muted" style={{ fontSize: 12 }}>{done.length}/{routine.length} done tonight</span>
            <button type="button" className="qp-link" onClick={() => setEditing(!editing)} data-testid="qs-routine-edit">{editing ? "Done" : "Edit steps"}</button></div>
        </QpCard>}
    </QpSection>

    <QpSection title="Bedtime calculator" testId="qs-calc">
      <QpCard>
        <QpField label="I want to wake up at"><input type="time" className="qp-field" value={wake} onChange={(e) => e.target.value && setWake(e.target.value)} data-testid="qs-calc-wake" style={{ maxWidth: 160 }} /></QpField>
        <p className="qp-muted" style={{ fontSize: 13, margin: "10px 0 6px" }}>Go to bed at one of these to wake between 90-minute sleep cycles, not in the middle of one:</p>
        <div className="qp-grid is-3">{bedtimesFor(wake).map((b) => <div key={b.cycles} className="qs-pick"><b>{b.bed}</b><span>{b.hours}h · {b.cycles} cycles</span></div>)}</div>
        <p className="qp-muted" style={{ fontSize: 13, margin: "14px 0 6px" }}>Going to bed now? Set an alarm for:</p>
        <div className="qp-grid is-3">{wakeTimesFrom(nowMin).map((b) => <div key={b.cycles} className="qs-pick"><b>{b.wake}</b><span>{b.hours}h · {b.cycles} cycles</span></div>)}</div>
      </QpCard>
    </QpSection>

    <QpSection title="Help falling asleep">
      <QpCard tight><div className="qp-list">
        {onBreathe && <QpRow onClick={onBreathe} start={<Wind size={18} className="qp-muted" />} title="Wind-down breathing" sub="Slow breathing that calms you for sleep" end={<ChevronRight size={16} className="qp-muted" />} testId="qs-breathe" />}
        <QpRow onClick={onSounds} start={<Waves size={18} className="qp-muted" />} title="Sleep sounds" sub="Rain, ocean, fan and noise, with a fade-out timer" end={plus ? <ChevronRight size={16} className="qp-muted" /> : <QpTag tone="accent">Plus</QpTag>} testId="qs-sounds" />
        <QpRow onClick={onPillow} start={<BedDouble size={18} className="qp-muted" />} title="Pillow tracking and smart alarm" sub="Your phone feels how you move and wakes you in light sleep" end={plus ? <ChevronRight size={16} className="qp-muted" /> : <QpTag tone="accent">Plus</QpTag>} testId="qs-pillow" />
      </div></QpCard>
    </QpSection>
  </>;
}

function History({ sleep, onPick }: { sleep: Sleep; onPick: (n: SleepNight) => void }) {
  const [q, setQ] = useState("");
  const list = [...sleep.nights].reverse().filter((n) => !q || (n.note ?? "").toLowerCase().includes(q.toLowerCase()) || (n.tags ?? []).some((t) => tagName(t).toLowerCase().includes(q.toLowerCase())));
  if (!sleep.nights.length && !(sleep.naps?.length)) return <QpEmpty title="No nights yet">Nights you sleep, log or bring in from Apple Health show here.</QpEmpty>;
  return <>
    <input className="qp-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes and tags" style={{ marginTop: 14 }} data-testid="qs-history-search" />
    <QpCard tight className="qs-gap"><div className="qp-list">{list.slice(0, 120).map((n) => { const sc = sleepScore(n, sleep).score; return <QpRow key={n.date} onClick={() => onPick(n)} testId={`qs-night-${n.date}`}
      title={`${longDay(n.date)} · ${hm(nightHours(n))}`}
      sub={`${clock(n.bed)} to ${clock(n.wake)}${n.q ? ` · ${FACES[n.q - 1]}` : ""}${n.src ? ` · ${SOURCE_NAME[n.src]}` : ""}${n.note ? ` · “${n.note.slice(0, 40)}${n.note.length > 40 ? "…" : ""}”` : ""}`}
      tags={n.tags?.length ? n.tags.slice(0, 4).map((t) => <QpTag key={t}>{tagName(t)}</QpTag>) : undefined}
      end={<QpTag tone={tone(sc)}>{sc}</QpTag>} />; })}</div></QpCard>
    {(sleep.naps?.length ?? 0) > 0 && <QpSection title="Naps"><QpCard tight><div className="qp-list">{sleep.naps!.slice(-10).reverse().map((x) => <QpRow key={x.start} title={`${longDay(dayKey(new Date(x.start)))}`} sub={`${clock(x.start)} · ${Math.round((x.end - x.start) / 60_000)} min`} />)}</div></QpCard></QpSection>}
  </>;
}

function NightSheet({ night, data, update, say, onClose }: { night?: SleepNight; data: FitData; update: Update; say: (m: string) => void; onClose: () => void }) {
  const [day, setDay] = useState(night?.date ?? dayKey());
  const [bed, setBed] = useState(night ? toInput(night.bed) : data.sleep?.schedule?.bed ?? "22:30");
  const [wake, setWake] = useState(night ? toInput(night.wake) : data.sleep?.schedule?.wake ?? "06:30");
  const [q, setQ] = useState(night?.q ?? 0);
  const [note, setNote] = useState(night?.note ?? "");
  const [tags, setTags] = useState<string[]>(night?.tags ?? []);
  const [confirm, setConfirm] = useState(false);
  const t = nightFrom(day, bed, wake);
  const ok = okNight(t.bed, t.wake);
  const save = () => {
    if (!ok) { say("Those times don't look right. Sleep is between 30 minutes and 20 hours, and not in the future."); return; }
    haptic("success");
    update((d) => {
      let s = night && night.date !== day ? { ...(d.sleep ?? emptySleep()), nights: (d.sleep?.nights ?? []).filter((n) => n.date !== night.date) } : d.sleep;
      // Changing a Health night's times makes it yours (its stages no longer fit).
      const keep = night && toInput(night.bed) === bed && toInput(night.wake) === wake && night.date === day;
      s = addNight(s, t.bed, t.wake, q || undefined, keep ? { src: night!.src, stages: night!.stages, asleepMin: night!.asleepMin } : { src: "manual" });
      const date = dayKey(new Date(t.wake));
      s = { ...s, nights: s.nights.map((n) => { if (n.date !== date) return n; const { tags: _t, ...rest } = n; return tags.length ? { ...rest, tags } : rest; }) };
      s = setNightNote(s, date, note);
      return { ...d, sleep: s };
    });
    say(`Saved ${hm((t.wake - t.bed) / 3_600_000)} of sleep.`); onClose();
  };
  const remove = () => { if (!night) return; update((d) => ({ ...d, sleep: { ...(d.sleep ?? emptySleep()), nights: (d.sleep?.nights ?? []).filter((n) => n.date !== night.date) } })); say("Night deleted."); onClose(); };
  return <QpSheet title={night ? "Edit night" : "Log a night"} onClose={onClose} testId="qs-night-sheet">
    <div className="qp-form">
      <QpField label="Morning you woke up"><input type="date" className="qp-field" value={day} max={dayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} /></QpField>
      <div className="qp-grid is-2">
        <QpField label="Went to sleep"><input type="time" className="qp-field" value={bed} onChange={(e) => setBed(e.target.value)} data-testid="qs-night-bed" /></QpField>
        <QpField label="Woke up"><input type="time" className="qp-field" value={wake} onChange={(e) => setWake(e.target.value)} data-testid="qs-night-wake" /></QpField>
      </div>
      <p style={{ fontWeight: 600, fontSize: 14 }} className={ok ? "strong" : "bad"}>{ok ? `${hm((t.wake - t.bed) / 3_600_000)} · ${clock(t.bed)} to ${clock(t.wake)}` : "Check the times"}</p>
      <Rested q={q} setQ={setQ} />
      <div><p className="qp-label" style={{ margin: "0 0 6px" }}>What happened</p>
        <div className="qp-chips is-wrap" role="group" aria-label="What happened">{SLEEP_TAGS.map((x) => <button key={x.id} type="button" className="qp-chip" aria-pressed={tags.includes(x.id)}
          onClick={() => setTags(tags.includes(x.id) ? tags.filter((y) => y !== x.id) : [...tags, x.id])}>{x.name}</button>)}</div></div>
      <QpField label="Note or dream"><textarea className="qp-field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} placeholder="Anything about the night" data-testid="qs-night-note" /></QpField>
      {night?.stages && <p className="qp-muted" style={{ fontSize: 12 }}>From Apple Health. Changing the times keeps your times but drops the stages.</p>}
      <QpButton kind="main" big wide onClick={save} testId="qs-night-save">Save night</QpButton>
      {night && (confirm
        ? <div className="qp-note is-bad" style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ flex: 1 }}>Delete this night? This can't be undone.</span>
            <QpButton kind="danger" onClick={remove} testId="qs-night-delete-yes">Delete</QpButton><QpButton onClick={() => setConfirm(false)}>Keep</QpButton></div>
        : <QpButton kind="plain" wide onClick={() => setConfirm(true)} testId="qs-night-delete"><Trash2 size={15} />Delete this night</QpButton>)}
    </div>
  </QpSheet>;
}

function NapSheet({ update, say, onClose }: { update: Update; say: (m: string) => void; onClose: () => void }) {
  const [startAt, setStart] = useState(() => toInput(Date.now() - 30 * 60_000));
  const [mins, setMins] = useState(20);
  const save = () => {
    const [h, m] = startAt.split(":").map(Number); const s = new Date(); s.setHours(h, m, 0, 0);
    if (s.getTime() > Date.now()) s.setDate(s.getDate() - 1);
    update((d) => ({ ...d, sleep: addNap(d.sleep, s.getTime(), s.getTime() + mins * 60_000) }));
    haptic("success"); say(`Saved a ${mins}-minute nap.`); onClose();
  };
  return <QpSheet title="Log a nap" onClose={onClose} testId="qs-nap-sheet"><div className="qp-form">
    <QpField label="Fell asleep"><input type="time" className="qp-field" value={startAt} onChange={(e) => setStart(e.target.value)} /></QpField>
    <div><p className="qp-label" style={{ margin: "0 0 6px" }}>How long</p><QpChips value={mins} onChange={setMins} options={[10, 20, 30, 60, 90].map((m) => [m, `${m} min`] as [number, ReactNode])} label="How long" /></div>
    <p className="qp-muted" style={{ fontSize: 12 }}>20 minutes refreshes without grogginess; 90 is a full sleep cycle.</p>
    <QpButton kind="main" big wide onClick={save} testId="qs-nap-save">Save nap</QpButton>
  </div></QpSheet>;
}

/** Every Sleep Score setting on one page. */
function SettingsSheet({ data, update, say, onClose }: { data: FitData; update: Update; say: (m: string) => void; onClose: () => void }) {
  const sl = data.sleep ?? emptySleep();
  const usual = sleepStats(data.sleep, 14);
  const asInput = (m: number | null, d: string) => (m == null ? d : `${pad(Math.floor((Math.round(m / 15) * 15 % 1440) / 60))}:${pad((Math.round(m / 15) * 15) % 60)}`);
  const [goal, setGoal] = useState(sl.goalH);
  const [bed, setBed] = useState(sl.schedule?.bed ?? asInput(usual.avgBed, "22:30")), [wake, setWake] = useState(sl.schedule?.wake ?? asInput(usual.avgWake, "06:30"));
  const [windDown, setWind] = useState(sl.remind?.windDown ?? true), [morning, setMorning] = useState(sl.remind?.morning ?? true), [bedtime, setBedtime] = useState(sl.remind?.bedtime ?? true);
  const [health, setHealth] = useState(healthConnected()), [phone, setPhone] = useState(phoneGuessOn()), [busy, setBusy] = useState(false);
  const native = isNativeApp();
  const t = nightFrom(dayKey(), bed, wake), inBed = (t.wake - t.bed) / 3_600_000;
  const save = async () => {
    update((d) => ({ ...d, sleep: { ...(d.sleep ?? emptySleep()), goalH: goal, schedule: { bed, wake }, remind: { windDown, morning, bedtime } } }));
    try { await applySleepReminders({ bed, wake }, { windDown, morning, bedtime }); say("Sleep settings saved."); } catch (e: any) { say(e?.message || "Saved. Reminders come from the iPhone app."); }
    onClose();
  };
  const clear = async () => {
    update((d) => ({ ...d, sleep: { ...(d.sleep ?? emptySleep()), schedule: undefined, remind: undefined } }));
    try { await applySleepReminders(undefined, { windDown: false, morning: false }); } catch { /* none */ }
    say("Schedule and reminders turned off."); onClose();
  };
  const connect = async () => {
    setBusy(true);
    try { await connectHealth(); setHealth(true); const n = await syncHealthSleep(update); say(n ? `Got ${n} night${n === 1 ? "" : "s"} from Apple Health.` : "Connected. Nights will come in from Apple Health."); }
    catch (e: any) { say(e?.message || "Couldn't connect Apple Health."); } finally { setBusy(false); }
  };
  const syncNow = async () => { setBusy(true); try { const n = await syncHealthSleep(update); say(n ? `Updated ${n} night${n === 1 ? "" : "s"} from Apple Health.` : "No new sleep in Apple Health."); } catch (e: any) { say(e?.message || "Couldn't reach Apple Health."); } finally { setBusy(false); } };
  const row = (title: string, sub: string, end: ReactNode, testId?: string) => <div className="qp-setting" data-testid={testId}><span className="qp-row-main"><span className="qp-row-title">{title}</span><span className="qp-row-sub">{sub}</span></span>{end}</div>;
  return <QpSheet title="Sleep settings" onClose={onClose} testId="qs-settings" wide>
    <QpSection title="Sleep goal">
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <QpButton onClick={() => setGoal(Math.max(4, goal - 0.5))} disabled={goal <= 4} label="Less">−</QpButton>
        <span style={{ fontSize: 22, fontWeight: 600, minWidth: 90, textAlign: "center" }} data-testid="qs-goal">{goal} hours</span>
        <QpButton onClick={() => setGoal(Math.min(12, goal + 0.5))} disabled={goal >= 12} label="More">+</QpButton>
      </div>
    </QpSection>
    <QpSection title="Bedtime schedule">
      <div className="qp-grid is-2">
        <QpField label="Bedtime"><input type="time" className="qp-field" value={bed} onChange={(e) => e.target.value && setBed(e.target.value)} data-testid="qs-schedule-bed" /></QpField>
        <QpField label="Wake up"><input type="time" className="qp-field" value={wake} onChange={(e) => e.target.value && setWake(e.target.value)} data-testid="qs-schedule-wake" /></QpField>
      </div>
      <p style={{ fontSize: 13, marginTop: 8 }} className={inBed < goal - 0.25 ? "warn" : "ok"}>{hm(inBed)} in bed · {inBed < goal - 0.25 ? `under your ${goal}-hour goal` : "meets your goal"}</p>
    </QpSection>
    <QpSection title="Reminders">
      {row("Wind down", "30 minutes before bedtime", <QpSwitch on={windDown} onChange={setWind} label="Wind-down reminder" testId="qs-remind-wind" />)}
      {row("Bedtime", "Tap it when you get into bed: that's when tonight's sleep starts", <QpSwitch on={bedtime} onChange={setBedtime} label="Bedtime reminder" />)}
      {row("Morning check-in", "Tap it when you're up: last night is saved with the time you got up", <QpSwitch on={morning} onChange={setMorning} label="Morning reminder" />)}
      {!native && <p className="qp-muted" style={{ fontSize: 12, marginTop: 6 }}>Reminders come from the Todo Super App iPhone app.</p>}
    </QpSection>
    <QpSection title="How sleep is tracked">
      {row("Apple Health", native ? (health ? "Connected. Nights from an Apple Watch or sleep app come in with deep and REM sleep." : "Wear an Apple Watch to bed and nights come in by themselves.") : "In the iPhone app.",
        native ? (health ? <QpButton onClick={() => void syncNow()} disabled={busy}>{busy ? "Syncing…" : "Sync now"}</QpButton> : <QpButton kind="main" onClick={() => void connect()} disabled={busy}>Connect</QpButton>) : null, "qs-way-health")}
      {row("Phone down", "A guess from when you last used the app at night and first in the morning. You check it each morning. Stays on this phone.",
        <QpSwitch on={phone} onChange={(v) => { setPhoneGuessOn(v); setPhone(v); }} label="Phone-down guess" testId="qs-way-phone" />)}
      {row("Button or Siri", 'Tap Going to sleep and I\'m awake, or say "Hey Siri, going to sleep".', null)}
      {row("By hand", "Add or fix any night from Today or History, and log naps.", null)}
    </QpSection>
    <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
      <QpButton kind="main" big onClick={() => void save()} testId="qs-settings-save">Save settings</QpButton>
      {sl.schedule && <QpButton kind="danger" big onClick={() => void clear()} testId="qs-schedule-off">Turn off schedule</QpButton>}
    </div>
  </QpSheet>;
}

/** Sleep sounds in the To Do look: made on the phone (works offline), with a timer that fades them out. */
export function QuietSounds({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState<string | null>(null);
  const [timer, setTimer] = useState(30);
  const stop = useRef<(() => void) | null>(null);
  const end = useRef(0);
  const [left, setLeft] = useState(0);
  const halt = () => { stop.current?.(); stop.current = null; setId(null); setLeft(0); };
  const play = (x: string) => { haptic("light"); stop.current?.(); stop.current = startSound(x); setId(x); end.current = Date.now() + timer * 60_000; };
  useEffect(() => {
    if (!id) return;
    const t = window.setInterval(() => { const l = end.current - Date.now(); setLeft(l); if (l <= 0 && timer > 0) halt(); }, 1000);
    return () => window.clearInterval(t);
  }, [id, timer]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stop.current?.(); }, []);
  return <QpSheet title="Sleep sounds" onClose={onClose} testId="qs-sounds-sheet">
    <div className="qp-grid is-2">{SOUNDS.map((x) => <button key={x.id} type="button" className={`qs-sound ${id === x.id ? "is-on" : ""}`} aria-pressed={id === x.id} onClick={() => (id === x.id ? halt() : play(x.id))} data-testid={`qs-sound-${x.id}`}>
      <span className="qs-sound-icon">{id === x.id ? <Pause size={15} /> : <Play size={15} />}</span><b>{x.name}</b><span>{x.blurb}</span></button>)}</div>
    <QpSection title="Turn off after"><QpChips value={timer} onChange={(m) => { setTimer(m); end.current = Date.now() + m * 60_000; }} options={[15, 30, 60, 120, 0].map((m) => [m, m === 0 ? "Never" : m < 60 ? `${m} min` : `${m / 60} hr`] as [number, ReactNode])} label="Timer" /></QpSection>
    {id && timer > 0 && left > 0 && <p className="qp-muted" style={{ fontSize: 13, marginTop: 10 }}>Fades out in {Math.ceil(left / 60000)} min.</p>}
    <p className="qp-muted" style={{ fontSize: 12, marginTop: 14 }}>Sounds are made on your phone, so they work offline. Keep the app open while they play.</p>
  </QpSheet>;
}

// Meditate (a Plugin Store add-on), brought up to standard (Dec 31, 2026), in the hub's quiet look:
//   Today     the pick for right now, your streak, and the courses you're in;
//   Guided    ten guided meditations, spoken step by step (shared/fitSessions.ts), voice on or off;
//   Courses   a session a day: 7 days of calm, sleep better, focus at work (shared/meditatePlus.ts);
//   Breathe   follow the circle (calm, box, 4-7-8), or a quiet timer and a bell;
//   Progress  minutes a day, the streak and the longest one, and a daily reminder on the phone.
// Every session goes in family.meditations, so the streak and the hub's check-ins count them all.
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, Headphones, Pause, Play, Square, Volume2, VolumeX, Wind, X } from "lucide-react";
import { COURSES, GUIDED, courseProgress, guidedById, guidedMins, minutesByDay, pickNow, streaks } from "@shared/meditatePlus";
import type { Session } from "@shared/fitSessions";
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import { sayAI, stopAiVoice } from "@/lib/aiVoice";
import { QpButton, QpCard, QpChips, QpHead, QpPage, QpRow, QpSection, QpStat, QpSwitch, QpTabs, QpTag, QpWeek } from "../quiet-plugin/QuietKit";
import type { SectionProps } from "./ui";

type Phase = { label: "Breathe in" | "Hold" | "Breathe out"; secs: number };
const PATTERNS: { id: string; name: string; detail: string; phases: Phase[] }[] = [
  { id: "calm", name: "Calm breath", detail: "In for 5, out for 5. Easy and even.", phases: [{ label: "Breathe in", secs: 5 }, { label: "Breathe out", secs: 5 }] },
  { id: "box", name: "Box breathing", detail: "In, hold, out, hold: 4 each. Steadies you before something big.", phases: [{ label: "Breathe in", secs: 4 }, { label: "Hold", secs: 4 }, { label: "Breathe out", secs: 4 }, { label: "Hold", secs: 4 }] },
  { id: "478", name: "4-7-8 relax", detail: "In for 4, hold for 7, out for 8. Good for winding down at night.", phases: [{ label: "Breathe in", secs: 4 }, { label: "Hold", secs: 7 }, { label: "Breathe out", secs: 8 }] },
  { id: "quiet", name: "Quiet timer", detail: "No guide, just stillness and a bell at the end.", phases: [] },
];
const LENGTHS = [1, 3, 5, 10, 15, 20];
type Tab = "today" | "guided" | "courses" | "breathe" | "progress";

function bell() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    [528, 792].forEach((freq, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(i ? 0.08 : 0.25, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 4);
      osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 4.1);
    });
    window.setTimeout(() => void ctx.close(), 4500);
  } catch { /* no sound on this device */ }
}
// Every spoken cue is in a real AI voice (lib/aiVoice), never the phone's built-in robot voice; with no AI voice, the cue is just shown.
const speak = (text: string) => { void sayAI(text, { voice: "autumn", rate: 0.92 }); };
const hush = () => stopAiVoice();

// The daily reminder lives on this phone (a repeating notification), so it's kept on the device.
const REMIND_KEY = "arise-meditate-remind", REMIND_ID = 970_001;
const readRemind = (): { on: boolean; time: string } => { try { const r = JSON.parse(localStorage.getItem(REMIND_KEY) || "null"); if (r && typeof r.time === "string") return { on: !!r.on, time: r.time }; } catch { /* none */ } return { on: false, time: "21:00" }; };
async function applyRemind(r: { on: boolean; time: string }) {
  try { localStorage.setItem(REMIND_KEY, JSON.stringify(r)); } catch { /* not kept */ }
  if (!isNativeApp()) return;
  const call = (m: string, o?: unknown) => nativeCall(/localnotif/i, "LocalNotifications", m, o).catch(() => {});
  await call("cancel", { notifications: [{ id: REMIND_ID }] });
  if (!r.on) return;
  const [hour, minute] = r.time.split(":").map(Number);
  await call("schedule", { notifications: [{ id: REMIND_ID, title: "A few minutes of calm", body: "Your meditation is ready when you are.", schedule: { on: { hour, minute }, allowWhileIdle: true }, extra: { url: "/#/lifehub?go=meditate" } }] });
}

/** A guided meditation, step by step: the step's words on screen (and spoken), a timer, and a bell at the end. */
function GuidedPlayer({ session, onClose, onDone }: { session: Session; onClose: () => void; onDone: (secs: number) => void }) {
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(session.phases[0]?.secs ?? 0);
  const [running, setRunning] = useState(true);
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem("arise-meditate-voice") !== "off"; } catch { return true; } });
  const [elapsed, setElapsed] = useState(0);
  const p = session.phases[i];
  const total = session.phases.reduce((n, x) => n + x.secs, 0);
  useEffect(() => { if (p && voice) speak(p.cue ? `${p.name}. ${p.cue}` : p.name); }, [i, voice]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!running || !p) return;
    const t = window.setInterval(() => { setElapsed((e) => e + 1); setLeft((l) => l - 1); }, 1000);
    return () => window.clearInterval(t);
  }, [running, i, p]);
  useEffect(() => {
    if (left > 0 || !p) return;
    if (i + 1 < session.phases.length) { setI(i + 1); setLeft(session.phases[i + 1].secs); }
    else { hush(); bell(); onDone(total); }
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => hush(), []);
  const breathing = p?.kind === "breathe-in" || p?.kind === "hold" || p?.kind === "breathe-out";
  const big = p?.kind === "breathe-in" || (p?.kind === "hold" && session.phases[i - 1]?.kind === "breathe-in");
  const remaining = Math.max(0, total - elapsed);
  return <div className="qp" role="dialog" aria-modal="true" aria-label={session.name} data-testid="meditate-player"
    style={{ position: "fixed", inset: 0, zIndex: 80, display: "flex", flexDirection: "column", background: "linear-gradient(170deg, #1d2440, #2c2350 60%, #3b2a55)", color: "#fff", padding: "max(16px, var(--sat,env(safe-area-inset-top,0px))) 20px max(24px, env(safe-area-inset-bottom))" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <button type="button" onClick={() => { hush(); onClose(); }} aria-label="Close" style={{ width: 40, height: 40, borderRadius: 999, display: "grid", placeItems: "center", background: "rgba(255,255,255,.12)", color: "#fff", border: 0 }}><X size={20} /></button>
      <span style={{ flex: 1, textAlign: "center", fontWeight: 600 }}>{session.name}</span>
      <button type="button" onClick={() => { const v = !voice; setVoice(v); if (!v) hush(); try { localStorage.setItem("arise-meditate-voice", v ? "on" : "off"); } catch { /* not kept */ } }} aria-label={voice ? "Turn the voice off" : "Turn the voice on"} aria-pressed={voice}
        style={{ width: 40, height: 40, borderRadius: 999, display: "grid", placeItems: "center", background: "rgba(255,255,255,.12)", color: "#fff", border: 0 }}>{voice ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
    </div>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 18 }}>
      <div style={{ position: "relative", width: 240, height: 240, display: "grid", placeItems: "center" }}>
        <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: 999, background: "radial-gradient(circle, rgba(167,139,250,.55), rgba(56,189,248,.25))", transform: `scale(${breathing ? (big ? 1 : 0.55) : 0.8})`, transition: `transform ${breathing ? p!.secs : 2}s ease-in-out` }} />
        <div style={{ position: "relative" }}><p style={{ fontSize: 26, fontWeight: 700, margin: 0 }} aria-live="polite">{p?.name ?? "Done"}</p>{breathing && <p style={{ margin: "4px 0 0", opacity: 0.8, fontVariantNumeric: "tabular-nums" }}>{left}</p>}</div>
      </div>
      {p?.cue && <p style={{ maxWidth: 360, fontSize: 17, lineHeight: 1.5, opacity: 0.9, margin: 0 }}>{p.cue}</p>}
    </div>
    <p style={{ textAlign: "center", fontSize: 32, fontWeight: 700, fontVariantNumeric: "tabular-nums", margin: "0 0 14px" }}>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</p>
    <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
      <button type="button" onClick={() => { setRunning((r) => !r); if (running) hush(); }} data-testid="meditate-pause" style={{ minHeight: 48, padding: "0 22px", borderRadius: 999, border: 0, background: "#fff", color: "#241f3d", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>{running ? <><Pause size={18} />Pause</> : <><Play size={18} />Resume</>}</button>
      <button type="button" onClick={() => { hush(); onDone(elapsed); }} style={{ minHeight: 48, padding: "0 18px", borderRadius: 999, border: "1px solid rgba(255,255,255,.35)", background: "transparent", color: "#fff", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8 }}><Square size={16} />End</button>
    </div>
  </div>;
}

const dayBefore = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

export default function Meditate({ family, setFamily, today, makeId, say }: SectionProps) {
  const [tab, setTab] = useState<Tab>("today");
  const [playing, setPlaying] = useState<{ s: Session; kind: string } | null>(null);
  const [remind, setRemind] = useState(readRemind);
  const logs = family.meditations;
  const st = useMemo(() => streaks(logs, today), [logs, today]);
  const week = logs.filter((m) => m.date > dayBefore(today, 7)).reduce((s, m) => s + m.minutes, 0);
  const total = logs.reduce((s, m) => s + m.minutes, 0);
  const now = pickNow(new Date().getHours(), today);
  const log = (secs: number, kind: string) => {
    const mins = Math.round(secs / 60);
    if (mins < 1) return false;
    setFamily((f) => ({ ...f, meditations: [...f.meditations, { id: makeId(), date: today, minutes: mins, kind }] }));
    return true;
  };
  const finish = (secs: number) => {
    if (!playing) return;
    const ok = log(secs, playing.kind);
    say(ok ? `Well done: ${Math.round(secs / 60)} minute${Math.round(secs / 60) === 1 ? "" : "s"} of calm.` : "Under a minute, so it wasn't counted. Come back any time.");
    setPlaying(null);
  };
  const doneToday = new Set(logs.filter((l) => l.date === today).map((l) => l.kind));
  const row = (s: Session, kind = `guided-${s.id}`) => <QpRow key={kind} title={s.name} sub={`${guidedMins(s)} min · ${s.blurb}`} onClick={() => setPlaying({ s, kind })} testId={`meditate-${s.id}`}
    end={doneToday.has(kind) ? <QpTag tone="ok"><Check size={12} />Today</QpTag> : <Play size={16} aria-hidden />} />;

  return <QpPage testId="meditate">
    <QpHead trail={<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Wind size={14} />Meditate</span>} title="Take a breath" sub="Guided meditations, short courses and breathing. A few minutes a day adds up." />
    <QpTabs value={tab} onChange={setTab} label="Meditate pages" tabs={[{ id: "today", label: "Today" }, { id: "guided", label: "Guided" }, { id: "courses", label: "Courses" }, { id: "breathe", label: "Breathe" }, { id: "progress", label: "Progress", testId: "meditate-tab-progress" }]} />

    {tab === "today" && <>
      <QpCard raised testId="meditate-now">
        <p className="qp-muted" style={{ margin: 0, fontSize: 13 }}>Right now</p>
        <p style={{ margin: "2px 0 0", fontSize: 22, fontWeight: 700 }}>{now.name}</p>
        <p className="qp-muted" style={{ margin: "4px 0 12px" }}>{guidedMins(now)} min · {now.blurb}</p>
        <QpButton kind="main" big wide onClick={() => setPlaying({ s: now, kind: `guided-${now.id}` })} testId="meditate-start-now"><Headphones size={16} />Start</QpButton>
      </QpCard>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8, marginTop: 12 }}>
        <QpStat label="Streak" value={`${st.current} day${st.current === 1 ? "" : "s"}`} /><QpStat label="This week" value={`${week} min`} /><QpStat label="All time" value={`${total} min`} />
      </div>
      <QpSection title="Your courses">{COURSES.map((c) => { const pr = courseProgress(logs, c); const s = guidedById(c.days[pr.next - 1])!;
        return <QpRow key={c.id} title={c.name} sub={pr.finished ? "Finished. Do it again any time." : `Day ${pr.next} of ${c.days.length}: ${s.name}`} onClick={() => setPlaying({ s, kind: `course-${c.id}-${pr.next}` })} end={<QpTag tone={pr.finished ? "ok" : ""}>{pr.done}/{c.days.length}</QpTag>} />; })}</QpSection>
    </>}

    {tab === "guided" && <QpSection title={`${GUIDED.length} guided meditations`}>{GUIDED.map((s) => row(s))}</QpSection>}

    {tab === "courses" && COURSES.map((c) => { const pr = courseProgress(logs, c);
      return <QpSection key={c.id} title={c.name} end={<QpTag tone={pr.finished ? "ok" : ""}>{pr.done} of {c.days.length}</QpTag>}>
        <p className="qp-muted" style={{ margin: "0 2px 6px" }}>{c.blurb}</p>
        {c.days.map((id, n) => { const s = guidedById(id)!; const kind = `course-${c.id}-${n + 1}`; const done = logs.some((l) => l.kind === kind);
          return <QpRow key={kind} title={`Day ${n + 1} · ${s.name}`} sub={`${guidedMins(s)} min`} done={done} onClick={() => setPlaying({ s, kind })} end={done ? <Check size={16} aria-label="Done" /> : n + 1 === pr.next ? <QpTag tone="accent">Next</QpTag> : undefined} />; })}
      </QpSection>; })}

    {tab === "breathe" && <Breathe log={(secs, kind) => { if (log(secs, kind)) say(`Well done: ${Math.round(secs / 60)} minutes of calm.`); }} />}

    {tab === "progress" && <>
      <QpSection title="Last two weeks">{(() => { const days = minutesByDay(logs, today, 14), top = Math.max(10, ...days.map((d) => d.minutes));
        return <QpWeek label={`Minutes a day: ${days.map((d) => d.minutes).join(", ")}`} days={days.map((d) => ({ label: new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" }), value: d.minutes / top, today: d.date === today }))} />; })()}</QpSection>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8 }}>
        <QpStat label="Streak" value={`${st.current} days`} /><QpStat label="Longest" value={`${st.longest} days`} /><QpStat label="Sessions" value={String(logs.length)} />
      </div>
      <QpSection title="Reminder">
        <QpRow title="Daily reminder" sub={remind.on ? `Every day at ${new Date(`2026-01-01T${remind.time}:00`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : "A nudge at the time you pick"} start={<Bell size={17} />}
          end={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>{remind.on && <input type="time" value={remind.time} onChange={(e) => { if (!e.target.value) return; const r = { on: true, time: e.target.value }; setRemind(r); void applyRemind(r); }} className="qp-field" style={{ width: 112, minHeight: 36, padding: "4px 8px" }} aria-label="Reminder time" />}
            <QpSwitch on={remind.on} onChange={(on) => { const r = { ...remind, on }; setRemind(r); void applyRemind(r); if (on) say("You'll get a reminder each day."); }} label="Daily reminder" testId="meditate-remind" /></span>} />
      </QpSection>
    </>}

    {playing && <GuidedPlayer session={playing.s} onClose={() => setPlaying(null)} onDone={finish} />}
  </QpPage>;
}

/** Follow the circle (calm, box, 4-7-8), or a quiet timer with a bell. */
function Breathe({ log }: { log: (secs: number, kind: string) => void }) {
  const [pattern, setPattern] = useState(PATTERNS[0]);
  const [minutes, setMinutes] = useState(5);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const tick = useRef<number | null>(null);
  const total = minutes * 60;
  useEffect(() => { if (!running) return; tick.current = window.setInterval(() => setElapsed((e) => e + 1), 1000); return () => { if (tick.current) window.clearInterval(tick.current); }; }, [running]);
  useEffect(() => { if (!started || elapsed < total) return; setRunning(false); setStarted(false); setElapsed(0); bell(); log(total, pattern.id); }, [elapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  const cycle = pattern.phases.reduce((s, p) => s + p.secs, 0);
  let phase: Phase | null = null, phaseLeft = 0;
  if (cycle && started) { let t = elapsed % cycle; for (const p of pattern.phases) { if (t < p.secs) { phase = p; phaseLeft = p.secs - t; break; } t -= p.secs; } }
  const big = phase ? phase.label === "Breathe in" || (phase.label === "Hold" && pattern.phases[pattern.phases.indexOf(phase) - 1]?.label === "Breathe in") : started;
  const left = total - elapsed;
  return <div data-testid="meditate-breathe">
    <QpCard>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 0", textAlign: "center" }}>
        <div style={{ position: "relative", width: 220, height: 220, display: "grid", placeItems: "center" }}>
          <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: 999, background: "linear-gradient(135deg, #ddd6fe, #bae6fd)", opacity: 0.8, transform: `scale(${big ? 1 : 0.55})`, transition: `transform ${phase ? phase.secs : 1.5}s ease-in-out` }} />
          <div style={{ position: "relative" }}><p style={{ margin: 0, fontSize: 22, fontWeight: 700 }} aria-live="polite">{started ? (phase ? phase.label : "Be still") : "Ready"}</p>{started && phase && <p className="qp-muted" style={{ margin: "2px 0 0" }}>{phaseLeft}</p>}</div>
        </div>
        <p style={{ margin: "14px 0 12px", fontSize: 32, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
        <div style={{ display: "flex", gap: 8 }}>
          {!started && <QpButton kind="main" onClick={() => { setElapsed(0); setStarted(true); setRunning(true); }} testId="meditate-breathe-start"><Play size={16} />Begin</QpButton>}
          {started && <QpButton onClick={() => setRunning((r) => !r)}>{running ? <><Pause size={15} />Pause</> : <><Play size={15} />Resume</>}</QpButton>}
          {started && <QpButton onClick={() => { log(elapsed, pattern.id); setRunning(false); setStarted(false); setElapsed(0); }}><Square size={14} />End</QpButton>}
        </div>
      </div>
    </QpCard>
    <QpSection title="Pattern">{PATTERNS.map((p) => <QpRow key={p.id} title={p.name} sub={p.detail} onClick={() => !started && setPattern(p)} end={pattern.id === p.id ? <Check size={16} aria-label="Picked" /> : undefined} />)}</QpSection>
    <QpSection title="Minutes"><QpChips value={minutes} onChange={(m) => !started && setMinutes(m)} options={LENGTHS.map((m) => [m, `${m}`] as [number, string])} label="Minutes" /></QpSection>
  </div>;
}

// Arise's guided-session player (shared/fitSessions.ts): one phase at a time with a big countdown,
// a spoken cue at each change, three beeps before it, treadmill speed and incline for intervals, and an
// expanding circle for breathing. The coach speaks in the app's AI voice (lib/aiVoice, "troy"), never
// the phone's built-in voice. The screen stays awake while it runs.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Gauge, Mountain, Pause, PersonStanding, Play, SkipBack, SkipForward, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { IosButton, IosCheck, IosPage, IosRing, type Accent } from "@/components/ios/IosKit";
import { sessionSecs, type Phase, type Session } from "@shared/fitSessions";
import { preloadAiVoice, sayAI, stopAiVoice } from "@/lib/aiVoice";
import { Btn, C, Card, accentNow, display, fmtDur, font, Layer } from "./fitUi";

const KIND_COLOR: Record<Phase["kind"], string> = { warm: "#ffb020", work: "accent", rest: "#4d9fff", cool: "#8d939b", pose: "accent", "breathe-in": "#4d9fff", hold: "#b9c0c8", "breathe-out": "accent", still: "#b9c0c8" };
const BREATH = new Set<Phase["kind"]>(["breathe-in", "hold", "breathe-out"]);

// Two coaches: the upbeat one for HIIT and running, and a soft, warm woman's voice for yoga, meditation
// and mobility, like a studio instructor (a hype voice saying "In!" over a breathing exercise is the wrong energy).
const COACH = "troy" as const;
const CALM = "calm" as const;
const CALM_KINDS = new Set(["yoga", "meditation", "mobility"]);
const coachFor = (s: Session) => (CALM_KINDS.has(s.category) ? CALM : COACH);
function say(text: string, s: Session) {
  stopAiVoice();
  const calm = CALM_KINDS.has(s.category);
  void sayAI(text, { voice: coachFor(s), rate: 1 }).catch(() => { /* no voice reachable: the screen still shows everything */ });
}
let audio: AudioContext | null = null;
function beep(high = false, soft = false) {
  try {
    audio ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    const t = audio.currentTime;
    if (soft) {
      // A quiet bell for calm sessions: a sine that fades out instead of a buzzer.
      o.type = "sine"; o.frequency.value = high ? 528 : 396;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 1.7); return;
    }
    o.frequency.value = high ? 1320 : 880; o.type = "square"; g.gain.value = 0.06;
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + (high ? 0.35 : 0.12));
  } catch { /* no sound */ }
}

/** What's said when a phase starts. */
function announce(p: Phase): string {
  // Breathing cues are said softly and in full, the way a teacher would, not barked as one word.
  if (p.kind === "breathe-in") return "Breathe in... slowly.";
  if (p.kind === "breathe-out") return "And let it go... all the way out.";
  if (p.kind === "hold") return "Gently hold.";
  const parts = [p.name];
  if (p.speed) parts.push(`${p.speed} miles per hour`);
  if (p.incline) parts.push(`incline ${p.incline}`);
  if (p.kind !== "pose" && p.secs >= 60) parts.push(`for ${Math.round(p.secs / 60)} minute${p.secs >= 120 ? "s" : ""}`);
  return parts.join(", ") + (p.cue ? `. ${p.cue}` : ".");
}

/** `ios`: the Apple-style session screen (Yoga's layout D, the owner's pick, Dec 31, 2026): the pose big with its
 *  timer and cue, what's next in the sheet, and back, pause and skip at the bottom. */
export function SessionPlayer({ session, onClose, onDone, ios }: { session: Session; onClose: () => void; onDone: (secs: number) => void; ios?: { accent: Accent; title: string; className?: string } }) {
  const total = sessionSecs(session);
  const [i, setI] = useState(0);
  const [endAt, setEndAt] = useState(() => Date.now() + session.phases[0].secs * 1000);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [voice, setVoice] = useState(true);
  const [finished, setFinished] = useState(false);
  const started = useRef(Date.now());
  const lastBeep = useRef(-1);
  const p = session.phases[i];
  const leftMs = pausedLeft ?? Math.max(0, endAt - now);
  const left = Math.ceil(leftMs / 1000);
  const elapsed = session.phases.slice(0, i).reduce((t, x) => t + x.secs, 0) + (p.secs - leftMs / 1000);

  // Every line the coach will say, made ahead so each one plays the moment its phase starts.
  useEffect(() => { for (const t of new Set(session.phases.map(announce)).values()) void preloadAiVoice(t, coachFor(session)).catch(() => {}); }, [session]);
  // Keep the screen on.
  useEffect(() => {
    let lock: any = null;
    (navigator as any).wakeLock?.request?.("screen").then((l: any) => { lock = l; }).catch(() => {});
    return () => { try { lock?.release?.(); } catch { /* gone */ } stopAiVoice(); };
  }, []);
  useEffect(() => { if (finished) return; const t = window.setInterval(() => setNow(Date.now()), 200); return () => window.clearInterval(t); }, [finished]);
  // A new phase: speak it.
  useEffect(() => { if (voice && !finished) say(announce(p), session); navigator.vibrate?.(BREATH.has(p.kind) ? 20 : [120, 60, 120]); lastBeep.current = -1; }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  // Countdown beeps, and moving on when the phase ends.
  useEffect(() => {
    if (pausedLeft !== null || finished) return;
    if (!BREATH.has(p.kind) && p.secs >= 10 && left <= 3 && left >= 1 && lastBeep.current !== left) { lastBeep.current = left; if (!CALM_KINDS.has(session.category)) beep(); }
    if (leftMs <= 0) {
      if (i + 1 >= session.phases.length) { setFinished(true); beep(true, CALM_KINDS.has(session.category)); if (voice) say(CALM_KINDS.has(session.category) ? "That's the end of your session. Take a moment before you move on." : "Session complete. Great work.", session); return; }
      if (!BREATH.has(session.phases[i + 1].kind)) beep(true, CALM_KINDS.has(session.category));
      setI(i + 1); setEndAt(Date.now() + session.phases[i + 1].secs * 1000);
    }
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (to: number) => { const n = Math.max(0, Math.min(session.phases.length - 1, to)); setI(n); if (pausedLeft !== null) setPausedLeft(session.phases[n].secs * 1000); else setEndAt(Date.now() + session.phases[n].secs * 1000); };
  const toggle = () => { if (pausedLeft !== null) { setEndAt(Date.now() + pausedLeft); setPausedLeft(null); } else { setPausedLeft(leftMs); stopAiVoice(); } };
  // "accent" is the color theme's accent (a hex, since an alpha is added to it below).
  const color = KIND_COLOR[p.kind] === "accent" ? accentNow() : KIND_COLOR[p.kind];
  const next = session.phases[i + 1];
  const breathScale = p.kind === "breathe-in" ? 1 : p.kind === "breathe-out" ? 0.45 : p.kind === "hold" ? (session.phases[i - 1]?.kind === "breathe-in" ? 1 : 0.45) : 0.7;

  if (ios) {
    const shell = (children: React.ReactNode) => <Layer><div className="fit-ios-session" style={{ position: "fixed", inset: 0, zIndex: 120, height: "100dvh" }} data-testid={finished ? "fit-session-done" : "fit-session"}>
      <IosPage accent={ios.accent} className={ios.className} style={{ margin: 0, padding: 0, height: "100%", display: "flex", flexDirection: "column", background: "var(--bg)" }}>{children}</IosPage></div></Layer>;
    if (finished) return shell(<div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
      <IosRing value={1} size={120} stroke={10}><Check size={48} strokeWidth={2.4} color="var(--a)" /></IosRing>
      <div style={{ fontSize: 34, fontWeight: 700, marginTop: 20 }}>Well done</div>
      <div style={{ fontSize: 17, color: "var(--sec)", marginTop: 4 }}>{session.name} · {fmtDur((Date.now() - started.current) / 1000)} · {session.phases.filter((x) => x.kind === "pose").length} poses</div>
      <div style={{ width: "100%", maxWidth: 340, marginTop: 28, display: "grid", gap: 10 }}>
        <IosButton onClick={() => onDone(Math.round((Date.now() - started.current) / 1000))} testId="fit-session-save">Save to History</IosButton>
        <IosButton kind="gray" onClick={onClose}>Close Without Saving</IosButton>
      </div>
    </div>);
    const breath = BREATH.has(p.kind) || p.kind === "still";
    const upNext = session.phases.map((x, j) => ({ x, j })).slice(Math.max(0, i - 1), i + 4);
    return shell(<>
      <div className="ios-nav" style={{ paddingTop: "max(10px, var(--sat,env(safe-area-inset-top,0px)))", height: "auto", minHeight: 44, flex: "none" }}>
        <div className="ios-nav-left"><button type="button" onClick={() => { if (window.confirm("End this session?")) onClose(); }} style={{ color: "var(--a)", fontSize: 17 }} aria-label="End session">End</button></div>
        <div className="ios-nav-title">{ios.title}</div>
        <div className="ios-nav-right"><button type="button" className="ios-circle" onClick={() => { setVoice((v) => !v); stopAiVoice(); }} aria-label={voice ? "Mute voice" : "Turn voice on"} aria-pressed={voice}>{voice ? <Volume2 size={18} /> : <VolumeX size={18} />}</button></div>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "8px 24px 0", overflow: "hidden" }}>
        <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: ".3px", color: "var(--a)" }} data-testid="fit-session-step">{session.name.toUpperCase()} · {i + 1} OF {session.phases.length}</div>
        <div style={{ width: 200, height: 200, borderRadius: "50%", background: "var(--atint)", display: "grid", placeItems: "center", margin: "18px 0 14px", flex: "none", transform: breath ? `scale(${0.72 + breathScale * 0.28})` : undefined, transition: breath ? `transform ${p.secs}s ease-in-out` : undefined }}>
          <PersonStanding size={96} strokeWidth={1.6} color="var(--a)" /></div>
        <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1 }} data-testid="fit-session-phase">{p.name}</div>
        <div style={{ fontSize: 56, fontWeight: 300, fontVariantNumeric: "tabular-nums", lineHeight: 1.1, marginTop: 4, color: pausedLeft !== null ? "var(--sec)" : undefined }} data-testid="fit-session-left">{fmtDur(left)}</div>
        {p.cue && <div style={{ fontSize: 15, color: "var(--sec)", marginTop: 8, maxWidth: 340, lineHeight: 1.35 }}>{p.cue}</div>}
      </div>
      <section className="ios-sheet" style={{ marginTop: 12, minHeight: 0, flex: "none" }} aria-label="Up next">
        <div className="ios-grabber" aria-hidden />
        <div style={{ padding: "6px 20px 0" }}>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Up next</div>
          {upNext.map(({ x, j }) => <button key={j} type="button" onClick={() => go(j)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "9px 0", borderBottom: ".5px solid var(--sep)", textAlign: "left" }}>
            {j === i ? <IosRing value={p.secs ? 1 - left / p.secs : 0} size={22} stroke={3} /> : <IosCheck on={j < i} label={x.name} size={22} />}
            <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: j === i ? 600 : 400, color: j < i ? "var(--sec)" : "var(--label)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.name}</span>
            <span style={{ fontSize: 15, color: "var(--sec)", fontVariantNumeric: "tabular-nums" }}>{fmtDur(x.secs)}</span>
          </button>)}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 44, padding: "14px 0 max(20px, env(safe-area-inset-bottom))" }}>
          <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous" style={{ opacity: i === 0 ? 0.3 : 1, color: "var(--label)" }}><SkipBack size={30} fill="currentColor" /></button>
          <button type="button" onClick={toggle} aria-label={pausedLeft !== null ? "Resume" : "Pause"} data-testid="fit-session-pause" style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--a)", color: "var(--ona)", display: "grid", placeItems: "center" }}>{pausedLeft !== null ? <Play size={28} fill="currentColor" style={{ marginLeft: 3 }} /> : <Pause size={28} fill="currentColor" />}</button>
          <button type="button" onClick={() => (i + 1 < session.phases.length ? go(i + 1) : setFinished(true))} aria-label="Skip" data-testid="fit-session-skip" style={{ color: "var(--label)" }}><SkipForward size={30} fill="currentColor" /></button>
        </div>
      </section>
    </>);
  }

  if (finished) return <Layer><div className="fixed inset-0 z-[120] flex flex-col items-center justify-center px-6 text-center" style={{ backgroundColor: C.bg, backgroundImage: `radial-gradient(90% 60% at 50% 20%, ${C.emberSoft}, transparent)`, color: C.text, ...font, isolation: "isolate" }} data-testid="fit-session-done">
    <div className="grid h-24 w-24 place-items-center rounded-full" style={{ background: C.lime }}><Trophy className="h-12 w-12" style={{ color: "var(--fit-on-accent)" }} /></div>
    <h1 className="mt-6 text-[44px] leading-none" style={display}>Done.</h1>
    <p className="mt-2 text-[16px]" style={{ color: C.steel }}>{session.name}</p>
    <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2">
      <Card className="!p-3"><p className="text-[28px] leading-none" style={display}>{fmtDur((Date.now() - started.current) / 1000)}</p><p className="mt-1 text-[11px] uppercase tracking-[.1em]" style={{ color: C.dim }}>Time</p></Card>
      <Card className="!p-3"><p className="text-[28px] leading-none" style={display}>{session.phases.filter((x) => x.kind === "work" || x.kind === "pose").length}</p><p className="mt-1 text-[11px] uppercase tracking-[.1em]" style={{ color: C.dim }}>{session.category === "yoga" ? "Poses" : session.category === "meditation" ? "Rounds" : "Intervals"}</p></Card>
    </div>
    <Btn className="mt-8 w-full max-w-sm" onClick={() => onDone(Math.round((Date.now() - started.current) / 1000))} testId="fit-session-save">Save to history</Btn>
    <button type="button" onClick={onClose} className="mt-3 h-11 text-[15px]" style={{ color: C.dim }}>Close without saving</button>
  </div></Layer>;

  // A solid page color under everything (never see-through), the soft glow over it, and the words on a card.
  return <Layer><div className="fixed inset-0 z-[120] flex flex-col" style={{ backgroundColor: C.bg, backgroundImage: `radial-gradient(110% 70% at 50% 30%, ${color}26, transparent 70%), linear-gradient(${C.bg}, ${C.bg})`, color: C.text, ...font, isolation: "isolate", height: "100dvh", opacity: 1 }} data-testid="fit-session">
    <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-[max(10px,var(--sat,env(safe-area-inset-top,0px)))]">
      <button type="button" onClick={() => { if (window.confirm("End this session?")) onClose(); }} aria-label="End session" className="grid h-11 w-11 place-items-center rounded-full" style={{ background: C.card }}><X className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1 text-center"><p className="truncate text-[17px]" style={display}>{session.name}</p><p className="text-[12px] tabular-nums" style={{ color: C.dim }}>{fmtDur(elapsed)} / {fmtDur(total)}</p></div>
      <button type="button" onClick={() => { setVoice((v) => !v); stopAiVoice(); }} aria-label={voice ? "Mute voice" : "Turn voice on"} aria-pressed={voice} className="grid h-11 w-11 place-items-center rounded-full" style={{ background: C.card }}>{voice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
    </div>
    <div className="mx-4 h-1.5 overflow-hidden rounded-full" style={{ background: C.track }}><div className="h-full" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%`, background: C.lime, transition: "width .25s linear" }} /></div>
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
      <p className="text-[14px] tracking-[.2em]" style={{ ...display, fontWeight: 700, color }}>{i + 1} / {session.phases.length}</p>
      {BREATH.has(p.kind) || p.kind === "still"
        ? <div className="relative my-6 grid h-64 w-64 place-items-center">
            <div className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle, ${color}55, ${color}11 70%)`, transform: `scale(${breathScale})`, transition: `transform ${p.secs}s ease-in-out` }} />
            <p className="relative text-[40px] leading-none" style={display}>{p.name}</p>
          </div>
        : <p className="mt-2 text-[48px] leading-[.95]" style={display} data-testid="fit-session-phase">{p.name}</p>}
      <p className="mt-2 text-[110px] leading-none tabular-nums" style={{ ...display, color: pausedLeft !== null ? C.dim : C.text }} data-testid="fit-session-left">{fmtDur(left)}</p>
      {(p.speed || p.incline) && <div className="mt-4 flex gap-2">
        {p.speed && <span className="flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[18px]" style={{ ...display, background: C.card2 }}><Gauge className="h-5 w-5" style={{ color }} />{p.speed} mph</span>}
        {p.incline !== undefined && <span className="flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[18px]" style={{ ...display, background: C.card2 }}><Mountain className="h-5 w-5" style={{ color }} />{p.incline}% incline</span>}
      </div>}
      {p.cue && <p className="mt-4 max-w-sm text-[16px] leading-snug" style={{ color: C.steel }}>{p.cue}</p>}
      {next && <p className="mt-6 text-[13px] uppercase tracking-[.12em]" style={{ color: C.dim }}>Next: <span style={{ color: C.text }}>{next.name}{next.speed ? ` · ${next.speed} mph` : ""}</span> · {fmtDur(next.secs)}</p>}
    </div>
    <div className="flex shrink-0 items-center justify-center gap-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-2">
      <button type="button" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous" className="grid h-14 w-14 place-items-center rounded-full disabled:opacity-30" style={{ background: C.card }}><ChevronLeft className="h-7 w-7" /></button>
      <button type="button" onClick={toggle} aria-label={pausedLeft !== null ? "Resume" : "Pause"} className="grid h-20 w-20 place-items-center rounded-full shadow-[0_10px_30px_rgba(var(--fit-accent-rgb),.4)]" style={{ background: C.lime, color: "var(--fit-on-accent)" }} data-testid="fit-session-pause">{pausedLeft !== null ? <Play className="ml-1 h-9 w-9" fill="currentColor" /> : <Pause className="h-9 w-9" fill="currentColor" />}</button>
      <button type="button" onClick={() => (i + 1 < session.phases.length ? go(i + 1) : setFinished(true))} aria-label="Skip" className="grid h-14 w-14 place-items-center rounded-full" style={{ background: C.card }} data-testid="fit-session-skip"><ChevronRight className="h-7 w-7" /></button>
    </div>
  </div></Layer>;
}

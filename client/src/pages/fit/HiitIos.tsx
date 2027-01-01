// HIIT & Intervals, the owner's pick on the canvas (Jan 1, 2027): layout C, "Edge to edge": big color cards for
// every treadmill workout and interval timer, filtered by kind, with Timers and History as their own tabs. A card
// starts it in the session player (FitSession.tsx, in the same look). Built on the shared iOS kit; the workouts are
// shared/fitSessions.ts, the timers shared/fitTimers.ts (and the ones they made), the history Health & Fitness's.
import { useMemo, useState } from "react";
import { Activity, Dumbbell, Flame, Pencil, Plus, Repeat, Search, Timer, TrendingUp, Zap } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { sessionMins, sessionsIn, type Session } from "@shared/fitSessions";
import { TIMER_PRESETS, timerSecs, timerSession, type IntervalTimer } from "@shared/fitTimers";
import { hiitLine, timerLine } from "@shared/hiitRun";
import { uid } from "@shared/fit";
import { IosChips, IosCircle, IosEmpty, IosGroup, IosHeader, IosLarge, IosPage, IosRow, IosTabs } from "@/components/ios/IosKit";
import { SessionPlayer } from "./FitSession";
import { logSession } from "./FitTrain";
import { TimerEditor } from "./FitApps";
import { haptic } from "./fitUi";
import type { Update } from "./fitStore";

export const HIIT_ACCENT = { day: "#E11D48", night: "#FF375F" };
type Tab = "workouts" | "timers" | "history";
type Kind = "all" | "treadmill" | "timers" | "mine";
const GRADIENTS = [["#FF3B6B", "#E0245E"], ["#FF9F0A", "#F2700D"], ["#5E5CE6", "#3A36C9"], ["#22B3C4", "#0E8599"], ["#34C759", "#1F9A43"], ["#BF5AF2", "#8E2DC2"], ["#FF6B3D", "#D9411A"], ["#0A84FF", "#0060D1"]];
const gradient = (i: number) => `linear-gradient(150deg, ${GRADIENTS[i % GRADIENTS.length][0]}, ${GRADIENTS[i % GRADIENTS.length][1]})`;
const workIcon = (s: Session) => (/hill|climb|12-3/.test(s.id) ? TrendingUp : /pyramid|ladder/.test(s.id) ? Activity : /tabata/.test(s.id) ? Zap : Flame);
const timerIcon = (t: IntervalTimer) => (/emom/.test(t.id) ? Repeat : /40-20|circuit/.test(t.id) ? Dumbbell : Timer);

type Card = { key: string; name: string; line: string; mins: number; icon: typeof Flame; play: () => void; edit?: () => void; kind: Exclude<Kind, "all"> };

export function HiitIos({ data, update, say }: { data: FitData; update: Update; say: (m: string) => void }) {
  const workouts = useMemo(() => sessionsIn("hiit"), []);
  const [tab, setTab] = useState<Tab>("workouts");
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Session | null>(null);
  const [editing, setEditing] = useState<IntervalTimer | null>(null);
  const mineTimers = data.timers ?? [];
  const history = data.workouts.filter((w) => w.programId === "session-hiit" || w.programId === "session-timer");
  const newTimer = () => setEditing({ id: uid(), name: "My timer", warm: 120, work: 30, rest: 15, rounds: 8, sets: 1, setRest: 60, cool: 60 });
  const timerCard = (t: IntervalTimer, own: boolean): Card => ({ key: t.id, name: t.name, line: timerLine(t), mins: Math.max(1, Math.round(timerSecs(t) / 60)), icon: timerIcon(t), kind: own ? "mine" : "timers",
    play: () => { haptic("medium"); setPlaying(timerSession(t)); }, edit: () => setEditing(own ? t : { ...t, id: uid(), name: `${t.name} (mine)` }) });
  const cards: Card[] = [
    ...workouts.map((s): Card => ({ key: s.id, name: s.name, line: hiitLine(s), mins: sessionMins(s), icon: workIcon(s), kind: "treadmill", play: () => { haptic("medium"); setPlaying(s); } })),
    ...mineTimers.map((t) => timerCard(t, true)),
    ...TIMER_PRESETS.map((t) => timerCard(t, false)),
  ];
  const kinds: [Kind, string][] = [["all", "All"], ["treadmill", "Treadmill"], ["timers", "Timers"], ...(mineTimers.length ? [["mine", "Mine"] as [Kind, string]] : [])];
  const shown = cards.filter((c) => (kind === "all" || c.kind === kind) && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  const grid = (list: Card[]) => list.length ? <div className="hiit-grid" data-testid="hiit-grid">{list.map((c, i) => { const I = c.icon;
    return <div key={c.key} className="hiit-card" style={{ background: gradient(cards.indexOf(c)) }}>
      <button type="button" className="hiit-card-play" onClick={c.play} data-testid={`hiit-card-${c.key}`} aria-label={`Start ${c.name}`}>
        <I size={26} strokeWidth={2.2} aria-hidden />
        <span className="hiit-card-words"><b>{c.name}</b><span>{c.line}</span><span className="hiit-min">{c.mins} min</span></span>
      </button>
      {c.edit && <button type="button" className="hiit-card-edit" onClick={c.edit} aria-label={`Change ${c.name}`}><Pencil size={14} /></button>}
    </div>; })}</div>
    : <IosEmpty title="Nothing here">Try another kind{q ? " or search" : ""}.</IosEmpty>;
  const week = history.filter((w) => Date.parse(w.date) >= Date.now() - 7 * 864e5);
  const byDay = useMemo(() => { const m = new Map<string, typeof history>(); for (const w of [...history].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60)) { const k = dayKey(new Date(w.date)); m.set(k, [...(m.get(k) ?? []), w]); } return Array.from(m.entries()); }, [history]);
  return <IosPage accent={HIIT_ACCENT} testId="hiit-ios">
    <IosLarge title="HIIT & Intervals" actions={<IosCircle label="Search" onClick={() => setQ(q === null ? "" : null)} testId="hiit-search"><Search size={19} /></IosCircle>} />
    <IosTabs value={tab} onChange={setTab} label="HIIT & Intervals" tabs={[{ id: "workouts", label: "Workouts", testId: "hiit-tab-workouts" }, { id: "timers", label: "Timers", testId: "hiit-tab-timers" }, { id: "history", label: "History", testId: "hiit-tab-history" }]} />
    {q !== null && <div className="ios-search"><Search size={17} /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search workouts and timers" aria-label="Search workouts and timers" /></div>}
    {tab === "workouts" && <>
      <div style={{ padding: "0 16px 12px" }}><IosChips value={kind} onChange={setKind} label="Kind" options={kinds} /></div>
      {grid(shown)}
    </>}
    {tab === "timers" && <>
      <IosHeader action={<span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Plus size={16} />New</span>} onAction={newTimer}>Interval timers</IosHeader>
      {grid(cards.filter((c) => c.kind !== "treadmill" && (!q || c.name.toLowerCase().includes(q.toLowerCase()))))}
    </>}
    {tab === "history" && <>
      <div className="ios-grid2" style={{ padding: "4px 16px 0" }}>
        <div className="hiit-stat"><b>{week.length}</b><span>this week</span></div>
        <div className="hiit-stat"><b>{Math.round(week.reduce((t, w) => t + w.secs, 0) / 60)}</b><span>minutes this week</span></div>
      </div>
      {byDay.length ? byDay.map(([d, list]) => <div key={d}><IosHeader>{d === dayKey() ? "Today" : new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</IosHeader>
        <IosGroup>{list.map((w) => <IosRow key={w.id} title={w.name} sub={w.programId === "session-timer" ? "Interval timer" : "Treadmill"} end={`${Math.max(1, Math.round(w.secs / 60))} min`} />)}</IosGroup></div>)
        : <IosEmpty title="No workouts yet">Start one from Workouts. Each one you finish shows up here.</IosEmpty>}
    </>}
    <div style={{ height: 24 }} />
    {playing && <SessionPlayer session={playing} ios={{ accent: HIIT_ACCENT, title: "HIIT & Intervals" }} onClose={() => setPlaying(null)} onDone={(secs) => {
      const x = playing; setPlaying(null);
      if (x.id.startsWith("timer-")) update((d) => ({ ...d, workouts: [...d.workouts, { id: uid(), date: new Date().toISOString(), name: x.name, programId: "session-timer", dayId: x.id, secs, exercises: [] }] }));
      else logSession(update, x, secs);
      haptic("success"); say("Saved to your history.");
    }} />}
    {editing && <TimerEditor timer={editing} update={update} onClose={() => setEditing(null)} onPlay={(t) => { setEditing(null); setPlaying(timerSession(t)); }} />}
    <style>{`.ios .hiit-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:0 16px}
.ios .hiit-card{position:relative;border-radius:18px;min-height:148px;color:#fff;overflow:hidden}
.ios .hiit-card-play{display:flex;flex-direction:column;justify-content:space-between;width:100%;height:100%;min-height:148px;padding:14px;text-align:left;color:#fff}
.ios .hiit-card-words{display:flex;flex-direction:column;gap:1px}
.ios .hiit-card-words b{font-size:17px;font-weight:700;line-height:1.15}
.ios .hiit-card-words span{font-size:13px;opacity:.92}
.ios .hiit-card-words .hiit-min{font-weight:700;opacity:1}
.ios .hiit-card-edit{position:absolute;top:10px;right:10px;width:28px;height:28px;border-radius:14px;display:grid;place-items:center;background:rgba(255,255,255,.22);color:#fff}
.ios .hiit-stat{background:var(--card);border-radius:14px;padding:12px;display:flex;flex-direction:column}
.ios .hiit-stat b{font-size:28px;font-weight:700}.ios .hiit-stat span{font-size:13px;color:var(--sec)}`}</style>
  </IosPage>;
}

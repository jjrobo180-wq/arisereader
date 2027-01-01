// Running & Trails, the owner's pick on the canvas (Jan 1, 2027): layout B, "Dashboard": this week's distance against
// a goal, today's Couch to 5K run with Go, and trails near you, with Trails, Couch to 5K and History as their own tabs
// and Start a run always in reach. The run itself is the GPS tracker (FitRun.tsx RunTracker), trails are
// OpenStreetMap's (TrailFinder), Couch to 5K is shared/fitSessions.ts in the session player, all Health & Fitness data.
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, Minus, Mountain, Play, Plus, Trophy } from "lucide-react";
import type { FitData } from "@shared/fit";
import { sessionMins, sessionsIn, type Session } from "@shared/fitSessions";
import { distLabel, pace, parseTrails, type LatLng, type Run } from "@shared/fitRun";
import { c25kPattern, nextC25k, weekDistance } from "@shared/hiitRun";
import { IosButton, IosCard, IosEmpty, IosFloat, IosGroup, IosHeader, IosLarge, IosMeter, IosPage, IosRow, IosTabs } from "@/components/ios/IosKit";
import { useAuth } from "@/context/AuthContext";
import { KIND_LABEL, MapView, RunTracker, TrailFinder, lastPlace, prewarmTrails, trailsNear, unitOf } from "./FitRun";
import { SessionPlayer } from "./FitSession";
import { logSession } from "./FitTrain";
import { fmtDur, haptic, Sheet } from "./fitUi";
import type { Update } from "./fitStore";

export const RUN_ACCENT = { day: "#1E7F3C", night: "#30D158", onNight: "#000000" };
type Tab = "run" | "trails" | "c25k" | "history";

export function RunningIos({ data, update, say, start }: { data: FitData; update: Update; say: (m: string) => void; start?: Tab }) {
  const { token } = useAuth();
  const unit = unitOf(data);
  const [tab, setTab] = useState<Tab>(start ?? "run");
  const [tracking, setTracking] = useState<null | { trail?: { name: string; lines: LatLng[][] } }>(null);
  const [view, setView] = useState<Run | null>(null);
  const [playing, setPlaying] = useState<Session | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  useEffect(() => { prewarmTrails(token); }, [token]);
  const runs = [...(data.runs ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const goal = data.runGoal ?? (unit === "mi" ? 15 : 25);
  const week = weekDistance(runs, unit);
  const c25k = useMemo(() => sessionsIn("c25k"), []);
  const done = new Set(data.workouts.filter((w) => w.programId === "c25k").map((w) => w.dayId!).filter(Boolean));
  const next = nextC25k(c25k, done);
  // Trails near the last place they looked (no location prompt just for the dashboard).
  const place = lastPlace();
  const [trailJson, setTrailJson] = useState<any | null>(() => (place ? trailsNear(token, place.ll).cached : null));
  useEffect(() => { if (!place || trailJson) return; let live = true; trailsNear(token, place.ll).fresh.then((j) => live && setTrailJson(j)).catch(() => {}); return () => { live = false; }; }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const near = useMemo(() => (trailJson && place ? parseTrails(trailJson, place.ll).slice(0, 6) : []), [trailJson]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = (m: number) => runs.filter((r) => r.meters >= m && r.kind === "run").map((r) => (r.secs / r.meters) * m).sort((a, b) => a - b)[0];
  const playC25k = (s: Session) => { haptic("medium"); setPlaying(s); };
  const runRow = (r: Run) => <IosRow key={r.id} height={60} onClick={() => setView(r)} title={`${r.trail ?? KIND_LABEL[r.kind]} · ${distLabel(r.meters, unit)} ${unit}`}
    sub={`${fmtDur(r.secs)} · ${pace(r.secs, r.meters, unit)} /${unit}`} end={new Date(r.date).toLocaleDateString(undefined, { weekday: "short" })} />;

  return <IosPage accent={RUN_ACCENT} testId="run-ios">
    <IosLarge title="Running & Trails" sub={new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })} />
    <IosTabs value={tab} onChange={setTab} label="Running & Trails" tabs={[{ id: "run", label: "Run", testId: "run-tab-run" }, { id: "trails", label: "Trails", testId: "run-tab-trails" }, { id: "c25k", label: "Couch to 5K", testId: "run-tab-c25k" }, { id: "history", label: "History", testId: "run-tab-history" }]} />

    {tab === "run" && <div className="ios-stack" style={{ paddingTop: 4 }}>
      <IosCard testId="run-week" onClick={() => setGoalOpen(true)}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><span style={{ fontSize: 17, fontWeight: 600 }}>This week</span><span style={{ fontSize: 15, color: "var(--sec)" }}>Goal {goal} {unit}</span></div>
        <div style={{ margin: "2px 0 10px" }}><span style={{ fontSize: 34, fontWeight: 700 }}>{week.toFixed(1)}</span> <span style={{ fontSize: 17, color: "var(--sec)" }}>{unit}</span></div>
        <IosMeter value={week / goal} height={6} />
      </IosCard>
      {next ? <IosCard testId="run-c25k-today"><div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 40, height: 40, borderRadius: 10, background: "#FF9F0A", color: "#fff", display: "grid", placeItems: "center", flex: "none" }}><Trophy size={20} /></span>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 13, color: "var(--sec)" }}>Couch to 5K · week {next.week}, day {next.day}</div><div style={{ fontSize: 17, fontWeight: 600 }}>{c25kPattern(next)}</div></div>
        <button type="button" className="ios-pill is-tint" onClick={() => playC25k(next)} data-testid="run-c25k-go">Go</button></div></IosCard>
        : <IosCard><div style={{ fontSize: 17, fontWeight: 600 }}>You finished Couch to 5K</div><div style={{ fontSize: 15, color: "var(--sec)" }}>Keep running three times a week.</div></IosCard>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 6 }}><span style={{ fontSize: 20, fontWeight: 700 }}>Trails near you</span><button type="button" onClick={() => setTab("trails")} style={{ color: "var(--a)", fontSize: 15 }}>Map</button></div>
      {near.length ? <div className="run-trails" data-testid="run-trails-near">{near.map((t, i) => <button key={`${t.type}${t.id}`} type="button" className="run-trail" onClick={() => setTab("trails")}>
        <span className="run-trail-pic" style={{ background: ["linear-gradient(160deg,#BFE3FF,#8FD694)", "linear-gradient(160deg,#C9F1F7,#48C6D9)", "linear-gradient(160deg,#FFE3B8,#F5A65B)"][i % 3] }}><Mountain size={34} strokeWidth={1.8} /></span>
        <b>{t.name}</b><span>{((t.km ?? 0) / (unit === "mi" ? 1.609 : 1)).toFixed(1)} {unit}{t.difficulty ? ` · ${t.difficulty.toLowerCase()}` : ""}</span></button>)}</div>
        : <IosCard onClick={() => setTab("trails")}><div style={{ display: "flex", alignItems: "center", gap: 12 }}><Mountain size={22} color="var(--a)" /><span style={{ flex: 1, fontSize: 16 }}>Find trails near you</span><ChevronRight size={18} color="var(--ter)" /></div></IosCard>}
      <div className="ios-grid2">
        <IosCard><div style={{ fontSize: 13, color: "var(--sec)" }}>Best {unit}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{best(unit === "mi" ? 1609.344 : 1000) ? fmtDur(best(unit === "mi" ? 1609.344 : 1000)!) : "–"}</div></IosCard>
        <IosCard><div style={{ fontSize: 13, color: "var(--sec)" }}>Best 5K</div><div style={{ fontSize: 22, fontWeight: 700 }}>{best(5000) ? fmtDur(best(5000)!) : "–"}</div></IosCard>
      </div>
      <div style={{ height: 70 }} />
    </div>}

    {tab === "trails" && <div className="run-trailfinder"><TrailFinder inline data={data} onClose={() => setTab("run")} onGo={(t) => setTracking({ trail: t })} /></div>}

    {tab === "c25k" && <>
      {next && <div className="ios-stack" style={{ paddingTop: 4 }}><IosCard>
        <div style={{ fontSize: 13, color: "var(--sec)" }}>{done.size} of {c25k.length} runs done</div>
        <div style={{ fontSize: 22, fontWeight: 700, margin: "2px 0" }}>Week {next.week}, Day {next.day}</div>
        <div style={{ fontSize: 15, color: "var(--sec)" }}>{c25kPattern(next)} · {sessionMins(next)} min</div>
        <IosButton style={{ marginTop: 12, width: "100%" }} onClick={() => playC25k(next)} testId="run-c25k-start"><Play size={16} fill="currentColor" /> Start today's run</IosButton>
      </IosCard></div>}
      {Array.from(new Set(c25k.map((s) => s.week ?? 0))).map((w) => <div key={w}><IosHeader>Week {w}</IosHeader><IosGroup>{c25k.filter((s) => s.week === w).map((s) => <IosRow key={s.id} onClick={() => playC25k(s)}
        lead={<span style={{ width: 24, height: 24, borderRadius: 12, display: "grid", placeItems: "center", background: done.has(s.id) ? "var(--a)" : "transparent", border: done.has(s.id) ? 0 : "1.5px solid var(--ter)", color: "var(--ona)" }}>{done.has(s.id) && <Check size={15} strokeWidth={3} />}</span>}
        title={`Day ${s.day}`} sub={c25kPattern(s)} end={`${sessionMins(s)} min`} />)}</IosGroup></div>)}
      <div style={{ height: 70 }} />
    </>}

    {tab === "history" && <>{runs.length ? <IosGroup style={{ marginTop: 8 }}>{runs.slice(0, 60).map(runRow)}</IosGroup> : <IosEmpty title="No runs yet">Your runs, walks and hikes show up here with their maps.</IosEmpty>}<div style={{ height: 70 }} /></>}

    {tab !== "trails" && <IosFloat onClick={() => { haptic("medium"); setTracking({}); }} testId="run-start"><Play size={16} fill="currentColor" /> Start a run</IosFloat>}

    {goalOpen && <Sheet title="Weekly goal" onClose={() => setGoalOpen(false)}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 24, padding: "24px 0" }}>
        <button type="button" aria-label="Less" onClick={() => update((d) => ({ ...d, runGoal: Math.max(1, (d.runGoal ?? goal) - 1) }))} className="grid h-12 w-12 place-items-center rounded-full" style={{ background: "rgba(120,120,128,.16)" }}><Minus /></button>
        <span style={{ fontSize: 44, fontWeight: 700 }}>{goal} <span style={{ fontSize: 20 }}>{unit}</span></span>
        <button type="button" aria-label="More" onClick={() => update((d) => ({ ...d, runGoal: Math.min(300, (d.runGoal ?? goal) + 1) }))} className="grid h-12 w-12 place-items-center rounded-full" style={{ background: "rgba(120,120,128,.16)" }}><Plus /></button>
      </div>
    </Sheet>}
    {view && <Sheet title={`${view.trail ?? KIND_LABEL[view.kind]} · ${distLabel(view.meters, unit)} ${unit}`} onClose={() => setView(null)}>
      <MapView path={view.path} fit className="mt-1 h-72" />
      <p style={{ marginTop: 12, textAlign: "center", fontSize: 15 }}>{fmtDur(view.secs)} · {pace(view.secs, view.meters, unit)} /{unit} · {new Date(view.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</p>
      <button type="button" onClick={() => { if (window.confirm("Delete this from your history?")) { update((d) => ({ ...d, runs: (d.runs ?? []).filter((x) => x.id !== view.id), workouts: d.workouts.filter((w) => w.id !== view.id) })); setView(null); } }} style={{ marginTop: 20, width: "100%", height: 48, color: "#ff3b30", fontWeight: 600 }}>Delete</button>
    </Sheet>}
    {playing && <SessionPlayer session={playing} ios={{ accent: RUN_ACCENT, title: "Couch to 5K" }} onClose={() => setPlaying(null)} onDone={(secs) => { const x = playing; setPlaying(null); logSession(update, x, secs); haptic("success"); say("Saved to your history."); }} />}
    {tracking && <RunTracker data={data} update={update} trail={tracking.trail} say={say} onClose={() => setTracking(null)} />}
    <style>{`.ios .run-trails{display:flex;gap:12px;overflow-x:auto;margin:0 -16px;padding:0 16px 2px;scrollbar-width:none}
.ios .run-trail{flex:0 0 46%;display:flex;flex-direction:column;text-align:left;gap:2px}
.ios .run-trail-pic{height:96px;border-radius:12px;display:grid;place-items:center;color:rgba(0,0,0,.45);margin-bottom:6px}
.ios .run-trail b{font-size:15px;font-weight:600;line-height:1.2}.ios .run-trail span:last-child{font-size:13px;color:var(--sec)}
.ios .run-trailfinder{padding:0 16px}`}</style>
  </IosPage>;
}

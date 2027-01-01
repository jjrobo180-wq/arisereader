// Running & Trails, the owner's pick on the canvas (Jan 1, 2027): Running A, "Trail of the day", in the Recipes look
// (components/ios/PhotoKit.tsx): search and chips, the trail of the day with Start a run, today's Couch to 5K, trails
// near you and your bests, with Couch to 5K, My runs and the Map as their own tabs. The run itself is the GPS tracker (FitRun.tsx RunTracker), trails are
// OpenStreetMap's (TrailFinder), Couch to 5K is shared/fitSessions.ts in the session player, all Health & Fitness data.
import { useEffect, useMemo, useState } from "react";
import { Check, Minus, Play, Plus, Target } from "lucide-react";
import type { FitData } from "@shared/fit";
import { sessionMins, sessionsIn, type Session } from "@shared/fitSessions";
import { distLabel, pace, parseTrails, type LatLng, type Run } from "@shared/fitRun";
import { c25kPattern, nextC25k, weekDistance } from "@shared/hiitRun";
import { IosCircle, IosFloat, IosLarge, IosPage, IosTabs } from "@/components/ios/IosKit";
import { PhChips, PhCard, PhHead, PhHero, PhLine, PhRow, PhSearch, TrailArt, usePhotoLook } from "@/components/ios/PhotoKit";
import { openOutside } from "@/lib/nativeApp";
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
  usePhotoLook();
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
  const near = useMemo(() => (trailJson && place ? parseTrails(trailJson, place.ll).slice(0, 60) : []), [trailJson]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = (m: number) => runs.filter((r) => r.meters >= m && r.kind === "run").map((r) => (r.secs / r.meters) * m).sort((a, b) => a - b)[0];
  const playC25k = (s: Session) => { haptic("medium"); setPlaying(s); };

  // Running A (the owner's pick, Jan 1, 2027: "look exactly like the prototype… the same theme and style on every
  // page"): the Recipes look (components/ios/PhotoKit.tsx). Search and chips over the trails near you, the trail of the
  // day big with Start a run, today's Couch to 5K with its run and walk bar, a row of trails and your bests.
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "easy" | "paved" | "short">("all");
  const kmIn = unit === "mi" ? 1.609344 : 1;
  const shown = near.filter((t) => (!q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()))
    && (only === "all" || (only === "easy" ? !t.difficulty || t.difficulty === "Easy" : only === "paved" ? /paved|asphalt|concrete/i.test(t.surface ?? "") : (t.km ?? 99) / kmIn < 3)));
  const hero = shown.length ? shown[new Date().getDate() % shown.length] : null;
  const trailMeta = (t: (typeof near)[number]) => [t.km ? `${(t.km / kmIn).toFixed(1)} ${unit}` : "", t.difficulty?.toLowerCase() ?? (/paved|asphalt|concrete/i.test(t.surface ?? "") ? "paved" : ""), `${(t.away / 1000 / kmIn).toFixed(1)} ${unit} away`].filter(Boolean).join(" · ");
  const bar = next ? next.phases.filter((ph) => ph.kind === "work" || ph.kind === "rest").map((ph, i) => ({ i, grow: Math.max(1, Math.round(ph.secs / 30)), run: ph.kind === "work" })) : [];
  const warm = next?.phases.find((ph) => ph.kind === "warm");
  const bestMile = best(unit === "mi" ? 1609.344 : 1000), best5k = best(5000);
  const longest = runs.filter((r) => r.kind === "run").reduce((m, r) => Math.max(m, r.meters), 0);

  return <IosPage accent={RUN_ACCENT} testId="run-ios" className="ph">
    <IosLarge title="Running & Trails" sub={`${new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })} · ${week.toFixed(1)} of ${goal} ${unit} this week`}
      actions={<IosCircle label="Weekly goal" onClick={() => setGoalOpen(true)} testId="run-week"><Target size={18} /></IosCircle>} />
    <IosTabs value={tab} onChange={setTab} label="Running & Trails" tabs={[{ id: "run", label: "Discover", testId: "run-tab-run" }, { id: "c25k", label: "Couch to 5K", testId: "run-tab-c25k" }, { id: "history", label: "My runs", testId: "run-tab-history" }, { id: "trails", label: "Map", testId: "run-tab-trails" }]} />

    {tab === "run" && <div data-testid="run-discover">
      <PhSearch value={q} onChange={setQ} placeholder={near.length ? `Search ${near.length} trails near you` : "Search trails near you"} label="Search trails" testId="run-search" />
      <PhChips value={only} onChange={setOnly} label="Trails" options={[["all", "All"], ["easy", "Easy"], ["paved", "Paved"], ["short", `Under 3 ${unit}`]]} />
      {hero ? <PhHero art={<TrailArt name={hero.name} big />} kicker="Trail of the day" title={hero.name} line={trailMeta(hero)} onClick={() => setTab("trails")} testId="run-hero" label={`Trail of the day: ${hero.name}`} />
        : <PhHero art={<TrailArt name="trails near you" big />} kicker="Trails" title={near.length ? "No trails match" : "Find trails near you"} line={near.length ? "Try another word or All" : "Open the map to see the trails around you"} onClick={() => setTab("trails")} testId="run-hero" label="Find trails near you" />}
      <div className="ph-btns">
        <button type="button" className="ph-btn is-main" onClick={() => { haptic("medium"); setTracking({}); }} data-testid="run-start"><Play size={14} fill="currentColor" />Start a run</button>
        {hero && <button type="button" className="ph-btn" onClick={() => openOutside(`https://maps.apple.com/?daddr=${hero.lat},${hero.lng}&dirflg=w`)} data-testid="run-directions">Directions</button>}
      </div>

      {next ? <>
        <PhHead title="Couch to 5K · today" action={`Week ${next.week}`} onAction={() => setTab("c25k")} />
        <button type="button" className="ph-box" style={{ display: "block", width: "calc(100% - 36px)", textAlign: "left" }} onClick={() => playC25k(next)} data-testid="run-c25k-today">
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--sec)" }}>Day {next.day} of 3 · {sessionMins(next)} min</p>
          <p style={{ margin: "3px 0 0", fontSize: 16, fontWeight: 600, color: "var(--label)" }} data-testid="run-c25k-go">{c25kPattern(next)}</p>
          <span className="ph-intervals" aria-hidden="true">{bar.map((x) => <span key={x.i} style={{ flex: x.grow, background: x.run ? "var(--label)" : "var(--barmute)" }} />)}</span>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--sec)" }}>Dark: run · light: walk.{warm ? ` A ${Math.round(warm.secs / 60)}-minute warm-up walk comes first.` : ""} Tap to start.</p>
        </button>
      </> : <><PhHead title="Couch to 5K" /><div className="ph-box" data-testid="run-c25k-today"><p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>You finished Couch to 5K</p><p style={{ margin: "3px 0 0", fontSize: 13.5, color: "var(--sec)" }}>Keep running three times a week.</p></div></>}

      <PhHead title="Trails near you" action={near.length ? `See all ${near.length}` : "Map"} onAction={() => setTab("trails")} />
      {shown.length ? <PhRow testId="run-trails-near">{shown.slice(0, 12).map((t) => <PhCard key={`${t.type}${t.id}`} art={<TrailArt name={t.name} />} title={t.name} meta={trailMeta(t)} onClick={() => setTab("trails")} />)}</PhRow>
        : <p className="ph-note" style={{ marginTop: 8 }}>{near.length ? "No trails match. Try All." : "Open the map once and the trails around you show up here."}</p>}

      <PhHead title="Your bests" action="All runs" onAction={() => setTab("history")} />
      <div className="ph-list">
        <PhLine title={`Fastest ${unit === "mi" ? "mile" : "kilometer"}`} end={bestMile ? fmtDur(bestMile) : "—"} />
        <PhLine title="Fastest 5K" end={best5k ? fmtDur(best5k) : "—"} />
        <PhLine title="Longest run" end={longest ? `${distLabel(longest, unit)} ${unit}` : "—"} />
      </div>
      <p className="ph-note">{runs.length ? "From the runs in your history." : "Bests fill in after your first run."}</p>
      <div style={{ height: 40 }} />
    </div>}

    {tab === "trails" && <div className="run-trailfinder"><TrailFinder inline data={data} onClose={() => setTab("run")} onGo={(t) => setTracking({ trail: t })} /></div>}

    {tab === "c25k" && <>
      {next && <><PhHead title={`Week ${next.week}, Day ${next.day}`} action={`${done.size} of ${c25k.length} done`} />
        <div className="ph-box">
          <p style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "var(--label)" }}>{c25kPattern(next)}</p>
          <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--sec)" }}>{sessionMins(next)} min with the warm-up and cool-down walks</p>
          <span className="ph-intervals" aria-hidden="true">{bar.map((x) => <span key={x.i} style={{ flex: x.grow, background: x.run ? "var(--label)" : "var(--barmute)" }} />)}</span>
          <button type="button" className="ph-btn is-main" style={{ width: "100%", marginTop: 14 }} onClick={() => playC25k(next)} data-testid="run-c25k-start"><Play size={14} fill="currentColor" />Start today's run</button>
        </div></>}
      {Array.from(new Set(c25k.map((s) => s.week ?? 0))).map((w) => <div key={w}><PhHead title={`Week ${w}`} /><div className="ph-list">{c25k.filter((s) => s.week === w).map((s) => <PhLine key={s.id} onClick={() => playC25k(s)}
        lead={<span style={{ width: 24, height: 24, borderRadius: 12, display: "grid", placeItems: "center", flex: "none", background: done.has(s.id) ? "var(--label)" : "transparent", border: done.has(s.id) ? 0 : "1.5px solid var(--ter)", color: "var(--bg)" }}>{done.has(s.id) && <Check size={14} strokeWidth={3} />}</span>}
        title={`Day ${s.day}`} sub={c25kPattern(s)} end={`${sessionMins(s)} min`} quiet />)}</div></div>)}
      <div style={{ height: 90 }} />
    </>}

    {tab === "history" && <>{runs.length ? <><PhHead title="My runs" action={`${week.toFixed(1)} ${unit} this week`} /><div className="ph-list">{runs.slice(0, 60).map((r) => <PhLine key={r.id} tall onClick={() => setView(r)}
      lead={<span className="ph-thumb" style={{ overflow: "hidden" }}><TrailArt name={r.trail ?? r.id} /></span>} title={`${r.trail ?? KIND_LABEL[r.kind]} · ${distLabel(r.meters, unit)} ${unit}`}
      sub={`${fmtDur(r.secs)} · ${pace(r.secs, r.meters, unit)} /${unit}`} end={new Date(r.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} quiet />)}</div></>
      : <div className="ph-box" style={{ marginTop: 16 }}><p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>No runs yet</p><p style={{ margin: "3px 0 0", fontSize: 13.5, color: "var(--sec)" }}>Your runs, walks and hikes show up here with their maps.</p></div>}<div style={{ height: 90 }} /></>}

    {tab !== "trails" && tab !== "run" && <IosFloat onClick={() => { haptic("medium"); setTracking({}); }} testId="run-start-float"><Play size={16} fill="currentColor" /> Start a run</IosFloat>}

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
    {playing && <SessionPlayer session={playing} ios={{ accent: RUN_ACCENT, title: "Couch to 5K", className: "ph" }} onClose={() => setPlaying(null)} onDone={(secs) => { const x = playing; setPlaying(null); logSession(update, x, secs); haptic("success"); say("Saved to your history."); }} />}
    {tracking && <RunTracker data={data} update={update} trail={tracking.trail} say={say} onClose={() => setTracking(null)} />}
    <style>{`.ios .run-trailfinder{padding:0 18px}`}</style>
  </IosPage>;
}

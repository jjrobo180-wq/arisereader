// Mobility & Stretching, the owner's pick on the canvas (Jan 1, 2027): Mobility A, "Stretch of the moment", in the
// Recipes look (components/ios/PhotoKit.tsx). Search and body-part chips, the routine that suits right now big with
// its Start button, then shelves of routine cards (Under 10 minutes, For runners, Low back relief). A card opens the
// routine in the same look (every stretch and how long), and Start plays it in the session player.
import { useContext, useMemo, useState } from "react";
import { ChevronLeft, Play, SlidersHorizontal } from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { sessionMins, sessionsIn, type Session } from "@shared/fitSessions";
import { AREA_NAME, areasOf, metaOf, photoOf, poseOf, rightNow, shelves, type Area } from "@shared/fitMobility";
import { IosCircle, IosLarge, IosPage } from "@/components/ios/IosKit";
import { PhCard, PhChips, PhHead, PhHero, PhLine, PhRow, PhSearch, StretchArt, usePhotoLook } from "@/components/ios/PhotoKit";
import { SessionPlayer } from "./FitSession";
import { logSession } from "./FitTrain";
import { FitSettingsCtx, haptic, Sheet } from "./fitUi";
import type { Update } from "./fitStore";

export const MOB_ACCENT = { day: "#191919", night: "#ffffff", onNight: "#191919" };
export function MobilityIos({ data, update, say }: { data: FitData; update: Update; say: (m: string) => void }) {
  usePhotoLook();
  const list = useMemo(() => sessionsIn("mobility"), []);
  const [q, setQ] = useState("");
  const [area, setArea] = useState<"all" | Area>("all");
  const [open, setOpen] = useState<Session | null>(null);
  const [all, setAll] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Session | null>(null);
  // The one title on the page (the owner, Jan 2, 2027: "it shows the title twice"), with the settings button beside it.
  const openSettings = useContext(FitSettingsCtx);

  const mine = data.workouts.filter((w) => w.programId === "session-mobility");
  const week = mine.filter((w) => Date.parse(w.date) >= Date.now() - 7 * 864e5).length;
  const minutes = Math.round(mine.filter((w) => Date.parse(w.date) >= Date.now() - 30 * 864e5).reduce((a, w) => a + w.secs, 0) / 60);
  const days = new Set(mine.map((w) => dayKey(new Date(w.date))));
  let streak = 0; { const d = new Date(); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); while (days.has(dayKey(d)) && streak < 366) { streak++; d.setDate(d.getDate() - 1); } }
  const trainedToday = data.workouts.some((w) => w.date.slice(0, 10) === new Date().toISOString().slice(0, 10) && w.exercises.length > 0);
  const now = rightNow(list, trainedToday, new Date().getHours());

  const words = q.trim().toLowerCase();
  const found = list.filter((s) => (area === "all" || areasOf(s).includes(area))
    && (!words || `${s.name} ${s.blurb} ${areasOf(s).join(" ")} ${s.phases.map((p) => p.name).join(" ")}`.toLowerCase().includes(words)));
  const card = (s: Session) => { const ph = photoOf(s); return <PhCard key={s.id} art={<StretchArt name={s.name} pose={poseOf(s)} src={ph.src} pos={ph.pos} />} badge={`${sessionMins(s)} min`} title={s.name} meta={metaOf(s)} onClick={() => setOpen(s)} testId={`mob-card-${s.id}`} />; };
  const start = (s: Session) => { haptic("medium"); setOpen(null); setPlaying(s); };
  const shelfList = all ? shelves(list).find((x) => x.title === all)?.items ?? [] : [];

  return <IosPage accent={MOB_ACCENT} testId="mob-ios" className="ph">
    {all ? <>
      <button type="button" onClick={() => setAll(null)} style={{ display: "flex", alignItems: "center", gap: 2, padding: "8px 14px 0", fontSize: 15, color: "var(--sec)" }} data-testid="mob-back"><ChevronLeft size={18} />Mobility & Stretching</button>
      <IosLarge title={all} sub={`${shelfList.length} routine${shelfList.length === 1 ? "" : "s"}`} />
      <div className="ph-list" style={{ marginTop: 8 }}>{shelfList.map((s) => { const ph = photoOf(s); return <PhLine key={s.id} tall onClick={() => setOpen(s)}
        lead={<span className="ph-thumb"><StretchArt name={s.name} pose={poseOf(s)} src={ph.src} pos={ph.pos} /></span>} title={s.name} sub={metaOf(s)} end={`${sessionMins(s)} min`} quiet />; })}</div>
    </> : <>
      <IosLarge title="Mobility & Stretching" sub={`${week} this week · ${minutes} min in 30 days · ${streak ? `${streak}-day streak` : "no streak yet"}`}
        actions={openSettings ? <IosCircle label="Mobility & Stretching settings" onClick={openSettings} testId="mob-settings"><SlidersHorizontal size={18} /></IosCircle> : undefined} />
      <PhSearch value={q} onChange={setQ} placeholder={`Search ${list.length} routines or a body part`} label="Search routines" testId="mob-search" />
      <PhChips value={area} onChange={setArea} label="Body part" options={[["all", "All"], ["neck", "Neck"], ["back", "Back"], ["hips", "Hips"], ["shoulders", "Shoulders"], ["legs", "Legs"]]} />

      {words || area !== "all" ? <>
        <PhHead title={found.length ? `${found.length} routine${found.length === 1 ? "" : "s"}` : "Nothing found"} action={words || area !== "all" ? "Clear" : undefined} onAction={() => { setQ(""); setArea("all"); }} />
        {found.length ? <PhRow testId="mob-found">{found.map(card)}</PhRow> : <p className="ph-note">Try another word or body part.</p>}
      </> : <>
        {now.s && (() => { const ph = photoOf(now.s); return <>
          <PhHero art={<StretchArt name={now.s.name} pose={poseOf(now.s)} src={ph.src} pos={ph.pos} big />} height={230} kicker={now.why} title={now.s.name}
            line={`${sessionMins(now.s)} min · ${now.s.level.toLowerCase()} · ${areasOf(now.s).map((a) => AREA_NAME[a]).join(", ")}`} onClick={() => setOpen(now.s!)} testId="mob-now" label={`${now.why}: ${now.s.name}, ${sessionMins(now.s)} minutes`} />
          <div className="ph-btns"><button type="button" className="ph-btn is-main" onClick={() => start(now.s!)} data-testid="mob-start"><Play size={14} fill="currentColor" />Start {now.s.name}</button></div>
        </>; })()}
        {shelves(list).map((sh) => <div key={sh.title} data-testid="mob-shelf">
          <PhHead title={sh.title} action="See all" onAction={() => setAll(sh.title)} />
          <PhRow>{sh.items.map(card)}</PhRow>
        </div>)}
      </>}

      {mine.length > 0 && <><PhHead title="Recent" /><div className="ph-list" data-testid="mob-recent">{[...mine].reverse().slice(0, 6).map((w) =>
        <PhLine key={w.id} title={w.name} end={`${new Date(w.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${Math.max(1, Math.round(w.secs / 60))} min`} quiet />)}</div></>}
    </>}
    <div style={{ height: 40 }} />

    {open && <Sheet title={open.name} onClose={() => setOpen(null)} testId="mob-routine">
      <IosPage accent={MOB_ACCENT} className="ph" style={{ margin: 0, padding: 0, background: "transparent" }}>
        <div className="ph-card-pic" style={{ aspectRatio: "16 / 10" }}><StretchArt name={open.name} pose={poseOf(open)} src={photoOf(open).src} pos={photoOf(open).pos} /></div>
        <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--sec)" }}>{sessionMins(open)} min · {open.level} · {open.equipment}</p>
        <p style={{ margin: "4px 0 0", fontSize: 15, lineHeight: 1.45, color: "var(--text)" }}>{open.blurb}</p>
        <button type="button" className="ph-btn is-main" style={{ width: "100%", marginTop: 14 }} onClick={() => start(open)} data-testid="mob-routine-start"><Play size={14} fill="currentColor" />Start {open.name}</button>
        <h3 style={{ margin: "20px 0 4px", fontSize: 17, fontWeight: 600, color: "var(--label)" }}>{open.phases.length} stretches</h3>
        <div className="ph-list" style={{ margin: 0, padding: 0 }}>{open.phases.map((p, i) => <PhLine key={i} title={p.name} sub={p.cue} end={p.secs >= 60 ? `${Math.floor(p.secs / 60)}:${String(p.secs % 60).padStart(2, "0")}` : `${p.secs} s`} quiet />)}</div>
      </IosPage>
    </Sheet>}
    {playing && <SessionPlayer session={playing} ios={{ accent: MOB_ACCENT, title: "Mobility & Stretching", className: "ph" }} onClose={() => setPlaying(null)}
      onDone={(secs) => { const x = playing; setPlaying(null); logSession(update, x, secs); haptic("success"); say("Saved to your history."); }} />}
  </IosPage>;
}

// Potty Training in the owner's pick, "D and A" (Dec 31, 2026): D's focus on top, the potty timer huge with one-tap
// logging; A's list of today's trips and accidents in the sheet under it. Rewards and Charts are the app's own
// screens; Settings has the profile, the timer and every other page (Simple, Agenda, Plan, AI coach…).
import { Armchair, Baby, CupSoda, Droplet, Leaf, Moon, Plus, RotateCcw, Settings, Square, StickyNote, Sun, Utensils, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { KINDS, ageMonths, ageText, clockOf, dayOf, isAccident, isSuccess, timerWhy, type Entry, type Kind } from "@shared/pro/potty";
import { IosCircle, IosEmpty, IosGroup, IosHeader, IosPill, IosRing, IosRow, IosTile } from "@/components/ios/IosKit";
import { fmtDuration, useTick } from "../kit";
import { usePotty } from "./ctx";

export const POTTY_ACCENT = { day: "#A15C00", night: "#FF9F0A", onNight: "#000000" };
/** Each kind's icon and color, in place of the emoji (Apple-style lists use symbols). */
export function kindLook(k: Kind): { Icon: LucideIcon; color: string } {
  if (k === "pee" || k === "both") return { Icon: Droplet, color: "#0A84FF" };
  if (k === "poop") return { Icon: Leaf, color: "#A2845E" };
  if (k === "try") return { Icon: Armchair, color: "#8E8E93" };
  if (k === "dry" || k === "nap-dry" || k === "night-dry") return { Icon: k === "dry" ? Sun : Moon, color: k === "dry" ? "#34C759" : "#5856D6" };
  if (isAccident(k)) return { Icon: X, color: "#FF9500" };
  if (k === "diaper-wet" || k === "diaper-dirty") return { Icon: Baby, color: "#7FB2FF" };
  if (k === "nap-wet" || k === "night-wet") return { Icon: Moon, color: "#9496D9" };
  if (k === "food") return { Icon: Utensils, color: "#43A047" };
  if (k === "drink") return { Icon: CupSoda, color: "#17A2B8" };
  return { Icon: StickyNote, color: "#8E8E93" };
}

/** A kind's symbol in a soft circle of its colour, for lists and timelines (in place of the emoji). */
export function KindIcon({ kind, size = 28 }: { kind: Kind; size?: number }) {
  const { Icon, color } = kindLook(kind);
  return <span aria-hidden style={{ width: size, height: size, borderRadius: size / 2, background: `color-mix(in srgb, ${color} 18%, transparent)`, color, display: "inline-grid", placeItems: "center", flex: "none" }}><Icon size={Math.round(size * 0.55)} /></span>;
}

/** The hero: the child, the timer huge, and one tap to log pee, poo or an accident. */
export function PottyFocus() {
  const { data, set, kid, log, interval, startTimer, editKid, go } = usePotty();
  const t = data.timer && data.timer.kid === kid.id ? data.timer : null;
  useTick(!!t, 1000);
  const left = t ? Math.max(0, (t.endAt - Date.now()) / 1000) : 0;
  const total = t ? t.minutes * 60 : interval * 60;
  return <>
    <div className="ios-nav">
      <div className="ios-nav-left" />
      <div className="ios-nav-title">Potty Training</div>
      <div className="ios-nav-right"><IosCircle label={`${kid.name}'s profile and routine`} onClick={editKid} testId="potty-profile"><Settings size={18} /></IosCircle></div>
    </div>
    <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", padding: "6px 16px 0" }} role="group" aria-label="Child">
      {data.kids.map((k) => <button key={k.id} type="button" className={`ios-pill ${k.id === kid.id ? "is-fill" : ""}`} aria-pressed={k.id === kid.id} onClick={() => set((d) => ({ ...d, cur: k.id }))}>{k.name}{k.id === kid.id && ageMonths(k.birth) ? `, ${ageText(ageMonths(k.birth))}` : ""}</button>)}
      <button type="button" className="ios-pill" onClick={() => go("today", "add-child")} aria-label="Add a child" data-testid="potty-add-child"><Plus size={14} /></button>
    </div>
    <div style={{ display: "grid", placeItems: "center", padding: "16px 0 14px" }}>
      <IosRing value={t ? 1 - left / total : 0} size={216} stroke={14} label={t ? `Potty time in ${fmtDuration(left)}` : "No timer running"}>
        <div style={{ lineHeight: 1.25, maxWidth: 176, textAlign: "center" }}>
          {t ? <><div style={{ fontSize: 15, color: "var(--sec)" }}>{left > 0 ? "Potty time in" : "Potty time"}</div>
            <div style={{ fontSize: 52, fontWeight: 300, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }} data-testid="potty-clock">{left > 0 ? fmtDuration(left) : "Now"}</div>
            <div style={{ fontSize: 13, color: "var(--sec)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} data-testid="potty-why">{kid.name} · {timerWhy(t)}</div></>
            // Sized to sit inside the ring at any width (the owner, Jan 1, 2027: "the words are not all the way in the
            // circle timer area"): a small line, the minutes big, a small line, then the button.
            : <><div style={{ fontSize: 15, color: "var(--sec)" }}>Next potty try</div>
            <div style={{ fontSize: 44, fontWeight: 300, lineHeight: 1.05, fontVariantNumeric: "tabular-nums", margin: "2px 0 0" }} data-testid="potty-interval">{interval} min</div>
            <div style={{ fontSize: 13, color: "var(--sec)" }}>between tries</div>
            <button type="button" className="ios-pill is-fill" onClick={() => startTimer(interval)} data-testid="potty-start-timer" style={{ marginTop: 8 }}>Start Timer</button></>}
        </div>
      </IosRing>
    </div>
    {/* The timer's own controls, right under it (the owner, Jan 1, 2027: "there's no stop button"). */}
    {t && <div style={{ display: "flex", justifyContent: "center", gap: 8, padding: "0 16px 12px" }}>
      <IosPill onClick={() => startTimer(interval)} label="Restart the timer" testId="potty-restart"><span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><RotateCcw size={14} />Restart</span></IosPill>
      <IosPill onClick={() => set((d) => ({ ...d, timer: null }))} label="Stop the timer" testId="potty-stop"><span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--red)" }}><Square size={13} />Stop</span></IosPill>
    </div>}
    {/* One tap to log. Eating and drinking are here too, because they start the timer (autoTimer.ts). */}
    <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", padding: "0 16px" }}>
      {([["pee", "Pee", Droplet, "#0A84FF"], ["poop", "Poop", Leaf, "#A2845E"], ["acc-pee", "Accident", X, "#FF9500"], ["food", "Ate", Utensils, "#43A047"], ["drink", "Drank", CupSoda, "#17A2B8"]] as const).map(([k, l, I, c]) => <IosPill key={k} onClick={() => log(k)} testId={`potty-log-${k}`}><span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><I size={15} style={{ color: c }} />{l}</span></IosPill>)}
    </div>
  </>;
}

/** A's list: today's trips, checks and accidents, newest first, with a line for each. */
export function PottyTodayList() {
  const { data, kid, openLog } = usePotty();
  const today = dayOf(Date.now());
  const mine = data.logs.filter((x) => x.kid === kid.id && dayOf(x.at) === today).sort((a, b) => b.at - a.at);
  const wins = mine.filter((x) => isSuccess(x.kind)).length, oops = mine.filter((x) => isAccident(x.kind)).length;
  const sub = (e: Entry) => [clockOf(e.at), e.init === "self" ? "told you" : e.init === "prompted" ? "you asked" : e.init === "schedule" ? "timer" : "", isSuccess(e.kind) ? "on the potty" : "", e.where ? String(e.where) : "", e.note || "", e.by ? `by ${e.by}` : ""].filter(Boolean).join(" · ");
  return <div data-testid="potty-today">
    <IosHeader>{`Today · ${wins} on the potty, ${oops} accident${oops === 1 ? "" : "s"}`}</IosHeader>
    {mine.length ? <IosGroup>{mine.map((e) => { const { Icon, color } = kindLook(e.kind);
      return <IosRow key={e.id} onClick={() => openLog({ edit: e })} chev={false} testId="potty-entry" lead={<IosTile color={color} size={36} radius={18}><Icon size={18} /></IosTile>} title={KINDS[e.kind].short} sub={sub(e)} />; })}
      <IosRow onClick={() => openLog({})} chev={false} testId="potty-log-more" title={<span style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", gap: 10 }}><Plus size={20} />Log Something Else</span>} />
    </IosGroup> : <IosEmpty title="Nothing yet today" action={<button type="button" className="ios-pill is-tint" onClick={() => openLog({})} data-testid="potty-log-first">Log Something</button>}>Tap Pee, Poop, Accident, Ate or Drank above. Eating and drinks start the timer by themselves.</IosEmpty>}
  </div>;
}

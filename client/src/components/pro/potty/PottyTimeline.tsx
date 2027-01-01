// Potty Training's top of the page in the owner's pick, "5 · Timeline" (Dec 31, 2026, the minimal prototypes): the week
// as a strip (a dot for each success that day, today filled), then today as a line: what happened, in colour; now and
// the next try highlighted, with the countdown; the sits planned later in grey. Snooze and Stop sit under the line.
import { fmtDuration } from "../kit";
import { KINDS, clockOf, dayOf, isAccident, isSuccess, type Entry, type Sit } from "@shared/pro/potty";

const GREEN = "#2f9e6e", RED = "#e5484d", GREY = "#c7c7cc", MUTED = "#8e8e93";
const SHOW = new Set(["potty", "accident", "diaper"]);

export function PottyTimeline({ kidName, logs, kidId, sits, timer, now, onSnooze, onStop }: {
  kidName: string; logs: Entry[]; kidId: string; sits: Sit[]; timer: { endAt: number } | null; now: number;
  onSnooze: (m: number) => void; onStop: () => void;
}) {
  // The week, Monday first, with today filled.
  const d0 = new Date(now); const mon = new Date(d0); mon.setHours(12, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  const todayKey = dayOf(now);
  const wins = (d: Date) => logs.filter((e) => e.kid === kidId && dayOf(e.at) === dayOf(d.getTime()) && isSuccess(e.kind)).length;
  const today = logs.filter((e) => e.kid === kidId && dayOf(e.at) === todayKey && SHOW.has(KINDS[e.kind].group) && e.at <= now).sort((a, b) => a.at - b.at);
  const later = sits.filter((s) => s.state === "upcoming" && s.at > now && (!timer || Math.abs(s.at - timer.endAt) > 60_000)).slice(0, 3);
  const left = timer ? Math.max(0, (timer.endAt - now) / 1000) : 0;
  const dry = today.filter((e) => isSuccess(e.kind)).length, tries = today.length;
  const short = (t: number) => clockOf(t).replace(/\s?[AP]M$/i, "");

  return <section className="pt-line" data-testid="potty-timeline">
    <style>{`
      .pt-line{color:#1d1d1f}.pt-line .wk{display:flex;justify-content:space-between;gap:4px}
      .pt-line .wk span{display:flex;flex:1;flex-direction:column;align-items:center;gap:3px;padding:8px 0;border-radius:14px}
      .pt-line .wk small{font-size:12px;color:${MUTED}}.pt-line .wk b{font-size:17px;font-weight:500;font-variant-numeric:tabular-nums}
      .pt-line .wk em{display:flex;gap:2px;height:5px}.pt-line .wk em i{width:4px;height:4px;border-radius:50%;background:${GREEN}}
      .pt-line .wk .on{background:${GREEN};color:#fff}.pt-line .wk .on small{color:#ffffffcc}.pt-line .wk .on em i{background:#fff}
      .pt-line .sum{margin:14px 2px 0;font-size:14px;color:${MUTED}}
      .pt-line .tl{position:relative;margin-top:10px}.pt-line .tl::before{content:"";position:absolute;left:62px;top:10px;bottom:10px;width:1.5px;background:#e5e5ea}
      .pt-line .ev{display:flex;align-items:center;gap:14px;padding:10px 0;position:relative}
      .pt-line .ev time{width:48px;text-align:right;font-size:14px;color:${MUTED};font-variant-numeric:tabular-nums}
      .pt-line .ev i{width:10px;height:10px;border-radius:50%;flex:none;position:relative;z-index:1;box-shadow:0 0 0 3px #fff}
      .pt-line .ev b{font-size:16px;font-weight:400}.pt-line .ev.now b{font-weight:600;color:${GREEN}}.pt-line .ev.now i{width:13px;height:13px}
      .pt-line .ev.later b{color:${MUTED}}.pt-line .ev .cd{margin-left:auto;font-size:15px;font-weight:600;color:${GREEN};font-variant-numeric:tabular-nums}
      .pt-line .snz{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:4px 0 0 76px}
      .pt-line .snz button{min-height:36px;padding:0 14px;border-radius:999px;border:0;background:#f2f2f7;color:#1d1d1f;font:500 14px/1 inherit;cursor:pointer}
    `}</style>
    <div className="wk" role="group" aria-label="This week">{week.map((d) => { const on = dayOf(d.getTime()) === todayKey, n = Math.min(4, wins(d));
      return <span key={d.toISOString()} className={on ? "on" : ""}><small>{d.toLocaleDateString(undefined, { weekday: "narrow" })}</small><b>{d.getDate()}</b><em>{Array.from({ length: n }, (_, i) => <i key={i} />)}</em></span>; })}</div>
    <p className="sum">{tries ? `${dry} of ${tries} ${tries === 1 ? "try" : "tries"} in the potty today` : `Nothing logged for ${kidName} yet today`}</p>
    <div className="tl">
      {today.map((e) => <div key={e.id} className="ev"><time>{short(e.at)}</time><i style={{ background: isAccident(e.kind) ? RED : GREEN }} /><b>{KINDS[e.kind].label}</b></div>)}
      <div className="ev now"><time>{timer ? short(timer.endAt) : "Now"}</time><i style={{ background: GREEN }} /><b>{timer ? "Next try" : `Tap Peed or Pooped when ${kidName} goes`}</b>{timer && <span className="cd" aria-live="off">{fmtDuration(left)}</span>}</div>
      {timer && <div className="snz"><span style={{ fontSize: 13, color: MUTED }}>Snooze</span>{[5, 10, 15].map((m) => <button key={m} type="button" onClick={() => onSnooze(m)}>{m} min</button>)}<button type="button" onClick={onStop}>Stop</button></div>}
      {later.map((s) => <div key={s.id} className="ev later"><time>{short(s.at)}</time><i style={{ background: GREY }} /><b>Sit on the potty</b></div>)}
    </div>
  </section>;
}

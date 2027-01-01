// Rewards, without stickers (the owner, Jan 1, 2027: "get rid of the stickers"). Every potty win counts by itself
// (autoTimer.ts isWin: pee or poop in the potty, dry checks, dry naps and nights, and tries when the parent counts
// them) toward a prize the family picks. Claiming the prize starts the count again. The plugin's iOS look.
import { Check, Gift } from "lucide-react";
import { uid } from "../kit";
import { KINDS, PRIZE_IDEAS, dayOf, isWin, winsSincePrize } from "@shared/pro/potty";
import { IosGroup, IosHeader, IosMeter, IosRow, IosSwitch } from "@/components/ios/IosKit";
import { usePotty } from "./ctx";
import { KindIcon } from "./PottyIos";

export default function Rewards() {
  const { data, set, kid, putKid, celebrate } = usePotty();
  const wins = winsSincePrize(data.logs, data.prizes, kid);
  const full = wins >= kid.goal;
  const last = data.prizes.filter((p) => p.kid === kid.id).reduce((m, p) => Math.max(m, p.at), 0);
  const recent = data.logs.filter((e) => e.kid === kid.id && e.at > last && isWin(e.kind, kid)).sort((a, b) => b.at - a.at).slice(0, 6);
  const prizes = data.prizes.filter((p) => p.kid === kid.id).sort((a, b) => b.at - a.at);
  const claim = () => { set((d) => ({ ...d, prizes: [...d.prizes, { id: uid(), kid: kid.id, at: Date.now(), prize: kid.prize }] })); celebrate(`${kid.name} earned ${kid.prize}`); };
  return <div data-testid="potty-rewards">
    <div style={{ textAlign: "center", padding: "12px 16px 4px" }}>
      <div style={{ fontSize: 15, color: "var(--sec)" }}>{kid.name}'s prize</div>
      <div style={{ fontSize: 28, lineHeight: "34px", fontWeight: 700, marginTop: 2 }} data-testid="potty-prize-line">{full ? `${kid.prize} earned!` : kid.prize}</div>
      <div style={{ fontSize: 48, fontWeight: 300, fontVariantNumeric: "tabular-nums", lineHeight: 1.1, marginTop: 10 }} data-testid="potty-wins">{Math.min(wins, kid.goal)}<span style={{ fontSize: 24, color: "var(--sec)" }}> of {kid.goal}</span></div>
      <div style={{ fontSize: 15, color: "var(--sec)" }}>potty wins</div>
      <div style={{ maxWidth: 320, margin: "14px auto 0" }}><IosMeter value={Math.min(1, wins / kid.goal)} height={8} /></div>
      {full && <button type="button" className="ios-pill is-fill" style={{ marginTop: 16 }} onClick={claim} data-testid="potty-claim"><Gift size={15} />Give the Prize</button>}
    </div>
    <p className="pt-foot" style={{ textAlign: "center" }}>Wins count by themselves when you log them.</p>

    {recent.length > 0 && <><IosHeader>Since the last prize</IosHeader>
      <IosGroup>{recent.map((e) => <IosRow key={e.id} lead={<KindIcon kind={e.kind} size={30} />} title={KINDS[e.kind].short} sub={`${dayOf(e.at) === dayOf(Date.now()) ? "Today" : dayOf(e.at)}`} />)}</IosGroup></>}

    <IosHeader>The Prize</IosHeader>
    <IosGroup>
      <label className="ios-row"><span className="ios-row-body"><span className="ios-row-text"><span className="ios-row-title">Prize</span></span>
        <input value={kid.prize} onChange={(e) => putKid({ ...kid, prize: e.target.value.slice(0, 60) })} aria-label="Prize" style={{ border: 0, background: "none", fontSize: 17, color: "var(--sec)", textAlign: "right", outline: "none", minWidth: 0, flex: 1 }} /></span></label>
      <IosRow title="Wins Needed" end={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <button type="button" className="ios-pill" aria-label="Fewer" onClick={() => putKid({ ...kid, goal: Math.max(3, kid.goal - 1) })}>−</button>
        <span style={{ minWidth: 24, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{kid.goal}</span>
        <button type="button" className="ios-pill" aria-label="More" onClick={() => putKid({ ...kid, goal: Math.min(40, kid.goal + 1) })}>+</button></span>} />
      <IosRow title="Count Tries Too" sub="Good at the start; turn off once they go on their own" end={<IosSwitch on={!!kid.tryStickers} onChange={(v) => putKid({ ...kid, tryStickers: v })} label="Count tries too" />} />
    </IosGroup>
    <IosHeader>Prize Ideas</IosHeader>
    <IosGroup>{PRIZE_IDEAS.slice(0, 6).map((p) => <IosRow key={p} onClick={() => putKid({ ...kid, prize: p })} chev={false} title={p} end={kid.prize === p ? <Check size={18} style={{ color: "var(--a)" }} /> : undefined} />)}</IosGroup>
    <p className="pt-foot">Start small, so the first prize comes in a day or two. Praise every try. Once going is routine, make the goal bigger, then let praise do the work.</p>

    {prizes.length > 0 && <><IosHeader>Prizes Given</IosHeader>
      <IosGroup>{prizes.map((p) => <IosRow key={p.id} title={p.prize} sub={dayOf(p.at)} />)}</IosGroup></>}
  </div>;
}

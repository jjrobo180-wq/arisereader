import { useEffect, useRef, useState } from "react";
import { Coins, Crown, Lock, Send, Swords, Timer, Trophy, X } from "lucide-react";

export type Finalist = {
  userId: number; seat: number; name: string; score: number; wagered: boolean; wager?: number;
  found?: number[]; guesses?: string[]; misses?: string[]; foundCount: number; boardPoints: number; change?: number;
};
export type FinalState = {
  prompt: string | null; answerCount: number; seconds: number; maxGuesses: number;
  board: ({ text: string; points: number } | null)[]; finalists: Finalist[]; meFinalist: boolean;
};

/** A countdown everyone can read from the back of the room: the seconds left and a bar that drains. */
export function Countdown({ seconds, total, big, note }: { seconds: number; total: number; big?: boolean; note?: React.ReactNode }) {
  const share = Math.max(0, Math.min(1, total > 0 ? seconds / total : 0));
  const low = seconds <= 5;
  return <div className={"rounded-[1.75rem] border p-4 " + (low ? "border-rose-300/40 bg-rose-500/10" : "border-cyan-300/25 bg-cyan-500/[.07]")} data-testid="live-countdown" role="timer" aria-live="off" aria-label={`${seconds} seconds left`}>
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-baseline gap-3">
        <Timer className={low ? "text-rose-300" : "text-cyan-300"} size={big ? 30 : 20} aria-hidden="true" />
        <span className={"font-black tabular-nums leading-none " + (big ? "text-6xl sm:text-7xl " : "text-4xl ") + (low ? "text-rose-200" : "text-white")}>{seconds}</span>
        <span className="text-sm font-black uppercase tracking-widest text-white/60">{seconds === 1 ? "second left" : "seconds left"}</span>
      </div>
      {note && <div className="text-right text-sm font-black text-white/70">{note}</div>}
    </div>
    <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
      <div className={"h-full rounded-full transition-[width] duration-200 ease-linear " + (low ? "bg-rose-400" : "bg-cyan-300")} style={{ width: `${share * 100}%` }} />
    </div>
  </div>;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "?";
}

function FinalistCard({ f, children, highlight }: { f: Finalist; children?: React.ReactNode; highlight?: boolean }) {
  return <div className={"rounded-[1.5rem] border p-4 " + (highlight ? "border-white/40 bg-white/10" : "border-white/10 bg-white/5")} data-testid={`finalist-${f.seat}`}>
    <div className="flex items-center gap-3">
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-400 to-cyan-400 text-lg font-black text-slate-950">{initials(f.name)}</div>
      <div className="min-w-0 flex-1"><div className="truncate text-xl font-black">{f.name}</div><div className="text-sm font-bold text-white/60">{f.score.toLocaleString()} points</div></div>
    </div>
    {children && <div className="mt-3">{children}</div>}
  </div>;
}

/** The finalists bet. Finalists choose; the class sees who has locked in, never how much. */
export function FinalWager({ final, isTeacher, myId, busy, onWager, onOpen }: {
  final: FinalState; isTeacher: boolean; myId?: number; busy: string;
  onWager: (wager: number) => void; onOpen: () => void;
}) {
  const me = final.finalists.find(f => f.userId === myId);
  const max = Math.max(0, me?.score ?? 0);
  const [value, setValue] = useState<string>(me?.wagered ? String(me.wager ?? 0) : "");
  const n = Number(value);
  const valid = value !== "" && Number.isInteger(n) && n >= 0 && n <= max;
  const allIn = final.finalists.every(f => f.wagered);
  const cards = <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{final.finalists.map(f => <FinalistCard key={f.userId} f={f} highlight={f.userId === myId}>
    <div className={"inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-black " + (f.wagered ? "bg-emerald-400/15 text-emerald-200" : "bg-white/10 text-white/70")}>
      {f.wagered ? <><Lock size={14} /> Bet locked in</> : "Choosing a bet…"}
    </div>
  </FinalistCard>)}</div>;
  return <section className="space-y-4" data-testid="final-wager">
    {!me && <Intro />}
    {!me && cards}

    {me && <div className="rounded-[1.75rem] border border-amber-300/30 bg-amber-400/10 p-5" data-testid="final-wager-form">
      <h3 className="text-2xl font-black">You're in the Final Showdown!</h3>
      <p className="mt-1 font-semibold text-white/75">Bet none, some or all of your {max.toLocaleString()} points. Find more board points than the other finalist and you win your bet; find fewer and you lose it.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[["None", 0], ["Half", Math.floor(max / 2)], ["All", max]].map(([label, amount]) =>
          <button key={label} type="button" onClick={() => setValue(String(amount))} className={"min-h-12 rounded-xl border font-black " + (value === String(amount) ? "border-white bg-white text-slate-950" : "border-white/20 hover:bg-white/10")}>{label}<span className="block text-xs font-bold opacity-70">{Number(amount).toLocaleString()}</span></button>)}
      </div>
      <label className="mt-3 block text-sm font-black" htmlFor="final-wager-input">Or type your bet (0 to {max.toLocaleString()})</label>
      <div className="mt-2 flex gap-2">
        <input id="final-wager-input" inputMode="numeric" value={value} onChange={e => setValue(e.target.value.replace(/[^0-9]/g, "").slice(0, 7))}
          className="min-h-14 min-w-0 flex-1 rounded-xl border border-white/20 bg-black/25 px-4 text-2xl font-black outline-none focus:border-amber-300" placeholder="0" />
        <button type="button" onClick={() => valid && onWager(n)} disabled={!valid || busy === "wager"} className="flex min-h-14 items-center gap-2 rounded-xl bg-amber-400 px-5 font-black text-slate-950 disabled:opacity-40" data-testid="final-wager-lock">
          <Coins size={18} /> {busy === "wager" ? "Locking…" : me.wagered ? "Change bet" : "Lock in bet"}
        </button>
      </div>
      {me.wagered && <p className="mt-3 font-black text-emerald-200" data-testid="final-wager-locked">Your bet: {(me.wager ?? 0).toLocaleString()} points. You can change it until the board opens.</p>}
    </div>}

    {me && cards}
    {me && <Intro />}
    {!me && !isTeacher && <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center font-black text-white/75">The top two are betting. Watch the class screen!</p>}

    {isTeacher && <div>
      <button type="button" onClick={onOpen} disabled={!!busy} className="min-h-16 w-full rounded-2xl bg-gradient-to-r from-violet-400 to-cyan-400 px-6 text-xl font-black text-slate-950 disabled:opacity-50" data-testid="final-open-board">
        Open the board ({final.seconds} seconds)
      </button>
      {!allIn && <p className="mt-2 text-center text-sm font-bold text-white/60">A finalist who hasn't locked in a bet bets 0.</p>}
    </div>}
  </section>;
}

function Intro() {
  return <div className="flex items-start gap-4 rounded-[1.75rem] border border-violet-300/25 bg-gradient-to-r from-violet-600/20 to-cyan-500/10 p-5">
    <Swords className="mt-1 shrink-0 text-violet-200" size={30} aria-hidden="true" />
    <div><p className="text-xs font-black uppercase tracking-[.25em] text-violet-200">Final Showdown</p>
      <h2 className="text-3xl font-black">The top two face off</h2>
      <p className="mt-1 font-semibold text-white/75">Each finalist bets some, all or none of their points, then has the clock to name the most common answers on the board. More board points wins the bet. Highest score after that wins the game.</p></div>
  </div>;
}

/** The board is open: finalists type answers; the class sees the prompt, the clock and each finalist's points. */
export function FinalBoard({ final, isTeacher, myId, seconds, total, busy, onGuess, onReveal, code }: {
  final: FinalState; isTeacher: boolean; myId?: number; seconds: number; total: number; busy: string;
  onGuess: (guess: string) => Promise<{ hit?: boolean } | void>; onReveal: () => void; code: string;
}) {
  const me = final.finalists.find(f => f.userId === myId);
  const [guess, setGuess] = useState("");
  const [flash, setFlash] = useState<"hit" | "miss" | "">("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (me) input.current?.focus(); }, [Boolean(me)]);
  const left = me ? final.maxGuesses - (me.guesses?.length || 0) : 0;
  const misses = me?.misses || [];
  const guessForm = me ? <div className={"rounded-[1.75rem] border p-4 transition " + (flash === "hit" ? "border-emerald-300 bg-emerald-500/20" : flash === "miss" ? "border-rose-300 bg-rose-500/15" : "border-white/15 bg-white/5")} data-testid="final-guess-form">
      <form onSubmit={e => { e.preventDefault(); void submit(); }} className="flex gap-2">
        <label htmlFor="final-guess" className="sr-only">Your answer</label>
        <input id="final-guess" ref={input} value={guess} onChange={e => setGuess(e.target.value.slice(0, 60))} disabled={seconds <= 0 || left <= 0} autoComplete="off" autoCapitalize="off"
          placeholder={seconds <= 0 ? "Time's up" : left <= 0 ? "No guesses left" : "Type an answer"}
          className="min-h-14 min-w-0 flex-1 rounded-xl border border-white/20 bg-black/25 px-4 text-xl font-black outline-none focus:border-cyan-300 disabled:opacity-50" />
        <button type="submit" disabled={!guess.trim() || seconds <= 0 || left <= 0 || busy === "guess"} className="flex min-h-14 items-center gap-2 rounded-xl bg-cyan-300 px-5 font-black text-slate-950 disabled:opacity-40" aria-label="Send answer" data-testid="final-guess-send"><Send size={18} /></button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-bold text-white/70">
        <span>{left} {left === 1 ? "guess" : "guesses"} left</span>
        {flash === "hit" && <span className="font-black text-emerald-200">On the board!</span>}
        {flash === "miss" && <span className="font-black text-rose-200">Not on the board</span>}
        {misses.map((m, i) => <span key={i} className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-100"><X size={12} />{m}</span>)}
      </div>
    </div> : null;
  async function submit() {
    const text = guess.trim();
    if (!text || seconds <= 0 || left <= 0) return;
    setGuess("");
    const result = await onGuess(text);
    setFlash(result && (result as any).hit ? "hit" : "miss");
    window.setTimeout(() => setFlash(""), 900);
    input.current?.focus();
  }
  return <section className="flex flex-col gap-4" data-testid="final-board">
    <div className="rounded-[2rem] border border-violet-300/25 bg-gradient-to-b from-violet-700/40 to-[#11182e] p-6 text-center">
      <p className="text-xs font-black uppercase tracking-[.25em] text-violet-200">Final Showdown · name the top answers</p>
      <h2 className="mt-2 text-3xl font-black leading-tight sm:text-5xl">{final.prompt}</h2>
    </div>
    <Countdown seconds={seconds} total={total} big={isTeacher} note={isTeacher ? <>Late? Join with <span className="tracking-widest text-white">{code}</span></> : undefined} />
    {me && guessForm}
    <div className={"grid grid-cols-1 gap-3 sm:grid-cols-2 " + (me ? "order-last" : "")}>{final.finalists.map(f => <FinalistCard key={f.userId} f={f} highlight={f.userId === myId}>
      <div className="flex items-center justify-between rounded-xl bg-black/20 px-3 py-2 font-black"><span>{f.foundCount} of {final.answerCount} found</span><span className="text-amber-200">{f.boardPoints} board points</span></div>
    </FinalistCard>)}</div>

    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="The board">{final.board.map((cell, i) => <li key={i}
      className={"flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 font-black " + (cell ? "border-emerald-300/50 bg-emerald-500/20" : "border-blue-300/20 bg-blue-900/50")}>
      <span className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-black/25 text-sm">{i + 1}</span>{cell ? cell.text : <span className="text-white/40">?</span>}</span>
      {cell && <span className="rounded-lg bg-black/25 px-2 py-1 text-amber-200">{cell.points}</span>}
    </li>)}</ol>

    {!me && !isTeacher && <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center font-black text-white/75">The finalists are racing the clock. The board is revealed at the end.</p>}

    {isTeacher && <button type="button" onClick={onReveal} disabled={!!busy} className="min-h-16 w-full rounded-2xl bg-gradient-to-r from-violet-400 to-cyan-400 px-6 text-xl font-black text-slate-950 disabled:opacity-50" data-testid="final-reveal">Reveal the board</button>}
  </section>;
}

/** The whole board, who found what, what each bet did, and the winner. */
export function FinalResults({ final, winner, isTeacher, busy, onFinish }: {
  final: FinalState; winner?: { name: string; score: number }; isTeacher: boolean; busy: string; onFinish?: () => void;
}) {
  return <section className="space-y-4" data-testid="final-results">
    {winner && <div className="flex items-center gap-4 rounded-[2rem] border border-amber-300/40 bg-gradient-to-r from-amber-400/25 to-orange-500/10 p-6" data-testid="final-winner">
      <Crown className="shrink-0 text-amber-300" size={48} aria-hidden="true" />
      <div><p className="text-xs font-black uppercase tracking-[.25em] text-amber-200">Winner</p><h2 className="text-4xl font-black">{winner.name}</h2><p className="font-black text-white/75">{winner.score.toLocaleString()} points</p></div>
    </div>}
    {final.prompt && <p className="text-center text-2xl font-black">{final.prompt}</p>}
    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="The board">{final.board.map((cell, i) => {
      const finders = final.finalists.filter(f => (f.found || []).includes(i));
      return <li key={i} className={"flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 font-black " + (finders.length ? "border-emerald-300/50 bg-emerald-500/20" : "border-white/10 bg-white/5")}>
        <span className="flex min-w-0 items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-black/25 text-sm">{i + 1}</span><span className="truncate">{cell?.text}</span></span>
        <span className="flex shrink-0 items-center gap-2">{finders.map(f => <span key={f.userId} title={f.name} className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-violet-400 to-cyan-400 text-xs text-slate-950">{initials(f.name)}</span>)}<span className="rounded-lg bg-black/25 px-2 py-1 text-amber-200">{cell?.points}</span></span>
      </li>;
    })}</ol>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{final.finalists.map(f => {
      const change = f.change ?? 0;
      return <FinalistCard key={f.userId} f={f}>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-black/20 p-2"><dt className="text-[11px] font-black uppercase text-white/55">Board</dt><dd className="text-xl font-black text-amber-200">{f.boardPoints}</dd></div>
          <div className="rounded-xl bg-black/20 p-2"><dt className="text-[11px] font-black uppercase text-white/55">Bet</dt><dd className="text-xl font-black">{(f.wager ?? 0).toLocaleString()}</dd></div>
          <div className={"rounded-xl p-2 " + (change > 0 ? "bg-emerald-500/20" : change < 0 ? "bg-rose-500/20" : "bg-black/20")}><dt className="text-[11px] font-black uppercase text-white/55">{change > 0 ? "Won" : change < 0 ? "Lost" : "Kept"}</dt><dd className="text-xl font-black">{change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change).toLocaleString()}</dd></div>
        </dl>
      </FinalistCard>;
    })}</div>
    {isTeacher && onFinish && <button type="button" onClick={onFinish} disabled={!!busy} className="min-h-16 w-full rounded-2xl bg-white px-6 text-xl font-black text-slate-950 disabled:opacity-50" data-testid="final-finish"><Trophy className="mr-2 inline" /> Finish game</button>}
  </section>;
}

/** The teacher's switch for the Showdown, with the board question kept hidden until asked. */
export function FinalToggle({ settings, busy, onToggle, onShuffle }: {
  settings: { enabled: boolean; prompt: string }; busy: string; onToggle: (on: boolean) => void; onShuffle: () => void;
}) {
  const [peek, setPeek] = useState(false);
  return <div className="rounded-[1.5rem] border border-violet-300/25 bg-violet-500/10 p-4" data-testid="final-toggle">
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3"><Swords className="shrink-0 text-violet-200" aria-hidden="true" />
        <div className="min-w-0"><strong className="block">Final Showdown</strong><span className="block text-sm font-semibold text-white/65">Top 2 bet their points on a timed top-answers board.</span></div></div>
      <button type="button" role="switch" aria-checked={settings.enabled} onClick={() => onToggle(!settings.enabled)} disabled={busy === "final"} data-testid="final-switch"
        className={"relative h-9 w-16 shrink-0 rounded-full border transition " + (settings.enabled ? "border-violet-200 bg-violet-400" : "border-white/25 bg-white/10")}>
        <span className="sr-only">{settings.enabled ? "Turn the Final Showdown off" : "Turn the Final Showdown on"}</span>
        <span className={"absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all " + (settings.enabled ? "left-8" : "left-1")} />
      </button>
    </div>
    {settings.enabled && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <button type="button" onClick={() => setPeek(p => !p)} className="min-h-10 rounded-lg border border-white/20 px-3 font-black hover:bg-white/10">{peek ? "Hide question" : "Show question"}</button>
      <button type="button" onClick={onShuffle} disabled={busy === "final"} className="min-h-10 rounded-lg border border-white/20 px-3 font-black hover:bg-white/10 disabled:opacity-50" data-testid="final-shuffle">Another question</button>
      {peek && <span className="w-full rounded-lg bg-black/25 p-2 font-bold text-white/85" data-testid="final-peek">{settings.prompt}</span>}
    </div>}
  </div>;
}

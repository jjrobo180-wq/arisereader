// A Road trip trivia game (shared/arcade/roadTrip.ts): hands-free in the car. Each question is read aloud to the
// player whose turn it is; they answer out loud and hear right or wrong, the answer and a fact, then it's the next
// player's turn. "Repeat", "hint", "skip", "score", "pause" and "stop" work by voice; passengers can also use the
// buttons, type an answer, or mark an answer right when the game misheard. The driver never has to look.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { listen, speak, stopSpeaking, voiceSupport, type Listening } from "@/lib/voice";
import HubCover from "@/components/arcade-hub/HubCover";
import {
  CLUE_MODES, MIX_ORDER, MODE_NAME, ROAD_GAME_INFO, answerWords, askLine, commandOf, hintOf, isRight, playersFrom, pointsFor, scoreWords,
  startingQuestions, triesFor, winnerWords, type Player, type RoadCommand, type RoadGameMode, type RoadMode, type RoadQ,
} from "@shared/arcade/roadTrip";
import { chime, freshPack, keepScreenOn, markPlayed, readPlayed, type ApiErr } from "./roadApi";
import "./roadTrip.css";

type Input = { kind: "said" | "typed"; text: string } | { kind: "cmd"; cmd: RoadCommand | "right" };
type Phase = "setup" | "playing" | "over";
const PRAISE = ["Yes!", "That's it!", "Nailed it!", "You got it!", "Correct!"];
const NAMES_KEY = "arise-road-players";
const readNames = (): string[] => { try { const v = JSON.parse(localStorage.getItem(NAMES_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : []; } catch { return []; } };

export default function RoadTripGame({ gameId, onExit }: { gameId: string; onExit?: () => void }) {
  const g = ROAD_GAME_INFO[gameId];
  const mode = g.mode as RoadGameMode;
  const { token } = useAuth();
  const voice = useMemo(() => voiceSupport(), []);
  const [phase, setPhase] = useState<Phase>("setup");
  const [names, setNames] = useState<string[]>(() => readNames());
  const [draft, setDraft] = useState("");
  const [rounds, setRounds] = useState(5);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [players, setPlayers] = useState<Player[]>([]);
  const [cur, setCur] = useState<{ q: RoadQ; pi: number; t: number; turn: number; total: number } | null>(null);
  const [status, setStatus] = useState<"speaking" | "listening" | "thinking" | "paused" | "">("");
  const [line, setLine] = useState("");
  const [heard, setHeard] = useState("");
  const [result, setResult] = useState<{ right: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [typed, setTyped] = useState("");

  const alive = useRef(false);
  /** Left the game (Back, or the screen closed): nothing more is said. */
  const quit = useRef(false);
  const playersRef = useRef<Player[]>([]);
  const pending = useRef<Input | null>(null);
  const waiter = useRef<((i: Input) => void) | null>(null);
  const listening = useRef<Listening | null>(null);
  const resume = useRef<(() => void) | null>(null);
  const queue = useRef<RoadQ[]>([]);
  const used = useRef<Set<string>>(new Set());
  const avoid = useRef<string[]>([]);
  const fetching = useRef<Promise<void> | null>(null);
  const canFetch = useRef(true);
  const mixTurn = useRef(0);

  useEffect(() => () => { quit.current = true; alive.current = false; resume.current?.(); stopSpeaking(); listening.current?.cancel(); }, []);
  useEffect(() => { if (phase !== "playing") return; return keepScreenOn(); }, [phase]);

  // ── Talking and listening ────────────────────────────────────────────────────────────────────────────────────
  const say = useCallback(async (text: string) => {
    if (!alive.current || !text.trim()) return;
    setLine(text); setStatus("speaking");
    await speak(text);
  }, []);
  const hear = useCallback((): Promise<Input> => {
    if (pending.current) { const p = pending.current; pending.current = null; return Promise.resolve(p); }
    setHeard(""); setStatus("listening");
    return new Promise<Input>((resolve) => {
      let last = "";
      waiter.current = (i) => { waiter.current = null; listening.current?.cancel(); listening.current = null; setStatus("thinking"); resolve(i); };
      if (!voice) return; // no voice here: the typed answer or a button answers
      chime("listen");
      void listen((text, final) => { last = text; setHeard(text); if (final) waiter.current?.({ kind: "said", text }); },
        (why) => { if (why === "denied") setNote("The microphone is off for the app. Type answers below, or allow it in Settings."); waiter.current?.({ kind: "said", text: last }); }, 1300)
        .then((h) => { if (waiter.current) listening.current = h; else h?.cancel(); if (!h) waiter.current?.({ kind: "said", text: "" }); });
    });
  }, [voice]);
  /** A button or a typed answer: it interrupts whatever is being said and answers the current question. */
  const send = useCallback((i: Input) => {
    if (waiter.current) waiter.current(i); else { pending.current = i; stopSpeaking(); }
  }, []);

  // ── Questions ────────────────────────────────────────────────────────────────────────────────────────────────
  const topUp = useCallback(() => {
    if (fetching.current || !canFetch.current || !token || queue.current.length >= 5) return;
    const m: RoadMode | null = mode === "mix" ? MIX_ORDER[mixTurn.current++ % MIX_ORDER.length] : mode === "lyrics" ? null : mode;
    if (!m) return;
    fetching.current = freshPack(token, m, difficulty, avoid.current).then((qs) => {
      const fresh = qs.filter((q) => !used.current.has(q.id) && !queue.current.some((x) => x.id === q.id));
      // Fresh questions go after the next two, so what's about to be asked doesn't change.
      queue.current.splice(Math.min(2, queue.current.length), 0, ...fresh);
    }).catch((e: ApiErr) => {
      if (e?.status === 402 || e?.status === 503) { canFetch.current = false; setNote(e.status === 402 ? `${e.message} The questions that come with the game keep going.` : ""); }
    }).finally(() => { fetching.current = null; });
  }, [mode, difficulty, token]);
  const take = useCallback(async (): Promise<RoadQ | null> => {
    topUp();
    if (!queue.current.length && fetching.current) await Promise.race([fetching.current, new Promise((r) => setTimeout(r, 12_000))]);
    if (!queue.current.length) queue.current = startingQuestions(mode, used.current);
    const q = queue.current.shift() ?? null;
    if (q) { used.current.add(q.id); avoid.current.push(q.mode === "facts" ? q.prompt : q.answer); }
    topUp();
    return q;
  }, [mode, topUp]);

  const award = (pi: number, pts: number) => {
    playersRef.current = playersRef.current.map((p, i) => (i === pi ? { ...p, score: p.score + pts } : p));
    setPlayers(playersRef.current);
  };

  // ── The game ─────────────────────────────────────────────────────────────────────────────────────────────────
  const play = useCallback(async (list: Player[]) => {
    alive.current = true; quit.current = false;
    playersRef.current = list; setPlayers(list);
    queue.current = startingQuestions(mode, new Set(readPlayed()));
    used.current = new Set(); avoid.current = readPlayed().slice(-60).map((id) => id.split(":")[1]?.replace(/-/g, " ") || "").filter(Boolean);
    const multi = list.length > 1, total = rounds * list.length;
    chime("start");
    await say(`Welcome to ${g.title}! ${multi ? `${list.map((p) => p.name).slice(0, -1).join(", ")} and ${list[list.length - 1].name} are playing, taking turns. ` : ""}${voice ? "Answer out loud when it's your turn. Say repeat, hint or skip any time." : "Type your answers below."} Here we go.`);
    for (let turn = 0; turn < total && alive.current; turn++) {
      const q = await take();
      if (!q || !alive.current) break;
      const pi = turn % list.length, tries = triesFor(q);
      let t = 0, silent = 0, askIt = true, done = false;
      setResult(null); setCur({ q, pi, t, turn, total });
      while (!done && alive.current) {
        if (askIt) await say(askLine(q, t, multi ? list[pi].name : undefined));
        askIt = true;
        const inp = await hear();
        if (!alive.current) return;
        const cmd = inp.kind === "cmd" ? inp.cmd : commandOf(inp.text);
        if (cmd) {
          if (cmd === "repeat") continue;
          if (cmd === "score") { await say(scoreWords(playersRef.current)); continue; }
          if (cmd === "pause") { setStatus("paused"); setLine("Paused"); await new Promise<void>((r) => { resume.current = r; }); resume.current = null; if (!alive.current) return; continue; }
          if (cmd === "stop") { alive.current = false; break; }
          if (cmd === "hint") {
            if (t < tries - 1) { t++; setCur((c) => (c ? { ...c, t } : c)); continue; }
            await say(CLUE_MODES.has(q.mode) ? "That was the last clue." : "There's no hint for this one."); askIt = false; continue;
          }
          if (cmd === "skip") { setResult({ right: false, text: answerWords(q) }); await say(`The answer is ${answerWords(q)}. ${q.fact}`); done = true; break; }
          if (cmd === "right") { const pts = pointsFor(q, t); award(pi, pts); chime("right"); setResult({ right: true, text: `${answerWords(q)} · +${pts}` }); await say(`Marked right! ${answerWords(q)}. ${q.fact}`); done = true; break; }
        }
        const text = inp.kind === "cmd" ? "" : inp.text;
        if (!text.trim()) {
          if (++silent >= 2) { setResult({ right: false, text: answerWords(q) }); await say(`Time's up. The answer is ${answerWords(q)}. ${q.fact}`); done = true; break; }
          await say("I didn't catch that. Go ahead."); askIt = false; continue;
        }
        silent = 0;
        if (isRight(q, text)) {
          const pts = pointsFor(q, t); award(pi, pts); chime("right");
          setResult({ right: true, text: `${answerWords(q)} · +${pts}` });
          await say(`${PRAISE[Math.floor(Math.random() * PRAISE.length)]} ${q.mode === "facts" ? answerWords(q) : `It's ${answerWords(q)}.`} ${pts} ${pts === 1 ? "point" : "points"}. ${q.fact}`);
          done = true;
        } else {
          chime("wrong");
          if (t < tries - 1) { t++; setCur((c) => (c ? { ...c, t } : c)); await say("Not quite."); }
          else { setResult({ right: false, text: answerWords(q) }); await say(`Not quite. ${q.mode === "facts" ? answerWords(q) : `The answer is ${answerWords(q)}.`} ${q.fact}`); done = true; }
        }
      }
      markPlayed([q.id]);
      if (multi && alive.current && (turn + 1) % list.length === 0 && turn + 1 < total && (turn + 1) % (list.length * 2) === 0) await say(`Score check. ${scoreWords(playersRef.current)}`);
    }
    if (quit.current) return;
    alive.current = true; // the ending is read, also after "stop"
    await say(winnerWords(playersRef.current));
    alive.current = false;
    setStatus(""); setPhase("over");
  }, [mode, rounds, g.title, voice, say, hear, take]);

  const start = () => {
    const list = playersFrom(names);
    try { localStorage.setItem(NAMES_KEY, JSON.stringify(list.map((p) => p.name))); } catch { /* fine */ }
    setNote(""); setPhase("playing"); setResult(null);
    void play(list);
  };
  const end = () => {
    quit.current = true;
    if (phase === "playing") { alive.current = false; send({ kind: "cmd", cmd: "stop" }); resume.current?.(); stopSpeaking(); listening.current?.cancel(); }
    onExit ? onExit() : window.history.back();
  };
  const addName = () => { const t = draft.trim(); if (!t) return; setNames((n) => (n.length >= 6 || n.some((x) => x.toLowerCase() === t.toLowerCase()) ? n : [...n, t.slice(0, 24)])); setDraft(""); };

  // ── Screens ──────────────────────────────────────────────────────────────────────────────────────────────────
  const back = <button type="button" className="rt-back" onClick={end} aria-label="Back" data-testid="road-back">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>;

  if (phase === "setup") {
    return <div className="rt-root rt-setup" style={{ ["--rt-accent" as any]: g.color }} data-testid={`road-setup-${g.id}`}>
      <header className="rt-head">{back}<span className="rt-eyebrow">Road trip · Premium</span></header>
      <div className="rt-cover"><HubCover gameId={g.id} /></div>
      <h1 className="rt-title">{g.title}</h1>
      <p className="rt-tag">{g.tagline}</p>
      <ul className="rt-how">{g.how.map((h) => <li key={h}>{h}</li>)}</ul>
      <section className="rt-card" aria-labelledby="rt-players">
        <h2 id="rt-players">Who's playing?</h2>
        <p className="rt-sub">Up to six. Each player answers on their turn. Leave it empty to play on your own.</p>
        <div className="rt-chips">{names.map((n) => <span key={n} className="rt-chip">{n}<button type="button" aria-label={`Remove ${n}`} onClick={() => setNames((x) => x.filter((y) => y !== n))}>×</button></span>)}</div>
        {names.length < 6 && <form className="rt-add" onSubmit={(e) => { e.preventDefault(); addName(); }}>
          <label className="sr-only" htmlFor="rt-name">Player name</label>
          <input id="rt-name" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a player" maxLength={24} autoComplete="off" />
          <button type="submit" className="rt-btn" disabled={!draft.trim()}>Add</button>
        </form>}
      </section>
      <section className="rt-card" aria-labelledby="rt-options">
        <h2 id="rt-options">Game</h2>
        <div className="rt-seg" role="radiogroup" aria-label="Questions each">{[3, 5, 10].map((n) => <button key={n} type="button" role="radio" aria-checked={rounds === n} onClick={() => setRounds(n)}>{n} each</button>)}</div>
        {mode !== "lyrics" && <div className="rt-seg" role="radiogroup" aria-label="How hard">{(["easy", "medium", "hard"] as const).map((d) => <button key={d} type="button" role="radio" aria-checked={difficulty === d} onClick={() => setDifficulty(d)}>{d === "easy" ? "Family" : d === "medium" ? "Medium" : "Hard"}</button>)}</div>}
      </section>
      <p className="rt-safe"><b>Driver:</b> keep your eyes on the road. Everything is read aloud and answered out loud, so you never need to look. Let a passenger handle the screen.</p>
      {!voice && <p className="rt-sub">Talking isn't available on this device, so answers are typed. On iPhone, everyone can answer out loud.</p>}
      <button type="button" className="rt-go" onClick={start} data-testid="road-start">Start {g.title}</button>
    </div>;
  }

  if (phase === "over") {
    const top = Math.max(...players.map((p) => p.score));
    return <div className="rt-root rt-over" style={{ ["--rt-accent" as any]: g.color }} data-testid="road-over">
      <header className="rt-head">{back}<span className="rt-eyebrow">{g.title}</span></header>
      <h1 className="rt-title">Game over</h1>
      <ol className="rt-final">{[...players].sort((a, b) => b.score - a.score).map((p) => <li key={p.name} className={p.score === top ? "rt-win" : ""}><span>{p.name}</span><b>{p.score}</b></li>)}</ol>
      <button type="button" className="rt-go" onClick={start}>Play again</button>
      <button type="button" className="rt-btn rt-wide" onClick={end}>Done</button>
    </div>;
  }

  const q = cur?.q;
  const clues = q && CLUE_MODES.has(q.mode) ? q.clues.slice(0, (cur?.t ?? 0) + 1) : [];
  return <div className="rt-root rt-play" style={{ ["--rt-accent" as any]: g.color }} data-testid="road-playing">
    <header className="rt-head">{back}<span className="rt-eyebrow">{g.title}{cur ? ` · ${cur.turn + 1} of ${cur.total}` : ""}</span></header>
    {players.length > 1 && <ul className="rt-scores" aria-label="Scores">{players.map((p, i) => <li key={p.name} className={cur?.pi === i ? "rt-up" : ""}><span>{p.name}</span><b>{p.score}</b></li>)}</ul>}
    <section className="rt-stage" aria-live="polite">
      {q && <p className="rt-kind">{MODE_NAME[q.mode]}{players.length > 1 && cur ? ` · ${players[cur.pi]?.name}'s turn` : ""}</p>}
      {q && (clues.length ? <ol className="rt-clues">{clues.map((c, i) => <li key={i}><span>Clue {i + 1}</span>{c}</li>)}</ol>
        : <p className="rt-q">{q.prompt}</p>)}
      {q && !CLUE_MODES.has(q.mode) && (cur?.t ?? 0) > 0 && hintOf(q) && <p className="rt-hint">Hint: {hintOf(q)}</p>}
      {result && <p className={`rt-result ${result.right ? "rt-right" : "rt-wrong"}`}>{result.right ? "✓ " : "✗ "}{result.text}</p>}
      <p className={`rt-status rt-${status || "idle"}`}>
        {status === "listening" ? <><span className="rt-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>{heard ? `“${heard}”` : "Listening…"}</>
          : status === "paused" ? "Paused. Say nothing, tap Resume." : status === "speaking" ? line : status === "thinking" ? (heard ? `“${heard}”` : "…") : ""}
      </p>
    </section>
    {note && <p className="rt-note">{note}</p>}
    <form className="rt-type" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { send({ kind: "typed", text: typed }); setTyped(""); } }}>
      <label className="sr-only" htmlFor="rt-typed">Type an answer</label>
      <input id="rt-typed" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={q?.mode === "facts" ? "Type fact or fiction" : "Passenger? Type an answer"} autoComplete="off" />
      <button type="submit" className="rt-btn" disabled={!typed.trim()}>Answer</button>
    </form>
    <nav className="rt-controls" aria-label="Game controls">
      {status === "paused"
        ? <button type="button" className="rt-ctl rt-ctl-main" onClick={() => resume.current?.()}>Resume</button>
        : <button type="button" className="rt-ctl" onClick={() => send({ kind: "cmd", cmd: "pause" })}>Pause</button>}
      <button type="button" className="rt-ctl" onClick={() => send({ kind: "cmd", cmd: "repeat" })} disabled={status === "paused"}>Repeat</button>
      <button type="button" className="rt-ctl" onClick={() => send({ kind: "cmd", cmd: "hint" })} disabled={status === "paused"}>{q && CLUE_MODES.has(q.mode) ? "Next clue" : "Hint"}</button>
      <button type="button" className="rt-ctl" onClick={() => send({ kind: "cmd", cmd: "skip" })} disabled={status === "paused"}>Skip</button>
      <button type="button" className="rt-ctl rt-ctl-ok" onClick={() => send({ kind: "cmd", cmd: "right" })} disabled={status === "paused"} title="The game misheard: count it right">Mark right</button>
    </nav>
  </div>;
}

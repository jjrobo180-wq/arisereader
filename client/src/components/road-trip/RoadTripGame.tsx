// A Road trip trivia game (shared/arcade/roadTrip.ts): hands-free in the car. Each question is read aloud to the
// player whose turn it is; they answer out loud and hear right or wrong, the answer and a fact, then it's the next
// player's turn. "Repeat", "hint", "skip", "score", "pause" and "stop" work by voice; passengers can also use the
// buttons, type an answer, or mark an answer right when the game misheard. The driver never has to look.
// Every line is said in the AI voice picked here (roadVoice.ts), years as years. Each question has one hint, and it
// costs a point (RULES), taken off when the question ends, so the score shows what the question was worth ("+2").
// Players pick categories before the game (roadCategories.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { listen, voiceSupport, type Listening } from "@/lib/voice";
import type { AiVoiceName } from "@/lib/aiVoice";
import HubCover from "@/components/arcade-hub/HubCover";
import {
  MIX_ORDER, MODE_NAME, ROAD_GAME_INFO, RULES, answerWords, askLine, cluesRead, commandOf, hintLine, hintOf, isRight, playersFrom,
  pointsWords, questionPoints, retryLine, scoreWords, signed, welcomeWords, startingQuestions, triesFor, winnerWords, type Player, type RoadCommand, type RoadGameMode, type RoadMode, type RoadQ,
} from "@shared/arcade/roadTrip";
import { CATEGORY_GROUPS, catsForMode, catsWords, categoriesFor, cleanCats, modesForCats } from "@shared/arcade/roadCategories";
import { chime, freshPack, keepScreenOn, markPlayed, readPlayed, type ApiErr } from "./roadApi";
import { HOST_VOICES, readHostVoice, roadHush, roadPreload, roadSay, saveHostVoice } from "./roadVoice";
import "./roadTrip.css";

type Input = { kind: "said" | "typed"; text: string } | { kind: "cmd"; cmd: RoadCommand | "right" };
type Phase = "setup" | "playing" | "over";
const PRAISE = ["Yes!", "That's it!", "Nailed it!", "You got it!", "Correct!"];
const NAMES_KEY = "arise-road-players";
const readNames = (): string[] => { try { const v = JSON.parse(localStorage.getItem(NAMES_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : []; } catch { return []; } };
const catsKey = (gameId: string) => `arise-road-cats:${gameId}`;
const readCats = (gameId: string, mode: RoadGameMode): string[] => { try { return cleanCats(JSON.parse(localStorage.getItem(catsKey(gameId)) || "[]"), mode); } catch { return []; } };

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
  const [cats, setCats] = useState<string[]>(() => readCats(gameId, mode));
  const [host, setHost] = useState<AiVoiceName>(() => readHostVoice());
  const hostRef = useRef(host); hostRef.current = host;
  const [players, setPlayers] = useState<Player[]>([]);
  const [cur, setCur] = useState<{ q: RoadQ; pi: number; t: number; turn: number; total: number; hinted: boolean } | null>(null);
  const [status, setStatus] = useState<"speaking" | "listening" | "thinking" | "paused" | "">("");
  const [line, setLine] = useState("");
  const [heard, setHeard] = useState("");
  const [result, setResult] = useState<{ right: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [typed, setTyped] = useState("");

  const alive = useRef(false);
  /** Which game is running: a game left with Back stops at its next step, even if a new one has started. */
  const gen = useRef(0);
  /** Left the game (Back, or the screen closed): nothing more is said. */
  const quit = useRef(false);
  const playersRef = useRef<Player[]>([]);
  const pending = useRef<Input | null>(null);
  const waiter = useRef<((i: Input) => void) | null>(null);
  const listening = useRef<Listening | null>(null);
  /** The microphone isn't allowed: answers are typed or tapped, and the game waits for them (it never races on). */
  const micOff = useRef(false);
  const resume = useRef<(() => void) | null>(null);
  const queue = useRef<RoadQ[]>([]);
  const used = useRef<Set<string>>(new Set());
  const avoid = useRef<string[]>([]);
  const fetching = useRef<Promise<void> | null>(null);
  const canFetch = useRef(true);
  const mixTurn = useRef(0);
  /** The picked categories ran out of questions here (no fresh ones): told once. */
  const widened = useRef(false);

  useEffect(() => () => { quit.current = true; alive.current = false; resume.current?.(); roadHush(); listening.current?.cancel(); }, []);
  useEffect(() => { if (phase !== "playing") return; return keepScreenOn(); }, [phase]);

  // ── Talking and listening ────────────────────────────────────────────────────────────────────────────────────
  const say = useCallback(async (text: string) => {
    if (!alive.current || !text.trim()) return;
    setLine(text); setStatus("speaking");
    await roadSay(text, hostRef.current);
  }, []);
  const hear = useCallback((): Promise<Input> => {
    if (pending.current) { const p = pending.current; pending.current = null; return Promise.resolve(p); }
    setHeard(""); setStatus("listening");
    return new Promise<Input>((resolve) => {
      let last = "";
      waiter.current = (i) => { waiter.current = null; listening.current?.cancel(); listening.current = null; setStatus("thinking"); resolve(i); };
      if (!voice || micOff.current) return; // no voice here: the typed answer or a button answers
      chime("listen");
      void listen((text, final) => { last = text; setHeard(text); if (final) waiter.current?.({ kind: "said", text }); },
        (why) => {
          if (why === "denied") { micOff.current = true; listening.current = null; setStatus("listening"); setNote("The microphone is off for the app. Type answers below or use the buttons, or allow it in Settings."); return; }
          waiter.current?.({ kind: "said", text: last });
        }, 1300)
        .then((h) => { if (waiter.current) listening.current = h; else h?.cancel(); if (!h && !micOff.current) waiter.current?.({ kind: "said", text: "" }); });
    });
  }, [voice]);
  /** A button or a typed answer: it interrupts whatever is being said and answers the current question. */
  const send = useCallback((i: Input) => {
    if (waiter.current) waiter.current(i); else { pending.current = i; roadHush(); }
  }, []);

  // ── Questions ────────────────────────────────────────────────────────────────────────────────────────────────
  const topUp = useCallback(() => {
    if (fetching.current || !canFetch.current || !token || queue.current.length >= 5) return;
    const kinds = modesForCats(cats, MIX_ORDER);
    const m: RoadMode | null = mode === "mix" ? kinds[mixTurn.current++ % kinds.length] : mode === "lyrics" ? null : mode;
    if (!m) return;
    fetching.current = freshPack(token, m, difficulty, avoid.current, catsForMode(cats, m)).then((qs) => {
      const fresh = qs.filter((q) => !used.current.has(q.id) && !queue.current.some((x) => x.id === q.id));
      // Fresh questions go after the next two, so what's about to be asked doesn't change.
      queue.current.splice(Math.min(2, queue.current.length), 0, ...fresh);
    }).catch((e: ApiErr) => {
      if (e?.status === 402 || e?.status === 503) { canFetch.current = false; setNote(e.status === 402 ? `${e.message} The questions that come with the game keep going.` : ""); }
    }).finally(() => { fetching.current = null; });
  }, [mode, difficulty, token, cats]);
  const take = useCallback(async (): Promise<RoadQ | null> => {
    topUp();
    if (!queue.current.length && fetching.current) await Promise.race([fetching.current, new Promise((r) => setTimeout(r, 12_000))]);
    if (!queue.current.length) {
      let qs = startingQuestions(mode, used.current, Math.random, cats);
      // Every question in the picked categories has been asked, and no fresh ones are coming: all categories, said once.
      if (!qs.length || qs.every((x) => used.current.has(x.id))) {
        qs = startingQuestions(mode, used.current);
        if (cats.length && !widened.current) { widened.current = true; setNote(canFetch.current ? "" : "That's every question we have here for your categories. Fresh ones for them come with Unlimited, so the game goes on with all categories."); }
      }
      queue.current = qs;
    }
    const q = queue.current.shift() ?? null;
    if (q) { used.current.add(q.id); avoid.current.push(q.mode === "facts" ? q.prompt : q.answer); }
    topUp();
    return q;
  }, [mode, topUp, cats]);

  const award = (pi: number, pts: number) => {
    playersRef.current = playersRef.current.map((p, i) => (i === pi ? { ...p, score: p.score + pts } : p));
    setPlayers(playersRef.current);
  };

  // ── The game ─────────────────────────────────────────────────────────────────────────────────────────────────
  const play = useCallback(async (list: Player[]) => {
    const my = ++gen.current;
    const gone = () => gen.current !== my;
    alive.current = true; quit.current = false; widened.current = false;
    playersRef.current = list; setPlayers(list);
    queue.current = startingQuestions(mode, new Set(readPlayed()), Math.random, cats);
    used.current = new Set(); avoid.current = readPlayed().slice(-60).map((id) => id.split(":")[1]?.replace(/-/g, " ") || "").filter(Boolean);
    topUp(); // fresh questions for the picked categories start coming while the welcome is read
    const multi = list.length > 1, total = rounds * list.length;
    const nameOf = (pi: number) => (multi ? list[pi].name : undefined);
    chime("start");
    await say(welcomeWords(g.title, mode, { cats: cats.length ? catsWords(cats) : "", players: multi ? list.map((p) => p.name) : [], voice: !!voice }));
    if (gone()) return;
    for (let turn = 0; turn < total && alive.current && !gone(); turn++) {
      const q = await take();
      if (!q || !alive.current || gone()) break;
      const pi = turn % list.length, tries = triesFor(q);
      let t = 0, silent = 0, done = false, hinted = false;
      let next = askLine(q, nameOf(pi));
      setResult(null); setCur({ q, pi, t, turn, total, hinted });
      // The next question is made while this one is played, so it starts at once.
      if (queue.current[0]) roadPreload(askLine(queue.current[0], nameOf((turn + 1) % list.length)), hostRef.current);
      // Missed or skipped: the hint, if one was taken, still costs its point.
      const reveal = async (why: string) => {
        const pts = questionPoints(q, t, false, hinted); if (pts) award(pi, pts);
        setResult({ right: false, text: `${answerWords(q)}${pts ? ` · ${signed(pts)}` : ""}` });
        await say(`${why}${q.mode === "facts" ? answerWords(q) : `The answer is ${answerWords(q)}.`} ${pts ? `${pointsWords(pts, hinted)} ` : ""}${q.fact}`); done = true;
      };
      while (!done && alive.current && !gone()) {
        if (next) await say(next);
        if (gone()) return;
        next = "";
        const inp = await hear();
        if (!alive.current || gone()) return;
        const cmd = inp.kind === "cmd" ? inp.cmd : commandOf(inp.text);
        if (cmd) {
          if (cmd === "repeat") { next = askLine(q, nameOf(pi)) + (hinted ? ` Your hint: ${hintOf(q)}` : ""); continue; }
          if (cmd === "score") { next = scoreWords(playersRef.current); continue; }
          if (cmd === "pause") { setStatus("paused"); setLine("Paused"); await new Promise<void>((r) => { resume.current = r; }); resume.current = null; if (!alive.current) return; next = askLine(q, nameOf(pi)); continue; }
          if (cmd === "stop") { alive.current = false; break; }
          if (cmd === "hint") {
            // One hint per question; its point comes off when the question ends.
            if (hinted) next = "You already used your hint for this one.";
            else if (!hintOf(q)) next = "There's no hint for this one.";
            else { hinted = true; setCur((c) => (c ? { ...c, hinted: true } : c)); next = hintLine(q); }
            continue;
          }
          if (cmd === "skip") { await reveal(""); break; }
          if (cmd === "right") { const pts = questionPoints(q, t, true, hinted); award(pi, pts); chime("right"); setResult({ right: true, text: `${answerWords(q)} · ${signed(pts)}` }); await say(`Marked right! ${answerWords(q)}. ${pointsWords(pts, hinted)} ${q.fact}`); done = true; break; }
        }
        const text = inp.kind === "cmd" ? "" : inp.text;
        if (!text.trim()) {
          if (++silent >= 2) { await reveal("Time's up. "); break; }
          next = "I didn't catch that. Go ahead."; continue;
        }
        silent = 0;
        if (isRight(q, text)) {
          const pts = questionPoints(q, t, true, hinted); award(pi, pts); chime("right");
          setResult({ right: true, text: `${answerWords(q)} · ${signed(pts)}` });
          await say(`${PRAISE[Math.floor(Math.random() * PRAISE.length)]} ${q.mode === "facts" ? answerWords(q) : `It's ${answerWords(q)}.`} ${pointsWords(pts, hinted)} ${q.fact}`);
          done = true;
        } else {
          chime("wrong");
          if (t < tries - 1) { t++; setCur((c) => (c ? { ...c, t } : c)); next = retryLine(!hinted && !!hintOf(q)); }
          else await reveal("Not quite. ");
        }
      }
      markPlayed([q.id]);
      if (multi && alive.current && (turn + 1) % list.length === 0 && turn + 1 < total && (turn + 1) % (list.length * 2) === 0) await say(`Score check. ${scoreWords(playersRef.current)}`);
    }
    if (quit.current || gone()) return;
    alive.current = true; // the ending is read, also after "stop"
    await say(winnerWords(playersRef.current));
    alive.current = false;
    setStatus(""); setPhase("over");
  }, [mode, rounds, g.title, voice, say, hear, take, topUp, cats]);

  const start = () => {
    const list = playersFrom(names);
    try { localStorage.setItem(NAMES_KEY, JSON.stringify(list.map((p) => p.name))); } catch { /* fine */ }
    try { localStorage.setItem(catsKey(gameId), JSON.stringify(cats)); } catch { /* fine */ }
    saveHostVoice(host);
    setNote(""); setPhase("playing"); setResult(null);
    void play(list);
  };
  /** Stops whatever the game is saying or waiting for. */
  const halt = () => {
    quit.current = true; gen.current++;
    if (phase === "playing") { alive.current = false; send({ kind: "cmd", cmd: "stop" }); resume.current?.(); roadHush(); listening.current?.cancel(); }
  };
  /** Leaves the game (Done, or Back on the setup screen). */
  const end = () => { halt(); onExit ? onExit() : window.history.back(); };
  /** Back during or after a game goes back to this game's setup, to change players, categories or settings (the owner,
   *  Dec 24, 2026: "back should bring me back to that screen", not all the way home). Back on setup leaves. */
  const goBack = () => {
    if (phase === "setup") { end(); return; }
    halt(); setPhase("setup"); setCur(null); setResult(null); setStatus(""); setLine(""); setHeard(""); setNote("");
  };
  const toggleCat = (id: string) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const offered = categoriesFor(mode);
  const tryVoice = (v: AiVoiceName) => { setHost(v); roadHush(); void roadSay(`Hi, I'm ${HOST_VOICES.find((h) => h.id === v)?.label}. I'll be your host.`, v); };
  const addName = () => { const t = draft.trim(); if (!t) return; setNames((n) => (n.length >= 6 || n.some((x) => x.toLowerCase() === t.toLowerCase()) ? n : [...n, t.slice(0, 24)])); setDraft(""); };

  // ── Screens ──────────────────────────────────────────────────────────────────────────────────────────────────
  const back = <button type="button" className="rt-back" onClick={goBack} aria-label={phase === "setup" ? "Back" : "Back to game settings"} data-testid="road-back">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>;

  if (phase === "setup") {
    return <div className="rt-root rt-setup rt-light" style={{ ["--rt-accent" as any]: g.color }} data-testid={`road-setup-${g.id}`}>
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
      <section className="rt-card" aria-labelledby="rt-cats">
        <h2 id="rt-cats">Categories</h2>
        <p className="rt-sub"><b>{catsWords(cats)}.</b> Pick as many as you like, or leave them all off for everything.</p>
        <button type="button" className="rt-all" aria-pressed={!cats.length} onClick={() => setCats([])}>Everything</button>
        {CATEGORY_GROUPS.map((gr) => { const list = offered.filter((x) => x.group === gr); if (!list.length) return null; return <div key={gr} className="rt-catgroup">
          <h3>{gr}</h3>
          <div className="rt-cats" role="group" aria-label={gr}>{list.map((x) => <button key={x.id} type="button" aria-pressed={cats.includes(x.id)} onClick={() => toggleCat(x.id)} data-cat={x.id}>{x.name}</button>)}</div>
        </div>; })}
      </section>
      <section className="rt-card" aria-labelledby="rt-rules">
        <h2 id="rt-rules">Scoring</h2>
        <ul className="rt-rules">
          {mode !== "facts" && <><li><b>{RULES.first}</b> points for a right answer</li><li><b>{RULES.second}</b> points on your second try</li><li>One hint per question: <b>−{RULES.hintCost}</b> point</li></>}
          {(mode === "facts" || mode === "mix") && <li><b>{RULES.facts}</b> points for each Fact or Fiction{mode === "mix" ? " (one try, no hint)" : ", one try"}</li>}
        </ul>
      </section>
      <section className="rt-card" aria-labelledby="rt-host">
        <h2 id="rt-host">Your host's voice</h2>
        <div className="rt-seg" role="radiogroup" aria-label="Host voice">{HOST_VOICES.map((v) => <button key={v.id} type="button" role="radio" aria-checked={host === v.id} onClick={() => tryVoice(v.id)}>{v.label}</button>)}</div>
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
    return <div className="rt-root rt-over rt-light" style={{ ["--rt-accent" as any]: g.color }} data-testid="road-over">
      <header className="rt-head">{back}<span className="rt-eyebrow">{g.title}</span></header>
      <h1 className="rt-title">Game over</h1>
      <ol className="rt-final">{[...players].sort((a, b) => b.score - a.score).map((p) => <li key={p.name} className={p.score === top ? "rt-win" : ""}><span>{p.name}</span><b>{p.score}</b></li>)}</ol>
      <button type="button" className="rt-go" onClick={start}>Play again</button>
      <button type="button" className="rt-btn rt-wide" onClick={end}>Done</button>
    </div>;
  }

  const q = cur?.q;
  const clues = q ? cluesRead(q) : [];
  const hintText = q && cur?.hinted ? hintOf(q) : "";
  return <div className="rt-root rt-play rt-light" style={{ ["--rt-accent" as any]: g.color }} data-testid="road-playing">
    <header className="rt-head">{back}<span className="rt-eyebrow">{g.title}{cur ? ` · ${cur.turn + 1} of ${cur.total}` : ""}</span></header>
    {players.length > 0 && <ul className="rt-scores" aria-label="Scores">{players.map((p, i) => <li key={p.name} className={cur?.pi === i ? "rt-up" : ""}><span>{p.name}</span><b>{p.score}</b></li>)}</ul>}
    <section className="rt-stage" aria-live="polite">
      {q && <p className="rt-kind">{MODE_NAME[q.mode]}{players.length > 1 && cur ? ` · ${players[cur.pi]?.name}'s turn` : ""}</p>}
      {q && (clues.length ? <ol className="rt-clues">{clues.map((c, i) => <li key={i}><span>Clue {i + 1}</span>{c}</li>)}</ol>
        : <p className="rt-q">{q.prompt}</p>)}
      {hintText && <p className="rt-hint"><span>Hint · −{RULES.hintCost} point</span>{hintText}</p>}
      {result && <p className={`rt-result ${result.right ? "rt-right" : "rt-wrong"}`}>{result.right ? "✓ " : "✗ "}{result.text}</p>}
      <p className={`rt-status rt-${status || "idle"}`}>
        {status === "listening" ? <>{!micOff.current && <span className="rt-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}{heard ? `“${heard}”` : micOff.current ? "Your turn: type your answer below." : "Listening…"}</>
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
      <button type="button" className="rt-ctl" onClick={() => send({ kind: "cmd", cmd: "hint" })} disabled={status === "paused" || !q || !hintOf(q) || !!cur?.hinted}>{cur?.hinted ? "Hint used" : `Hint −${RULES.hintCost}`}</button>
      <button type="button" className="rt-ctl" onClick={() => send({ kind: "cmd", cmd: "skip" })} disabled={status === "paused"}>Skip</button>
      <button type="button" className="rt-ctl rt-ctl-ok" onClick={() => send({ kind: "cmd", cmd: "right" })} disabled={status === "paused"} title="The game misheard: count it right">Mark right</button>
    </nav>
  </div>;
}

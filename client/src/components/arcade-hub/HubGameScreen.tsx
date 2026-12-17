// A game being played in the hubs (Dec 16, 2026): the same boards as Arise Reader's arcade, in a quieter frame made
// for grown-ups, after the owner asked for games that don't "look too much like AI built it" and named Apple Game
// Center and NYT Games as the bar. Plain words, no badges or pills, the board as the biggest thing on the screen, and a
// result that slides up under the board instead of greying it out. Every game can go full screen.
// Reader's kids keep their own screen (client/src/arcade/GameScreen.tsx).
import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, CircleHelp, Maximize2, Minimize2, Volume2, VolumeX } from "lucide-react";
import { GAME_INFO, LEVEL_NAMES } from "@shared/arcade/catalog";
import type { ArcadeMatch, Seat } from "@/arcade/api";
import { BOARDS } from "@/arcade/boards";
import { isMuted, setMuted, sfx } from "@/arcade/sound";
import "./hubGame.css";
import { plainWords } from "./plainWords";

type Props = {
  match: ArcadeMatch;
  busy: boolean;
  thinking: boolean;
  error: string;
  onAct: (move: unknown) => void;
  onLeave: () => void;
  onRematch: () => void;
  onClaim: () => void;
  onComputerInstead: () => void;
  onClearError: () => void;
};

/** The hub's colors, read where the game sits, so the game keeps them when full screen moves it to the page's top. */
const CARRY = [
  // The hub's theme and the Arcade's light/night colors, from which arcadeHub.css works out the rest.
  "--hub-bg", "--hub-surface", "--hub-border", "--hub-text", "--hub-text-soft", "--hub-accent", "--hub-accent-foreground",
  "--axh-bg", "--axh-card", "--axh-raised", "--axh-line", "--axh-ink", "--axh-muted", "--axh-faint", "--axh-accent", "--axh-on-accent",
  "--axh-good", "--axh-warn", "--axh-warn-soft", "--axh-bad", "--axh-bad-soft", "--axh-shadow",
]

function usePlainWords(root: React.RefObject<HTMLElement>, key: unknown) {
  useEffect(() => {
    const el = root.current; if (!el) return;
    const fix = () => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { const v = n.nodeValue || ""; const p = plainWords(v); if (p !== v) n.nodeValue = p; }
    };
    fix();
    const watch = new MutationObserver(fix);
    watch.observe(el, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, [root, key]);
}

export default function HubGameScreen({ match, busy, thinking, error, onAct, onLeave, onRematch, onClaim, onComputerInstead, onClearError }: Props) {
  const info = GAME_INFO[match.gameId];
  const meta = BOARDS[match.gameId];
  const seat = match.seat as Seat;
  const them: Seat = seat === 1 ? 2 : 1;
  const opp = match.players.find((p) => p.seat === them);
  const theirName = opp?.computer ? "Computer" : opp?.name?.split(" ")[0] || "They";
  const [help, setHelp] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const live = match.status === "active";
  const ended = match.status === "finished";
  const won = ended && match.winner === seat;
  const tie = ended && match.winner === 0;
  const canAct = live && match.yourTurn && !busy && !thinking;
  const level = LEVEL_NAMES[match.level] || "Medium";

  // Sounds, as in the arcade: a click when the board changes, a chime when it's your move, a sound at the end.
  const lastV = useRef(match.v), wasMine = useRef(match.yourTurn);
  useEffect(() => {
    if (match.v !== lastV.current) { lastV.current = match.v; if (live) sfx("place"); }
    if (live && match.yourTurn && !wasMine.current && !match.computer) sfx("turn");
    wasMine.current = match.yourTurn;
  }, [match.v, match.yourTurn, live, match.computer]);
  useEffect(() => { if (ended) sfx(won ? "win" : tie ? "turn" : "lose"); }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!error) return; const t = window.setTimeout(onClearError, 3200); return () => window.clearTimeout(t); }, [error, onClearError]);

  // Full screen: the game covers the whole window (the hub's bars too). Where the browser allows it (computers,
  // Android, iPad) the screen itself goes full screen as well; an iPhone has no such thing for a page, so there the
  // game simply fills the app.
  const [full, setFull] = useState(false);
  const home = useRef<HTMLDivElement>(null);
  const [carried, setCarried] = useState<Record<string, string>>({});
  const enterFull = useCallback(() => {
    const el = home.current;
    if (el) { const cs = getComputedStyle(el); setCarried(Object.fromEntries(CARRY.map((k) => [k, cs.getPropertyValue(k).trim()]).filter(([, v]) => v))); }
    setFull(true);
    const root = document.documentElement as any;
    if (document.fullscreenEnabled && !document.fullscreenElement) root.requestFullscreen?.().catch(() => { /* the game still fills the window */ });
  }, []);
  const exitFull = useCallback(() => {
    setFull(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { /* fine */ });
  }, []);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !help && !confirmLeave) exitFull(); };
    const onChange = () => { if (!document.fullscreenElement) setFull(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onChange);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onChange); };
  }, [full, help, confirmLeave, exitFull]);
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { /* fine */ }); }, []);

  const leaveNow = () => { if (live && !match.computer) { setConfirmLeave(true); return; } exitFull(); onLeave(); };

  const stage = useRef<HTMLDivElement>(null);
  usePlainWords(stage, `${match.id}:${full}`);

  const scores = meta?.scores && match.view ? meta.scores(match.view, seat) : null;
  // The app's own two colors for every game (hubGame.css): purple for seat 1, ink for seat 2, like the pieces.
  const colors = ["var(--ax-p1)", "var(--ax-p2)"];
  const who = (s: Seat) => (s === seat ? "You" : theirName);
  // Each player is a chip, like the chips in your lists; the one whose move it is turns lavender.
  const side = (s: Seat) => {
    const mine = s === seat;
    const turn = live && (mine ? match.toAct.includes(s) && !thinking : thinking || (match.toAct.includes(s) && !match.toAct.includes(seat)));
    // With a score in the chip there's no room for words: the lavender says whose move it is.
    const note = !turn || scores ? "" : mine ? (match.toAct.length === 2 ? "both move" : "your move") : thinking ? "thinking" : "their move";
    return <span className={"axg-side" + (turn ? " turn" : "")} data-testid={`axg-side-${mine ? "me" : "them"}`}>
      <i className="axg-dot" style={{ ["--seat" as any]: colors[s - 1] }} aria-hidden="true" />
      <span className="axg-name">{who(s)}{note && <span className="axg-note"> · {note}</span>}</span>
      {scores && <b className="axg-score" aria-label={`${scores[s - 1]} ${meta?.scoreLabel || "points"}`}>{scores[s - 1]}</b>}
    </span>;
  };

  const status = (() => {
    if (!live) return "";
    if (thinking) return "Computer is thinking";
    if (match.yourTurn) return match.toAct.length === 2 ? "You both move at once" : "Your move";
    if (match.toAct.length) return `${theirName}'s move`;
    return "";
  })();

  const result = (() => {
    if (match.status === "cancelled") return match.declined
      ? { title: `${theirName} can't play now`, text: "Try again later, or play the computer.", again: "Play the computer" }
      : { title: "Game over", text: `${theirName} left before it finished.`, again: match.computer ? "Play again" : "Play the computer" };
    if (!ended) return null;
    const forfeit = match.result === "forfeit";
    if (won) return { title: "You won", text: forfeit ? `${theirName} left, so the win is yours.` : "", again: match.computer ? "Play again" : `Rematch ${theirName}` };
    if (tie) return { title: "Draw", text: "", again: match.computer ? "Play again" : `Rematch ${theirName}` };
    return { title: `${theirName} won`, text: forfeit ? "You left, so it counts as a loss." : "", again: match.computer ? "Play again" : `Rematch ${theirName}` };
  })();

  const screen = <section className={"ax-root ax-game axg" + (full ? " axg-full" : "")} aria-label={`${info?.title || "Game"}`} data-testid="axg">
    <header className="axg-bar">
      <button type="button" className="axg-icon" onClick={leaveNow} aria-label="Leave the game" title="Leave"><ChevronLeft /></button>
      <div className="axg-title">
        <h2>{info?.title || "Game"}</h2>
        <small>{match.computer ? `Computer · ${level}` : match.status === "waiting" ? info?.name : `With ${theirName}`}</small>
      </div>
      <button type="button" className="axg-icon" onClick={() => { const next = !muted; setMuted(next); setMutedState(next); }} aria-label={muted ? "Turn sound on" : "Turn sound off"} title={muted ? "Sound off" : "Sound on"}>{muted ? <VolumeX /> : <Volume2 />}</button>
      <button type="button" className="axg-icon" onClick={() => setHelp(true)} aria-label="How to play" title="How to play"><CircleHelp /></button>
      <button type="button" className="axg-icon" onClick={full ? exitFull : enterFull} aria-pressed={full} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen" : "Full screen"} data-testid="axg-full">{full ? <Minimize2 /> : <Maximize2 />}</button>
    </header>

    {match.status === "waiting" ? (
      <div className="axg-waiting">
        <h3>{match.invitee ? `Waiting for ${match.invitee.name.split(" ")[0]}` : "Waiting for a player"}</h3>
        <p>{match.invitee ? `${match.invitee.name.split(" ")[0]} got a notification. The game starts when they accept.` : "The game starts when someone joins."}</p>
        <div className="axg-actions">
          <button type="button" className="axg-btn axg-primary" onClick={onComputerInstead}>Play the computer instead</button>
          <button type="button" className="axg-btn" onClick={onLeave}>Cancel</button>
        </div>
      </div>
    ) : <>
      <div className="axg-score-line">{side(seat)}{side(them)}</div>
      <p className="axg-status" aria-live="polite" data-testid="axg-status">{status}</p>
      {match.opponentAway && live && !match.computer && <div className="axg-away" role="status">
        <span>{theirName} seems to have left.</span>
        {match.canClaim ? <button type="button" className="axg-btn axg-primary" onClick={onClaim}>Take the win</button> : <span>Waiting a little longer.</span>}
      </div>}
      {meta && match.view
        ? <div ref={stage} className={(meta.scroll ? "ax-stage-scroll" : "ax-stage") + " axg-stage"}>
            <div style={meta.scroll ? { display: "flex", justifyContent: "center" } : { display: "contents" }}>
              <meta.Board view={match.view} seat={seat} canAct={canAct} act={onAct} finished={ended} myName="You" theirName={theirName} />
            </div>
          </div>
        : <div className="axg-waiting"><p>This game can't be shown. Go back and start a new one.</p></div>}
    </>}

    {result && <div className="axg-result" role="dialog" aria-label={result.title} data-testid="axg-result">
      <div className="axg-result-text"><h3>{result.title}</h3>{result.text && <p>{result.text}</p>}</div>
      <div className="axg-actions">
        <button type="button" className="axg-btn axg-primary" onClick={match.status === "cancelled" ? onComputerInstead : onRematch}>{result.again}</button>
        <button type="button" className="axg-btn" onClick={() => { exitFull(); onLeave(); }}>Done</button>
      </div>
    </div>}

    {help && info && <div className="axg-scrim" onClick={() => setHelp(false)}>
      <div className="axg-sheet" role="dialog" aria-label={`How to play ${info.title}`} onClick={(e) => e.stopPropagation()}>
        <h3>How to play</h3>
        <ol className="axg-how">{info.how.map((h) => <li key={h}>{h}</li>)}</ol>
        <button type="button" className="axg-btn axg-primary axg-wide" onClick={() => setHelp(false)}>Done</button>
      </div>
    </div>}

    {confirmLeave && <div className="axg-scrim">
      <div className="axg-sheet" role="dialog" aria-label="Leave the game?">
        <h3>Leave the game?</h3>
        <p>{theirName} gets the win if you leave now.</p>
        <div className="axg-actions">
          <button type="button" className="axg-btn" onClick={() => setConfirmLeave(false)}>Keep playing</button>
          <button type="button" className="axg-btn axg-danger" onClick={() => { setConfirmLeave(false); exitFull(); onLeave(); }}>Leave</button>
        </div>
      </div>
    </div>}

    {error && <div className="axg-toast" role="alert" onClick={onClearError}>{error}</div>}
  </section>;

  // Full screen goes to the top of the page, so nothing of the hub (its bars, its menu) can sit over the game.
  return <div ref={home} className="axg-home">{full ? createPortal(<div className="ax-hub axg-portal" style={carried as any}>{screen}</div>, document.body) : screen}</div>;
}

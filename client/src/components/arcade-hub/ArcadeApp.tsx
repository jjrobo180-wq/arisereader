// Arise Arcade: Arise Reader's games inside LifeHub, FamilyHub and WorkHub (Dec 15, 2026). It opens inside the hub
// beside its menu, like any premium plugin, and wears the hub's theme (arcadeHub.css): the same colors, type and
// cards as the rest of the app, light or dark, in every look. Play the computer or someone you know in Arise (your
// Chat, teams and family); never Arise Reader's students (shared/arcade/pools.ts keeps the two apart).
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { arcadeApi, useArcadeLobby, useArcadeMatch, type LobbyTable, type StartOptions } from "@/arcade/api";
import HubCover from "./HubCover";
import { sfx } from "@/arcade/sound";
import { CATEGORIES, GAMES, GAME_INFO, LEVEL_NAMES, type CategoryId, type GameInfo } from "@shared/arcade/catalog";
import { ARCADE_START_KEY, GAME_SHELF, HUB_GAME_INFO, isWorldGame } from "@shared/arcade/hubArcade";
import { isRoadGame, isRoadside } from "@shared/arcade/roadTrip";
import { isAdventureGame } from "@shared/arcade/adventure";
import "@/arcade/arcade.css";
import "./arcadeHub.css";
// After the styles above, so the game screen's flat boards (hubGame.css) win over them.
import HubGameScreen from "./HubGameScreen";

type Person = { id: number; name: string };
/** Haven City, the hubs' open world: opened from "Your games" too, full screen (Back comes back here). */
const HubCity = lazy(() => import("@/game/city/CityPage"));
/** The Road trip games, opened from "Your games" too (Back comes back here). */
const RoadTripGame = lazy(() => import("@/components/road-trip/RoadTripGame"));
const RoadsideHistory = lazy(() => import("@/components/road-trip/RoadsideHistory"));
const AdventureGame = lazy(() => import("@/components/adventure/AdventureGame"));
/** The shelves, in the hub's words (shared/arcade/hubArcade.ts, the same as the Plugin Store's). */
const SHELF = GAME_SHELF;
const RECENT_KEY = "arise-arcade-recent";
const LEVEL_KEY = "arise-arcade-level";
const readList = (key: string): string[] => { try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string" && GAME_INFO[x]).slice(0, 8) : []; } catch { return []; } };
const remember = (id: string) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readList(RECENT_KEY).filter((x) => x !== id)].slice(0, 8))); } catch { /* this visit only */ } };

/** Since Dec 16, 2026 each game is its own plugin (shared/arcade/hubArcade.ts), so the Arcade opens three ways:
 *  - `only`: one game's page (a game plugin from the menu: "#/pro?app=game-four");
 *  - `games`: the games someone added, together (the menu's Games on a phone and in the app drawer);
 *  - neither: every game (the old all-games plugin, for anyone who still has it).
 *  `onBack`: leave (the hub closes it and shows where you were; on its own page it goes back a page).
 *  `onMoreGames`: the Plugin Store's Arcade section, to add more. */
export type ArcadeAppProps = { onBack?: () => void; only?: string; games?: readonly string[]; onMoreGames?: () => void };
export default function ArcadeApp({ onBack, only, games: added, onMoreGames }: ArcadeAppProps = {}) {
  const { token } = useAuth();
  const game = useArcadeMatch(token);
  const { match } = game;
  const { lobby, refresh } = useArcadeLobby(token, !match, 5000);
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>(() => readList(RECENT_KEY));
  const [people, setPeople] = useState<Person[] | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [world, setWorld] = useState(false);
  const [road, setRoad] = useState<string | null>(null);
  const last = useRef<{ id: string; opts: StartOptions } | null>(null);

  // The people I may challenge: the same list the share sheets use (Chat people, teams, family).
  useEffect(() => {
    if (!token) return;
    let live = true;
    fetch(API_BASE + "/api/collab/people", { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { people: [] }))
      .then((d) => { if (live) setPeople(Array.isArray(d?.people) ? d.people.filter((p: any) => Number.isSafeInteger(p?.id)).map((p: any) => ({ id: p.id, name: String(p.name || "Someone") })) : []); })
      .catch(() => { if (live) setPeople([]); });
    return () => { live = false; };
  }, [token]);

  // Opened from a game in the Plugin Store's Arise Arcade section: go straight to that game's page.
  useEffect(() => {
    try { const id = sessionStorage.getItem(ARCADE_START_KEY); if (id) { sessionStorage.removeItem(ARCADE_START_KEY); if (GAME_INFO[id]) setOpen(id); } } catch { /* fine */ }
  }, []);

  const start = useCallback(async (id: string, opts: StartOptions) => {
    sfx("tap"); remember(id); setRecent(readList(RECENT_KEY)); last.current = { id, opts };
    const m = await game.start(id, opts);
    if (m) setOpen(null); else void refresh();
  }, [game, refresh]);

  const rematch = useCallback(async () => {
    if (!match) return;
    const them = match.players.find((p) => p.seat !== match.seat);
    if (match.computer) await start(match.gameId, { computer: true, level: match.level });
    else if (them?.userId) await start(match.gameId, { inviteUserId: them.userId });
  }, [match, start]);

  const computerInstead = useCallback(async () => {
    if (!match) return;
    const id = match.gameId;
    await game.leave();
    await start(id, { computer: true, level: savedLevel() });
  }, [match, game, start]);

  const decline = async (t: LobbyTable) => {
    setDismissed((d) => new Set(d).add(t.matchId));
    try { await arcadeApi.decline(token, t.matchId); } catch { /* gone already */ }
    void refresh();
  };

  const one = only && GAME_INFO[only] ? GAME_INFO[only] : null;
  const mine = useMemo(() => (added ?? []).filter((id) => HUB_GAME_INFO[id]), [added]);
  /** A card in "Your games": an open world opens its city, a game its page. */
  const pick = (id: string) => { if (isWorldGame(id)) setWorld(true); else if (isRoadGame(id) || isAdventureGame(id)) setRoad(id); else setOpen(id); };
  const invites = lobby.invites.filter((t) => !dismissed.has(t.matchId) && (!one || t.gameId === one.id));
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GAMES.filter((g) => (cat === "all" || g.category === cat) && (!q || `${g.title} ${g.name} ${g.blurb}`.toLowerCase().includes(q)));
  }, [cat, query]);

  // Playing: the match fills the arcade's space (the hub's menu stays beside it).
  if (match) {
    return <div className="ax-hub ax-hub-stage" data-testid="arcade-playing">
      <HubGameScreen
        match={match} busy={game.busy} thinking={game.thinking} error={game.error}
        onAct={(move) => { sfx("tap"); void game.act(move); }}
        // Leaving a game goes back to that game's page (its settings), not the list (the owner, Dec 24, 2026).
        onLeave={() => { const id = match.gameId; void game.leave(); void refresh(); if (!one && GAME_INFO[id]) setOpen(id); }}
        onRematch={() => void rematch()}
        onClaim={() => void game.claim()}
        onComputerInstead={() => void computerInstead()}
        onClearError={() => game.setError("")}
      />
    </div>;
  }

  const back = <button type="button" className="ax-icon-btn axh-back" onClick={() => (onBack ? onBack() : window.history.back())} aria-label="Back" title="Back" data-testid="arcade-back">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>;
  const challenges = invites.length > 0 && <section className="axh-section" aria-labelledby="axh-invites">
    <h2 id="axh-invites" className="axh-h2">Challenges for you</h2>
    <div className="axh-invites">{invites.map((t) => {
      const g = GAME_INFO[t.gameId];
      return <div key={t.matchId} className="axh-invite" data-testid="arcade-invite">
        <span className="axh-mini-art">{g ? <HubCover gameId={g.id} mini /> : null}</span>
        <span className="axh-invite-text"><b>{t.hostName}</b> challenged you to {g?.title || t.gameName}</span>
        <button type="button" className="axh-btn axh-primary" onClick={() => void start(t.gameId, { matchId: t.matchId })}>Play</button>
        <button type="button" className="axh-btn" onClick={() => void decline(t)}>Not now</button>
      </div>;
    })}</div>
  </section>;
  const sheet = open && GAME_INFO[open] && <GameSheet g={GAME_INFO[open]} people={people} busy={game.busy} error={game.error}
    onClose={() => { setOpen(null); game.setError(""); }} onStart={(opts) => void start(open, opts)} />;

  // One game, as its own app: its page, with Back to where you were.
  if (one) {
    return <div className="ax-hub ax-home" data-testid={`arcade-one-${one.id}`}>
      <header className="axh-head"><div className="axh-headline">{back}<div>
        <p className="axh-eyebrow">{SHELF[one.category].title}</p>
        <h1 className="axh-title">{one.title}</h1>
        <p className="axh-sub">{one.name !== one.title ? `${one.name} · ` : ""}{one.minutes} min a game</p>
      </div></div></header>
      {challenges}
      <GameDetail g={one} people={people} busy={game.busy} error={game.error} onStart={(opts) => void start(one.id, opts)} />
    </div>;
  }

  // The games someone added (the menu's Games): like a folder of them.
  if (added && road) return <Suspense fallback={<p className="axh-empty">Opening {HUB_GAME_INFO[road]?.title}…</p>}>{isAdventureGame(road) ? <AdventureGame gameId={road} onExit={() => setRoad(null)} /> : isRoadside(road) ? <RoadsideHistory onExit={() => setRoad(null)} /> : <RoadTripGame gameId={road} onExit={() => setRoad(null)} />}</Suspense>;
  if (added && world) return <Suspense fallback={<p className="axh-empty">Opening Haven City…</p>}><HubCity mode="hub" onExit={() => setWorld(false)} /></Suspense>;
  if (added) {
    return <div className="ax-hub ax-home" data-testid="arcade-my-games">
      <header className="axh-head">
        <div className="axh-headline">{back}<div>
          <p className="axh-eyebrow">Arise Arcade</p>
          <h1 className="axh-title">Games</h1>
          <p className="axh-sub">{mine.length === 1 ? "The game you added." : `The ${mine.length} games you added.`} Play the computer or someone you know.</p>
        </div></div>
        {onMoreGames && <button type="button" className="axh-btn axh-primary" onClick={onMoreGames} data-testid="arcade-more-games">Get more games</button>}
      </header>
      {challenges}
      {mine.length ? <ul className="axh-grid">{mine.map((id) => <GameCard key={id} g={HUB_GAME_INFO[id]} onOpen={pick} />)}</ul>
        : <p className="axh-empty">No games yet. Add them from the Plugin Store's Arise Arcade.</p>}
      {sheet}
    </div>;
  }

  const sections: CategoryId[] = cat === "all" ? CATEGORIES.map((c) => c.id) : [cat];
  return <div className="ax-hub ax-home" data-testid="arise-arcade">
    <header className="axh-head">
      <div className="axh-headline">
        {back}
        <div>
          <p className="axh-eyebrow">Arise Arcade</p>
          <h1 className="axh-title">Take a break</h1>
          <p className="axh-sub">{GAMES.length} games to play against the computer or someone you know.</p>
        </div>
      </div>
      <label className="axh-search">
        <span className="sr-only">Search games</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search games" data-testid="arcade-search" />
      </label>
    </header>

    <div className="axh-chips" role="group" aria-label="Kind of game">
      <button type="button" aria-pressed={cat === "all"} onClick={() => setCat("all")}>All</button>
      {CATEGORIES.map((c) => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} data-testid={`arcade-cat-${c.id}`}>{SHELF[c.id].title}</button>)}
    </div>

    {challenges}

    {!query && cat === "all" && recent.length > 0 && <section className="axh-section" aria-labelledby="axh-recent">
      <h2 id="axh-recent" className="axh-h2">Jump back in</h2>
      <ul className="axh-grid">{recent.map((id) => <GameCard key={id} g={GAME_INFO[id]} onOpen={setOpen} />)}</ul>
    </section>}

    {sections.map((c) => {
      const games = shown.filter((g) => g.category === c);
      if (!games.length) return null;
      return <section key={c} className="axh-section" aria-labelledby={`axh-${c}`}>
        <div className="axh-shelf-head"><h2 id={`axh-${c}`} className="axh-h2">{SHELF[c].title}</h2><span>{SHELF[c].note}</span></div>
        <ul className="axh-grid">{games.map((g) => <GameCard key={g.id} g={g} onOpen={setOpen} />)}</ul>
      </section>;
    })}
    {!shown.length && <p className="axh-empty">No games match “{query}”.</p>}

    {sheet}
  </div>;
}

function savedLevel(): number { try { return Number(localStorage.getItem(LEVEL_KEY)) || 2; } catch { return 2; } }

function GameCard({ g, onOpen }: { g: GameInfo; onOpen: (id: string) => void }) {
  return <li>
    <button type="button" className="axh-card" onClick={() => onOpen(g.id)} data-testid={`arcade-game-${g.id}`} style={{ ["--game" as any]: g.color }}>
      <span className="axh-art"><HubCover gameId={g.id} /></span>
      <span className="axh-card-text">
        <b>{g.title}</b>
        <span>{g.name !== g.title ? g.name : g.blurb}</span>
        <small>{g.category === "worlds" ? "Open world" : g.category === "road" ? "Premium · hands-free" : g.category === "action" ? "Premium · one player" : `${g.minutes} min`}</small>
      </span>
    </button>
  </li>;
}

type DetailProps = { g: GameInfo; people: Person[] | null; busy: boolean; error: string; onStart: (opts: StartOptions) => void };

/** One game over the list: how it's played, how hard the computer is, and who to challenge. */
function GameSheet({ onClose, ...props }: DetailProps & { onClose: () => void }) {
  const { g } = props;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="axh-scrim" onClick={onClose} data-testid="arcade-sheet">
    <div role="dialog" aria-modal="true" aria-label={g.title} className="axh-sheet" onClick={(e) => e.stopPropagation()} style={{ ["--game" as any]: g.color }}>
      <div className="axh-sheet-art"><HubCover gameId={g.id} />
        <button type="button" className="axh-close" onClick={onClose} aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></button>
      </div>
      <div className="axh-sheet-body">
        <p className="axh-eyebrow">{g.name !== g.title ? g.name : SHELF[g.category].title} · {g.minutes} min</p>
        <h2 className="axh-sheet-title">{g.title}</h2>
        <GameBody {...props} />
      </div>
    </div>
  </div>;
}

/** One game as its own page (a game plugin opened from the menu): the same, laid out on the page. */
function GameDetail(props: DetailProps) {
  const { g } = props;
  return <div className="axh-page" style={{ ["--game" as any]: g.color }} data-testid="arcade-game-page">
    <div className="axh-page-art"><HubCover gameId={g.id} /></div>
    <div className="axh-page-body"><GameBody {...props} /></div>
  </div>;
}

function GameBody({ g, people, busy, error, onStart }: DetailProps) {
  const [level, setLevel] = useState(savedLevel);
  const pick = (l: number) => { setLevel(l); try { localStorage.setItem(LEVEL_KEY, String(l)); } catch { /* fine */ } };
  return <>
        <p className="axh-sub">{g.tagline}</p>
        <h3 className="axh-h3">How to play</h3>
        <ol className="axh-how">{g.how.map((h) => <li key={h}>{h}</li>)}</ol>

        <h3 className="axh-h3">Play the computer</h3>
        <div className="axh-levels" role="group" aria-label="How hard">
          {[1, 2, 3].map((l) => <button key={l} type="button" aria-pressed={level === l} onClick={() => pick(l)}>{LEVEL_NAMES[l]}</button>)}
        </div>
        <button type="button" className="axh-btn axh-primary axh-wide" disabled={busy} onClick={() => onStart({ computer: true, level })} data-testid="arcade-play-computer">Play the computer</button>

        <h3 className="axh-h3">Challenge someone</h3>
        {people === null ? <p className="axh-note">Loading your people…</p>
          : people.length ? <ul className="axh-people">{people.slice(0, 30).map((p) => <li key={p.id}>
            <span className="axh-avatar" aria-hidden="true">{p.name.trim().charAt(0).toUpperCase() || "?"}</span>
            <span className="axh-person">{p.name}</span>
            <button type="button" className="axh-btn" disabled={busy} onClick={() => onStart({ inviteUserId: p.id })} data-testid={`arcade-challenge-${p.id}`}>Challenge</button>
          </li>)}</ul>
          : <p className="axh-note">People you chat with or share a team or family with in Arise show up here.</p>}
        <p className="axh-note">You can challenge people you know in Arise: your Chat, teams and family. They get a notification.</p>
        {error && <p className="axh-alert" role="alert">{error}</p>}
  </>;
}

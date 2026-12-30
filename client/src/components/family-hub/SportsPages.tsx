// Sports (Sports.tsx): the full pages for one game, one team and one player. A game's page is the plugin's
// "gamecast": the score, each side's chance to win (live, with the swing chart) or the pre-game projection, the betting
// line, leaders, team stats, the box score, every play, highlight videos to watch right there, injuries and news.
import { Fragment, useEffect, useMemo, useState } from "react";
import { Play as PlayIcon, Star } from "lucide-react";
import { isFollowed, leagueOf, statusWords, type Game, type SportsData, type SportsTeam } from "@shared/todoSports";
import type { BoxTeam, GameDetail, PlayerPage as PlayerData, TeamPage as TeamData, Video, Move, InjuryRow, Story } from "@shared/sportsFeed";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import { QpButton, QpTabs } from "../quiet-plugin/QuietKit";
import { Empty, InjuryLine, ScoreCard, Skeleton, StoryRow, TZ, fmtDate, useFeed } from "./Sports";

export type Open = { kind: "game" | "team" | "player"; league: string; id: string };
export const openLink = (url: string) => { if (isNativeApp()) openOutside(url); else window.open(url, "_blank", "noopener,noreferrer"); };

export function Logo({ src, abbr, size = 22 }: { src?: string; abbr: string; size?: number }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? <img className="sp-logo" src={src} alt="" width={size} height={size} loading="lazy" onError={() => setBad(true)} />
    : <span className="sp-logo is-text" style={{ width: size, height: size, fontSize: Math.max(8, size * 0.36) }} aria-hidden="true">{abbr.slice(0, 3)}</span>;
}

// ---------- a game ----------
type GameTab = "gamecast" | "box" | "plays" | "videos" | "injuries" | "news";

export function GamePage({ league, id, open, data }: { league: string; id: string; open: (o: Open) => void; data: SportsData }) {
  const [poll, setPoll] = useState(15_000);
  const feed = useFeed<{ detail: GameDetail }>(`/game?league=${league}&id=${id}`, poll);
  const d = feed.data?.detail;
  // A finished game's page doesn't change: stop asking.
  useEffect(() => { if (d?.game.state === "post") setPoll(0); }, [d?.game.state]);
  const [tab, setTab] = useState<GameTab>("gamecast");
  if (feed.loading && !d) return <Skeleton rows={10} />;
  if (!d) return <Empty title="This game can't be reached">{feed.error || "Try again in a minute."}</Empty>;
  const g = d.game;
  const tabs: { id: GameTab; label: string }[] = [
    { id: "gamecast", label: "Gamecast" },
    ...(d.box.length ? [{ id: "box" as const, label: "Box score" }] : []),
    ...(d.plays.length ? [{ id: "plays" as const, label: "Play-by-play" }] : []),
    ...(d.videos.length ? [{ id: "videos" as const, label: `Highlights (${d.videos.length})` }] : []),
    ...(d.injuries.length ? [{ id: "injuries" as const, label: "Injuries" }] : []),
    ...(d.news.length ? [{ id: "news" as const, label: "News" }] : []),
  ];
  const shown = tabs.some((t) => t.id === tab) ? tab : "gamecast";
  return <div className="sp-stack" data-testid="sports-game-page">
    <GameHeader d={d} open={open} data={data} />
    <QpTabs label="Game" value={shown} onChange={setTab} tabs={tabs.map((t) => ({ ...t, testId: `sports-game-${t.id}` }))} />
    {shown === "gamecast" && <Gamecast d={d} open={open} />}
    {shown === "box" && <BoxScore box={d.box} league={league} open={open} />}
    {shown === "plays" && <Plays d={d} />}
    {shown === "videos" && <Videos list={d.videos} />}
    {shown === "injuries" && <div className="sp-split is-even">{d.injuries.map((t) => <section key={t.teamId} className="sp-panel sp-flush">
      <h3 className="sp-panel-h">{t.teamId === g.home.id ? g.home.name : t.teamId === g.away.id ? g.away.name : t.abbr}</h3>
      {t.items.map((i) => <InjuryLine key={i.name} i={i} onOpen={i.athleteId ? () => open({ kind: "player", league, id: i.athleteId }) : undefined} />)}
    </section>)}</div>}
    {shown === "news" && <div className="sp-news">{d.news.map((n, i) => <StoryRow key={n.id + i} n={n} lead={i === 0} />)}</div>}
  </div>;
}

function GameHeader({ d, open, data }: { d: GameDetail; open: (o: Open) => void; data: SportsData }) {
  const g = d.game, scored = g.state !== "pre";
  const side = (t: Game["home"], where: "away" | "home") => <button type="button" className={`sp-gh-team is-${where}`} onClick={() => open({ kind: "team", league: g.league, id: t.id })}>
    <Logo src={t.logo} abbr={t.abbr} size={52} />
    <span className="sp-gh-name">{t.name}{isFollowed(data, g.league, t.id) && <Star size={12} className="sp-star" />}</span>
    <span className="sp-gh-rec">{t.record}</span>
  </button>;
  const a = Number(g.away.score), h = Number(g.home.score);
  return <section className="sp-gh" style={{ ["--away" as any]: g.away.color || "var(--q-muted)", ["--home" as any]: g.home.color || "var(--q-strong)" }}>
    <div className="sp-gh-top">{leagueOf(g.league)?.name}{g.note ? ` · ${g.note}` : ""}</div>
    <div className="sp-gh-main">
      {side(g.away, "away")}
      <div className="sp-gh-mid">
        {scored ? <div className="sp-gh-score"><b className={g.state === "post" && a < h ? "is-lose" : ""}>{g.away.score || 0}</b><i>–</i><b className={g.state === "post" && h < a ? "is-lose" : ""}>{g.home.score || 0}</b></div>
          : <div className="sp-gh-when">{new Date(g.start).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" })}<b>{new Date(g.start).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" })}</b></div>}
        <div className={`sp-gh-status ${g.state === "in" ? "is-live" : ""}`}>{g.state === "in" && <i className="sp-live-dot" />}{g.state === "pre" ? (g.tv || "Upcoming") : statusWords(g, "today", TZ)}</div>
      </div>
      {side(g.home, "home")}
    </div>
    <div className="sp-gh-meta">{[g.venue, g.state !== "pre" && g.tv, d.attendance && `Attendance ${d.attendance}`, d.series].filter(Boolean).join(" · ")}</div>
  </section>;
}

/** Each side's chance to win, and how it swung during the game. */
function Chances({ d }: { d: GameDetail }) {
  const g = d.game;
  if (d.homeChance === null) return null;
  const home = d.homeChance, away = Math.round((100 - home) * 10) / 10;
  const W = 600, H = 120, line = d.chanceLine;
  const path = line.length > 1 ? line.map((v, i) => `${i ? "L" : "M"}${((i / (line.length - 1)) * W).toFixed(1)},${(H - (v / 100) * H).toFixed(1)}`).join(" ") : "";
  return <section className="sp-panel" data-testid="sports-chances">
    <div className="sp-bar-line"><h3 className="sp-h3">{d.chanceSource === "live" ? (g.state === "post" ? "Win probability" : "Chance to win now") : "Matchup predictor"}</h3><span className="sp-count">ESPN Analytics</span></div>
    <div className="sp-chance-nums">
      <span><Logo src={g.away.logo} abbr={g.away.abbr} size={18} /><b>{away}%</b> {g.away.abbr}</span>
      <span>{g.home.abbr} <b>{home}%</b><Logo src={g.home.logo} abbr={g.home.abbr} size={18} /></span>
    </div>
    <div className="sp-chance-bar" role="img" aria-label={`${g.away.short} ${away} percent, ${g.home.short} ${home} percent`}>
      <span style={{ width: `${away}%`, background: g.away.color || "var(--q-muted)" }} /><span style={{ width: `${home}%`, background: g.home.color || "var(--q-strong)" }} />
    </div>
    {path && <div className="sp-wp-wrap"><span className="sp-wp-top">{g.home.abbr}</span><span className="sp-wp-bot">{g.away.abbr}</span><svg className="sp-wp" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Win probability through the game">
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="sp-wp-mid" />
      <path d={path} className="sp-wp-line" style={{ stroke: g.home.color || "var(--q-strong)" }} vectorEffect="non-scaling-stroke" />
    </svg></div>}
    {path && <div className="sp-wp-axis"><span>Start</span><span>{g.state === "post" ? "Final" : "Now"}</span></div>}
  </section>;
}

function Gamecast({ d, open }: { d: GameDetail; open: (o: Open) => void }) {
  const g = d.game;
  const scoring = d.plays.filter((p) => p.scoring).slice(-8).reverse();
  return <div className="sp-split">
    <div className="sp-stack">
      <Chances d={d} />
      {d.videos.length > 0 && <Videos list={d.videos.slice(0, 2)} />}
      {d.leaders.length > 0 && <section className="sp-panel sp-flush">
        <h3 className="sp-panel-h">Game leaders</h3>
        <div className="sp-leaders">{d.leaders.map((t) => <div key={t.teamId} className="sp-leader-col">
          <small className="sp-muted">{t.teamId === g.home.id ? g.home.name : t.teamId === g.away.id ? g.away.name : t.abbr}</small>
          {t.items.map((l) => <button type="button" key={l.label + l.athlete.id} className="sp-leader" onClick={() => open({ kind: "player", league: g.league, id: l.athlete.id })}>
            <Head src={l.athlete.headshot} name={l.athlete.name} />
            <span><small>{l.label}</small><b>{l.athlete.short || l.athlete.name}</b><span>{l.value}</span></span>
          </button>)}
        </div>)}</div>
      </section>}
      {scoring.length > 0 && <section className="sp-panel sp-flush">
        <h3 className="sp-panel-h">Scoring plays</h3>
        {scoring.map((p) => <PlayRow key={p.id} p={p} g={g} />)}
      </section>}
    </div>
    <aside className="sp-stack">
      {d.odds && <section className="sp-panel">
        <div className="sp-bar-line"><h3 className="sp-h3">Odds</h3><span className="sp-count">{d.odds.provider}</span></div>
        <div className="sp-kv">
          {d.odds.line && <><span>Line</span><b>{d.odds.line}</b></>}
          {d.odds.overUnder && <><span>Over/under</span><b>{d.odds.overUnder}</b></>}
          {d.odds.awayMoney && <><span>{g.away.abbr} moneyline</span><b>{d.odds.awayMoney}</b></>}
          {d.odds.homeMoney && <><span>{g.home.abbr} moneyline</span><b>{d.odds.homeMoney}</b></>}
        </div>
        <p className="sp-muted sp-small">For information only.</p>
      </section>}
      {d.teamStats.length > 0 && <section className="sp-panel sp-flush">
        <div className="sp-ts-head"><span>{g.away.abbr}</span><b>Team stats</b><span>{g.home.abbr}</span></div>
        {d.teamStats.map((t) => <TeamStatRow key={t.label} t={t} />)}
      </section>}
      {d.officials.length > 0 && <section className="sp-panel"><h3 className="sp-h3">Officials</h3><p className="sp-muted sp-small">{d.officials.join(", ")}</p></section>}
      {!d.odds && !d.teamStats.length && !d.leaders.length && d.homeChance === null && <Empty title="More once it starts">Stats, plays and highlights show here as the game goes.</Empty>}
    </aside>
  </div>;
}

function TeamStatRow({ t }: { t: { label: string; away: string; home: string } }) {
  const a = parseFloat(t.away), h = parseFloat(t.home);
  const sum = (Number.isFinite(a) ? a : 0) + (Number.isFinite(h) ? h : 0);
  const share = sum > 0 && Number.isFinite(a) && Number.isFinite(h) ? (a / sum) * 100 : 50;
  return <div className="sp-ts">
    <span className={a > h ? "is-up" : ""}>{t.away}</span>
    <span className="sp-ts-mid"><small>{t.label}</small><span className="sp-ts-bar"><i style={{ width: `${share}%` }} /></span></span>
    <span className={h > a ? "is-up" : ""}>{t.home}</span>
  </div>;
}

function Head({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? <img className="sp-head" src={src} alt="" width={size} height={size} loading="lazy" onError={() => setBad(true)} />
    : <span className="sp-head is-text" style={{ width: size, height: size }} aria-hidden="true">{name.split(" ").map((x) => x[0]).join("").slice(0, 2)}</span>;
}

function BoxScore({ box, league, open }: { box: BoxTeam[]; league: string; open: (o: Open) => void }) {
  const [team, setTeam] = useState(box[0]?.teamId ?? "");
  const t = box.find((x) => x.teamId === team) ?? box[0];
  if (!t) return null;
  return <div className="sp-stack" data-testid="sports-box">
    <div className="sp-seg" role="tablist">{box.map((x) => <button key={x.teamId} type="button" role="tab" aria-selected={x.teamId === t.teamId} className={x.teamId === t.teamId ? "is-on" : ""} onClick={() => setTeam(x.teamId)}><Logo src={x.logo} abbr={x.abbr} size={16} />{x.name || x.abbr}</button>)}</div>
    {t.groups.map((g) => <section key={g.name} className="sp-panel sp-flush">
      {g.name && <h3 className="sp-panel-h">{g.name}</h3>}
      <div className="sp-scroll"><table className="sp-grid-t is-box">
        <thead><tr><th className="sp-t-team">Player</th>{g.labels.map((l, i) => <th key={i}>{l}</th>)}</tr></thead>
        <tbody>
          {g.players.map((p, i) => <tr key={p.id + i} className={!p.starter && i > 0 && g.players[i - 1].starter ? "is-bench-start" : ""}>
            <td className="sp-t-team"><button type="button" onClick={() => open({ kind: "player", league, id: p.id })}><span className="sp-t-name">{p.short || p.name}</span><span className="sp-t-abbr">{p.pos}</span></button></td>
            {p.dnp || !p.stats.length ? <td colSpan={g.labels.length} className="sp-dnp">{p.note || "Did not play"}</td> : g.labels.map((_, j) => <td key={j}>{p.stats[j] ?? ""}</td>)}
          </tr>)}
          {g.totals.some(Boolean) && <tr className="is-total"><td className="sp-t-team">Team</td>{g.labels.map((_, j) => <td key={j}>{g.totals[j] ?? ""}</td>)}</tr>}
        </tbody>
      </table></div>
    </section>)}
  </div>;
}

function PlayRow({ p, g }: { p: GameDetail["plays"][number]; g: Game }) {
  const t = p.teamId === g.home.id ? g.home : p.teamId === g.away.id ? g.away : null;
  return <div className={`sp-play ${p.scoring ? "is-score" : ""}`}>
    <span className="sp-play-time"><b>{p.clock}</b><small>{p.period}</small></span>
    {t ? <Logo src={t.logo} abbr={t.abbr} size={18} /> : <span style={{ width: 18 }} />}
    <span className="sp-play-text">{p.text}</span>
    {(p.away || p.home) && <span className="sp-play-score">{p.away}-{p.home}</span>}
  </div>;
}

function Plays({ d }: { d: GameDetail }) {
  const [only, setOnly] = useState(false);
  const [period, setPeriod] = useState("all");
  const periods = useMemo(() => Array.from(new Set(d.plays.map((p) => p.period).filter(Boolean))), [d.plays]);
  const list = d.plays.filter((p) => (!only || p.scoring) && (period === "all" || p.period === period));
  const shown = d.game.state === "in" ? [...list].reverse() : list;
  return <div className="sp-stack" data-testid="sports-plays">
    <div className="sp-filters">
      <div className="sp-seg" role="tablist">
        <button type="button" className={period === "all" ? "is-on" : ""} onClick={() => setPeriod("all")}>All</button>
        {periods.map((p) => <button key={p} type="button" className={period === p ? "is-on" : ""} onClick={() => setPeriod(p)}>{p}</button>)}
      </div>
      <label className="sp-check"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Scoring plays only</label>
    </div>
    <section className="sp-panel sp-flush">{shown.length ? shown.map((p) => <PlayRow key={p.id} p={p} g={d.game} />) : <p className="sp-muted sp-pad">No plays here.</p>}</section>
  </div>;
}

/** Highlight videos, played right in the plugin. */
function Videos({ list }: { list: Video[] }) {
  const [playing, setPlaying] = useState("");
  return <div className="sp-videos" data-testid="sports-videos">{list.map((v) => <figure key={v.id} className="sp-video">
    {playing === v.id ? <video src={v.mp4 || undefined} poster={v.thumb || undefined} controls autoPlay playsInline preload="metadata">
      {v.hls && <source src={v.hls} type="application/x-mpegURL" />}
    </video> : <button type="button" className="sp-video-poster" style={v.thumb ? { backgroundImage: `url("${v.thumb}")` } : undefined} onClick={() => setPlaying(v.id)} aria-label={`Play ${v.title}`}>
      {!v.thumb && v.mp4 && <video className="sp-video-frame" src={`${v.mp4}#t=1`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />}
      <span className="sp-video-play"><PlayIcon size={18} fill="currentColor" /></span>
      {v.seconds > 0 && <span className="sp-video-len">{Math.floor(v.seconds / 60)}:{String(Math.round(v.seconds % 60)).padStart(2, "0")}</span>}
    </button>}
    <figcaption>{v.title}</figcaption>
  </figure>)}</div>;
}

// ---------- a team ----------
type TeamTab = "schedule" | "roster" | "news" | "moves";
export function TeamPage({ league, id, open, data, onToggle }: { league: string; id: string; open: (o: Open) => void; data: SportsData; onToggle: (t: SportsTeam) => void }) {
  const feed = useFeed<{ team: TeamData }>(`/team?league=${league}&id=${id}`);
  const [tab, setTab] = useState<TeamTab>("schedule");
  const news = useFeed<{ stories: Story[] }>(tab === "news" ? `/news?league=${league}&team=${id}` : null);
  const moves = useFeed<{ moves: Move[]; injuries: { teamId: string; team: string; items: InjuryRow[] }[] }>(tab === "moves" ? `/moves?league=${league}` : null);
  const t = feed.data?.team;
  if (feed.loading && !t) return <Skeleton rows={10} />;
  if (!t) return <Empty title="This team can't be reached">{feed.error || "Try again in a minute."}</Empty>;
  const on = isFollowed(data, league, t.id);
  const past = t.schedule.filter((g) => g.state === "post").reverse(), ahead = t.schedule.filter((g) => g.state !== "post");
  const groups = Array.from(new Set(t.roster.map((p) => p.group || "Roster")));
  const myMoves = (moves.data?.moves ?? []).filter((m) => m.teamId === t.id);
  const myInj = (moves.data?.injuries ?? []).find((x) => x.teamId === t.id)?.items ?? [];
  return <div className="sp-stack" data-testid="sports-team-page">
    <section className="sp-th" style={{ ["--team" as any]: t.color || "var(--q-strong)" }}>
      <Logo src={t.logo} abbr={t.abbr} size={64} />
      <div className="sp-th-main">
        <h2>{t.name}</h2>
        <p>{[leagueOf(league)?.name, t.record, t.standing].filter(Boolean).join(" · ")}</p>
        <div className="sp-th-splits">{t.splits.slice(1).map((x) => <span key={x.label}><small>{x.label}</small>{x.value}</span>)}{t.coach && <span><small>Coach</small>{t.coach}</span>}{t.venue && <span><small>Home</small>{t.venue}</span>}</div>
      </div>
      <QpButton kind={on ? "" : "main"} onClick={() => onToggle({ id: t.id, league, name: t.name, short: t.name.split(" ").slice(-1)[0], abbr: t.abbr, color: t.color })} testId="sports-team-follow">{on ? "Following" : "Follow"}</QpButton>
    </section>
    <QpTabs label="Team" value={tab} onChange={setTab} tabs={[{ id: "schedule", label: "Schedule" }, { id: "roster", label: `Roster (${t.roster.length})` }, { id: "news", label: "News" }, { id: "moves", label: "Moves & injuries" }]} />
    {tab === "schedule" && <div className="sp-split is-even">
      <section className="sp-stack"><h3 className="sp-h3">Coming up</h3>{ahead.length ? <div className="sp-cards">{ahead.slice(0, 12).map((g) => <ScoreCard key={g.id} g={g} data={data} onOpen={() => open({ kind: "game", league, id: g.id })} />)}</div> : <p className="sp-muted">Nothing scheduled.</p>}</section>
      <section className="sp-stack"><h3 className="sp-h3">Results</h3>{past.length ? <div className="sp-cards">{past.slice(0, 20).map((g) => <ScoreCard key={g.id} g={g} data={data} onOpen={() => open({ kind: "game", league, id: g.id })} />)}</div> : <p className="sp-muted">No games yet.</p>}</section>
    </div>}
    {tab === "roster" && (t.roster.length ? groups.map((gr) => <section key={gr} className="sp-panel sp-flush">
      {groups.length > 1 && <h3 className="sp-panel-h">{gr}</h3>}
      <div className="sp-scroll"><table className="sp-grid-t">
        <thead><tr><th className="sp-t-team">Name</th><th>#</th><th>Pos</th><th>Age</th><th>Ht</th><th>Wt</th><th className="sp-t-left">College</th></tr></thead>
        <tbody>{t.roster.filter((p) => (p.group || "Roster") === gr).map((p) => <tr key={p.id}>
          <td className="sp-t-team"><button type="button" onClick={() => open({ kind: "player", league, id: p.id })}><Head src={p.headshot} name={p.name} size={24} /><span className="sp-t-name">{p.name}</span>{p.injured && <span className="sp-inj-status bad">{p.injured}</span>}</button></td>
          <td>{p.jersey}</td><td>{p.pos}</td><td>{p.age}</td><td>{p.height}</td><td>{p.weight}</td><td className="sp-t-left">{p.college}</td>
        </tr>)}</tbody>
      </table></div>
    </section>) : <Empty title="No roster listed" />)}
    {tab === "news" && (news.loading ? <Skeleton rows={5} /> : (news.data?.stories ?? []).length ? <div className="sp-news">{news.data!.stories.map((n, i) => <StoryRow key={n.id + i} n={n} lead={i === 0} />)}</div> : <Empty title="No news right now" />)}
    {tab === "moves" && (moves.loading ? <Skeleton rows={5} /> : <div className="sp-split is-even">
      <section className="sp-panel sp-flush"><h3 className="sp-panel-h">Trades and signings</h3>{myMoves.length ? myMoves.map((m, i) => <div key={i} className="sp-move"><span><small>{fmtDate(m.date)}</small>{m.description}</span></div>) : <p className="sp-muted sp-pad">No moves lately.</p>}</section>
      <section className="sp-panel sp-flush"><h3 className="sp-panel-h">Injury report</h3>{myInj.length ? myInj.map((i) => <InjuryLine key={i.name} i={i} onOpen={i.athleteId ? () => open({ kind: "player", league, id: i.athleteId }) : undefined} />) : <p className="sp-muted sp-pad">No injuries listed.</p>}</section>
    </div>)}
  </div>;
}

// ---------- a player ----------
export function PlayerPage({ league, id, open }: { league: string; id: string; open: (o: Open) => void }) {
  const feed = useFeed<{ player: PlayerData }>(`/player?league=${league}&id=${id}`);
  const p = feed.data?.player;
  if (feed.loading && !p) return <Skeleton rows={8} />;
  if (!p) return <Empty title="This player can't be reached">{feed.error || "Try again in a minute."}</Empty>;
  return <div className="sp-stack" data-testid="sports-player-page">
    <section className="sp-th">
      <Head src={p.headshot} name={p.name} size={84} />
      <div className="sp-th-main">
        <h2>{p.name}</h2>
        <p>{[p.jersey && `#${p.jersey}`, p.pos].filter(Boolean).join(" · ")}{p.team && <> · <button type="button" className="sp-link" onClick={() => p.teamId && open({ kind: "team", league, id: p.teamId })}>{p.team}</button></>}</p>
      </div>
    </section>
    <div className="sp-split">
      <div className="sp-stack">
        {p.stats ? <section className="sp-panel sp-flush">
          <h3 className="sp-panel-h">Stats</h3>
          <div className="sp-scroll"><table className="sp-grid-t">
            <thead><tr><th className="sp-t-team"> </th>{p.stats.labels.map((l, i) => <th key={i} title={p.stats!.names[i]}>{l}</th>)}</tr></thead>
            <tbody>{p.stats.rows.map((r) => <tr key={r.label}><td className="sp-t-team"><span className="sp-t-name">{r.label}</span></td>{p.stats!.labels.map((_, i) => <td key={i}>{r.values[i] ?? ""}</td>)}</tr>)}</tbody>
          </table></div>
        </section> : <Empty title="No stats yet" />}
        {p.news.length > 0 && <div className="sp-news">{p.news.map((n, i) => <StoryRow key={n.id + i} n={n} />)}</div>}
      </div>
      <aside className="sp-panel">
        <h3 className="sp-h3">Bio</h3>
        <div className="sp-kv">{p.bio.map((b) => <Fragment key={b.label}><span>{b.label}</span><b>{b.value}</b></Fragment>)}</div>
      </aside>
    </div>
  </div>;
}

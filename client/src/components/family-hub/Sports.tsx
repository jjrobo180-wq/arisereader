// Sports (a Todo Super App plugin in every hub; shared/todoSports.ts, shared/sportsFeed.ts, server/todoSports.ts),
// remade Dec 29, 2026 (the owner: "better rival espn, i want replays, chances, player info, trades, i mean EVERYTHING
// - as well as notifications"; every feature free). Scores for any day, a full page for each game (win chances, odds,
// box score, play-by-play, highlight videos, injuries), standings, news, trades and injuries, team and player pages,
// and notifications for the teams followed. Drawn flat and dense like a sports desk, on the Quiet look's colors, so
// night mode follows the hub. The pages for one game, team or player are in SportsPages.tsx.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Bell, ChevronLeft, ChevronRight, Play as PlayIcon, Plus, Search, Star, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import {
  ALERT_KINDS, SPORTS_LEAGUES, STARTER_TODOS, addDays, cleanSports, defaultAlerts, isFollowed, leagueOf, leaguesFor, localDay,
  nextGameLabel, statusWords, toggleTeam, ymd, type Game, type SportsAlerts, type SportsData, type SportsTeam,
} from "@shared/todoSports";
import type { InjuryRow, Move, StandingGroup, Story, Video } from "@shared/sportsFeed";
import { QpButton, QpChips, QpHead, QpPage, QpSheet, QpSwitch, QpTabs } from "../quiet-plugin/QuietKit";
import type { SectionProps } from "./ui";
import { GamePage, PlayerPage, TeamPage, Logo, openLink, type Open } from "./SportsPages";
import "./sports.css";

export type SportsEvent = { title: string; date: string; time: string; end: string; location: string; notes: string };
type Props = {
  data: SportsData;
  setData: (fn: (d: SportsData) => SportsData) => void;
  addEvent: (e: SportsEvent) => void;
  today: string;
  makeId: () => string;
  say: (message: string) => void;
};

/** LifeHub and FamilyHub: the plugin's data lives in the family, and games go on the Sports & activities calendar. */
export function lifeSportsProps(p: SectionProps): Props {
  return {
    data: cleanSports(p.family.sports), today: p.today, makeId: p.makeId, say: p.say,
    setData: (fn) => p.setFamily((f) => ({ ...f, sports: fn(cleanSports(f.sports)) })),
    addEvent: (e) => p.setFamily((f) => ({
      ...f, events: [...f.events, {
        id: p.makeId(), title: e.title, date: e.date, time: e.time, endTime: e.end,
        calendarId: f.calendars.some((c) => c.id === "activities") ? "activities" : f.calendars[0]?.id ?? "family",
        memberIds: [], location: e.location, notes: e.notes, repeat: "none",
      }],
    })),
  };
}

export const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; } })();
type View = "scores" | "teams" | "standings" | "news" | "moves" | "alerts";
const VIEWS: { id: View; label: string }[] = [
  { id: "scores", label: "Scores" }, { id: "teams", label: "My teams" }, { id: "standings", label: "Standings" },
  { id: "news", label: "News" }, { id: "moves", label: "Trades & injuries" }, { id: "alerts", label: "Alerts" },
];
const hhmm = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

export function useSportsApi() {
  const { token } = useAuth();
  return useCallback(async <T,>(path: string, signal?: AbortSignal, init?: RequestInit): Promise<T> => {
    const r = await fetch(`${API_BASE}/api/arise-todo/sports${path}`, { ...init, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.body ? { "Content-Type": "application/json" } : {}) }, signal });
    const b = await r.json().catch(() => null);
    if (!r.ok) throw new Error(b?.message || "Sports can't be reached right now.");
    return b as T;
  }, [token]);
}

/** One feed, read on open and again every `pollMs` while the page is in view (0: once). */
export function useFeed<T>(path: string | null, pollMs = 0) {
  const api = useSportsApi();
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string }>({ path: null, data: null, error: "" });
  const load = useCallback(async (signal?: AbortSignal) => {
    if (!path) return;
    try { const d = await api<T>(path, signal); setState({ path, data: d, error: "" }); }
    catch (e: any) { if (e?.name !== "AbortError") setState((s) => ({ path, data: s.path === path ? s.data : null, error: e?.message || "Sports can't be reached right now." })); }
  }, [api, path]);
  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);
  useEffect(() => {
    if (!pollMs || !path) return;
    const t = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, pollMs);
    return () => window.clearInterval(t);
  }, [pollMs, path, load]);
  const fresh = state.path === path;
  return { data: fresh ? state.data : null, error: fresh ? state.error : "", loading: !!path && (!fresh || (!state.data && !state.error)), reload: load };
}

export default function Sports({ data, setData, addEvent, today, makeId, say }: Props) {
  const api = useSportsApi();
  const [view, setView] = useState<View>("scores");
  const [stack, setStack] = useState<Open[]>([]);
  const [follow, setFollow] = useState(false);
  const open = useCallback((o: Open) => { setStack((s) => [...s, o].slice(-12)); window.scrollTo?.({ top: 0 }); }, []);
  const back = () => setStack((s) => s.slice(0, -1));
  const alerts = data.alerts ?? defaultAlerts();
  const myLeagues = useMemo(() => leaguesFor(data), [data]);

  // First visit: a few to-dos to start from, which can be ticked or removed like any other.
  useEffect(() => {
    if (!data.seeded) setData((d) => (d.seeded ? d : { ...d, seeded: true, todos: d.todos.length ? d.todos : STARTER_TODOS.map((title) => ({ id: makeId(), title, done: false })) }));
  }, [data.seeded, setData, makeId]);

  // A tapped notification opens its game ("#/lifehub?go=sports&game=nba:401910208").
  useEffect(() => {
    const m = window.location.hash.match(/[?&]game=([a-z]+):(\d{1,14})/);
    if (m && leagueOf(m[1])) open({ kind: "game", league: m[1], id: m[2] });
  }, [open]);

  // The server keeps each person's teams and alert choices, so notifications reach their phone.
  const teamSig = data.teams.map((t) => `${t.league}:${t.id}`).join(",") + JSON.stringify(alerts);
  const saved = useRef("");
  useEffect(() => {
    if (saved.current === teamSig) return;
    const first = saved.current === "";
    saved.current = teamSig;
    if (first && !alerts.on) return;
    const t = window.setTimeout(() => {
      api("/alerts", undefined, { method: "PUT", body: JSON.stringify({ teams: data.teams.map((x) => ({ league: x.league, id: x.id })), alerts }) }).catch(() => {});
    }, 800);
    return () => window.clearTimeout(t);
  }, [teamSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const page = stack[stack.length - 1];
  const onToggleTeam = (t: SportsTeam) => setData((d) => toggleTeam(d, t));

  return <QpPage className="sp" testId="sports">
    {page ? <>
      <button type="button" className="sp-back" onClick={back} data-testid="sports-back"><ChevronLeft size={16} /> Back</button>
      {page.kind === "game" ? <GamePage key={page.league + page.id} league={page.league} id={page.id} open={open} data={data} />
        : page.kind === "team" ? <TeamPage key={page.league + page.id} league={page.league} id={page.id} open={open} data={data} onToggle={onToggleTeam} />
        : <PlayerPage key={page.league + page.id} league={page.league} id={page.id} open={open} />}
    </> : <>
      <QpHead trail="Plugins / Sports" title="Sports"
        sub="Live scores, win chances, box scores, highlights, standings, trades and injuries."
        actions={<>
          <QpButton onClick={() => setFollow(true)} testId="sports-follow">Follow a team</QpButton>
          <QpButton kind={alerts.on ? "" : "main"} onClick={() => setView("alerts")} testId="sports-alerts-btn"><Bell size={14} style={{ marginRight: 6, verticalAlign: -2 }} />{alerts.on ? "Alerts on" : "Turn on alerts"}</QpButton>
        </>} />
      <QpTabs label="Sports views" value={view} onChange={setView} tabs={VIEWS.map((v) => ({ id: v.id, label: v.label, testId: `sports-tab-${v.id}` }))} />
      {view === "scores" && <Scores data={data} today={today} open={open} />}
      {view === "teams" && <MyTeams data={data} setData={setData} today={today} open={open} addEvent={addEvent} say={say} makeId={makeId} onFollow={() => setFollow(true)} />}
      {view === "standings" && <Standings data={data} leagues={myLeagues} open={open} />}
      {view === "news" && <News leagues={myLeagues} />}
      {view === "moves" && <Moves data={data} leagues={myLeagues} open={open} />}
      {view === "alerts" && <Alerts data={data} alerts={alerts} setAlerts={(a) => setData((d) => ({ ...d, alerts: a }))} onFollow={() => setFollow(true)} />}
    </>}
    {follow && <FollowSheet data={data} onToggle={onToggleTeam} onClose={() => setFollow(false)} />}
  </QpPage>;
}

// ---------- Scores ----------
function dayLabel(day: string, today: string) {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  if (day === addDays(today, 1)) return "Tomorrow";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
}

function Scores({ data, today, open }: { data: SportsData; today: string; open: (o: Open) => void }) {
  const [day, setDay] = useState(today);
  const [league, setLeague] = useState<string>("mine");
  const [mineOnly, setMineOnly] = useState(false);
  const leagues = league === "mine" ? leaguesFor(data) : [league];
  // ESPN's days are US Eastern: read a day on each side and keep the games on the person's own day.
  const dates = `${ymd(addDays(day, -1))}-${ymd(addDays(day, 1))}`;
  const feed = useFeed<{ games: Game[]; stale?: boolean }>(`/games?leagues=${leagues.join(",")}&dates=${dates}${day === today ? "&live=1" : ""}`, day === today ? 20_000 : 0);
  const games = useMemo(() => {
    const seen = new Set<string>();
    const rank = { in: 0, pre: 1, post: 2 } as const;
    return (feed.data?.games ?? []).filter((g) => localDay(g.start, TZ) === day && !seen.has(g.league + g.id) && (seen.add(g.league + g.id), true))
      .filter((g) => !mineOnly || isFollowed(data, g.league, g.home.id) || isFollowed(data, g.league, g.away.id))
      .sort((x, y) => rank[x.state] - rank[y.state] || x.start.localeCompare(y.start));
  }, [feed.data, day, mineOnly, data]);
  const byLeague = useMemo(() => {
    const m = new Map<string, Game[]>();
    for (const g of games) m.set(g.league, [...(m.get(g.league) ?? []), g]);
    return Array.from(m.entries());
  }, [games]);
  const days = Array.from({ length: 15 }, (_, i) => addDays(day, i - 7));
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { strip.current?.querySelector<HTMLElement>("[aria-current='date']")?.scrollIntoView?.({ inline: "center", block: "nearest" }); }, [day]);
  const live = games.filter((g) => g.state === "in").length;

  return <div className="sp-stack">
    <div className="sp-filters">
      <QpChips scroll label="League" value={league} onChange={setLeague} options={[["mine", data.teams.length ? "My leagues" : "Top leagues"], ...SPORTS_LEAGUES.map((l) => [l.id, l.name] as [string, string])]} />
      {data.teams.length > 0 && <label className="sp-check"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> Only my teams</label>}
    </div>
    <div className="sp-days" ref={strip} role="tablist" aria-label="Day">
      <button type="button" className="sp-day-arrow" aria-label="Earlier" onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={16} /></button>
      {days.map((d) => <button key={d} type="button" role="tab" aria-selected={d === day} aria-current={d === day ? "date" : undefined} className={`sp-day ${d === day ? "is-on" : ""}`} onClick={() => setDay(d)}>
        <span>{d === today ? "Today" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" })}</span>
        <b>{new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })}</b>
      </button>)}
      <button type="button" className="sp-day-arrow" aria-label="Later" onClick={() => setDay(addDays(day, 1))}><ChevronRight size={16} /></button>
    </div>
    <div className="sp-bar-line">
      <h2 className="sp-h2">{dayLabel(day, today)}</h2>
      <span className="sp-count">{games.length} {games.length === 1 ? "game" : "games"}{live ? ` · ${live} live` : ""}</span>
    </div>
    {feed.data?.stale && <p className="sp-stale">Showing the last scores read. Live scores will come back in a moment.</p>}
    {feed.loading && !feed.data ? <Skeleton rows={6} />
      : feed.error && !games.length ? <Empty title="Scores can't be reached">{feed.error}</Empty>
      : !games.length ? <Empty title={`No games ${day === today ? "today" : "this day"}`}>{mineOnly ? "None of your teams play this day." : "Try another day or league."}</Empty>
      : byLeague.map(([l, list]) => <section key={l} className="sp-board" data-testid="sports-list">
        <header className="sp-board-head"><b>{leagueOf(l)?.name}</b><span>{leagueOf(l)?.sport}</span></header>
        <div className="sp-cards">{list.map((g) => <ScoreCard key={g.id} g={g} data={data} onOpen={() => open({ kind: "game", league: g.league, id: g.id })} />)}</div>
      </section>)}
  </div>;
}

export function ScoreCard({ g, data, onOpen }: { g: Game; data?: SportsData; onOpen: () => void }) {
  const scored = g.state !== "pre" && g.away.score !== "";
  const a = Number(g.away.score), h = Number(g.home.score);
  const row = (t: Game["home"], win: boolean) => <div className={`sp-sc-row ${scored && g.state === "post" && !win ? "is-lose" : ""}`}>
    <Logo src={t.logo} abbr={t.abbr} />
    <span className="sp-sc-name">{t.short}{data && isFollowed(data, g.league, t.id) && <Star size={11} className="sp-star" aria-label="Following" />}</span>
    <span className="sp-sc-rec">{t.record}</span>
    <span className="sp-sc-pts">{scored ? t.score : ""}</span>
  </div>;
  return <button type="button" className={`sp-sc ${g.state === "in" ? "is-live" : ""}`} onClick={onOpen} data-testid="sports-game">
    <div className="sp-sc-top">
      <span className={`sp-sc-status ${g.state === "in" ? "is-live" : ""}`}>{g.state === "in" && <i className="sp-live-dot" />}{statusWords(g, "today", TZ)}</span>
      {g.tv && <span className="sp-sc-tv">{g.tv}</span>}
    </div>
    {row(g.away, scored && a > h)}
    {row(g.home, scored && h > a)}
    {g.note && <div className="sp-sc-note">{g.note}</div>}
  </button>;
}

// ---------- My teams (and the to-dos for the next game) ----------
function MyTeams({ data, setData, today, open, addEvent, say, makeId, onFollow }: { data: SportsData; setData: Props["setData"]; today: string; open: (o: Open) => void; addEvent: Props["addEvent"]; say: Props["say"]; makeId: () => string; onFollow: () => void }) {
  const leagues = leaguesFor(data);
  const feed = useFeed<{ games: Game[] }>(data.teams.length ? `/games?leagues=${leagues.join(",")}&dates=${ymd(addDays(today, -7))}-${ymd(addDays(today, 8))}` : null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const games = feed.data?.games ?? [];
  const mine = (t: SportsData["teams"][number]) => games.filter((g) => g.league === t.league && (g.home.id === t.id || g.away.id === t.id)).sort((x, y) => x.start.localeCompare(y.start));
  const nextAll = games.filter((g) => g.state !== "post" && data.teams.some((t) => t.league === g.league && (t.id === g.home.id || t.id === g.away.id))).sort((x, y) => x.start.localeCompare(y.start));
  const next = nextAll[0] ?? null;

  const addToCalendar = () => {
    if (!next) { say(data.teams.length ? "No game coming up this week." : "Follow a team to add its games to your calendar."); return; }
    const d = new Date(next.start), end = new Date(d.getTime() + 3 * 3600_000);
    addEvent({ title: `${next.away.short} at ${next.home.short}`, date: localDay(next.start, TZ), time: hhmm(d), end: hhmm(end), location: next.venue, notes: leagueOf(next.league)?.name ?? "" });
    say(`${next.away.short} at ${next.home.short} is on your calendar.`);
  };
  const done = data.todos.filter((t) => t.done).length;
  const toggle = (id: string) => setData((d) => ({ ...d, todos: d.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }));
  const removeTodo = (id: string) => setData((d) => ({ ...d, todos: d.todos.filter((t) => t.id !== id) }));
  const addTodo = (e: FormEvent) => {
    e.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setData((d) => ({ ...d, todos: [...d.todos, { id: makeId(), title: title.slice(0, 120), done: false }].slice(0, 30) }));
    setDraft(""); setAdding(false);
  };

  return <div className="sp-split">
    <div className="sp-stack">
      {!data.teams.length ? <Empty title="No teams yet" action={<QpButton kind="main" onClick={onFollow}>Follow a team</QpButton>}>Follow your teams to see their games first, get alerts, and keep their news in one place.</Empty>
        : <div className="sp-table" data-testid="sports-list">
          {data.teams.map((t) => {
            const list = mine(t), last = [...list].reverse().find((g) => g.state === "post"), up = list.find((g) => g.state !== "post");
            const side = (g: Game) => (g.home.id === t.id ? g.home : g.away), other = (g: Game) => (g.home.id === t.id ? g.away : g.home);
            const rec = list.map(side).find((x) => x.record)?.record ?? "";
            const logo = list.map(side).find((x) => x.logo)?.logo ?? "";
            const res = last ? `${Number(side(last).score) > Number(other(last).score) ? "W" : Number(side(last).score) < Number(other(last).score) ? "L" : "T"} ${side(last).score}-${other(last).score} ${last.home.id === t.id ? "vs" : "at"} ${other(last).abbr}` : "";
            const nx = up ? `${up.state === "in" ? "Live" : statusWords(up, "schedule", TZ)} ${up.home.id === t.id ? "vs" : "at"} ${other(up).abbr}` : "";
            return <button type="button" key={t.league + t.id} className="sp-trow" onClick={() => open({ kind: "team", league: t.league, id: t.id })}>
              <Logo src={logo} abbr={t.short.slice(0, 3)} size={28} />
              <span className="sp-trow-main"><b>{t.name}</b><small>{leagueOf(t.league)?.name}{rec ? ` · ${rec}` : ""}</small></span>
              <span className="sp-trow-col"><small>Last</small>{res || "—"}</span>
              <span className="sp-trow-col"><small>Next</small>{nx || "—"}</span>
              <ChevronRight size={16} className="sp-chev" />
            </button>;
          })}
        </div>}
    </div>
    <aside className="sp-stack">
      <div className="sp-panel sp-todos" data-testid="sports-todos">
        <div className="sp-bar-line"><h2 className="sp-h3">{nextGameLabel(next, today, TZ)}</h2><span className="sp-count">{done} of {data.todos.length}</span></div>
        {data.todos.map((t) => <label key={t.id} className={`sp-todo ${t.done ? "is-done" : ""}`}>
          <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} />
          <span>{t.title}</span>
          <button type="button" className="sp-x" aria-label={`Remove ${t.title}`} onClick={(e) => { e.preventDefault(); removeTodo(t.id); }}><X size={14} /></button>
        </label>)}
        {adding ? <form className="sp-add" onSubmit={addTodo}>
          <input className="qp-field" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} placeholder="What needs doing?" aria-label="New to-do" onBlur={() => { if (!draft.trim()) setAdding(false); }} />
          <QpButton type="submit" kind="main" disabled={!draft.trim()}>Add</QpButton>
        </form> : <button type="button" className="sp-link" onClick={() => setAdding(true)} data-testid="sports-new-todo"><Plus size={14} /> New to-do</button>}
        <QpButton onClick={addToCalendar} testId="sports-calendar">Add next game to calendar</QpButton>
      </div>
    </aside>
  </div>;
}

// ---------- Standings ----------
function LeaguePick({ leagues, value, onChange }: { leagues: string[]; value: string; onChange: (l: string) => void }) {
  const all = Array.from(new Set([...leagues, ...SPORTS_LEAGUES.map((l) => l.id)]));
  return <QpChips scroll label="League" value={value} onChange={onChange} options={all.map((id) => [id, leagueOf(id)?.name ?? id] as [string, string])} />;
}

function Standings({ data, leagues, open }: { data: SportsData; leagues: string[]; open: (o: Open) => void }) {
  const [league, setLeague] = useState(leagues[0] ?? "nfl");
  const feed = useFeed<{ groups: StandingGroup[] }>(`/standings?league=${league}`);
  const groups = feed.data?.groups ?? [];
  return <div className="sp-stack">
    <LeaguePick leagues={leagues} value={league} onChange={setLeague} />
    {feed.loading ? <Skeleton rows={10} /> : feed.error ? <Empty title="Standings can't be reached">{feed.error}</Empty>
      : !groups.length ? <Empty title="No standings yet">The season hasn't started, or this league has none.</Empty>
      : groups.map((g) => <section key={g.name} className="sp-panel sp-flush">
        <h3 className="sp-panel-h">{g.name}</h3>
        <div className="sp-scroll"><table className="sp-grid-t">
          <thead><tr><th className="sp-t-team">Team</th>{g.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
          <tbody>{g.rows.map((r, i) => <tr key={r.teamId} className={isFollowed(data, league, r.teamId) ? "is-mine" : ""}>
            <td className="sp-t-team"><button type="button" onClick={() => open({ kind: "team", league, id: r.teamId })}><span className="sp-rank">{r.seed || i + 1}</span><Logo src={r.logo} abbr={r.abbr} size={18} /><span className="sp-t-name">{r.name}</span><span className="sp-t-abbr">{r.abbr}</span></button></td>
            {g.columns.map((c) => <td key={c.key}>{r.values[c.key] || "—"}</td>)}
          </tr>)}</tbody>
        </table></div>
      </section>)}
  </div>;
}

// ---------- News ----------
function News({ leagues }: { leagues: string[] }) {
  const [league, setLeague] = useState("mine");
  const ls = league === "mine" ? leagues : [league];
  const feed = useFeed<{ stories: (Story & { league: string })[] }>(`/news?leagues=${ls.join(",")}`, 5 * 60_000);
  const items = feed.data?.stories ?? [];
  return <div className="sp-stack">
    <QpChips scroll label="League" value={league} onChange={setLeague} options={[["mine", "My leagues"], ...SPORTS_LEAGUES.map((l) => [l.id, l.name] as [string, string])]} />
    {feed.loading ? <Skeleton rows={6} /> : feed.error ? <Empty title="News can't be reached">{feed.error}</Empty>
      : !items.length ? <Empty title="No news right now" />
      : <div className="sp-news">{items.map((n, i) => <StoryRow key={n.id + i} n={n} lead={i === 0} league={n.league} />)}</div>}
  </div>;
}

export function StoryRow({ n, lead, league }: { n: Story; lead?: boolean; league?: string }) {
  if (n.video) return <VideoStory n={n} lead={lead} league={league} />;
  const ago = timeAgo(n.published);
  const body = <>
    {n.image && <span className="sp-story-img" style={{ backgroundImage: `url("${n.image}")` }}>{n.video && <span className="sp-play-tag">Video</span>}</span>}
    <span className="sp-story-txt">
      <small>{[league && leagueOf(league)?.name, ago].filter(Boolean).join(" · ")}</small>
      <b>{n.headline}</b>
      {n.description && <span>{n.description}</span>}
    </span>
  </>;
  return n.url ? <a className={`sp-story ${lead ? "is-lead" : ""}`} href={n.url} target="_blank" rel="noreferrer" onClick={(e) => { e.preventDefault(); openLink(n.url); }}>{body}</a>
    : <div className={`sp-story ${lead ? "is-lead" : ""}`}>{body}</div>;
}

/** A news video plays right here, never in ESPN's app or site. */
function VideoStory({ n, lead, league }: { n: Story; lead?: boolean; league?: string }) {
  const [on, setOn] = useState(false);
  const clip = useFeed<{ video: Video | null }>(on && /^\d+$/.test(n.id) ? `/clip?id=${n.id}` : null);
  const v = clip.data?.video;
  return <div className={`sp-story is-vid ${lead ? "is-lead" : ""}`} data-testid="sports-video-story">
    {on && v ? <video className="sp-story-video" src={v.mp4 || undefined} poster={v.thumb || n.image || undefined} controls autoPlay playsInline preload="metadata">
      {v.hls && <source src={v.hls} type="application/x-mpegURL" />}
    </video> : <button type="button" className="sp-story-img" style={n.image ? { backgroundImage: `url("${n.image}")` } : undefined} onClick={() => setOn(true)} aria-label={`Play ${n.headline}`}>
      <span className="sp-video-play"><PlayIcon size={16} fill="currentColor" /></span>
    </button>}
    <button type="button" className="sp-story-txt" onClick={() => setOn(true)}>
      <small>{[league && leagueOf(league)?.name, timeAgo(n.published)].filter(Boolean).join(" · ")}</small>
      <b>{n.headline}</b>
      {on && clip.loading ? <span>Loading the video…</span> : on && !v ? <span>This video can't be played here.</span> : n.description && n.description !== n.headline && <span>{n.description}</span>}
    </button>
  </div>;
}

export function timeAgo(iso: string) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m}m ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)}h ago`;
  return new Date(t).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });
}

// ---------- Trades & injuries ----------
function Moves({ data, leagues, open }: { data: SportsData; leagues: string[]; open: (o: Open) => void }) {
  const [league, setLeague] = useState(leagues[0] ?? "nfl");
  const [mineOnly, setMineOnly] = useState(data.teams.length > 0);
  const feed = useFeed<{ moves: Move[]; injuries: { teamId: string; team: string; items: InjuryRow[] }[] }>(`/moves?league=${league}`, 5 * 60_000);
  const mine = (teamId: string) => !mineOnly || isFollowed(data, league, teamId);
  const moves = (feed.data?.moves ?? []).filter((m) => mine(m.teamId));
  const inj = (feed.data?.injuries ?? []).filter((t) => mine(t.teamId));
  const hasMine = data.teams.some((t) => t.league === league);
  return <div className="sp-stack">
    <div className="sp-filters">
      <LeaguePick leagues={leagues} value={league} onChange={setLeague} />
      {hasMine && <label className="sp-check"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> Only my teams</label>}
    </div>
    {feed.loading ? <Skeleton rows={8} /> : feed.error ? <Empty title="Can't be reached">{feed.error}</Empty> : <div className="sp-split is-even">
      <section className="sp-panel sp-flush">
        <h3 className="sp-panel-h">Trades and signings</h3>
        {!moves.length ? <p className="sp-muted sp-pad">No moves {mineOnly && hasMine ? "by your teams " : ""}lately.</p>
          : moves.map((m, i) => <button type="button" key={i} className="sp-move" onClick={() => m.teamId && open({ kind: "team", league, id: m.teamId })}>
            <Logo src={m.logo} abbr={m.abbr} size={22} />
            <span><small>{m.team} · {fmtDate(m.date)}</small>{m.description}</span>
          </button>)}
      </section>
      <section className="sp-panel sp-flush">
        <h3 className="sp-panel-h">Injury report</h3>
        {!inj.length ? <p className="sp-muted sp-pad">No injuries listed.</p>
          : inj.map((t) => <div key={t.teamId} className="sp-inj-team">
            <button type="button" className="sp-inj-name" onClick={() => open({ kind: "team", league, id: t.teamId })}>{t.team}</button>
            {t.items.map((i) => <InjuryLine key={i.name + i.status} i={i} onOpen={i.athleteId ? () => open({ kind: "player", league, id: i.athleteId }) : undefined} />)}
          </div>)}
      </section>
    </div>}
  </div>;
}

export function InjuryLine({ i, onOpen }: { i: InjuryRow; onOpen?: () => void }) {
  const tone = /out|injured reserve|ir\b/i.test(i.status) ? "bad" : /doubt|question|day/i.test(i.status) ? "warn" : "";
  return <div className="sp-inj">
    <span className={`sp-inj-status ${tone}`}>{i.status}</span>
    <span className="sp-inj-body">{onOpen ? <button type="button" onClick={onOpen}><b>{i.name}</b></button> : <b>{i.name}</b>}{i.pos && <small> {i.pos}</small>}{i.detail && <span>{i.detail}</span>}</span>
    <small className="sp-inj-date">{fmtDate(i.date)}</small>
  </div>;
}

export const fmtDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" }); };

// ---------- Alerts ----------
function Alerts({ data, alerts, setAlerts, onFollow }: { data: SportsData; alerts: SportsAlerts; setAlerts: (a: SportsAlerts) => void; onFollow: () => void }) {
  return <div className="sp-split">
    <section className="sp-panel" data-testid="sports-alerts">
      <div className="sp-alert-main">
        <span><b>Notifications for my teams</b><small>Sent to this phone and your other devices that have notifications on.</small></span>
        <QpSwitch on={alerts.on} onChange={(on) => setAlerts({ ...alerts, on })} label="Notifications for my teams" testId="sports-alerts-on" />
      </div>
      {ALERT_KINDS.map((k) => <div key={k.id} className={`sp-alert-row ${alerts.on ? "" : "is-off"}`}>
        <span><b>{k.label}</b><small>{k.sub}</small></span>
        <QpSwitch on={alerts[k.id]} onChange={(v) => setAlerts({ ...alerts, [k.id]: v })} label={k.label} />
      </div>)}
      <p className="sp-muted sp-small">Turn on notifications for Todo Super App in your phone's Settings if they're off. Alerts follow the teams below.</p>
    </section>
    <aside className="sp-panel">
      <div className="sp-bar-line"><h3 className="sp-h3">Teams you follow</h3><span className="sp-count">{data.teams.length}</span></div>
      {data.teams.length ? data.teams.map((t) => <div key={t.league + t.id} className="sp-follow-line"><b>{t.name}</b><small>{leagueOf(t.league)?.name}</small></div>)
        : <p className="sp-muted">None yet.</p>}
      <QpButton onClick={onFollow}>Follow a team</QpButton>
    </aside>
  </div>;
}

// ---------- shared bits ----------
export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="sp-empty"><b>{title}</b>{children && <span>{children}</span>}{action && <div style={{ marginTop: 12 }}>{action}</div>}</div>;
}
export function Skeleton({ rows }: { rows: number }) {
  return <div className="sp-skel" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <span key={i} style={{ width: `${70 + ((i * 37) % 30)}%` }} />)}</div>;
}

function FollowSheet({ data, onToggle, onClose }: { data: SportsData; onToggle: (t: SportsTeam) => void; onClose: () => void }) {
  const [league, setLeague] = useState(data.teams[0]?.league ?? "nfl");
  const [q, setQ] = useState("");
  const feed = useFeed<{ teams: SportsTeam[] }>(`/teams?league=${league}`);
  const shown = (feed.data?.teams ?? []).filter((t) => !q.trim() || `${t.name} ${t.abbr}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <QpSheet title="Follow a team" onClose={onClose} testId="sports-follow-sheet">
    <QpChips scroll label="League" value={league} onChange={(v) => { setLeague(v); setQ(""); }} options={SPORTS_LEAGUES.map((l) => [l.id, l.name])} />
    <label className="sp-search">
      <Search size={16} aria-hidden="true" />
      <input className="qp-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams" aria-label="Search teams" />
    </label>
    {feed.error ? <p className="qp-note">{feed.error}</p> : !feed.data ? <p className="qp-note">Loading teams…</p> : !shown.length ? <p className="qp-note">No team by that name.</p>
      : <div>{shown.map((t) => { const on = isFollowed(data, t.league, t.id); return <div key={t.id} className="sp-team">
        <span className="sp-team-dot" style={t.color ? { background: t.color } : undefined} aria-hidden="true" />
        <span>{t.name}</span>
        <QpButton kind={on ? "" : "main"} onClick={() => onToggle(t)} label={`${on ? "Unfollow" : "Follow"} ${t.name}`}>{on ? "Following" : "Follow"}</QpButton>
      </div>; })}</div>}
  </QpSheet>;
}

// Sports (a Todo Super App plugin in every hub; shared/todoSports.ts, server/todoSports.ts): the teams you follow,
// today's games with live scores, the week ahead, recent results, and a to-do list for the next game. Drawn in
// Todo Super App's new look (components/quiet-plugin) to the Dec 16, 2026 design, on a computer and on a phone.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Plus, Search, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import {
  SPORTS_LEAGUES, STARTER_TODOS, cleanSports, gameProgress, gamesFor, isFollowed, leagueOf, leaguesFor, liveGame, localDay,
  nextGameLabel, statusWords, todayHeading, toggleTeam, viewDates, type Game, type SportsData, type SportsTeam, type SportsView,
} from "@shared/todoSports";
import { QpButton, QpChips, QpHead, QpIconButton, QpPage, QpSheet, QpTabs } from "../quiet-plugin/QuietKit";
import type { SectionProps } from "./ui";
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

const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; } })();
const VIEWS: { id: SportsView; label: string }[] = [
  { id: "today", label: "Today" }, { id: "schedule", label: "Schedule" }, { id: "results", label: "Results" }, { id: "teams", label: "My teams" },
];
const hhmm = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

function useSportsApi() {
  const { token } = useAuth();
  return useCallback(async <T,>(path: string, signal?: AbortSignal): Promise<T> => {
    const r = await fetch(`${API_BASE}/api/arise-todo/sports${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal });
    const b = await r.json().catch(() => null);
    if (!r.ok) throw new Error(b?.message || "Scores can't be reached right now.");
    return b as T;
  }, [token]);
}

type Loaded = { games: Game[]; stale?: boolean; at: number };

export default function Sports({ data, setData, addEvent, today, makeId, say }: Props) {
  const api = useSportsApi();
  const [view, setView] = useState<SportsView>("today");
  const [got, setGot] = useState<Record<string, Loaded>>({});
  const [error, setError] = useState("");
  const [follow, setFollow] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const leagues = useMemo(() => leaguesFor(data).join(","), [data]);

  // First visit: a few to-dos to start from, which can be ticked or removed like any other.
  useEffect(() => {
    if (!data.seeded) setData((d) => (d.seeded ? d : { ...d, seeded: true, todos: d.todos.length ? d.todos : STARTER_TODOS.map((title) => ({ id: makeId(), title, done: false })) }));
  }, [data.seeded, setData, makeId]);

  const load = useCallback(async (v: "today" | "schedule" | "results", signal?: AbortSignal) => {
    const key = `${v}:${leagues}:${today}`;
    try {
      const b = await api<{ games: Game[]; stale?: boolean }>(`/games?leagues=${leagues}&dates=${viewDates(v, today)}${v === "today" ? "&live=1" : ""}`, signal);
      setGot((g) => ({ ...g, [key]: { games: b.games, stale: b.stale, at: Date.now() } }));
      setError("");
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(e?.message || "Scores can't be reached right now.");
    }
  }, [api, leagues, today]);

  // Today and the week ahead are always read (the to-do list and the calendar button need the next game).
  useEffect(() => {
    const c = new AbortController();
    load("today", c.signal); load("schedule", c.signal);
    if (view === "results") load("results", c.signal);
    return () => c.abort();
  }, [load, view]);

  const todayGames = got[`today:${leagues}:${today}`]?.games;
  const anyLive = !!todayGames?.some((g) => g.state === "in");
  // Live scores: every 30 seconds while a game is on and the page is in view.
  const timer = useRef<number>();
  useEffect(() => {
    if (!anyLive) return;
    const tick = () => { if (document.visibilityState === "visible") load("today"); };
    timer.current = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer.current);
  }, [anyLive, load]);

  const pick = (v: "today" | "schedule" | "results") => got[`${v}:${leagues}:${today}`]?.games;
  const today_ = useMemo(() => gamesFor("today", pick("today") ?? [], data.teams, today, TZ), [got, data.teams, today, leagues]);
  const week = useMemo(() => gamesFor("schedule", pick("schedule") ?? [], data.teams, today, TZ), [got, data.teams, today, leagues]);
  const results = useMemo(() => gamesFor("results", pick("results") ?? [], data.teams, today, TZ), [got, data.teams, today, leagues]);
  const live = liveGame(today_);
  const next = today_.find((g) => g.state === "pre") ?? week[0] ?? null;
  const loading = view === "teams" ? false : pick(view) === undefined && !error;
  const stale = got[`${view === "teams" ? "today" : view}:${leagues}:${today}`]?.stale;
  const list = view === "today" ? today_ : view === "schedule" ? week : results;

  const teamRows = data.teams.map((t) => {
    const all = [...today_, ...week, ...results].filter((g) => g.league === t.league && (g.home.id === t.id || g.away.id === t.id));
    const side = (g: Game) => (g.home.id === t.id ? g.home : g.away);
    const rec = all.map(side).find((s) => s.record)?.record ?? "";
    const up = [...today_, ...week].find((g) => g.state !== "post" && (g.home.id === t.id || g.away.id === t.id));
    const vs = up ? (up.home.id === t.id ? `vs ${up.away.short}` : `at ${up.home.short}`) : "";
    const when = up ? (localDay(up.start, TZ) === today ? "today" : new Date(up.start).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" })) : "";
    return { ...t, rec, sub: up ? `Next: ${vs}, ${when}` : "No game this week" };
  });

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

  const heading = view === "today" ? todayHeading(today) : view === "teams" ? "Following" : view === "schedule" ? "Schedule" : "Results";
  const count = view === "teams" ? `${data.teams.length} ${data.teams.length === 1 ? "team" : "teams"}` : `${list.length} ${list.length === 1 ? "game" : "games"}`;

  return <QpPage className="sp" testId="sports">
    <QpHead trail="Plugins / Sports" title="Sports"
      sub="Your teams, today's games and what to get done before tip-off."
      actions={<>
        <QpButton onClick={() => setFollow(true)} testId="sports-follow">Follow a team</QpButton>
        <QpButton kind="main" onClick={addToCalendar} testId="sports-calendar">Add game to calendar</QpButton>
      </>} />
    <QpTabs label="Sports views" value={view} onChange={setView} tabs={VIEWS.map((v) => ({ id: v.id, label: v.label, testId: `sports-tab-${v.id}` }))} />
    {stale && <p className="sp-stale">Showing the last scores read. Live scores will come back in a moment.</p>}

    <div className="sp-grid">
      <section className="sp-col sp-section">
        <div className="sp-section">
          <div className="sp-list-head"><h2 className="sp-h2">{heading}</h2><span className="sp-count">{count}</span></div>
          <div className="sp-box sp-games" data-testid="sports-list">
            {view === "teams" ? (teamRows.length ? teamRows.map((t) => <div key={t.league + t.id} className="sp-game">
              <div className="sp-status"><b>{t.rec || "—"}</b><span className="sp-league-s">{leagueOf(t.league)?.sport}</span></div>
              <div className="sp-teams"><div className="sp-line"><span>{t.name}</span><span /></div><div className="sp-line"><span>{t.sub}</span><span /></div></div>
              <div className="sp-league">{leagueOf(t.league)?.sport}</div>
            </div>) : <div className="sp-empty"><b>No teams yet</b>Follow a team to see its games here first.<div style={{ marginTop: 12 }}><QpButton kind="main" onClick={() => setFollow(true)}>Follow a team</QpButton></div></div>)
              : loading ? <div className="sp-empty">Reading the scores…</div>
              : error && !list.length ? <div className="sp-empty"><b>Scores can't be reached</b>{error}</div>
              : !list.length ? <div className="sp-empty"><b>{view === "today" ? "No games today" : view === "schedule" ? "Nothing this week" : "No results this week"}</b>{data.teams.length ? "Your teams' games show here." : "Follow a team to see only its games."}</div>
              : list.map((g) => <GameRow key={g.league + g.id} g={g} view={view} />)}
          </div>
        </div>
      </section>

      <aside className="sp-col">
        {live && view === "today" && <LiveCard g={live} />}
        <div className="sp-box sp-todos" data-testid="sports-todos">
          <div className="sp-list-head"><h2 className="sp-h2">{nextGameLabel(next, today, TZ)}</h2><span className="sp-count">{done} of {data.todos.length}</span></div>
          {data.todos.map((t) => <label key={t.id} className={`sp-todo ${t.done ? "is-done" : ""}`}>
            <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} />
            <span>{t.title}</span>
            <button type="button" className="sp-x" aria-label={`Remove ${t.title}`} onClick={(e) => { e.preventDefault(); removeTodo(t.id); }}><X size={14} /></button>
          </label>)}
          {adding ? <form className="sp-add" onSubmit={addTodo}>
            <input className="qp-field" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} placeholder="What needs doing?" aria-label="New to-do" onBlur={() => { if (!draft.trim()) setAdding(false); }} />
            <QpButton type="submit" kind="main" disabled={!draft.trim()}>Add</QpButton>
          </form> : <button type="button" className="qp-btn is-plain sp-new" onClick={() => setAdding(true)} data-testid="sports-new-todo">+ New to-do</button>}
        </div>
      </aside>

      <div className="sp-bottom">
        <QpButton onClick={() => setAdding(true)}>New to-do</QpButton>
        <QpButton kind="main" onClick={addToCalendar}>Add game to calendar</QpButton>
      </div>
    </div>

    <div className="sp-mobile-plus" style={{ position: "absolute", top: 0, right: 0 }}>
      <QpIconButton onClick={() => setFollow(true)} label="Follow a team"><Plus size={20} /></QpIconButton>
    </div>
    {follow && <FollowSheet data={data} onToggle={(t) => setData((d) => toggleTeam(d, t))} onClose={() => setFollow(false)} />}
  </QpPage>;
}

function GameRow({ g, view }: { g: Game; view: SportsView }) {
  const scored = g.away.score !== "" && g.state !== "pre";
  const a = Number(g.away.score), h = Number(g.home.score);
  const sport = leagueOf(g.league)?.sport ?? "";
  return <div className="sp-game" data-testid="sports-game">
    <div className={`sp-status ${g.state === "in" ? "is-live" : ""}`}><b>{statusWords(g, view, TZ)}</b><span className="sp-league-s">{sport}</span></div>
    <div className="sp-teams">
      <div className={`sp-line ${scored && a > h ? "is-win" : ""}`}><span>{g.away.name}</span><span>{scored ? g.away.score : ""}</span></div>
      <div className={`sp-line ${scored && h > a ? "is-win" : ""}`}><span>{g.home.name}</span><span>{scored ? g.home.score : ""}</span></div>
    </div>
    <div className="sp-league">{sport}</div>
  </div>;
}

function LiveCard({ g }: { g: Game }) {
  return <div className="sp-box sp-live" data-testid="sports-live">
    <div className="sp-live-top"><span className="sp-dot" /><span className="sp-live-tag">Live · {statusWords(g, "today", TZ)}</span><span className="sp-live-league">{leagueOf(g.league)?.sport}</span></div>
    <div className="sp-score">
      <div><small>{g.away.short}</small><strong>{g.away.score || "0"}</strong></div>
      <div className="sp-dash">–</div>
      <div><small>{g.home.short}</small><strong>{g.home.score || "0"}</strong></div>
    </div>
    <div className="sp-progress"><span style={{ width: `${Math.round(gameProgress(g) * 100)}%` }} /></div>
    <div className="sp-live-note">{[g.detail, g.venue].filter(Boolean).join(" · ")}</div>
  </div>;
}

function FollowSheet({ data, onToggle, onClose }: { data: SportsData; onToggle: (t: SportsTeam) => void; onClose: () => void }) {
  const api = useSportsApi();
  const [league, setLeague] = useState(data.teams[0]?.league ?? "nfl");
  const [teams, setTeams] = useState<SportsTeam[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    setTeams(null); setError("");
    api<{ teams: SportsTeam[] }>(`/teams?league=${league}`, c.signal).then((b) => setTeams(b.teams)).catch((e) => { if (e?.name !== "AbortError") setError(e?.message || "Teams can't be reached right now."); });
    return () => c.abort();
  }, [api, league]);
  const shown = (teams ?? []).filter((t) => !q.trim() || `${t.name} ${t.abbr}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <QpSheet title="Follow a team" onClose={onClose} testId="sports-follow-sheet">
    <QpChips scroll label="League" value={league} onChange={(v) => { setLeague(v); setQ(""); }} options={SPORTS_LEAGUES.map((l) => [l.id, l.name])} />
    <label className="sp-search" style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }}>
      <Search size={16} style={{ position: "absolute", left: 12, color: "var(--q-muted)" }} aria-hidden="true" />
      <input className="qp-field" style={{ paddingLeft: 36 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search teams" aria-label="Search teams" />
    </label>
    {error ? <p className="qp-note">{error}</p> : !teams ? <p className="qp-note">Loading teams…</p> : !shown.length ? <p className="qp-note">No team by that name.</p>
      : <div>{shown.map((t) => { const on = isFollowed(data, t.league, t.id); return <div key={t.id} className="sp-team">
        <span className="sp-team-dot" style={t.color ? { background: t.color } : undefined} aria-hidden="true" />
        <span>{t.name}</span>
        <QpButton kind={on ? "" : "main"} onClick={() => onToggle(t)} label={`${on ? "Unfollow" : "Follow"} ${t.name}`}>{on ? "Following" : "Follow"}</QpButton>
      </div>; })}</div>}
  </QpSheet>;
}


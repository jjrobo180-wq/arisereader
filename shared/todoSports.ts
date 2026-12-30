// Sports (a Todo Super App plugin in every hub: LifeHub and FamilyHub section "sports", WorkHub tab "sports";
// client/src/components/family-hub/Sports.tsx, server/todoSports.ts): the teams you follow, today's games with live
// scores, the week ahead, recent results, and a short to-do list for the next game. Scores come from ESPN's public
// scoreboard feed, fetched and cached by the server; this file holds the leagues, the feed's parsing and the plugin's
// saved data (the teams followed and the to-dos), so the client, the server and the tests share one set of rules.

export type SportsLeague = { id: string; name: string; sport: string; path: string; periods: number; periodWord: string };

/** The leagues offered. `path` is ESPN's `{sport}/{league}`. */
export const SPORTS_LEAGUES: readonly SportsLeague[] = [
  { id: "nfl", name: "NFL", sport: "Football", path: "football/nfl", periods: 4, periodWord: "Q" },
  { id: "nba", name: "NBA", sport: "Basketball", path: "basketball/nba", periods: 4, periodWord: "Q" },
  { id: "mlb", name: "MLB", sport: "Baseball", path: "baseball/mlb", periods: 9, periodWord: "Inning" },
  { id: "nhl", name: "NHL", sport: "Hockey", path: "hockey/nhl", periods: 3, periodWord: "P" },
  { id: "wnba", name: "WNBA", sport: "Basketball", path: "basketball/wnba", periods: 4, periodWord: "Q" },
  { id: "mls", name: "MLS", sport: "Soccer", path: "soccer/usa.1", periods: 2, periodWord: "Half" },
  { id: "epl", name: "Premier League", sport: "Soccer", path: "soccer/eng.1", periods: 2, periodWord: "Half" },
  { id: "cfb", name: "College football", sport: "Football", path: "football/college-football", periods: 4, periodWord: "Q" },
  { id: "cbb", name: "College basketball", sport: "Basketball", path: "basketball/mens-college-basketball", periods: 2, periodWord: "Half" },
];
/** Shown when no team is followed yet. */
export const DEFAULT_LEAGUES = ["nfl", "nba", "nhl", "mlb"] as const;
export const leagueOf = (id: string) => SPORTS_LEAGUES.find((l) => l.id === id);

export const scoreboardUrl = (league: string, dates: string) => {
  const l = leagueOf(league);
  if (!l || !/^\d{8}(-\d{8})?$/.test(dates)) return null;
  return `https://site.api.espn.com/apis/site/v2/sports/${l.path}/scoreboard?dates=${dates}&limit=300`;
};
export const teamsUrl = (league: string) => {
  const l = leagueOf(league);
  return l ? `https://site.api.espn.com/apis/site/v2/sports/${l.path}/teams?limit=500` : null;
};

export type GameSide = { id: string; name: string; short: string; abbr: string; score: string; winner: boolean; record: string; logo?: string; color?: string };
export type Game = {
  id: string; league: string;
  /** ISO start time. */
  start: string;
  state: "pre" | "in" | "post";
  /** ESPN's short status ("Final", "Q3 4:12", "7:10 PM ET"). */
  status: string;
  detail: string;
  period: number;
  clock: string;
  venue: string;
  away: GameSide; home: GameSide;
  /** The TV channel, and a note like "East Finals - Game 3", when the feed has them. */
  tv?: string; note?: string;
};
export type SportsTeam = { id: string; league: string; name: string; short: string; abbr: string; color: string };

const s = (v: unknown, max = 120) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : "");
const o = (v: unknown): Record<string, any> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {});
const a = (v: unknown): any[] => (Array.isArray(v) ? v : []);

function side(c: any): GameSide {
  const t = o(c.team);
  const rec = a(c.records).find((r) => o(r).type === "total" || o(r).name === "overall") ?? a(c.records)[0];
  return {
    id: s(t.id, 20), name: s(t.displayName) || s(t.name) || "TBD", short: s(t.shortDisplayName) || s(t.name) || s(t.displayName) || "TBD",
    abbr: s(t.abbreviation, 8), score: typeof c.score === "object" ? s(o(c.score).displayValue, 6) : s(c.score, 6), winner: c.winner === true, record: s(o(rec).summary, 12),
    logo: /^https:\/\/([a-z0-9-]+\.)*espncdn\.com\//i.test(s(t.logo, 400)) ? s(t.logo, 400) : "",
    color: /^[0-9a-f]{6}$/i.test(s(t.color)) ? `#${s(t.color)}` : "",
  };
}

/** Games out of an ESPN scoreboard reply. Anything it can't read is left out. */
export function parseScoreboard(raw: unknown, league: string): Game[] {
  const out: Game[] = [];
  for (const e of a(o(raw).events).slice(0, 400)) {
    const ev = o(e), comp = o(a(ev.competitions)[0]), cs = a(comp.competitors);
    const home = cs.find((c) => o(c).homeAway === "home"), away = cs.find((c) => o(c).homeAway === "away");
    if (!home || !away || !s(ev.id)) continue;
    const st = o(o(ev.status).type), state = st.state === "in" || st.state === "post" ? st.state : "pre";
    out.push({
      id: s(ev.id, 30), league, start: s(ev.date, 40), state,
      status: s(st.shortDetail, 40) || s(st.description, 40), detail: s(st.detail, 80) || s(st.shortDetail, 80),
      period: Number(o(ev.status).period) || 0, clock: s(o(ev.status).displayClock, 12),
      venue: s(o(comp.venue).fullName, 80), away: side(o(away)), home: side(o(home)),
      tv: s(o(a(comp.broadcasts)[0]).names?.[0], 30), note: s(o(a(comp.notes)[0]).headline, 80),
    });
  }
  return out;
}

/** Teams out of an ESPN teams reply, by name. */
export function parseTeams(raw: unknown, league: string): SportsTeam[] {
  const list = a(o(a(o(a(o(raw).sports)[0]).leagues)[0]).teams);
  return list.map((x) => o(o(x).team)).filter((t) => s(t.id)).map((t) => ({
    id: s(t.id, 20), league, name: s(t.displayName) || s(t.name), short: s(t.shortDisplayName) || s(t.name), abbr: s(t.abbreviation, 8),
    color: /^[0-9a-f]{6}$/i.test(s(t.color)) ? `#${s(t.color)}` : "",
  })).sort((x, y) => x.name.localeCompare(y.name));
}

// ---------- dates ----------
export const ymd = (d: string) => d.replace(/-/g, "");
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** The local day (YYYY-MM-DD) a game starts on, in the person's time zone. */
export function localDay(iso: string, tz?: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
  catch { return d.toISOString().slice(0, 10); }
}
export type SportsView = "today" | "schedule" | "results" | "teams";
/** The ESPN date range to ask for, for a view (a day on each side, as ESPN's days are US Eastern). */
export function viewDates(view: SportsView, today: string) {
  if (view === "today") return `${ymd(addDays(today, -1))}-${ymd(addDays(today, 1))}`;
  if (view === "results") return `${ymd(addDays(today, -7))}-${ymd(today)}`;
  return `${ymd(today)}-${ymd(addDays(today, 8))}`;
}

const mineOf = (g: Game, teams: SportsData["teams"]) => teams.some((t) => t.league === g.league && (t.id === g.home.id || t.id === g.away.id));
const byStart = (x: Game, y: Game) => x.start.localeCompare(y.start);

/** The games a view shows: the followed teams' (all games of the leagues when none is followed), sorted. */
export function gamesFor(view: SportsView, games: Game[], teams: SportsData["teams"], today: string, tz?: string): Game[] {
  const pick = teams.length ? games.filter((g) => mineOf(g, teams)) : games;
  const seen = new Set<string>(), uniq = pick.filter((g) => (seen.has(g.league + g.id) ? false : (seen.add(g.league + g.id), true)));
  if (view === "today") {
    const rank = { in: 0, pre: 1, post: 2 } as const;
    return uniq.filter((g) => localDay(g.start, tz) === today).sort((x, y) => rank[x.state] - rank[y.state] || byStart(x, y));
  }
  if (view === "results") return uniq.filter((g) => g.state === "post" && localDay(g.start, tz) <= today).sort((x, y) => byStart(y, x));
  return uniq.filter((g) => g.state === "pre" && localDay(g.start, tz) > today).sort(byStart);
}

/** The live game to put on top: a followed team's first, else any. */
export const liveGame = (games: Game[]) => games.find((g) => g.state === "in") ?? null;

/** How far through a live game is, 0 to 1, from its period. */
export function gameProgress(g: Game) {
  const l = leagueOf(g.league);
  if (g.state === "post") return 1;
  if (g.state === "pre" || !l || !g.period) return 0;
  return Math.max(0.02, Math.min(0.98, (g.period - 0.5) / l.periods));
}

/** What the status column says: the live clock, "Final", or the local start time. */
export function statusWords(g: Game, view: SportsView, tz?: string) {
  if (g.state === "in") {
    const l = leagueOf(g.league);
    if (/half|end|delay|int/i.test(g.status) || !l) return g.status;
    if ((l.periodWord === "Q" || l.periodWord === "P") && g.period && g.clock) return `${g.period > l.periods ? "OT" : l.periodWord + g.period} ${g.clock}`;
    if (l.periodWord === "Half" && g.clock) return g.clock;
    return g.status.replace(/ - /, " ");
  }
  if (g.state === "post") return /OT|SO|\//.test(g.status) ? g.status.replace(/^Final\s*/, "Final/").replace(/\/\//, "/") : "Final";
  const d = new Date(g.start);
  if (Number.isNaN(d.getTime())) return g.status;
  const opt: Intl.DateTimeFormatOptions = { timeZone: tz || undefined };
  if (/TBD/i.test(g.status)) return view === "today" ? "TBD" : d.toLocaleDateString("en-US", { ...opt, weekday: "short" }) + " TBD";
  const time = d.toLocaleTimeString("en-US", { ...opt, hour: "numeric", minute: "2-digit" });
  return view === "today" ? time : `${d.toLocaleDateString("en-US", { ...opt, weekday: "short" })} ${time.replace(/ (AM|PM)$/, "")}`;
}

/** "Before Saturday's game": the next game of a followed team, by its weekday. */
export function nextGameLabel(next: Game | null, today: string, tz?: string) {
  if (!next) return "Before the next game";
  const day = localDay(next.start, tz);
  if (day === today) return "Before today's game";
  if (day === addDays(today, 1)) return "Before tomorrow's game";
  const wd = new Date(next.start).toLocaleDateString("en-US", { timeZone: tz || undefined, weekday: "long" });
  return `Before ${wd}'s game`;
}

/** Today's heading, like "Today · Wed, Dec 16". */
export function todayHeading(today: string) {
  const d = new Date(`${today}T12:00:00Z`);
  return `Today · ${d.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" })}`;
}

// ---------- saved data ----------
export type SportsTodo = { id: string; title: string; done: boolean };
/** Which notifications a person gets about the teams they follow (server/sportsAlerts.ts). */
export type SportsAlerts = { on: boolean; start: boolean; scores: boolean; close: boolean; final: boolean; moves: boolean; injuries: boolean };
export const ALERT_KINDS: { id: Exclude<keyof SportsAlerts, "on">; label: string; sub: string }[] = [
  { id: "start", label: "Game starts", sub: "When a game you follow begins" },
  { id: "scores", label: "Scoring plays", sub: "Touchdowns, goals and runs (not every basket)" },
  { id: "close", label: "Close finish", sub: "Late in a one-score game" },
  { id: "final", label: "Final score", sub: "The result, as soon as it ends" },
  { id: "moves", label: "Trades and signings", sub: "Every move your teams make" },
  { id: "injuries", label: "Injury news", sub: "New injuries and status changes" },
];
export const defaultAlerts = (): SportsAlerts => ({ on: false, start: true, scores: true, close: true, final: true, moves: true, injuries: true });
export function cleanAlerts(raw: unknown): SportsAlerts {
  const r = o(raw), d = defaultAlerts();
  return { on: r.on === true, start: r.start !== false && d.start, scores: r.scores !== false, close: r.close !== false, final: r.final !== false, moves: r.moves !== false, injuries: r.injuries !== false };
}
export type SportsData = { teams: { id: string; league: string; name: string; short: string }[]; todos: SportsTodo[]; seeded: boolean; alerts?: SportsAlerts };
export const SPORTS_LIMITS = { teams: 40, todos: 30 };
export const emptySports = (): SportsData => ({ teams: [], todos: [], seeded: false });
/** The to-dos a first visit starts with, which can be ticked or removed like any other. */
export const STARTER_TODOS = ["Pack the jersey", "Pick up snacks", "Plan when to leave", "Charge the camera"];

export function cleanSports(raw: unknown): SportsData {
  const r = o(raw);
  const seen = new Set<string>();
  const teams = a(r.teams).map(o).filter((t) => s(t.id) && leagueOf(s(t.league)))
    .map((t) => ({ id: s(t.id, 20), league: s(t.league, 12), name: s(t.name, 80) || "Team", short: s(t.short, 40) || s(t.name, 40) || "Team" }))
    .filter((t) => (seen.has(t.league + ":" + t.id) ? false : (seen.add(t.league + ":" + t.id), true))).slice(0, SPORTS_LIMITS.teams);
  const todos = a(r.todos).map(o).filter((t) => s(t.id) && s(t.title).trim())
    .map((t) => ({ id: s(t.id, 40), title: s(t.title, 120).trim(), done: t.done === true })).slice(0, SPORTS_LIMITS.todos);
  return { teams, todos, seeded: r.seeded === true, ...(r.alerts ? { alerts: cleanAlerts(r.alerts) } : {}) };
}

export function toggleTeam(d: SportsData, t: SportsTeam): SportsData {
  const has = d.teams.some((x) => x.id === t.id && x.league === t.league);
  if (has) return { ...d, teams: d.teams.filter((x) => !(x.id === t.id && x.league === t.league)) };
  if (d.teams.length >= SPORTS_LIMITS.teams) return d;
  return { ...d, teams: [...d.teams, { id: t.id, league: t.league, name: t.name, short: t.short }] };
}
export const isFollowed = (d: SportsData, league: string, id: string) => d.teams.some((x) => x.id === id && x.league === league);
/** The leagues to read scores from: the followed teams', or the main four when none is followed. */
export const leaguesFor = (d: SportsData) => (d.teams.length ? [...new Set(d.teams.map((t) => t.league))] : [...DEFAULT_LEAGUES]);

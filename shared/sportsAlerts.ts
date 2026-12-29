// Sports notifications (server/sportsAlerts.ts sends them): what to say when a followed team's game starts, scores,
// comes down to the wire or ends, and when the team makes a move or a player is hurt. Pure rules, so they are tested
// (tests/sports-remake.test.ts) and the server only watches the feeds and delivers.
import { leagueOf, type Game, type SportsAlerts } from "./todoSports";
import type { InjuryRow, Move } from "./sportsFeed";

export type AlertKind = "start" | "scores" | "close" | "final" | "moves" | "injuries";
export type SportsAlert = { kind: AlertKind; key: string; title: string; body: string; teams: string[] };
/** "nba:2": a team in a league. */
export const teamKey = (league: string, teamId: string) => `${league}:${teamId}`;

const START_WORD: Record<string, string> = { Basketball: "Tip-off", Football: "Kickoff", Baseball: "First pitch", Hockey: "Puck drop", Soccer: "Kickoff" };
/** Scoring alerts only where a score is an event: not every basket. */
const SCORE_SPORTS = new Set(["Football", "Hockey", "Soccer", "Baseball"]);
const line = (g: Game) => `${g.away.abbr || g.away.short} ${g.away.score || 0}, ${g.home.abbr || g.home.short} ${g.home.score || 0}`;

/** Is this game late and close? Basketball: last period, under 2 minutes, within 5. Football: last quarter, under 5
 *  minutes, within 8. Hockey and soccer: last period or half, within 1. Baseball: 9th inning or later, within 1. */
export function isCloseFinish(g: Game): boolean {
  const l = leagueOf(g.league);
  if (!l || g.state !== "in") return false;
  const diff = Math.abs(Number(g.away.score || 0) - Number(g.home.score || 0));
  const [m, sec] = (g.clock || "").split(":").map(Number);
  const left = Number.isFinite(m) ? m * 60 + (Number.isFinite(sec) ? sec : 0) : NaN;
  if (l.sport === "Basketball") return g.period >= l.periods && left <= 120 && diff <= 5;
  if (l.sport === "Football") return g.period >= l.periods && left <= 300 && diff <= 8;
  if (l.sport === "Baseball") return g.period >= 9 && diff <= 1;
  return g.period >= l.periods && diff <= 1;
}

/** What changed between two readings of the same game, for the teams in `follows`. A game seen for the first time
 *  (`before` missing) says nothing, so a restart of the server never repeats old news. */
export function gameAlerts(before: Game | undefined, now: Game, follows: Set<string>): SportsAlert[] {
  if (!before) return [];
  const teams = [now.away, now.home].filter((t) => follows.has(teamKey(now.league, t.id))).map((t) => teamKey(now.league, t.id));
  if (!teams.length) return [];
  const l = leagueOf(now.league), sport = l?.sport ?? "";
  const match = `${now.away.short} at ${now.home.short}`;
  const out: SportsAlert[] = [];
  if (before.state === "pre" && now.state === "in") {
    out.push({ kind: "start", key: `start:${now.id}`, title: `${START_WORD[sport] ?? "Game on"}: ${match}`, body: [now.tv && `On ${now.tv}`, now.venue].filter(Boolean).join(" · ") || "The game has started.", teams });
  }
  if (now.state === "in" && before.state === "in" && SCORE_SPORTS.has(sport)) {
    for (const side of ["away", "home"] as const) {
      const was = Number(before[side].score || 0), is = Number(now[side].score || 0);
      if (is > was) {
        const word = sport === "Hockey" || sport === "Soccer" ? "Goal" : sport === "Baseball" ? (is - was === 1 ? "Run scores" : `${is - was} runs score`) : is - was === 6 ? "Touchdown" : is - was === 3 ? "Field goal" : "Score";
        out.push({ kind: "scores", key: `score:${now.id}:${now.away.score}-${now.home.score}`, title: `${word}, ${now[side].short}`, body: `${line(now)} · ${now.status}`, teams });
      }
    }
  }
  if (now.state === "in" && isCloseFinish(now) && !isCloseFinish(before)) {
    out.push({ kind: "close", key: `close:${now.id}`, title: `Close finish: ${match}`, body: `${line(now)} · ${now.status}`, teams });
  }
  if (before.state !== "post" && now.state === "post") {
    const a = Number(now.away.score || 0), h = Number(now.home.score || 0);
    const won = a === h ? "" : `${(a > h ? now.away : now.home).short} win`;
    out.push({ kind: "final", key: `final:${now.id}`, title: `Final: ${line(now)}`, body: [won, now.status !== "Final" ? now.status : ""].filter(Boolean).join(" · ") || "Final", teams });
  }
  return out;
}

/** The key that tells a move apart from the ones already seen. */
export const moveKey = (m: Move) => `move:${m.teamId}:${m.date.slice(0, 10)}:${m.description.slice(0, 80)}`;
export function moveAlerts(league: string, moves: Move[], seen: Set<string>, follows: Set<string>): SportsAlert[] {
  return moves.filter((m) => follows.has(teamKey(league, m.teamId)) && !seen.has(moveKey(m)))
    .map((m) => ({ kind: "moves" as const, key: moveKey(m), title: `${m.team || "Your team"}: roster move`, body: m.description, teams: [teamKey(league, m.teamId)] }));
}

export const injuryKey = (teamId: string, i: InjuryRow) => `injury:${teamId}:${i.athleteId || i.name}:${i.status}`;
export function injuryAlerts(league: string, teams: { teamId: string; team: string; items: InjuryRow[] }[], seen: Set<string>, follows: Set<string>): SportsAlert[] {
  const out: SportsAlert[] = [];
  for (const t of teams) {
    if (!follows.has(teamKey(league, t.teamId))) continue;
    for (const i of t.items) {
      const key = injuryKey(t.teamId, i);
      if (seen.has(key)) continue;
      out.push({ kind: "injuries", key, title: `${i.name} (${t.team}): ${i.status}`, body: i.detail || "Injury update.", teams: [teamKey(league, t.teamId)] });
    }
  }
  return out;
}

/** Who gets an alert: everyone who follows one of its teams and has that kind on. */
export type Subscriber = { userId: number; teams: Set<string>; alerts: SportsAlerts };
export function recipients(alert: SportsAlert, subs: Subscriber[]): number[] {
  return subs.filter((u) => u.alerts.on && u.alerts[alert.kind] && alert.teams.some((t) => u.teams.has(t))).map((u) => u.userId);
}

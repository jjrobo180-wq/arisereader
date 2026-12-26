// Sports (shared/todoSports.ts): scores and schedules from ESPN's public scoreboard feed, and each league's teams,
// for the Sports plugin in every hub. Today's games are cached for 30 seconds so live scores stay fresh, other days
// for 10 minutes, and team lists for a day.
import type { Express, RequestHandler } from "express";
import { parseScoreboard, parseTeams, scoreboardUrl, teamsUrl, leagueOf, type Game, type SportsTeam } from "../shared/todoSports";

const games = new Map<string, { at: number; items: Game[] }>();
const teams = new Map<string, { at: number; items: SportsTeam[] }>();

async function getJson(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (ARISE To Do sports)", Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`status ${r.status}`);
  return r.json();
}

/** One league's games for one day, from the cache when it's fresh. */
async function fetchDay(league: string, day: string, live: boolean, fetchJson: (url: string) => Promise<any>): Promise<{ items: Game[]; stale?: boolean }> {
  const url = scoreboardUrl(league, day);
  if (!url) return { items: [] };
  const hit = games.get(url), ttl = live ? 30_000 : 10 * 60_000;
  if (hit && Date.now() - hit.at < ttl) return hit;
  try {
    const fresh = { at: Date.now(), items: parseScoreboard(await fetchJson(url), league) };
    games.set(url, fresh);
    if (games.size > 1500) games.delete(games.keys().next().value as string);
    return fresh;
  } catch (error: any) {
    console.error("[todo-sports] scores failed:", league, day, String(error?.message));
    if (hit) return { ...hit, stale: true };
    throw error;
  }
}

/** The days of an ESPN date range ("20261215-20261217" → three days), at most 16. */
export function daysOf(dates: string): string[] {
  const [a, b = a] = dates.split("-");
  const at = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(4, 6)) - 1, Number(d.slice(6, 8))));
  const out: string[] = [];
  for (let d = at(a); d <= at(b) && out.length < 16; d = new Date(d.getTime() + 864e5)) out.push(d.toISOString().slice(0, 10).replace(/-/g, ""));
  return out;
}

/** One league's games for an ESPN date range. ESPN's scoreboard answers one day at a time (a range like
 *  20261216-20261222 is refused with a 400), so each day is fetched, and cached, on its own. Days that can't be
 *  reached are left out; it fails only when none can. */
export async function fetchGames(league: string, dates: string, live: boolean, fetchJson = getJson): Promise<{ items: Game[]; stale?: boolean }> {
  const got = await Promise.allSettled(daysOf(dates).map((day) => fetchDay(league, day, live, fetchJson)));
  const ok = got.filter((g): g is PromiseFulfilledResult<{ items: Game[]; stale?: boolean }> => g.status === "fulfilled");
  if (!ok.length) throw (got.find((g) => g.status === "rejected") as PromiseRejectedResult | undefined)?.reason ?? new Error("no days");
  const seen = new Set<string>();
  const items = ok.flatMap((g) => g.value.items).filter((g) => (seen.has(g.id) ? false : (seen.add(g.id), true)));
  return { items, ...(ok.length < got.length || ok.some((g) => g.value.stale) ? { stale: true } : {}) };
}

export async function fetchTeams(league: string, fetchJson = getJson): Promise<SportsTeam[]> {
  const url = teamsUrl(league);
  if (!url) return [];
  const hit = teams.get(league);
  if (hit && Date.now() - hit.at < 24 * 3600_000) return hit.items;
  try {
    const items = parseTeams(await fetchJson(url), league);
    teams.set(league, { at: Date.now(), items });
    return items;
  } catch (error) {
    if (hit) return hit.items;
    throw error;
  }
}

export function registerTodoSportsRoutes(app: Express, authMiddleware: RequestHandler) {
  app.get("/api/arise-todo/sports/games", authMiddleware, async (req: any, res) => {
    const leagues = String(req.query?.leagues || "").split(",").filter((l) => leagueOf(l)).slice(0, 9);
    const dates = String(req.query?.dates || "");
    if (!leagues.length || !/^\d{8}-\d{8}$/.test(dates)) return res.status(400).json({ message: "Pick a league and dates." });
    const live = req.query?.live === "1";
    const got = await Promise.allSettled(leagues.map((l) => fetchGames(l, dates, live)));
    const ok = got.filter((g): g is PromiseFulfilledResult<{ items: Game[]; stale?: boolean }> => g.status === "fulfilled");
    if (!ok.length) return res.status(503).json({ message: "Scores can't be reached right now. Try again in a minute." });
    res.set("Cache-Control", "private, max-age=20");
    return res.json({ games: ok.flatMap((g) => g.value.items), updatedAt: new Date().toISOString(), ...(ok.length < got.length || ok.some((g) => g.value.stale) ? { stale: true } : {}) });
  });
  app.get("/api/arise-todo/sports/teams", authMiddleware, async (req: any, res) => {
    const league = String(req.query?.league || "");
    if (!leagueOf(league)) return res.status(400).json({ message: "Unknown league." });
    try {
      res.set("Cache-Control", "private, max-age=3600");
      return res.json({ teams: await fetchTeams(league) });
    } catch {
      return res.status(503).json({ message: "Teams can't be reached right now. Try again in a minute." });
    }
  });
}

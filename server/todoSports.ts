// Sports (shared/todoSports.ts): scores and schedules from ESPN's public scoreboard feed, and each league's teams,
// for the Sports plugin in every hub. Today's games are cached for 30 seconds so live scores stay fresh, other days
// for 10 minutes, and team lists for a day.
import type { Express, RequestHandler } from "express";
import { parseScoreboard, parseTeams, scoreboardUrl, teamsUrl, leagueOf, type Game, type SportsTeam } from "../shared/todoSports";
import { feedUrls, parseClip, parseGame, parseInjuries, parseNews, parsePlayer, parseStandings, parseTeam, parseTransactions } from "../shared/sportsFeed";
import { cleanAlerts } from "../shared/todoSports";

const games = new Map<string, { at: number; items: Game[] }>();
const teams = new Map<string, { at: number; items: SportsTeam[] }>();

export async function getJson(url: string) {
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

// ---------- the remake's feeds (Dec 29, 2026): a game's page, standings, news, trades, injuries, teams, players ----------
const feedCache = new Map<string, { at: number; value: unknown }>();
/** One feed reply, parsed, from the cache while it's fresh; the last good one if the feed is down. */
export async function cachedFeed<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = feedCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  try {
    const value = await load();
    feedCache.set(key, { at: Date.now(), value });
    if (feedCache.size > 800) feedCache.delete(feedCache.keys().next().value as string);
    return value;
  } catch (error: any) {
    console.error("[todo-sports] feed failed:", key, String(error?.message));
    if (hit) return hit.value as T;
    throw error;
  }
}
const need = (url: string | null) => { if (!url) throw Object.assign(new Error("bad request"), { status: 400 }); return url; };
const optional = (url: string) => getJson(url).catch(() => null);

export const sportsFeeds = {
  game: (league: string, event: string) => {
    const url = need(feedUrls.game(league, event));
    // Live games every 15 seconds; others every 10 minutes (a finished game's page doesn't change).
    const live = feedCache.get(`game:${league}:${event}`)?.value as any;
    return cachedFeed(`game:${league}:${event}`, live?.game?.state === "post" ? 10 * 60_000 : 15_000, async () => {
      const d = parseGame(await getJson(url), league);
      if (!d) throw new Error("no game");
      return d;
    });
  },
  standings: (league: string) => cachedFeed(`standings:${league}`, 20 * 60_000, async () => parseStandings(await getJson(need(feedUrls.standings(league))))),
  news: (league: string, team = "") => cachedFeed(`news:${league}:${team}`, 10 * 60_000, async () => parseNews(await getJson(need(feedUrls.news(league, team || undefined))))),
  moves: (league: string) => cachedFeed(`moves:${league}`, 10 * 60_000, async () => parseTransactions(await getJson(need(feedUrls.transactions(league))))),
  injuries: (league: string) => cachedFeed(`injuries:${league}`, 10 * 60_000, async () => parseInjuries(await getJson(need(feedUrls.injuries(league))))),
  team: (league: string, team: string) => cachedFeed(`team:${league}:${team}`, 15 * 60_000, async () => {
    const [t, r, sch] = await Promise.all([getJson(need(feedUrls.team(league, team))), optional(need(feedUrls.roster(league, team))), optional(need(feedUrls.schedule(league, team)))]);
    const page = parseTeam(t, r, sch, league);
    if (!page) throw new Error("no team");
    return page;
  }),
  clip: (clipId: string) => cachedFeed(`clip:${clipId}`, 6 * 3600_000, async () => parseClip(await getJson(need(feedUrls.clip(clipId))))),
  player: (league: string, athlete: string) => cachedFeed(`player:${league}:${athlete}`, 30 * 60_000, async () => {
    const [b, ov] = await Promise.all([getJson(need(feedUrls.player(league, athlete))), optional(need(feedUrls.playerOverview(league, athlete)))]);
    const page = parsePlayer(b, ov, league);
    if (!page) throw new Error("no player");
    return page;
  }),
};

const ID = /^\d{1,14}$/;
function feedRoute(res: any, maxAge: number, run: () => Promise<unknown>) {
  return run().then((body) => { res.set("Cache-Control", `private, max-age=${maxAge}`); res.json(body); })
    .catch((e: any) => res.status(e?.status === 400 ? 400 : 503).json({ message: e?.status === 400 ? "That can't be looked up." : "Sports can't be reached right now. Try again in a minute." }));
}

export function registerTodoSportsRoutes(app: Express, authMiddleware: RequestHandler) {
  const lg = (req: any) => { const l = String(req.query?.league || ""); return leagueOf(l) ? l : ""; };
  app.get("/api/arise-todo/sports/game", authMiddleware, (req: any, res) => {
    const league = lg(req), event = String(req.query?.id || "");
    if (!league || !ID.test(event)) return res.status(400).json({ message: "Pick a game." });
    return feedRoute(res, 10, async () => ({ detail: await sportsFeeds.game(league, event) }));
  });
  app.get("/api/arise-todo/sports/standings", authMiddleware, (req: any, res) => {
    const league = lg(req);
    if (!league) return res.status(400).json({ message: "Unknown league." });
    return feedRoute(res, 300, async () => ({ groups: await sportsFeeds.standings(league) }));
  });
  app.get("/api/arise-todo/sports/news", authMiddleware, (req: any, res) => {
    const leagues = String(req.query?.leagues || req.query?.league || "").split(",").filter((l) => leagueOf(l)).slice(0, 9);
    const team = String(req.query?.team || "");
    if (!leagues.length || (team && !ID.test(team))) return res.status(400).json({ message: "Unknown league." });
    return feedRoute(res, 120, async () => {
      const got = await Promise.allSettled(leagues.map((l) => sportsFeeds.news(l, team).then((items) => items.map((x) => ({ ...x, league: l })))));
      const items = got.flatMap((g) => (g.status === "fulfilled" ? g.value : []));
      if (!items.length && got.every((g) => g.status === "rejected")) throw new Error("down");
      return { stories: items.sort((p, q) => q.published.localeCompare(p.published)).slice(0, 60) };
    });
  });
  app.get("/api/arise-todo/sports/moves", authMiddleware, (req: any, res) => {
    const league = lg(req);
    if (!league) return res.status(400).json({ message: "Unknown league." });
    return feedRoute(res, 120, async () => {
      const [moves, injuries] = await Promise.allSettled([sportsFeeds.moves(league), sportsFeeds.injuries(league)]);
      if (moves.status === "rejected" && injuries.status === "rejected") throw new Error("down");
      return { moves: moves.status === "fulfilled" ? moves.value : [], injuries: injuries.status === "fulfilled" ? injuries.value : [] };
    });
  });
  app.get("/api/arise-todo/sports/team", authMiddleware, (req: any, res) => {
    const league = lg(req), team = String(req.query?.id || "");
    if (!league || !ID.test(team)) return res.status(400).json({ message: "Pick a team." });
    return feedRoute(res, 300, async () => ({ team: await sportsFeeds.team(league, team) }));
  });
  // A news video, played in the plugin (Dec 29, 2026, the owner: videos must not open the ESPN app).
  app.get("/api/arise-todo/sports/clip", authMiddleware, (req: any, res) => {
    const clipId = String(req.query?.id || "");
    if (!ID.test(clipId)) return res.status(400).json({ message: "Pick a video." });
    return feedRoute(res, 3600, async () => ({ video: await sportsFeeds.clip(clipId) }));
  });
  app.get("/api/arise-todo/sports/player", authMiddleware, (req: any, res) => {
    const league = lg(req), athlete = String(req.query?.id || "");
    if (!league || !ID.test(athlete)) return res.status(400).json({ message: "Pick a player." });
    return feedRoute(res, 600, async () => ({ player: await sportsFeeds.player(league, athlete) }));
  });
  // The teams a person follows and the alerts they want, kept on the server so notifications reach their phone.
  app.get("/api/arise-todo/sports/alerts", authMiddleware, async (req: any, res) => {
    try { const { readSportsAlerts } = await import("./sportsAlerts"); return res.json(await readSportsAlerts(Number(req.user?.id))); } catch { return res.status(503).json({ message: "Try again in a minute." }); }
  });
  app.put("/api/arise-todo/sports/alerts", authMiddleware, async (req: any, res) => {
    const teams = (Array.isArray(req.body?.teams) ? req.body.teams : []).slice(0, 40)
      .map((t: any) => ({ league: String(t?.league || ""), id: String(t?.id || "") })).filter((t: any) => leagueOf(t.league) && ID.test(t.id));
    try {
      const { saveSportsAlerts } = await import("./sportsAlerts");
      await saveSportsAlerts(Number(req.user?.id), teams, cleanAlerts(req.body?.alerts));
      return res.json({ ok: true });
    } catch { return res.status(503).json({ message: "Your alerts couldn't be saved. Try again in a minute." }); }
  });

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

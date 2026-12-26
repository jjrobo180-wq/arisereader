// Sports plugin (shared/todoSports.ts, server/todoSports.ts, components/family-hub/Sports.tsx), in every hub.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cleanSports, emptySports, gamesFor, leaguesFor, liveGame, nextGameLabel, parseScoreboard, parseTeams, statusWords,
  toggleTeam, viewDates, SPORTS_LIMITS, type Game,
} from "../shared/todoSports";
import { daysOf, fetchGames } from "../server/todoSports";
import { FAMILY_SECTIONS, TOGGLEABLE } from "../shared/familyHub";
import { HUB_TABS } from "../shared/teacherHub";
import { PLUGINS } from "../shared/pluginStore";

const comp = (id: string, name: string, home: boolean, score: string, winner = false) => ({
  homeAway: home ? "home" : "away", score, winner,
  team: { id, displayName: name, shortDisplayName: name.split(" ").pop(), abbreviation: name.slice(0, 3).toUpperCase() },
  records: [{ type: "total", summary: "10-4" }],
});
const espn = {
  events: [
    { id: "1", date: "2026-12-16T19:00Z", status: { period: 3, displayClock: "4:12", type: { state: "in", shortDetail: "Q3 4:12" } },
      competitions: [{ venue: { fullName: "Ball Arena" }, competitors: [comp("7", "Denver Nuggets", true, "80"), comp("13", "Los Angeles Lakers", false, "77")] }] },
    { id: "2", date: "2026-12-14T02:00Z", status: { period: 4, type: { state: "post", shortDetail: "Final" } },
      competitions: [{ competitors: [comp("7", "Denver Nuggets", false, "101", true), comp("9", "Golden State Warriors", true, "99")] }] },
    { id: "3", date: "2026-12-19T02:00Z", status: { type: { state: "pre", shortDetail: "12/18 - 7:00 PM EST" } },
      competitions: [{ competitors: [comp("7", "Denver Nuggets", true, ""), comp("2", "Boston Celtics", false, "")] }] },
    { id: "bad", competitions: [{ competitors: [] }] },
  ],
};

test("an ESPN scoreboard reply becomes games, and anything unreadable is left out", () => {
  const games = parseScoreboard(espn, "nba");
  assert.equal(games.length, 3);
  const live = games[0];
  assert.equal(live.state, "in");
  assert.equal(live.home.name, "Denver Nuggets");
  assert.equal(live.away.score, "77");
  assert.equal(live.home.record, "10-4");
  assert.equal(live.venue, "Ball Arena");
  assert.equal(statusWords(live, "today"), "Q3 4:12");
  assert.equal(statusWords(games[1], "results"), "Final");
  assert.ok(games[1].away.winner);
  assert.deepEqual(parseScoreboard(null, "nba"), []);
  assert.deepEqual(parseScoreboard({ events: "x" }, "nba"), []);
});

test("teams are read and sorted by name", () => {
  const raw = { sports: [{ leagues: [{ teams: [{ team: { id: "2", displayName: "Boston Celtics", color: "007a33" } }, { team: { id: "1", displayName: "Atlanta Hawks", color: "nope" } }, { team: {} }] }] }] };
  const t = parseTeams(raw, "nba");
  assert.deepEqual(t.map((x) => x.name), ["Atlanta Hawks", "Boston Celtics"]);
  assert.equal(t[1].color, "#007a33");
  assert.equal(t[0].color, "");
});

test("each view shows the right games: followed teams only, today live first", () => {
  const games: Game[] = parseScoreboard(espn, "nba");
  const mine = [{ id: "7", league: "nba", name: "Denver Nuggets", short: "Nuggets" }];
  const today = gamesFor("today", games, mine, "2026-12-16", "UTC");
  assert.deepEqual(today.map((g) => g.id), ["1"]);
  assert.equal(liveGame(today)?.id, "1");
  assert.deepEqual(gamesFor("results", games, mine, "2026-12-16", "UTC").map((g) => g.id), ["2"]);
  assert.deepEqual(gamesFor("schedule", games, mine, "2026-12-16", "UTC").map((g) => g.id), ["3"]);
  // A team nobody follows is left out once one is followed.
  assert.deepEqual(gamesFor("results", games, [{ id: "99", league: "nba", name: "X", short: "X" }], "2026-12-16", "UTC"), []);
  assert.equal(nextGameLabel(games[2], "2026-12-16", "UTC"), "Before Saturday's game");
  assert.equal(nextGameLabel(null, "2026-12-16"), "Before the next game");
  assert.equal(viewDates("today", "2026-12-16"), "20261215-20261217");
  assert.equal(viewDates("results", "2026-12-16"), "20261209-20261216");
});

test("saved Sports data is read back safely, and following is limited", () => {
  assert.deepEqual(cleanSports(undefined), emptySports());
  const d = cleanSports({ teams: [{ id: "7", league: "nba", name: "Nuggets" }, { id: "7", league: "nba" }, { id: "1", league: "cricket" }], todos: [{ id: "a", title: "  Snacks  ", done: true }, { id: "b", title: " " }], seeded: true });
  assert.equal(d.teams.length, 1);
  assert.deepEqual(d.todos, [{ id: "a", title: "Snacks", done: true }]);
  assert.ok(d.seeded);
  const t = { id: "2", league: "nba", name: "Boston Celtics", short: "Celtics", abbr: "BOS", color: "" };
  const on = toggleTeam(d, t);
  assert.equal(on.teams.length, 2);
  assert.equal(toggleTeam(on, t).teams.length, 1);
  assert.deepEqual(leaguesFor(emptySports()), ["nfl", "nba", "nhl", "mlb"]);
  assert.deepEqual(leaguesFor(d), ["nba"]);
  assert.ok(SPORTS_LIMITS.teams >= 20);
});

test("the server keeps the last scores when ESPN can't be reached", async () => {
  const first = await fetchGames("nba", "20261201-20261202", true, async () => espn);
  assert.equal(first.items.length, 3);
  const again = await fetchGames("nba", "20261201-20261202", true, async () => { throw new Error("down"); });
  assert.equal(again.items.length, 3);
  await assert.rejects(fetchGames("nba", "20261101-20261102", true, async () => { throw new Error("down"); }));
});

test("ESPN is asked one day at a time (it refuses a date range)", async () => {
  assert.deepEqual(daysOf("20261230-20270102"), ["20261230", "20261231", "20270101", "20270102"]);
  assert.deepEqual(daysOf("20261216"), ["20261216"]);
  const asked: string[] = [];
  const got = await fetchGames("nfl", "20261214-20261216", false, async (url: string) => { asked.push(url); if (url.includes("20261215")) throw new Error("status 500"); return espn; });
  assert.equal(asked.length, 3);
  for (const u of asked) assert.match(u, /dates=\d{8}&/, u);
  assert.equal(got.items.length, 3, "the same games from two days count once");
  assert.ok(got.stale, "a missing day is flagged");
});

test("Sports is a Premium plugin in every hub", () => {
  assert.ok(FAMILY_SECTIONS.includes("sports"));
  assert.ok(TOGGLEABLE.includes("sports"));
  assert.ok((HUB_TABS as readonly string[]).includes("sports"));
  for (const id of ["life-sports", "work-sports"]) assert.ok(PLUGINS.some((p) => p.id === id), id);
  const life = readFileSync(new URL("../client/src/components/family-hub/lifeApps.tsx", import.meta.url), "utf8");
  assert.match(life, /sports: \(p\) => <Sports \{\.\.\.lifeSportsProps\(p\)\} \/>/);
  const work = readFileSync(new URL("../client/src/pages/TeacherHub.tsx", import.meta.url), "utf8");
  assert.match(work, /tab === "sports" && <Sports /);
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /registerTodoSportsRoutes\(app, authMiddleware\)/);
});

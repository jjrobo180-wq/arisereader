// Sports remake (Dec 29, 2026): the data layer (shared/sportsFeed.ts), the alert rules (shared/sportsAlerts.ts), the
// server's feeds and notifications (server/todoSports.ts, server/sportsAlerts.ts) and the plugin's pages, in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.SUPABASE_URL ??= "https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY ??= "test";
import { feedUrls, parseClip, parseGame, parseInjuries, parseNews, parsePlayer, parseStandings, parseTeam, parseTransactions, thin, videoOf } from "../shared/sportsFeed";
import { gameAlerts, injuryAlerts, isCloseFinish, moveAlerts, recipients, teamKey } from "../shared/sportsAlerts";
import { cleanAlerts, cleanSports, defaultAlerts, type Game } from "../shared/todoSports";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const team = (id: string, abbr: string, name: string, extra: any = {}) => ({ id, abbreviation: abbr, displayName: name, shortDisplayName: name.split(" ").pop(), color: "007a33", logos: [{ href: `https://a.espncdn.com/i/teamlogos/nba/500/${abbr.toLowerCase()}.png` }], ...extra });

const SUMMARY = {
  header: { id: "401910195", competitions: [{ date: "2026-12-28T00:00Z", status: { period: 4, displayClock: "1:12", type: { state: "in", shortDetail: "1:12 - 4th", detail: "1:12 - 4th Quarter" } },
    competitors: [
      { homeAway: "home", score: "101", team: team("10", "HOU", "Houston Rockets"), record: [{ type: "total", summary: "20-9" }] },
      { homeAway: "away", score: "99", team: team("25", "OKC", "Oklahoma City Thunder"), record: [{ type: "total", summary: "24-5" }] },
    ], broadcasts: [{ names: ["ESPN"] }] }] },
  gameInfo: { venue: { fullName: "Toyota Center" }, attendance: 18055, officials: [{ displayName: "Tony Brothers" }] },
  winprobability: [{ homeWinPercentage: 0.4 }, { homeWinPercentage: 0.55 }, { homeWinPercentage: 0.712 }],
  predictor: { homeTeam: { gameProjection: "41.2" }, awayTeam: { gameProjection: "58.8" } },
  pickcenter: [{ provider: { name: "ESPN BET" }, details: "OKC -4.5", overUnder: 221.5, spread: 4.5, awayTeamOdds: { moneyLine: -180 }, homeTeamOdds: { moneyLine: 150 } }],
  leaders: [{ team: { id: "10", abbreviation: "HOU" }, leaders: [{ name: "points", displayName: "Points", leaders: [{ displayValue: "31 PTS, 12-20 FG", athlete: { id: "4871144", displayName: "Alperen Sengun", shortName: "A. Sengun", jersey: "28", position: { abbreviation: "C" }, headshot: { href: "https://a.espncdn.com/i/headshots/nba/players/full/4871144.png" } } }] }] }],
  boxscore: {
    teams: [{ team: { id: "25" }, statistics: [{ name: "fieldGoalPct", label: "FG%", displayValue: "48.1" }] }, { team: { id: "10" }, statistics: [{ name: "fieldGoalPct", label: "FG%", displayValue: "45.0" }] }],
    players: [{ team: team("10", "HOU", "Houston Rockets"), statistics: [{ names: ["MIN", "PTS"], labels: ["MIN", "PTS"], athletes: [
      { starter: true, athlete: { id: "4871144", displayName: "Alperen Sengun", shortName: "A. Sengun", position: { abbreviation: "C" } }, stats: ["36", "31"] },
      { starter: false, didNotPlay: true, reason: "COACH'S DECISION", athlete: { id: "1", displayName: "Bench Guy" }, stats: [] },
    ], totals: ["240", "101"] }] }],
  },
  plays: [
    { id: "1", text: "Jump ball", period: { number: 1, displayValue: "1st Quarter" }, clock: { displayValue: "12:00" }, awayScore: 0, homeScore: 0, team: { id: "10" } },
    { id: "2", text: "Alperen Sengun makes 1-foot layup", scoringPlay: true, period: { number: 1, displayValue: "1st Quarter" }, clock: { displayValue: "11:40" }, awayScore: 0, homeScore: 2, team: { id: "10" } },
  ],
  videos: [{ id: 50894507, headline: "Alperen Sengun with the and-1 bucket", duration: 19, thumbnail: "https://espnmedia-cdn.akamaized.net/espn/media/a.jpg",
    links: { source: { href: "https://espnmedia-cdn.akamaized.net/espn/media/16x9/a.mp4", HD: { href: "https://espnmedia-cdn.akamaized.net/espn/media/16x9/a-hd.mp4" }, HLS: { href: "https://cmp-espn.media.dssott.com/opp/hls/a/playlist.m3u8" } }, web: { href: "https://www.espn.com/video/clip/_/id/50894507" } } },
    { id: 2, headline: "Not ours", links: { source: { href: "https://evil.example.com/x.mp4" } } }],
  injuries: [{ team: { id: "10", abbreviation: "HOU" }, injuries: [{ status: "Out", date: "2026-12-27T00:00Z", shortComment: "Ankle; out two weeks.", athlete: { id: "77", displayName: "Fred VanVleet", position: { abbreviation: "PG" } } }] }],
  news: { articles: [{ id: 9, headline: "Rockets edge Thunder", description: "Sengun 31", published: "2026-12-28T05:00Z", images: [{ url: "https://a.espncdn.com/photo/x.jpg" }], links: { web: { href: "https://www.espn.com/nba/story/_/id/1" } } }] },
  seasonseries: [{ summary: "Series tied 1-1" }],
};

test("a game's page: score, live chance and its swing, odds, leaders, box score, plays, highlight videos, injuries, news", () => {
  const d = parseGame(SUMMARY, "nba")!;
  assert.ok(d);
  assert.equal(d.game.state, "in");
  assert.equal(d.game.home.abbr, "HOU"); assert.equal(d.game.away.record, "24-5");
  assert.equal(d.game.home.logo, "https://a.espncdn.com/i/teamlogos/nba/500/hou.png");
  assert.equal(d.game.venue, "Toyota Center"); assert.equal(d.game.tv, "ESPN");
  assert.equal(d.homeChance, 71.2, "the live chance is the last reading"); assert.equal(d.chanceSource, "live");
  assert.deepEqual(d.chanceLine, [40, 55, 71.2]);
  assert.equal(d.odds?.line, "OKC -4.5"); assert.equal(d.odds?.awayMoney, "-180"); assert.equal(d.odds?.homeMoney, "+150");
  assert.equal(d.leaders[0].items[0].athlete.name, "Alperen Sengun");
  assert.equal(d.box[0].groups[0].players.length, 2);
  assert.ok(d.box[0].groups[0].players[1].dnp);
  assert.deepEqual(d.teamStats[0], { label: "FG%", away: "48.1", home: "45.0" });
  assert.equal(d.plays.length, 2); assert.ok(d.plays[1].scoring); assert.equal(d.plays[1].home, "2");
  assert.equal(d.videos.length, 1, "only the feed's own video hosts");
  assert.equal(d.videos[0].mp4, "https://espnmedia-cdn.akamaized.net/espn/media/16x9/a-hd.mp4");
  assert.equal(d.injuries[0].items[0].status, "Out");
  assert.equal(d.news[0].headline, "Rockets edge Thunder");
  assert.equal(d.series, "Series tied 1-1"); assert.equal(d.attendance, "18,055"); assert.deepEqual(d.officials, ["Tony Brothers"]);
});

test("before a game: the projection stands in for the live chance; a broken reply is nothing, not a crash", () => {
  const pre = structuredClone(SUMMARY) as any;
  pre.header.competitions[0].status = { type: { state: "pre", shortDetail: "7:00 PM" } };
  pre.winprobability = [];
  const d = parseGame(pre, "nba")!;
  assert.equal(d.chanceSource, "projection"); assert.equal(d.homeChance, 41.2);
  assert.equal(parseGame(null, "nba"), null);
  assert.equal(parseGame({ header: { competitions: [{}] } }, "nba"), null);
  assert.equal(videoOf({ links: {} }), null);
  assert.deepEqual(thin([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4), [1, 4, 7, 10]);
});

test("standings, news, trades and injuries are read into plain rows", () => {
  const groups = parseStandings({ children: [{ name: "Eastern Conference", standings: { entries: [
    { team: team("2", "BOS", "Boston Celtics"), stats: [{ name: "wins", displayValue: "21" }, { name: "losses", displayValue: "8" }, { name: "winPercent", displayValue: ".724" }, { name: "playoffSeed", displayValue: "2" }, { name: "Home", type: "home", displayName: "Home", summary: "11-2" }] },
    { team: team("15", "MIL", "Milwaukee Bucks"), stats: [{ name: "wins", displayValue: "22" }, { name: "losses", displayValue: "7" }, { name: "winPercent", displayValue: ".759" }, { name: "playoffSeed", displayValue: "1" }] },
  ] } }] });
  assert.equal(groups[0].name, "Eastern Conference");
  assert.deepEqual(groups[0].rows.map((r) => r.abbr), ["MIL", "BOS"], "sorted by seed");
  assert.deepEqual(groups[0].columns.map((c) => c.label), ["W", "L", "PCT", "HOME"]);
  assert.equal(parseNews({ articles: [{ headline: "A", links: { web: { href: "https://evil.example.com" } } }] })[0].url, "", "only ESPN's pages are linked");
  const moves = parseTransactions({ transactions: [{ date: "2026-12-20T08:00Z", description: "Signed G Blake Wesley.", team: team("29", "MEM", "Memphis Grizzlies") }] });
  assert.equal(moves[0].abbr, "MEM");
  const inj = parseInjuries({ injuries: [{ id: "1", displayName: "Atlanta Hawks", injuries: [{ status: "Out", date: "2026-12-28T23:11Z", shortComment: "Foot.", athlete: { displayName: "Mouhamed Gueye", links: [{ href: "https://www.espn.com/nba/player/_/id/4711297/x" }] } }] }] });
  assert.equal(inj[0].items[0].athleteId, "4711297", "the player's id from his link");
});

test("a team (record, roster in groups or flat, schedule with object scores) and a player (bio, stats, news)", () => {
  const t = parseTeam({ team: { ...team("2", "BOS", "Boston Celtics"), standingSummary: "1st in Atlantic Division", record: { items: [{ type: "total", description: "Overall", summary: "21-8" }, { type: "home", description: "Home", summary: "11-2" }] }, franchise: { venue: { fullName: "TD Garden" } } } },
    { athletes: [{ position: "Offense", items: [{ id: "9", displayName: "QB One", jersey: "12", position: { abbreviation: "QB" }, age: 27 }] }], coach: [{ firstName: "Joe", lastName: "Mazzulla" }] },
    { events: [{ id: "401909088", date: "2026-10-25T23:00Z", competitions: [{ status: { type: { state: "post", shortDetail: "Final" } }, competitors: [
      { homeAway: "home", winner: true, score: { value: 121, displayValue: "121" }, team: team("8", "DET", "Detroit Pistons") },
      { homeAway: "away", score: { value: 110, displayValue: "110" }, team: team("2", "BOS", "Boston Celtics") }] }] }] }, "nba")!;
  assert.equal(t.record, "21-8"); assert.equal(t.standing, "1st in Atlantic Division"); assert.equal(t.coach, "Joe Mazzulla"); assert.equal(t.venue, "TD Garden");
  assert.equal(t.roster[0].group, "Offense"); assert.equal(t.roster[0].age, "27");
  assert.equal(t.schedule[0].home.score, "121", "a schedule's score is an object");
  const p = parsePlayer({ athlete: { id: "3112335", displayName: "Nikola Jokic", jersey: "15", position: { abbreviation: "C", displayName: "Center" }, team: team("7", "DEN", "Denver Nuggets"), displayHeight: "6' 11\"", displayDraft: "2014: Rd 2, Pk 41 (DEN)" } },
    { statistics: { labels: ["GP", "PTS"], displayNames: ["Games Played", "Points Per Game"], splits: [{ displayName: "Regular Season", stats: ["29", "29.1"] }, { displayName: "Career", stats: ["800", "21.0"] }] }, news: [{ headline: "Jokic triple-double" }] }, "nba")!;
  assert.equal(p.name, "Nikola Jokic"); assert.equal(p.team, "Denver Nuggets");
  assert.ok(p.bio.some((b) => b.label === "Draft"));
  assert.deepEqual(p.stats?.rows.map((r) => r.label), ["Regular Season", "Career"]);
  assert.equal(p.news.length, 1);
});

test("feed addresses only take known leagues and plain ids", () => {
  assert.equal(feedUrls.game("nba", "401910195"), "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401910195");
  assert.equal(feedUrls.game("nba", "1&x=2"), null);
  assert.equal(feedUrls.team("xyz", "2"), null);
  assert.match(feedUrls.player("nfl", "3139477")!, /site\.web\.api\.espn\.com\/apis\/common\/v3\/sports\/football\/nfl\/athletes\/3139477$/);
});

const g = (over: Partial<Game> & { a?: string; h?: string }): Game => ({
  id: "1", league: "nfl", start: "2026-12-28T18:00Z", state: "in", status: "Q2 4:12", detail: "", period: 2, clock: "4:12", venue: "Arrowhead",
  away: { id: "20", name: "New York Jets", short: "Jets", abbr: "NYJ", score: over.a ?? "7", winner: false, record: "" },
  home: { id: "12", name: "Kansas City Chiefs", short: "Chiefs", abbr: "KC", score: over.h ?? "7", winner: false, record: "" }, ...over,
});

test("alerts: start, a touchdown, a close finish and the final, for followed teams only, never on a first reading", () => {
  const follows = new Set([teamKey("nfl", "12")]);
  assert.deepEqual(gameAlerts(undefined, g({}), follows), [], "a restart never repeats old news");
  assert.equal(gameAlerts(g({ state: "pre" }), g({}), new Set([teamKey("nfl", "99")])).length, 0, "not my teams");
  const start = gameAlerts(g({ state: "pre", a: "", h: "" }), g({ a: "0", h: "0" }), follows);
  assert.equal(start[0].kind, "start"); assert.match(start[0].title, /^Kickoff: Jets at Chiefs/);
  const td = gameAlerts(g({}), g({ h: "13" }), follows);
  assert.equal(td[0].kind, "scores"); assert.equal(td[0].title, "Touchdown, Chiefs");
  const nba = (x: Partial<Game> & { a?: string; h?: string }) => g({ league: "nba", ...x, away: { ...g({}).away, score: x.a ?? "99" }, home: { ...g({}).home, id: "12", score: x.h ?? "100" } });
  assert.equal(gameAlerts(nba({ h: "100" }), nba({ h: "102" }), new Set([teamKey("nba", "12")])).length, 0, "not every basket");
  assert.ok(isCloseFinish(g({ period: 4, clock: "3:10", a: "20", h: "24" })));
  assert.ok(!isCloseFinish(g({ period: 4, clock: "3:10", a: "10", h: "24" })));
  const close = gameAlerts(g({ period: 4, clock: "6:00", a: "20", h: "24" }), g({ period: 4, clock: "4:59", a: "20", h: "24" }), follows);
  assert.equal(close[0].kind, "close");
  const fin = gameAlerts(g({}), g({ state: "post", status: "Final", a: "20", h: "24" }), follows);
  assert.equal(fin[0].title, "Final: NYJ 20, KC 24"); assert.equal(fin[0].body, "Chiefs win");
});

test("alerts: new trades and injuries for followed teams; who gets each, by their own choices", () => {
  const follows = new Set([teamKey("nba", "29")]);
  const moves = [{ date: "2026-12-20T08:00Z", description: "Signed G Blake Wesley.", teamId: "29", team: "Memphis Grizzlies", abbr: "MEM", logo: "" }, { date: "2026-12-20T08:00Z", description: "Waived X.", teamId: "1", team: "Hawks", abbr: "ATL", logo: "" }];
  const al = moveAlerts("nba", moves, new Set(), follows);
  assert.equal(al.length, 1); assert.equal(al[0].body, "Signed G Blake Wesley.");
  assert.equal(moveAlerts("nba", moves, new Set([al[0].key]), follows).length, 0, "a move is told once");
  const inj = injuryAlerts("nba", [{ teamId: "29", team: "Grizzlies", items: [{ athleteId: "5", name: "Ja Morant", pos: "PG", status: "Out", detail: "Hamstring.", date: "" }] }], new Set(), follows);
  assert.equal(inj[0].title, "Ja Morant (Grizzlies): Out");
  const subs = [
    { userId: 1, teams: new Set([teamKey("nba", "29")]), alerts: { ...defaultAlerts(), on: true } },
    { userId: 2, teams: new Set([teamKey("nba", "29")]), alerts: { ...defaultAlerts(), on: true, moves: false } },
    { userId: 3, teams: new Set([teamKey("nba", "29")]), alerts: defaultAlerts() },
  ];
  assert.deepEqual(recipients(al[0], subs), [1], "only those with alerts on and that kind on");
  assert.deepEqual(cleanAlerts({ on: true, scores: false }), { on: true, start: true, scores: false, close: true, final: true, moves: true, injuries: true });
  assert.equal(cleanSports({ alerts: { on: true } }).alerts?.on, true, "the choice is kept with the plugin's data");
});

test("the server: every new feed has its route behind sign-in, alerts are saved per person and watched by a ticker", () => {
  const srv = read("server/todoSports.ts");
  for (const r of ["game", "standings", "news", "moves", "team", "player", "alerts"]) assert.match(srv, new RegExp(`"/api/arise-todo/sports/${r}", authMiddleware`), r);
  assert.match(srv, /app\.put\("\/api\/arise-todo\/sports\/alerts", authMiddleware/);
  const al = read("server/sportsAlerts.ts");
  assert.match(al, /sports_alerts_\$\{userId\}/);
  assert.match(al, /notifyUser\(userId/);
  assert.match(al, /go=sports\$\{gameId \? `&game=/, "a tapped alert opens its game");
  assert.match(read("server/index.ts"), /startSportsAlerts\(\)/);
});

test("the plugin: scores by day, a game page with chances, box score, plays and playable highlights, teams, players, standings, news, trades, alerts", () => {
  const ui = read("client/src/components/family-hub/Sports.tsx") + read("client/src/components/family-hub/SportsPages.tsx");
  for (const v of ["Scores", "My teams", "Standings", "News", "Trades & injuries", "Alerts"]) assert.ok(ui.includes(`label: "${v}"`), v);
  for (const t of ["Gamecast", "Box score", "Play-by-play", "Highlights", "Matchup predictor", "Chance to win now", "Odds", "Game leaders", "Roster", "Bio", "Injury report", "Trades and signings"]) assert.ok(ui.includes(t), t);
  assert.match(ui, /<video src=\{v\.mp4/, "highlights play inside the plugin");
  assert.match(ui, /playsInline/);
  assert.match(ui, /api\("\/alerts", undefined, \{ method: "PUT"/);
  assert.match(ui, /\[\?&\]game=/, "a tapped notification opens its game");
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(ui), "no emoji");
  const css = read("client/src/components/family-hub/sports.css");
  assert.match(css, /--sp-r: 6px/, "small corners, not bubbles");
  assert.ok(!/box-shadow:[^;]*rgba\(0, 0, 0, \.[2-9]/.test(css.replace(/\.sp-video[^}]*}/g, "").replace(/\.sp-play-tag[^}]*}/g, "")), "no heavy shadows");
});

test("the same Sports in every hub (LifeHub, FamilyHub and WorkHub)", () => {
  assert.match(read("client/src/components/family-hub/lifeApps.tsx"), /sports: \(p\) => <Sports \{\.\.\.lifeSportsProps\(p\)\} \/>/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /tab === "sports" && <Sports /);
});

test("news videos play inside the plugin and never open ESPN's app or site", () => {
  const v = parseClip({ videos: [{ id: 50640211, headline: "Game Highlights", duration: 90, links: { source: { HD: { href: "https://espnmedia-cdn.akamaized.net/espn/media/hd.mp4" } }, sportscenter: { href: "sportscenter://x" } } }] });
  assert.equal(v?.mp4, "https://espnmedia-cdn.akamaized.net/espn/media/hd.mp4");
  assert.equal(parseClip({ links: { web: { href: "https://www.espn.com/video/clip/_/id/1" } } }), null);
  assert.equal(feedUrls.clip("50640211"), "https://content.core.api.espn.com/v1/video/clips/50640211");
  assert.match(read("server/todoSports.ts"), /"\/api\/arise-todo\/sports\/clip", authMiddleware/);
  const ui = read("client/src/components/family-hub/Sports.tsx");
  assert.match(ui, /if \(n\.video\) return <VideoStory/);
  const vs = ui.slice(ui.indexOf("function VideoStory"), ui.indexOf("export function timeAgo"));
  assert.ok(!/openLink|href=|espn\.com/.test(vs), "a video story has no way out to ESPN");
});

test("highlight videos show their picture before they play", () => {
  const css = read("client/src/components/family-hub/sports.css");
  assert.ok(!/\.sp-video-poster[^{]*\{[^}]*background:[^;]*!important/.test(css), "no background shorthand painting over the picture");
  assert.ok(!/\.sp-story-img[^{]*\{[^}]*background:[^;]*!important/.test(css));
  const ui = read("client/src/components/family-hub/SportsPages.tsx");
  assert.match(ui, /backgroundImage: `url\("\$\{v\.thumb\}"\)`/);
  assert.match(ui, /!v\.thumb && v\.mp4 && <video className="sp-video-frame"/, "no picture: the first frame stands in");
});

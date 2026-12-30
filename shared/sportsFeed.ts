// Sports data layer (Dec 29, 2026 remake; the owner: "more info, better rival espn, i want replays, chances, player
// info, trades, i mean EVERYTHING"). Every feed the Sports plugin reads goes through this one file: the addresses
// and the parsing of ESPN's free public feeds into the plugin's own types. To change provider, change this file;
// server/todoSports.ts, the client (components/family-hub/Sports*.tsx) and the tests only see the types below.
// The parsers never trust the feed: anything missing or of the wrong shape is left out, never thrown.
import { leagueOf, type Game, type GameSide } from "./todoSports";

// ---------- small readers ----------
const s = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const o = (v: unknown): Record<string, any> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {});
const a = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : NaN);
/** Only https links on the feed's own picture and video hosts, or ESPN's pages, are passed on. */
const MEDIA = /^https:\/\/([a-z0-9-]+\.)*(espncdn\.com|espn\.com|espnmedia-cdn\.akamaized\.net|dssott\.com|espn\.go\.com)\//i;
const media = (v: unknown) => { const u = s(v, 600); return MEDIA.test(u) ? u : ""; };
const color = (v: unknown) => (/^[0-9a-f]{6}$/i.test(s(v)) ? `#${s(v)}` : "");
const logoOf = (t: Record<string, any>) => media(t.logo) || media(o(a(t.logos)[0]).href);
const id = (v: unknown) => s(v, 30).replace(/[^\w.-]/g, "");

// ---------- addresses ----------
const SITE = "https://site.api.espn.com/apis/site/v2/sports";
const WEB = "https://site.web.api.espn.com/apis/common/v3/sports";
const pathOf = (league: string) => leagueOf(league)?.path ?? null;
const okId = (v: string) => /^\d{1,14}$/.test(v);
export const feedUrls = {
  game: (league: string, event: string) => { const p = pathOf(league); return p && okId(event) ? `${SITE}/${p}/summary?event=${event}` : null; },
  standings: (league: string) => { const p = pathOf(league); return p ? `https://site.api.espn.com/apis/v2/sports/${p}/standings` : null; },
  news: (league: string, team?: string) => { const p = pathOf(league); return p && (!team || okId(team)) ? `${SITE}/${p}/news?limit=40${team ? `&team=${team}` : ""}` : null; },
  transactions: (league: string) => { const p = pathOf(league); return p ? `${SITE}/${p}/transactions?limit=60` : null; },
  injuries: (league: string) => { const p = pathOf(league); return p ? `${SITE}/${p}/injuries` : null; },
  team: (league: string, team: string) => { const p = pathOf(league); return p && okId(team) ? `${SITE}/${p}/teams/${team}` : null; },
  roster: (league: string, team: string) => { const p = pathOf(league); return p && okId(team) ? `${SITE}/${p}/teams/${team}/roster` : null; },
  schedule: (league: string, team: string) => { const p = pathOf(league); return p && okId(team) ? `${SITE}/${p}/teams/${team}/schedule` : null; },
  /** One video clip by its id, for news videos that only link to ESPN's own page. */
  clip: (clipId: string) => (okId(clipId) ? `https://content.core.api.espn.com/v1/video/clips/${clipId}` : null),
  player: (league: string, athlete: string) => { const p = pathOf(league); return p && okId(athlete) ? `${WEB}/${p}/athletes/${athlete}` : null; },
  playerOverview: (league: string, athlete: string) => { const p = pathOf(league); return p && okId(athlete) ? `${WEB}/${p}/athletes/${athlete}/overview` : null; },
};

// ---------- games ----------
/** One side of a game from any of the feed's game shapes (the scoreboard, a game's header, a team's schedule). */
export function sideOf(c: Record<string, any>): GameSide {
  const t = o(c.team);
  const recs = [...a(c.records), ...a(c.record)];
  const rec = recs.find((r) => o(r).type === "total" || o(r).name === "overall") ?? recs[0];
  const score = typeof c.score === "object" ? s(o(c.score).displayValue, 6) : s(c.score, 6);
  return {
    id: id(t.id), name: s(t.displayName, 80) || s(t.name, 80) || "TBD", short: s(t.shortDisplayName, 40) || s(t.name, 40) || s(t.displayName, 40) || "TBD",
    abbr: s(t.abbreviation, 8), score, winner: c.winner === true, record: s(o(rec).summary, 12) || s(o(rec).displayValue, 12),
    logo: logoOf(t), color: color(t.color),
  };
}

/** A game out of one event, whatever feed it came from. */
export function gameOf(e: unknown, league: string): Game | null {
  const ev = o(e), comp = o(a(ev.competitions)[0]), cs = a(comp.competitors);
  const home = cs.find((c) => o(c).homeAway === "home"), away = cs.find((c) => o(c).homeAway === "away");
  const gid = id(ev.id) || id(comp.id);
  if (!home || !away || !gid) return null;
  const status = o(comp.status ?? ev.status), st = o(status.type);
  const state = st.state === "in" || st.state === "post" ? st.state : "pre";
  return {
    id: gid, league, start: s(ev.date, 40) || s(comp.date, 40), state,
    status: s(st.shortDetail, 40) || s(st.description, 40), detail: s(st.detail, 80) || s(st.shortDetail, 80),
    period: n(status.period) || 0, clock: s(status.displayClock, 12),
    venue: s(o(comp.venue).fullName, 80), away: sideOf(o(away)), home: sideOf(o(home)),
    tv: s(o(a(comp.broadcasts)[0]).names?.[0], 30) || s(o(a(comp.geoBroadcasts)[0]).media?.shortName, 30),
    note: s(o(a(comp.notes)[0]).headline, 80),
  };
}

// ---------- one game: the full page ----------
export type Athlete = { id: string; name: string; short: string; pos: string; jersey: string; headshot: string };
export type Leader = { label: string; value: string; athlete: Athlete };
export type BoxGroup = { name: string; labels: string[]; players: (Athlete & { starter: boolean; dnp: boolean; note: string; stats: string[] })[]; totals: string[] };
export type BoxTeam = { teamId: string; abbr: string; name: string; logo: string; groups: BoxGroup[] };
export type Play = { id: string; text: string; clock: string; period: string; teamId: string; scoring: boolean; away: string; home: string };
export type Video = { id: string; title: string; thumb: string; mp4: string; hls: string; web: string; seconds: number };
export type Odds = { provider: string; line: string; overUnder: string; spread: string; awayMoney: string; homeMoney: string };
export type InjuryRow = { athleteId: string; name: string; pos: string; status: string; detail: string; date: string };
export type Story = { id: string; headline: string; description: string; published: string; image: string; url: string; video: boolean };
export type GameDetail = {
  game: Game;
  /** The home side's chance to win, 0 to 100, now (live), at the end, or the pre-game projection; null when unknown. */
  homeChance: number | null;
  chanceSource: "live" | "projection" | "";
  /** The home side's chance through the game, at most 160 points, for the chart. */
  chanceLine: number[];
  odds: Odds | null;
  leaders: { teamId: string; abbr: string; items: Leader[] }[];
  box: BoxTeam[];
  teamStats: { label: string; away: string; home: string }[];
  plays: Play[];
  videos: Video[];
  injuries: { teamId: string; abbr: string; items: InjuryRow[] }[];
  news: Story[];
  series: string;
  attendance: string;
  officials: string[];
};

export function athleteOf(v: unknown): Athlete {
  const x = o(v);
  return {
    id: id(x.id), name: s(x.displayName, 80) || s(x.fullName, 80), short: s(x.shortName, 40) || s(x.displayName, 40),
    pos: s(o(x.position).abbreviation, 8) || s(x.position, 8), jersey: s(x.jersey, 4), headshot: media(o(x.headshot).href) || media(x.headshot),
  };
}

export function storyOf(v: unknown): Story | null {
  const x = o(v), headline = s(x.headline, 200);
  if (!headline) return null;
  const url = s(o(o(x.links).web).href, 400);
  return {
    id: id(x.id) || headline.slice(0, 30), headline, description: s(x.description, 400), published: s(x.published, 40),
    image: media(o(a(x.images)[0]).url), url: /^https:\/\/(www\.)?espn\.com\//.test(url) ? url : "", video: x.type === "Media",
  };
}

export function videoOf(v: unknown): Video | null {
  const x = o(v), l = o(x.links), src = o(l.source);
  const mp4 = media(o(src.HD).href) || media(src.href) || media(o(l.mezzanine).href);
  const hls = media(o(src.HLS).href);
  if (!mp4 && !hls) return null;
  return {
    id: id(x.id) || s(x.headline, 30), title: s(x.headline, 160) || s(x.title, 160), thumb: media(x.thumbnail), mp4, hls,
    web: media(o(l.web).href), seconds: n(x.duration) || 0,
  };
}

/** The first playable clip anywhere near the top of a clip reply (its shape differs between ESPN's feeds). */
export function parseClip(raw: unknown): Video | null {
  const seen: unknown[] = [raw];
  for (let i = 0; i < seen.length && i < 60; i++) {
    const x = seen[i];
    if (Array.isArray(x)) { seen.push(...x.slice(0, 5)); continue; }
    const v = videoOf(x);
    if (v) return v;
    const r = o(x);
    for (const k of ["videos", "video", "clips", "items", "content", "header"]) if (r[k]) seen.push(r[k]);
  }
  return null;
}

/** Thins a list to at most `max` points, keeping the first and the last. */
export function thin<T>(list: T[], max: number): T[] {
  if (list.length <= max) return list;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(list[Math.round((i * (list.length - 1)) / (max - 1))]);
  return out;
}

const pct = (v: unknown) => { const x = n(v); return Number.isFinite(x) ? Math.max(0, Math.min(100, x <= 1 ? x * 100 : x)) : NaN; };

export function parseGame(raw: unknown, league: string): GameDetail | null {
  const r = o(raw), header = o(r.header), comp = o(a(header.competitions)[0]);
  const game = gameOf({ id: header.id, date: comp.date, competitions: [{ ...comp, venue: o(r.gameInfo).venue ?? comp.venue }] }, league);
  if (!game) return null;
  const sideIds = { [game.away.id]: game.away.abbr, [game.home.id]: game.home.abbr };

  // Chances: ESPN's live win probability, else its pre-game projection.
  const wp = a(r.winprobability).map((p) => pct(o(p).homeWinPercentage)).filter((x) => Number.isFinite(x));
  const pred = o(r.predictor), projHome = pct(o(pred.homeTeam).gameProjection), projAway = pct(o(pred.awayTeam).gameProjection);
  let homeChance: number | null = null, chanceSource: GameDetail["chanceSource"] = "";
  if (wp.length && game.state !== "pre") { homeChance = wp[wp.length - 1]; chanceSource = "live"; }
  else if (Number.isFinite(projHome)) { homeChance = projHome; chanceSource = "projection"; }
  else if (Number.isFinite(projAway)) { homeChance = 100 - projAway; chanceSource = "projection"; }
  if (homeChance !== null) homeChance = Math.round(homeChance * 10) / 10;

  const pc = o(a(r.pickcenter)[0] ?? a(r.odds)[0]);
  const money = (t: unknown) => { const m = o(t).moneyLine; return Number.isFinite(n(m)) ? (n(m) > 0 ? `+${n(m)}` : String(n(m))) : ""; };
  const odds: Odds | null = s(pc.details) || Number.isFinite(n(pc.overUnder)) ? {
    provider: s(o(pc.provider).name, 40), line: s(pc.details, 40), overUnder: Number.isFinite(n(pc.overUnder)) ? String(n(pc.overUnder)) : "",
    spread: Number.isFinite(n(pc.spread)) ? String(n(pc.spread)) : "", awayMoney: money(pc.awayTeamOdds), homeMoney: money(pc.homeTeamOdds),
  } : null;

  // Leaders: per team, the first athlete of each category.
  const leaders = a(r.leaders).map((t) => {
    const tt = o(o(t).team);
    const items: Leader[] = [];
    for (const cat of a(o(t).leaders)) {
      const c = o(cat), top = o(a(c.leaders)[0] ?? c);
      const athlete = athleteOf(top.athlete);
      if (!athlete.id || !s(top.displayValue)) continue;
      items.push({ label: s(c.displayName, 40) || s(c.name, 40), value: s(top.displayValue, 80), athlete });
    }
    return { teamId: id(tt.id), abbr: s(tt.abbreviation, 8), items: items.slice(0, 6) };
  }).filter((t) => t.items.length);

  const bx = o(r.boxscore);
  const box: BoxTeam[] = a(bx.players).map((p) => {
    const t = o(o(p).team);
    const groups: BoxGroup[] = a(o(p).statistics).map((g) => {
      const gg = o(g), labels = (a(gg.labels).length ? a(gg.labels) : a(gg.names)).map((x) => s(x, 12)).slice(0, 20);
      return {
        name: s(gg.text, 40) || s(gg.name, 40) || s(gg.type, 40),
        labels,
        players: a(gg.athletes).slice(0, 40).map((x) => {
          const xx = o(x);
          return { ...athleteOf(xx.athlete), starter: xx.starter === true, dnp: xx.didNotPlay === true, note: s(xx.reason, 60), stats: a(xx.stats).map((v) => s(v, 12)).slice(0, labels.length) };
        }).filter((x) => x.id),
        totals: a(gg.totals).map((v) => s(v, 12)).slice(0, labels.length),
      };
    }).filter((g) => g.labels.length && g.players.length);
    return { teamId: id(t.id), abbr: s(t.abbreviation, 8), name: s(t.displayName, 80), logo: logoOf(t), groups };
  }).filter((t) => t.groups.length);

  // Team stats side by side, away first.
  const statOf = (teamId: string) => a(a(bx.teams).map(o).find((t) => id(o(t.team).id) === teamId)?.statistics);
  const awayStats = statOf(game.away.id), homeStats = statOf(game.home.id);
  const teamStats = awayStats.map((st) => {
    const x = o(st), name = s(x.name, 60), h = o(homeStats.find((y) => o(y).name === name));
    return { label: s(x.label, 40) || s(x.displayName, 40) || name, away: s(x.displayValue, 20), home: s(h.displayValue, 20) };
  }).filter((x) => x.label && (x.away || x.home)).slice(0, 30);

  // Play-by-play: basketball, football, hockey and baseball give plays; soccer gives key events and commentary.
  const rawPlays = a(r.plays).length ? a(r.plays) : a(r.keyEvents).length ? a(r.keyEvents) : a(r.commentary);
  const plays: Play[] = rawPlays.slice(-700).map((p, i) => {
    const x = o(p), per = o(x.period), text = s(x.text, 300) || s(o(x.play).text, 300);
    return {
      id: id(x.id) || id(x.sequence) || String(i), text, clock: s(o(x.clock).displayValue, 12) || s(o(x.time).displayValue, 12),
      period: s(per.displayValue, 30) || (per.number ? `${per.type ? `${s(per.type)} ` : ""}${per.number}` : ""),
      teamId: id(o(x.team).id), scoring: x.scoringPlay === true || /goal/i.test(s(o(x.type).text)),
      away: s(x.awayScore, 6), home: s(x.homeScore, 6),
    };
  }).filter((p) => p.text);

  const videos = a(r.videos).map(videoOf).filter((v): v is Video => !!v).slice(0, 24);
  const injuries = a(r.injuries).map((t) => {
    const tt = o(o(t).team);
    return { teamId: id(tt.id), abbr: s(tt.abbreviation, 8) || sideIds[id(tt.id)] || "", items: a(o(t).injuries).map(injuryOf).filter((x): x is InjuryRow => !!x).slice(0, 25) };
  }).filter((t) => t.items.length);
  const news = a(o(r.news).articles).map(storyOf).filter((x): x is Story => !!x).slice(0, 12);
  const ser = o(a(r.seasonseries)[0]);
  const info = o(r.gameInfo);
  return {
    game, homeChance, chanceSource, chanceLine: thin(wp.map((x) => Math.round(x * 10) / 10), 160), odds, leaders, box, teamStats, plays, videos, injuries, news,
    series: s(ser.summary, 80) || s(ser.description, 80), attendance: Number.isFinite(n(info.attendance)) && n(info.attendance) > 0 ? n(info.attendance).toLocaleString("en-US") : "",
    officials: a(info.officials).map((x) => s(o(x).displayName ?? o(x).fullName, 60)).filter(Boolean).slice(0, 6),
  };
}

export function injuryOf(v: unknown): InjuryRow | null {
  const x = o(v), ath = o(x.athlete);
  const name = s(ath.displayName, 80);
  if (!name) return null;
  const linkId = s(o(a(ath.links)[0]).href).match(/\/id\/(\d+)/)?.[1] ?? "";
  return {
    athleteId: id(ath.id) || linkId, name, pos: s(o(ath.position).abbreviation, 8), status: s(x.status, 30) || s(o(x.type).description, 30),
    detail: s(x.shortComment, 300) || s(o(x.details).type, 80) || s(o(x.type).description, 80), date: s(x.date, 40),
  };
}

// ---------- standings ----------
export type StandingRow = { teamId: string; name: string; abbr: string; logo: string; seed: string; values: Record<string, string> };
export type StandingGroup = { name: string; columns: { key: string; label: string }[]; rows: StandingRow[] };
/** The columns shown, in order, when the feed has them. */
const STANDING_COLUMNS: [string, string][] = [
  ["wins", "W"], ["losses", "L"], ["ties", "T"], ["otLosses", "OTL"], ["overtimeLosses", "OTL"], ["winPercent", "PCT"], ["gamesBehind", "GB"],
  ["points", "PTS"], ["gamesPlayed", "GP"], ["pointsFor", "PF"], ["pointsAgainst", "PA"], ["pointDifferential", "DIFF"], ["differential", "DIFF"],
  ["Home", "HOME"], ["Road", "AWAY"], ["Last Ten Games", "L10"], ["streak", "STRK"],
];

export function parseStandings(raw: unknown): StandingGroup[] {
  const out: StandingGroup[] = [];
  const walk = (node: unknown, depth: number) => {
    const x = o(node);
    if (depth > 4 || out.length > 40) return;
    const entries = a(o(x.standings).entries);
    if (entries.length) {
      const rows: StandingRow[] = entries.slice(0, 60).map((e) => {
        const ee = o(e), t = o(ee.team), values: Record<string, string> = {};
        for (const st of a(ee.stats)) {
          const z = o(st), key = s(z.name, 40) || s(z.displayName, 40) || s(z.type, 40);
          if (key) values[key] = s(z.displayValue, 16) || s(z.summary, 16);
          if (s(z.displayName) && !values[s(z.displayName)]) values[s(z.displayName, 40)] = s(z.displayValue, 16) || s(z.summary, 16);
        }
        return { teamId: id(t.id), name: s(t.displayName, 80), abbr: s(t.abbreviation, 8), logo: logoOf(t), seed: values.playoffSeed || "", values };
      }).filter((r) => r.teamId);
      const seen = new Set<string>();
      const columns = STANDING_COLUMNS.filter(([k, label]) => rows.some((r) => r.values[k]) && !seen.has(label) && (seen.add(label), true)).map(([key, label]) => ({ key, label }));
      const seeded = rows.every((r) => n(r.seed) > 0);
      if (seeded) rows.sort((p, q) => n(p.seed) - n(q.seed));
      else if (columns.some((c) => c.key === "winPercent")) rows.sort((p, q) => n(q.values.winPercent) - n(p.values.winPercent));
      else if (columns.some((c) => c.key === "points")) rows.sort((p, q) => n(q.values.points) - n(p.values.points));
      out.push({ name: s(x.name, 80) || s(x.abbreviation, 40) || "Standings", columns, rows });
    }
    for (const c of a(x.children)) walk(c, depth + 1);
  };
  walk(raw, 0);
  return out;
}

// ---------- news, trades and injuries ----------
export const parseNews = (raw: unknown): Story[] => a(o(raw).articles).map(storyOf).filter((x): x is Story => !!x).slice(0, 40);

export type Move = { date: string; description: string; teamId: string; team: string; abbr: string; logo: string };
export function parseTransactions(raw: unknown): Move[] {
  return a(o(raw).transactions).map((t) => {
    const x = o(t), tm = o(x.team);
    return { date: s(x.date, 40), description: s(x.description, 400), teamId: id(tm.id), team: s(tm.displayName, 80), abbr: s(tm.abbreviation, 8), logo: logoOf(tm) };
  }).filter((m) => m.description).slice(0, 80);
}

export type TeamInjuries = { teamId: string; team: string; items: InjuryRow[] };
export function parseInjuries(raw: unknown): TeamInjuries[] {
  return a(o(raw).injuries).map((t) => {
    const x = o(t);
    return { teamId: id(x.id), team: s(x.displayName, 80), items: a(x.injuries).map(injuryOf).filter((y): y is InjuryRow => !!y).slice(0, 30) };
  }).filter((t) => t.teamId && t.items.length);
}

// ---------- a team ----------
export type RosterPlayer = Athlete & { group: string; age: string; height: string; weight: string; college: string; experience: string; injured: string };
export type TeamPage = {
  id: string; league: string; name: string; abbr: string; logo: string; color: string; record: string; standing: string;
  splits: { label: string; value: string }[]; venue: string; coach: string;
  roster: RosterPlayer[]; schedule: Game[];
};

export function parseTeam(teamRaw: unknown, rosterRaw: unknown, scheduleRaw: unknown, league: string): TeamPage | null {
  const t = o(o(teamRaw).team);
  const tid = id(t.id) || id(o(o(rosterRaw).team).id);
  if (!tid) return null;
  const items = a(o(t.record).items);
  const overall = o(items.find((x) => o(x).type === "total") ?? items[0]);
  const rr = o(rosterRaw);
  const flat = a(rr.athletes).flatMap((x) => (Array.isArray(o(x).items) ? a(o(x).items).map((y) => ({ ...o(y), __group: s(o(x).position, 30) })) : [o(x)]));
  const roster: RosterPlayer[] = flat.slice(0, 120).map((x) => ({
    ...athleteOf(x), group: s(x.__group, 30) || s(o(x.position).displayName, 30), age: s(x.age, 3), height: s(x.displayHeight, 12), weight: s(x.displayWeight, 12),
    college: s(o(x.college).name, 60), experience: s(o(x.experience).years, 3), injured: s(o(a(x.injuries)[0]).status, 30),
  })).filter((p) => p.id);
  const coach = o(a(rr.coach)[0]);
  const schedule = a(o(scheduleRaw).events).map((e) => gameOf(e, league)).filter((g): g is Game => !!g).slice(0, 120);
  return {
    id: tid, league, name: s(t.displayName, 80), abbr: s(t.abbreviation, 8), logo: logoOf(t), color: color(t.color),
    record: s(overall.summary, 16), standing: s(t.standingSummary, 80),
    splits: items.map((x) => ({ label: s(o(x).description, 30) || s(o(x).type, 30), value: s(o(x).summary, 16) })).filter((x) => x.label && x.value).slice(0, 6),
    venue: s(o(o(t.franchise).venue).fullName, 80), coach: [s(coach.firstName, 40), s(coach.lastName, 40)].filter(Boolean).join(" "),
    roster, schedule,
  };
}

// ---------- a player ----------
export type PlayerPage = {
  id: string; league: string; name: string; headshot: string; jersey: string; pos: string; team: string; teamId: string; teamLogo: string;
  bio: { label: string; value: string }[];
  stats: { labels: string[]; names: string[]; rows: { label: string; values: string[] }[] } | null;
  news: Story[];
};

export function parsePlayer(bioRaw: unknown, overviewRaw: unknown, league: string): PlayerPage | null {
  const x = o(o(bioRaw).athlete);
  const pid = id(x.id);
  if (!pid) return null;
  const team = o(x.team);
  const bio = ([
    ["Position", s(o(x.position).displayName, 40)], ["Height", s(x.displayHeight, 12)], ["Weight", s(x.displayWeight, 12)],
    ["Age", s(x.age, 3)], ["Born", s(x.displayDOB, 20)], ["Birthplace", s(x.displayBirthPlace, 80)], ["College", s(o(x.college).name, 60)],
    ["Experience", s(x.displayExperience, 30)], ["Draft", s(x.displayDraft, 60)], ["Status", s(o(x.status).name, 30)],
    ["Bats/Throws", s(x.displayBatsThrows, 20)],
  ] as [string, string][]).filter(([, v]) => v).map(([label, value]) => ({ label, value }));
  const st = o(o(overviewRaw).statistics);
  const labels = a(st.labels).map((v) => s(v, 12)).slice(0, 20);
  const rows = a(st.splits).map((r) => ({ label: s(o(r).displayName, 40), values: a(o(r).stats).map((v) => s(v, 12)).slice(0, labels.length) })).filter((r) => r.label && r.values.length).slice(0, 8);
  return {
    id: pid, league, name: s(x.displayName, 80), headshot: media(o(x.headshot).href), jersey: s(x.jersey, 4), pos: s(o(x.position).abbreviation, 8),
    team: s(team.displayName, 80), teamId: id(team.id), teamLogo: logoOf(team), bio,
    stats: labels.length && rows.length ? { labels, names: a(st.displayNames).map((v) => s(v, 40)).slice(0, labels.length), rows } : null,
    news: a(o(overviewRaw).news).map(storyOf).filter((y): y is Story => !!y).slice(0, 12),
  };
}

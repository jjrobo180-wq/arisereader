// Arise Screen: movies and shows as a full-screen swipe feed with trailers, that learns what you like (the plugin is
// components/family-hub/ScreenFeed.tsx; titles, posters and trailers come from TMDB through server/screenFeed.ts).
//
// How it learns, the way short-video feeds do:
//   - every card says something: how long you stayed (weighed against whether the trailer was playing), opening it,
//     playing the trailer, adding it to your watchlist, "Seen it", "Not for me", sharing;
//   - each signal moves the weight of the card's genres, of movies or shows, and of the lane it came from;
//   - what you loved becomes a seed: the feed asks for titles like it, the most recent ones counting most;
//   - discovery and trending never stop (floors), and a run of skips leans on them until something lands.

export type ScreenKind = "movie" | "tv";
export const GENRES = [
  { id: "action", label: "Action", movie: 28, tv: 10759 },
  { id: "adventure", label: "Adventure", movie: 12, tv: 0 },
  { id: "animation", label: "Animation", movie: 16, tv: 16 },
  { id: "comedy", label: "Comedy", movie: 35, tv: 35 },
  { id: "crime", label: "Crime", movie: 80, tv: 80 },
  { id: "documentary", label: "Documentary", movie: 99, tv: 99 },
  { id: "drama", label: "Drama", movie: 18, tv: 18 },
  { id: "family", label: "Family", movie: 10751, tv: 10751 },
  { id: "fantasy", label: "Fantasy", movie: 14, tv: 10765 },
  { id: "history", label: "History", movie: 36, tv: 10768 },
  { id: "horror", label: "Horror", movie: 27, tv: 0 },
  { id: "music", label: "Music", movie: 10402, tv: 0 },
  { id: "mystery", label: "Mystery", movie: 9648, tv: 9648 },
  { id: "romance", label: "Romance", movie: 10749, tv: 0 },
  { id: "scifi", label: "Sci-fi", movie: 878, tv: 10765 },
  { id: "thriller", label: "Thriller", movie: 53, tv: 0 },
  { id: "war", label: "War", movie: 10752, tv: 10768 },
  { id: "western", label: "Western", movie: 37, tv: 37 },
  { id: "kids", label: "Kids", movie: 0, tv: 10762 },
  { id: "reality", label: "Reality", movie: 0, tv: 10764 },
] as const;
export type GenreId = (typeof GENRES)[number]["id"];
export const GENRE_IDS = GENRES.map((g) => g.id) as GenreId[];
/** Genres that are fine for a student account (and for anyone who turns on "Family-friendly only"). */
export const SAFE_GENRES: readonly GenreId[] = ["animation", "comedy", "documentary", "family", "kids", "adventure", "music", "fantasy", "scifi"];

/** TMDB genre ids (movie or TV) → our genres. */
export function genresFrom(ids: unknown, kind: ScreenKind): GenreId[] {
  if (!Array.isArray(ids)) return [];
  const out: GenreId[] = [];
  for (const n of ids) for (const g of GENRES) if (g[kind] && g[kind] === n && !out.includes(g.id)) out.push(g.id);
  return out;
}

export type ScreenTitle = {
  key: string;            // "m603" or "t1396"
  kind: ScreenKind;
  id: number;
  title: string;
  year: string;
  overview: string;
  poster: string;         // TMDB path, e.g. "/abc.jpg" ("" if none)
  backdrop: string;
  rating: number;         // 0–10
  votes: number;
  genres: GenreId[];
  lane?: Lane;
  from?: string;          // the seed it came from
};
export type ScreenDetails = {
  trailer: string | null; // a YouTube video id
  /** A trailer as a video file (Apple's previews, when titles come from the Apple catalog). */
  video?: string;
  runtime: string;        // "2h 6m" or "3 seasons"
  cast: string[];
  where: string[];        // streaming services in the viewer's country
  cert: string;
  tagline: string;
};

export const IMG = "https://image.tmdb.org/t/p/";
const APPLE_W = { w342: 342, w500: 500, w780: 780, w1280: 1000, original: 1400 } as const;
/** A picture's address: a TMDB path, or (from the Apple catalog, used when there's no TMDB key) a full Apple address,
 *  resized to the size asked for. */
export const img = (path: string, size: "w342" | "w500" | "w780" | "w1280" | "original" = "w780") => {
  if (!path) return "";
  if (/^https:\/\/[a-z0-9.-]+\.mzstatic\.com\//.test(path)) { const w = APPLE_W[size]; return path.replace(/\/\d+x\d+bb\.(png|jpg)$/, `/${w}x${Math.round(w * 1.5)}bb.jpg`); }
  return path.startsWith("/") ? `${IMG}${size}${path}` : "";
};
export const keyOf = (kind: ScreenKind, id: number) => `${kind === "movie" ? "m" : "t"}${id}`;
export const parseKey = (key: string): { kind: ScreenKind; id: number } | null => {
  const m = /^([mt])(\d{1,12})$/.exec(key || ""); // up to 12 digits: Apple's ids are 10
  return m ? { kind: m[1] === "m" ? "movie" : "tv", id: Number(m[2]) } : null;
};

/** One TMDB list result → a card (null for anything without a picture or a description, which make poor cards). */
export function toTitle(r: any, kindHint?: ScreenKind): ScreenTitle | null {
  const kind: ScreenKind | null = r?.media_type === "movie" || r?.media_type === "tv" ? r.media_type : kindHint ?? null;
  if (!kind || typeof r?.id !== "number" || r.adult) return null;
  const title = String((kind === "movie" ? r.title : r.name) || "").trim();
  const overview = String(r.overview || "").trim();
  if (!title || !overview || (!r.backdrop_path && !r.poster_path)) return null;
  const date = String((kind === "movie" ? r.release_date : r.first_air_date) || "");
  return {
    key: keyOf(kind, r.id), kind, id: r.id, title: title.slice(0, 200), year: date.slice(0, 4), overview: overview.slice(0, 900),
    poster: typeof r.poster_path === "string" ? r.poster_path : "", backdrop: typeof r.backdrop_path === "string" ? r.backdrop_path : "",
    rating: Math.round((Number(r.vote_average) || 0) * 10) / 10, votes: Number(r.vote_count) || 0, genres: genresFrom(r.genre_ids ?? (Array.isArray(r.genres) ? r.genres.map((g: any) => g?.id) : []), kind),
  };
}

/** The best trailer in a TMDB videos list: an official YouTube trailer first, then any trailer, then a teaser. */
export function bestTrailer(videos: any): string | null {
  const list: any[] = Array.isArray(videos?.results) ? videos.results.filter((v: any) => v?.site === "YouTube" && /^[A-Za-z0-9_-]{11}$/.test(v?.key || "")) : [];
  const score = (v: any) => (v.type === "Trailer" ? 4 : v.type === "Teaser" ? 2 : v.type === "Clip" ? 1 : 0) + (v.official ? 2 : 0) + (/official trailer/i.test(v.name || "") ? 1 : 0);
  list.sort((a, b) => score(b) - score(a));
  return list.length && score(list[0]) > 0 ? list[0].key : null;
}

// ── What it learned ───────────────────────────────────────────────────────────────────────────────

export type Lane = "seed" | "genre" | "trend" | "explore";
export const LANES: readonly Lane[] = ["seed", "genre", "trend", "explore"];
export const REWARD = {
  skip: -0.5,     // gone in under 2 s
  glance: 0,      // 2–5 s
  watch: 0.5,     // 5–15 s
  dwell: 0.9,     // 15 s or more
  open: 1.4,      // opened the details
  trailer: 1.6,   // played the trailer
  save: 3,        // added to the watchlist
  seen: 1.5,      // "Seen it": it's their kind of thing, but don't show it again
  share: 3,
  nope: -3,       // "Not for me"
} as const;
export type Signal = keyof typeof REWARD;
/** How long a card stayed, as a signal. A playing trailer holds you longer, so time with one counts for less. */
export function stayed(secs: number, trailerPlaying = false): Signal {
  const t = trailerPlaying ? secs / 2.5 : secs;
  return t < 2 ? "skip" : t < 5 ? "glance" : t < 15 ? "watch" : "dwell";
}

export type Seed = { key: string; title: string; w: number; at: number };
export type ScreenProfile = {
  v: 1;
  genres: Partial<Record<GenreId, number>>;
  kinds: Record<ScreenKind, number>;
  lanes: Record<Lane, number>;
  seeds: Seed[];
  seen: string[];          // keys already shown (not shown again)
  watchlist: ScreenTitle[];
  watched: string[];       // "Seen it"
  nope: string[];
  skips: number;           // skips in a row
  n: number;               // signals so far
  familyOnly: boolean;     // only family-friendly titles (always on for students)
  updatedAt: number;
};
export const LIMITS = { seen: 3000, seeds: 50, watchlist: 500, watched: 2000, nope: 1000 } as const;

export function newProfile(genres: GenreId[] = [], now = Date.now()): ScreenProfile {
  const g: Partial<Record<GenreId, number>> = {};
  for (const id of genres) if (GENRE_IDS.includes(id)) g[id] = 2;
  return { v: 1, genres: g, kinds: { movie: 0, tv: 0 }, lanes: { seed: 0, genre: 0, trend: 0, explore: 0 }, seeds: [], seen: [], watchlist: [], watched: [], nope: [], skips: 0, n: 0, familyOnly: false, updatedAt: now };
}

const num = (v: unknown, lo = -50, hi = 50) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
const keys = (v: unknown, max: number) => (Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && !!parseKey(k)))].slice(-max) : []);
const cleanTitle = (t: any): ScreenTitle | null => {
  const k = parseKey(t?.key);
  if (!k || typeof t?.title !== "string") return null;
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  return { key: t.key, kind: k.kind, id: k.id, title: s(t.title, 200), year: s(t.year, 4), overview: s(t.overview, 900), poster: s(t.poster, 400), backdrop: s(t.backdrop, 400), rating: num(t.rating, 0, 10), votes: num(t.votes, 0, 1e8), genres: Array.isArray(t.genres) ? t.genres.filter((g: any) => GENRE_IDS.includes(g)) : [] };
};

export function cleanProfile(raw: any, now = Date.now()): ScreenProfile {
  const p = newProfile([], now);
  if (!raw || typeof raw !== "object") return p;
  for (const g of GENRE_IDS) { const w = num(raw.genres?.[g]); if (w) p.genres[g] = w; }
  p.kinds = { movie: num(raw.kinds?.movie), tv: num(raw.kinds?.tv) };
  for (const l of LANES) p.lanes[l] = num(raw.lanes?.[l], -5, 5);
  p.seeds = (Array.isArray(raw.seeds) ? raw.seeds : []).filter((s: any) => parseKey(s?.key) && typeof s?.title === "string").map((s: any) => ({ key: s.key, title: String(s.title).slice(0, 200), w: num(s.w), at: num(s.at, 0, 9e15) })).slice(-LIMITS.seeds);
  p.seen = keys(raw.seen, LIMITS.seen);
  p.watchlist = (Array.isArray(raw.watchlist) ? raw.watchlist : []).map(cleanTitle).filter((t: ScreenTitle | null): t is ScreenTitle => !!t).slice(0, LIMITS.watchlist);
  p.watched = keys(raw.watched, LIMITS.watched);
  p.nope = keys(raw.nope, LIMITS.nope);
  p.skips = num(raw.skips, 0, 100);
  p.n = num(raw.n, 0, 1e9);
  p.familyOnly = raw.familyOnly === true;
  p.updatedAt = num(raw.updatedAt, 0, 9e15) || now;
  return p;
}

/** Two devices' profiles: the newer one's weights and settings, both of their lists. */
export function mergeProfiles(a: ScreenProfile, b: ScreenProfile): ScreenProfile {
  const [nw, old] = a.updatedAt >= b.updatedAt ? [a, b] : [b, a];
  const list = <T,>(x: T[], y: T[], max: number, k: (t: T) => string) => { const seen = new Set<string>(); const out: T[] = []; for (const t of [...x, ...y]) { const id = k(t); if (!seen.has(id)) { seen.add(id); out.push(t); } } return out.slice(0, max); };
  return {
    ...nw,
    seen: [...new Set([...old.seen, ...nw.seen])].slice(-LIMITS.seen),
    watchlist: list(nw.watchlist, old.watchlist, LIMITS.watchlist, (t) => t.key),
    watched: [...new Set([...old.watched, ...nw.watched])].slice(-LIMITS.watched),
    nope: [...new Set([...old.nope, ...nw.nope])].slice(-LIMITS.nope),
    seeds: list(nw.seeds, old.seeds, LIMITS.seeds, (s) => s.key),
  };
}

/** One signal about one card: its genres, movie-or-show and lane move by the reward; a strong one makes it a seed. */
export function learn(p: ScreenProfile, t: Pick<ScreenTitle, "key" | "title" | "kind" | "genres" | "lane">, signal: Signal, now = Date.now()): ScreenProfile {
  const r = REWARD[signal];
  const genres = { ...p.genres };
  const share = t.genres.length ? 1 / Math.sqrt(t.genres.length) : 0;
  for (const g of t.genres) genres[g] = Math.max(-20, Math.min(20, (genres[g] ?? 0) * 0.995 + r * share));
  const kinds = { ...p.kinds, [t.kind]: Math.max(-20, Math.min(20, p.kinds[t.kind] * 0.995 + r * 0.5)) };
  const lanes = { ...p.lanes };
  if (t.lane) lanes[t.lane] = Math.max(-5, Math.min(5, lanes[t.lane] * 0.98 + r * 0.15));
  let seeds = p.seeds;
  if (r >= 0.9) {
    const old = seeds.find((s) => s.key === t.key);
    seeds = [...seeds.filter((s) => s.key !== t.key), { key: t.key, title: t.title, w: (old?.w ?? 0) + r, at: now }].slice(-LIMITS.seeds);
  } else if (r < 0) seeds = seeds.map((s) => (s.key === t.key ? { ...s, w: s.w + r } : s));
  const out: ScreenProfile = { ...p, genres, kinds, lanes, seeds, n: p.n + 1, skips: signal === "skip" ? p.skips + 1 : r > 0 ? 0 : p.skips, updatedAt: now };
  if (signal === "nope") out.nope = [...new Set([...p.nope, t.key])].slice(-LIMITS.nope);
  if (signal === "seen") out.watched = [...new Set([...p.watched, t.key])].slice(-LIMITS.watched);
  return out;
}

export const markSeen = (p: ScreenProfile, ks: string[]): ScreenProfile => ({ ...p, seen: [...new Set([...p.seen, ...ks])].slice(-LIMITS.seen) });
export const onWatchlist = (p: ScreenProfile, key: string) => p.watchlist.some((t) => t.key === key);
export function toggleWatchlist(p: ScreenProfile, t: ScreenTitle, now = Date.now()): ScreenProfile {
  if (onWatchlist(p, t.key)) return { ...p, watchlist: p.watchlist.filter((x) => x.key !== t.key), updatedAt: now };
  const { lane: _l, from: _f, ...keep } = t;
  return learn({ ...p, watchlist: [keep, ...p.watchlist].slice(0, LIMITS.watchlist) }, t, "save", now);
}

// ── What comes next ──────────────────────────────────────────────────────────────────────────────

export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const weighted = <T,>(items: { v: T; w: number }[], rand: () => number): T | null => {
  const live = items.filter((i) => i.w > 0);
  const total = live.reduce((a, b) => a + b.w, 0);
  if (!total) return null;
  let x = rand() * total;
  for (const i of live) if ((x -= i.w) <= 0) return i.v;
  return live[live.length - 1].v;
};

export function laneOdds(p: ScreenProfile): Record<Lane, number> {
  const exp = (x: number) => Math.exp(Math.max(-3, Math.min(3, x)) * 1.2);
  const learned = Math.min(1, p.n / 30);
  const raw: Record<Lane, number> = {
    seed: p.seeds.some((s) => s.w > 0) ? exp(p.lanes.seed) * (0.4 + learned) : 0,
    genre: Object.values(p.genres).some((w) => (w ?? 0) > 0) ? exp(p.lanes.genre) * (0.9 - learned * 0.3) : 0,
    trend: exp(p.lanes.trend) * 0.5,
    explore: exp(p.lanes.explore) * 0.35,
  };
  const rut = Math.max(0, p.skips - 2);
  if (rut) { raw.explore *= 1 + rut * 0.8; raw.trend *= 1 + rut * 0.5; }
  const total = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  const odds = {} as Record<Lane, number>;
  for (const l of LANES) odds[l] = raw[l] / total;
  const FLOOR: Partial<Record<Lane, number>> = { explore: 0.1, trend: 0.08 };
  const low = LANES.filter((l) => FLOOR[l] !== undefined && odds[l] < FLOOR[l]!);
  if (low.length) {
    const fixed = low.reduce((a, l) => a + FLOOR[l]!, 0);
    const others = LANES.filter((l) => !low.includes(l));
    const left = others.reduce((a, l) => a + odds[l], 0) || 1;
    for (const l of low) odds[l] = FLOOR[l]!;
    for (const l of others) odds[l] = (odds[l] / left) * (1 - fixed);
  }
  return odds;
}

export const SESSION_GAP_MS = 2 * 3600_000;
export function pickLane(p: ScreenProfile, rand: () => number, now = Date.now()): Lane {
  if (p.n >= 5 && now - p.updatedAt >= SESSION_GAP_MS && p.seeds.some((s) => s.w > 0)) return "seed";
  const odds = laneOdds(p);
  let x = rand();
  for (const l of LANES) if ((x -= odds[l]) <= 0) return l;
  return "explore";
}
/** A loved title to find more like: by weight, fading over two weeks, with the last half hour counting up to 4x. */
export function pickSeed(p: ScreenProfile, rand: () => number, now = Date.now()): Seed | null {
  return weighted(p.seeds.map((s) => ({ v: s, w: s.w * Math.pow(0.5, (now - s.at) / (14 * 86_400_000)) * (1 + 3 * Math.exp(-(now - s.at) / 1_800_000)) })), rand);
}
export function pickGenre(p: ScreenProfile, rand: () => number): GenreId | null {
  const allowed = p.familyOnly ? SAFE_GENRES : GENRE_IDS;
  return weighted(allowed.map((g) => ({ v: g, w: p.genres[g] ?? 0 })), rand);
}
/** Movies or shows, leaning the way they lean, never all one. */
export function pickKind(p: ScreenProfile, rand: () => number): ScreenKind {
  const d = Math.max(-3, Math.min(3, (p.kinds.movie - p.kinds.tv) / 4));
  return rand() < 1 / (1 + Math.exp(-d)) * 0.8 + 0.1 ? "movie" : "tv";
}

/** Movies or shows for a genre only one of them has (romance is movies, reality is shows). */
export const kindFor = (g: GenreId, kind: ScreenKind): ScreenKind => { const x = GENRES.find((y) => y.id === g); return !x || x[kind] ? kind : kind === "movie" ? "tv" : "movie"; };

/** What to ask the server for next. */
export type Ask = { lane: Lane; kind: ScreenKind; genre?: GenreId; from?: string; page: number };
export function nextAsk(p: ScreenProfile, rand: () => number, now = Date.now()): Ask {
  let lane = pickLane(p, rand, now);
  const kind = pickKind(p, rand);
  const page = 1 + Math.floor(rand() * (lane === "explore" ? 20 : lane === "trend" ? 3 : 5));
  if (lane === "seed") { const s = pickSeed(p, rand, now); if (s) return { lane, kind: parseKey(s.key)!.kind, from: s.key, page: 1 + Math.floor(rand() * 2) }; lane = "genre"; }
  if (lane === "genre") { const g = pickGenre(p, rand); if (g) return { lane, kind: kindFor(g, kind), genre: g, page }; lane = "explore"; }
  if (lane === "explore") {
    const pool = p.familyOnly ? SAFE_GENRES : GENRE_IDS.filter((g) => (p.genres[g] ?? 0) > -4);
    const g: GenreId = pool[Math.floor(rand() * pool.length)] ?? "comedy";
    return { lane, kind: kindFor(g, kind), genre: g, page };
  }
  return { lane: "trend", kind, page };
}

/** New cards from a server answer: not shown before, not turned down, not seen, and safe when it must be. */
export function freshCards(items: ScreenTitle[], p: Pick<ScreenProfile, "seen" | "nope" | "watched" | "familyOnly">, ask?: Pick<Ask, "lane" | "from">): ScreenTitle[] {
  const skip = new Set([...p.seen, ...p.nope, ...p.watched]);
  const out: ScreenTitle[] = [];
  for (const t of items) {
    if (skip.has(t.key) || out.some((o) => o.key === t.key)) continue;
    if (p.familyOnly && !isFamily(t)) continue;
    out.push(ask ? { ...t, lane: ask.lane, ...(ask.from ? { from: ask.from } : {}) } : t);
  }
  return out;
}
/** Family-friendly by genre: no horror, thriller, crime or war, and at least one family-friendly genre. */
export const isFamily = (t: Pick<ScreenTitle, "genres">) => !t.genres.some((g) => g === "horror" || g === "thriller" || g === "crime" || g === "war") && t.genres.some((g) => SAFE_GENRES.includes(g));

/** Mixes a batch so the same lane or genre doesn't come three times in a row. */
export function weave(cards: ScreenTitle[]): ScreenTitle[] {
  const left = [...cards];
  const out: ScreenTitle[] = [];
  while (left.length) {
    const prev = out.slice(-2);
    const same = (t: ScreenTitle) => prev.length === 2 && prev.every((q) => q.genres[0] && q.genres[0] === t.genres[0]);
    const i = left.findIndex((t) => !same(t));
    out.push(left.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

/** The shown runtime: "2h 6m" for a movie, "3 seasons" for a show. */
export function runtimeText(kind: ScreenKind, d: any): string {
  if (kind === "movie") { const m = Number(d?.runtime) || 0; return m ? `${m >= 60 ? `${Math.floor(m / 60)}h ` : ""}${m % 60 ? `${m % 60}m` : ""}`.trim() : ""; }
  const s = Number(d?.number_of_seasons) || 0;
  return s ? `${s} season${s === 1 ? "" : "s"}` : "";
}
/** The US rating (PG-13, TV-14…) from TMDB's release_dates or content_ratings. */
export function certOf(kind: ScreenKind, d: any, country = "US"): string {
  if (kind === "movie") {
    const r = (d?.release_dates?.results || []).find((x: any) => x?.iso_3166_1 === country);
    const c = (r?.release_dates || []).map((x: any) => x?.certification).find((c: any) => typeof c === "string" && c.trim());
    return c ? String(c).trim() : "";
  }
  const r = (d?.content_ratings?.results || []).find((x: any) => x?.iso_3166_1 === country);
  return typeof r?.rating === "string" ? r.rating : "";
}
/** Not for a student account: R, NC-17, TV-MA. */
export const adultCert = (c: string) => /^(R|NC-17|TV-MA|X)$/i.test(c.trim());

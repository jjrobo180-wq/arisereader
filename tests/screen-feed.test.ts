import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerScreenRoutes } from "../server/screenFeed";
import {
  bestTrailer, certOf, cleanProfile, freshCards, isFamily, laneOdds, learn, mergeProfiles, newProfile, nextAsk, parseKey, rng, runtimeText, stayed, toTitle, toggleWatchlist,
  type ScreenTitle,
} from "../shared/screenFeed";
import { PLUGINS, familyShareable } from "../shared/pluginStore";
import { WORK_ADD_ON_TABS } from "../shared/teacherHub";
import { TOGGLEABLE } from "../shared/familyHub";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const card = (o: Partial<ScreenTitle> = {}): ScreenTitle => ({ key: "m1", kind: "movie", id: 1, title: "Northbound", year: "2026", overview: "A train.", poster: "/p.jpg", backdrop: "/b.jpg", rating: 8.1, votes: 900, genres: ["thriller"], ...o });

test("TMDB results become cards; trailers, runtimes and ratings are read right", () => {
  const m = toTitle({ id: 603, title: "The Matrix", overview: "Neo wakes up.", release_date: "1999-03-31", poster_path: "/p.jpg", backdrop_path: "/b.jpg", vote_average: 8.24, vote_count: 25000, genre_ids: [28, 878] }, "movie")!;
  assert.deepEqual([m.key, m.year, m.rating, m.genres], ["m603", "1999", 8.2, ["action", "scifi"]]);
  const t = toTitle({ media_type: "tv", id: 1396, name: "Breaking Bad", overview: "A teacher.", first_air_date: "2008-01-20", poster_path: "/x.jpg", genre_ids: [18, 80] })!;
  assert.deepEqual([t.key, t.kind, t.genres], ["t1396", "tv", ["drama", "crime"]]);
  assert.equal(toTitle({ id: 1, title: "No picture", overview: "x" }, "movie"), null);
  assert.equal(toTitle({ id: 1, title: "Adult", overview: "x", poster_path: "/a", adult: true }, "movie"), null);
  assert.deepEqual(parseKey("t1396"), { kind: "tv", id: 1396 });
  assert.equal(parseKey("x1"), null);

  assert.equal(bestTrailer({ results: [{ site: "YouTube", key: "aaaaaaaaaaa", type: "Clip" }, { site: "YouTube", key: "bbbbbbbbbbb", type: "Trailer", official: true }, { site: "Vimeo", key: "c", type: "Trailer" }] }), "bbbbbbbbbbb");
  assert.equal(bestTrailer({ results: [{ site: "YouTube", key: "bad key", type: "Trailer" }] }), null);
  assert.equal(runtimeText("movie", { runtime: 126 }), "2h 6m");
  assert.equal(runtimeText("tv", { number_of_seasons: 1 }), "1 season");
  assert.equal(certOf("movie", { release_dates: { results: [{ iso_3166_1: "US", release_dates: [{ certification: "" }, { certification: "PG-13" }] }] } }), "PG-13");
  assert.equal(certOf("tv", { content_ratings: { results: [{ iso_3166_1: "US", rating: "TV-MA" }] } }), "TV-MA");
});

test("the feed learns from every card, and keeps discovering", () => {
  let p = newProfile(["comedy"], 0);
  assert.equal(stayed(1), "skip");
  assert.equal(stayed(20), "dwell");
  assert.equal(stayed(20, true), "watch", "time with a trailer playing counts for less");
  p = learn(p, card({ lane: "genre" }), "save", 1000);
  assert.ok((p.genres.thriller ?? 0) > 2);
  assert.equal(p.seeds[0].key, "m1", "a strong signal makes it a seed");
  p = learn(p, card({ key: "m2", id: 2, genres: ["horror"] }), "nope", 2000);
  assert.ok((p.genres.horror ?? 0) < 0);
  assert.deepEqual(p.nope, ["m2"]);
  // Skips in a row lean on discovery and trending.
  let q = p;
  const before = laneOdds(q).explore;
  for (let i = 0; i < 6; i++) q = learn(q, card({ key: `m${10 + i}`, id: 10 + i, genres: ["drama"] }), "skip", 3000 + i);
  assert.ok(laneOdds(q).explore > before);
  assert.ok(laneOdds(p).explore >= 0.1 && laneOdds(p).trend >= 0.08, "discovery and trending never stop");
  // What comes next, many times over: valid asks, seeds point at loved titles.
  const r = rng(42);
  for (let i = 0; i < 200; i++) {
    const a = nextAsk(p, r, 5000);
    assert.ok(a.page >= 1);
    if (a.lane === "seed") assert.equal(a.from, "m1");
    if (a.lane === "genre") assert.ok(a.genre && (p.genres[a.genre] ?? 0) > 0);
  }
});

test("family-friendly only, watchlist, and two devices merging", () => {
  const p = { ...newProfile([], 0), familyOnly: true, seen: ["m5"] };
  const items = [card({ key: "m5", id: 5, genres: ["comedy"] }), card({ key: "m6", id: 6, genres: ["horror"] }), card({ key: "m7", id: 7, genres: ["animation", "family"] })];
  assert.deepEqual(freshCards(items, p).map((c) => c.key), ["m7"]);
  assert.equal(isFamily(card({ genres: ["comedy", "crime"] })), false);
  for (let i = 0; i < 200; i++) { const a = nextAsk(p, rng(i + 1)); if (a.genre) assert.ok(["animation", "comedy", "documentary", "family", "kids", "adventure", "music", "fantasy", "scifi"].includes(a.genre), a.genre); }
  let w = toggleWatchlist(newProfile([], 0), card({ lane: "trend" }), 10);
  assert.equal(w.watchlist.length, 1);
  assert.equal("lane" in w.watchlist[0], false);
  const laptop = { ...newProfile([], 0), watchlist: [card({ key: "t9", kind: "tv", id: 9 })], updatedAt: 5 };
  const both = mergeProfiles(w, laptop);
  assert.deepEqual(both.watchlist.map((t) => t.key).sort(), ["m1", "t9"]);
  w = toggleWatchlist(w, card(), 20);
  assert.equal(w.watchlist.length, 0);
  assert.equal(cleanProfile({ genres: { comedy: 999, nope: 3 }, seen: ["m1", "bad"] }).genres.comedy, 50);
  assert.deepEqual(cleanProfile({ seen: ["m1", "bad", 4] }).seen, ["m1"]);
});

function fakeApp() {
  const routes = new Map<string, any[]>();
  const add = (method: string) => (path: any, ...handlers: any[]) => { routes.set(`${method} ${path}`, handlers); };
  const app: any = new Proxy({}, { get: (_t, prop: string) => (["get", "post", "put", "delete"].includes(prop) ? add(prop.toUpperCase()) : () => app) });
  const run = async (method: string, path: string, o: { params?: any; query?: any; body?: any; user?: any }) => {
    const res: any = { code: 200, body: null, headers: {} as Record<string, string>, set: (k: string, v: string) => { res.headers[k] = v; return res; }, removeHeader: () => res, end: () => res, send: (b: any) => { res.body = b; return res; }, status: (c: number) => { res.code = c; return res; }, json: (b: any) => { res.body = b; return res; } };
    const req: any = { params: o.params ?? {}, query: o.query ?? {}, body: o.body, user: o.user };
    for (const h of routes.get(`${method} ${path}`)!) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    return res;
  };
  return { app, run };
}

test("Arise Screen's server: TMDB behind it, students kept to family titles, a safe trailer page, taste on the account", async () => {
  const settings = new Map<string, string>();
  const calls: string[] = [];
  const fakeFetch = (async (url: string) => {
    calls.push(url);
    const u = new URL(url);
    const body = u.pathname.endsWith("/trending/movie/week") ? { results: [{ id: 1, title: "Scary", overview: "Boo.", poster_path: "/a", genre_ids: [27] }, { id: 2, title: "Fun", overview: "Ha.", poster_path: "/b", genre_ids: [35, 10751] }] }
      : u.pathname.includes("/discover/") ? { results: [{ id: 3, title: "Toon", overview: "Draw.", poster_path: "/c", genre_ids: [16, 10751] }] }
      : u.pathname === "/3/movie/3" ? { runtime: 95, videos: { results: [{ site: "YouTube", key: "dQw4w9WgXcQ", type: "Trailer", official: true }] }, release_dates: { results: [{ iso_3166_1: "US", release_dates: [{ certification: "PG" }] }] }, credits: { cast: [{ name: "A" }] }, "watch/providers": { results: { US: { flatrate: [{ provider_name: "Some Service" }] } } } }
      : u.pathname === "/3/movie/4" ? { runtime: 120, release_dates: { results: [{ iso_3166_1: "US", release_dates: [{ certification: "R" }] }] } }
      : {};
    return { ok: true, status: 200, json: async () => body } as any;
  }) as typeof fetch;
  const { app, run } = fakeApp();
  const was = process.env.TMDB_API_KEY;
  delete process.env.TMDB_API_KEY;
  registerScreenRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, { getSetting: async (k) => settings.get(k) ?? null, upsertSetting: async (k, v) => { settings.set(k, v); } }, fakeFetch);
  const adult = { id: 1, role: "parent" }, kid = { id: 2, role: "student" };
  try {
    // No TMDB key: Apple's free catalog stands in (server/screenApple.ts), so Screen still works.
    assert.deepEqual((await run("GET", "/api/screen/status", {})).body, { ready: true, source: "apple" });
    const noKey = await run("GET", "/api/screen/list", { query: { lane: "trend" }, user: adult });
    assert.equal(noKey.code, 200);
    assert.ok(calls.some((u) => u.startsWith("https://itunes.apple.com/us/rss/topmovies/")), "asked Apple, not TMDB");
    calls.length = 0;
    process.env.TMDB_API_KEY = "0123456789abcdef0123456789abcdef";
    assert.equal((await run("GET", "/api/screen/status", {})).body.ready, true);

    const t = await run("GET", "/api/screen/list", { query: { lane: "trend", kind: "movie" }, user: adult });
    assert.deepEqual(t.body.items.map((c: any) => c.title), ["Scary", "Fun"]);
    assert.ok(calls[0].includes("api_key=") && calls[0].includes("include_adult=false"));
    // A student asking for trending gets family discovery instead.
    const k = await run("GET", "/api/screen/list", { query: { lane: "trend", kind: "movie", genre: "horror" }, user: kid });
    assert.deepEqual(k.body.items.map((c: any) => c.title), ["Toon"]);
    assert.ok(calls.at(-1)!.includes("/discover/movie") && calls.at(-1)!.includes("certification.lte=PG-13") && calls.at(-1)!.includes("without_genres=27"));

    const d = await run("GET", "/api/screen/title/:key", { params: { key: "m3" }, user: kid });
    assert.deepEqual(d.body, { trailer: "dQw4w9WgXcQ", runtime: "1h 35m", cert: "PG", tagline: "", cast: ["A"], where: ["Some Service"] });
    assert.equal((await run("GET", "/api/screen/title/:key", { params: { key: "m4" }, user: kid })).code, 404, "an R-rated title isn't shown to a student");
    assert.equal((await run("GET", "/api/screen/title/:key", { params: { key: "m4" }, user: adult })).body.cert, "R");

    const page = await run("GET", "/api/screen/player/:video", { params: { video: "dQw4w9WgXcQ" }, query: {} });
    assert.match(page.body, /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?autoplay=1&playsinline=1&mute=1/);
    assert.equal((await run("GET", "/api/screen/player/:video", { params: { video: "<script>x" }, query: {} })).code, 400);

    await run("PUT", "/api/screen/profile", { body: { profile: { ...newProfile(["comedy"], 1), familyOnly: false } }, user: kid });
    assert.equal((await run("GET", "/api/screen/profile", { user: kid })).body.profile.familyOnly, true, "always family-friendly for a student");
    assert.equal((await run("GET", "/api/screen/profile", { user: adult })).body.profile, null);
  } finally { if (was === undefined) delete process.env.TMDB_API_KEY; else process.env.TMDB_API_KEY = was; }
});

test("Arise Screen is a plugin in every hub", () => {
  const life = PLUGINS.find((p) => p.id === "life-screen")!, work = PLUGINS.find((p) => p.id === "work-screen")!;
  assert.deepEqual(life.target, { kind: "section", section: "screen" });
  assert.deepEqual(work.target, { kind: "tab", tab: "screen" });
  assert.ok(familyShareable(life), "FamilyHub can add it: movie night is a family thing");
  assert.ok(TOGGLEABLE.includes("screen") && WORK_ADD_ON_TABS.includes("screen"));
  assert.match(read("client/src/pages/AriseTodo.tsx"), /shown === "screen" \? <ScreenFeed/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /tab === "screen" && <ScreenFeed/);
});

test("without a TMDB key, Screen uses Apple's free catalog: top movies with trailers, genres, students only Kids & Family, search", async () => {
  const { fromFeedEntry, fromSearchResult, createAppleCatalog, KID_SAFE } = await import("../server/screenApple");
  const { img, parseKey } = await import("../shared/screenFeed");
  // A real entry from https://itunes.apple.com/us/rss/topmovies/json (Dec 2, 2026), trimmed.
  const entry = { "im:name": { label: "The Odyssey (2026)" }, "im:image": [{ label: "https://is1-ssl.mzstatic.com/image/thumb/Video211/v4/d8/x/ART.jpg/40x60bb.png" }, { label: "https://is1-ssl.mzstatic.com/image/thumb/Video211/v4/d8/x/ART.jpg/115x170bb.png" }],
    summary: { label: "Christopher Nolan brings Homer's saga to the screen." }, link: [{ attributes: { rel: "alternate", href: "https://itunes.apple.com/us/movie/the-odyssey-2026/id6821732138?uo=2" } },
      { attributes: { rel: "enclosure", type: "video/x-m4v", href: "https://video-ssl.itunes.apple.com/itunes-assets/Video221/v4/e7/x/mzvf_1.640x354.h264lc.U.p.m4v" } }],
    id: { attributes: { "im:id": "6821732138" } }, category: { attributes: { term: "Action & Adventure" } }, "im:releaseDate": { label: "2026-07-17T00:00:00-07:00" } };
  const item = fromFeedEntry(entry)!;
  assert.equal(item.title.key, "m6821732138");
  assert.ok(parseKey(item.title.key), "Apple's 10-digit ids are valid keys");
  assert.deepEqual(item.title.genres, ["action", "adventure"]);
  assert.equal(item.title.year, "2026");
  assert.match(item.details.video!, /^https:\/\/video-ssl\.itunes\.apple\.com\/.*\.m4v$/);
  assert.equal(img(item.title.poster, "w780"), "https://is1-ssl.mzstatic.com/image/thumb/Video211/v4/d8/x/ART.jpg/780x1170bb.jpg", "a big poster, not the thumbnail");
  assert.equal(img("/abc.jpg", "w342"), "https://image.tmdb.org/t/p/w342/abc.jpg", "TMDB pictures unchanged");
  assert.equal(img("https://evil.example.com/x.png"), "", "no other site's pictures");
  assert.equal(fromFeedEntry({ ...entry, link: [{ attributes: { rel: "enclosure", href: "javascript:alert(1)" } }] })!.details.video, undefined);
  assert.ok(KID_SAFE("PG") && KID_SAFE("G") && !KID_SAFE("R") && !KID_SAFE("PG-13"));
  assert.equal(fromSearchResult({ trackId: 5, trackName: "X", kind: "song", artworkUrl100: "https://is1-ssl.mzstatic.com/a/100x100bb.jpg" }), null, "only movies");

  const urls: string[] = [];
  const fetcher = (async (url: string) => {
    urls.push(url);
    const body = url.includes("/rss/topmovies/") ? { feed: { entry: [entry, { ...entry, id: { attributes: { "im:id": "206329718" } }, "im:name": { label: "Muppets" }, category: { attributes: { term: "Kids & Family" } } }] } }
      : url.includes("/search?") ? { results: [{ trackId: 7, trackName: "Up", kind: "feature-movie", artworkUrl100: "https://is1-ssl.mzstatic.com/a/100x100bb.jpg", contentAdvisoryRating: "PG", previewUrl: "https://video-ssl.itunes.apple.com/a.m4v", trackTimeMillis: 5760000, primaryGenreName: "Kids & Family" },
        { trackId: 8, trackName: "Gory", kind: "feature-movie", artworkUrl100: "https://is1-ssl.mzstatic.com/b/100x100bb.jpg", contentAdvisoryRating: "R", primaryGenreName: "Horror" }] } : {};
    return { ok: true, status: 200, json: async () => body } as any;
  }) as typeof fetch;
  const cat = createAppleCatalog(fetcher);
  assert.deepEqual((await cat.list({ lane: "trend", page: 1, student: false })).map((t) => t.title), ["The Odyssey (2026)", "Muppets"]);
  await cat.list({ lane: "genre", genre: "comedy", page: 1, student: false });
  assert.ok(urls.some((u) => u.includes("/genre=4404/")), "a genre asks Apple's genre list");
  await cat.list({ lane: "trend", genre: "horror", page: 1, student: true });
  assert.ok(urls.at(-1)!.includes("/genre=4410/"), "a student only ever gets Kids & Family");
  assert.deepEqual((await cat.search("up", true)).map((t) => t.title), ["Up"], "students don't see R in search");
  const d = await cat.details("m7", false);
  assert.equal(d!.runtime, "1h 36m");
  assert.equal(await cat.details("m8", true), null);
});

test("a playing trailer sits on a clean dark screen (no blurred poster), with a small sharp poster by the title", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("client/src/components/family-hub/ScreenFeed.tsx", "utf8");
  assert.doesNotMatch(src, /blur-xl/, "no blurred background");
  assert.match(src, /\$\{play \? "opacity-0" : "opacity-90"\}/);
  assert.match(src, /top-\[22%\] aspect-video/);
  assert.match(src, /\{play && c\.poster && <img src=\{img\(c\.poster, "w342"\)\}/);
});

test("the Plugin Store's tabs fit on a phone (Connections reads Connect there; Arcade added Dec 15, 2026, fits at 320px)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.equal((src.match(/h-10 min-w-0 flex-auto whitespace-nowrap rounded-xl px-1\.5 text-\[13px\]/g) || []).length, 4);
  assert.match(src, /<span className="sm:hidden">Connect<\/span><span className="hidden sm:inline">Connections<\/span>/);
});

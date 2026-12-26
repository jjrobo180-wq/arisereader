// Arise Screen without a TMDB key (Dec 2, 2026: the live server had none, so Screen showed "can't reach its movie
// library" and did nothing). Titles, posters and trailers come from Apple's free iTunes catalog instead, which needs
// no key: its top-movies feeds (overall and by genre, with a preview video for each) and its search.
import { GENRES, type GenreId, type ScreenDetails, type ScreenTitle } from "../shared/screenFeed";

/** Apple's movie genres (the store's ids) for ours. */
const APPLE_GENRE: Partial<Record<GenreId, number>> = {
  action: 4401, adventure: 4401, animation: 4410, comedy: 4404, crime: 4416, documentary: 4405, drama: 4406, family: 4410,
  fantasy: 4413, history: 4406, horror: 4408, music: 4411, mystery: 4416, romance: 4412, scifi: 4413, thriller: 4416,
  war: 4406, western: 4418, kids: 4410, reality: 4405,
};
/** Ours for Apple's genre names. */
const OURS: [RegExp, GenreId[]][] = [
  [/action|adventure/i, ["action", "adventure"]], [/comedy/i, ["comedy"]], [/documentar/i, ["documentary"]], [/drama|independent|foreign/i, ["drama"]],
  [/kids|family/i, ["family", "animation"]], [/anime|animation/i, ["animation"]], [/horror/i, ["horror"]], [/romance/i, ["romance"]],
  [/sci-fi|fantasy/i, ["scifi", "fantasy"]], [/thriller/i, ["thriller", "mystery"]], [/western/i, ["western"]], [/music/i, ["music"]], [/holiday/i, ["family"]],
];
const genresOf = (name: string): GenreId[] => [...new Set(OURS.filter(([re]) => re.test(name)).flatMap(([, g]) => g))];
const VIDEO = /^https:\/\/[a-z0-9.-]+\.(itunes\.apple\.com|apple\.com|mzstatic\.com)\/[^\s"'<>]+$/i;
const IMAGE = /^https:\/\/[a-z0-9.-]+\.mzstatic\.com\/[^\s"'<>]+$/i;
/** Ratings fine for a student account. */
export const KID_SAFE = (cert: string) => !cert || /^(G|PG|TV-Y|TV-Y7|TV-G|TV-PG)$/i.test(cert);

export type AppleItem = { title: ScreenTitle; details: ScreenDetails };

/** One entry of Apple's top-movies feed → a card and its details. */
export function fromFeedEntry(e: any): AppleItem | null {
  const id = Number(e?.id?.attributes?.["im:id"]);
  const name = String(e?.["im:name"]?.label || "").trim();
  const summary = String(e?.summary?.label || "").trim();
  const images: any[] = Array.isArray(e?.["im:image"]) ? e["im:image"] : [];
  const poster = String(images[images.length - 1]?.label || "");
  if (!id || !name || !IMAGE.test(poster)) return null;
  const links: any[] = Array.isArray(e?.link) ? e.link : e?.link ? [e.link] : [];
  const video = String(links.find((l) => l?.attributes?.rel === "enclosure")?.attributes?.href || "");
  const genre = String(e?.category?.attributes?.term || "");
  return {
    title: { key: `m${id}`, kind: "movie", id, title: name.slice(0, 200), year: String(e?.["im:releaseDate"]?.label || "").slice(0, 4), overview: (summary || name).slice(0, 900), poster, backdrop: "", rating: 0, votes: 0, genres: genresOf(genre) },
    details: { trailer: null, video: VIDEO.test(video) ? video : undefined, runtime: "", cast: [], where: ["Apple TV"], cert: "", tagline: "" },
  };
}

/** One result of Apple's search → a card and its details. */
export function fromSearchResult(r: any): (AppleItem & { cert: string }) | null {
  const id = Number(r?.trackId);
  const name = String(r?.trackName || "").trim();
  const art = String(r?.artworkUrl100 || "");
  if (!id || !name || r?.kind !== "feature-movie" || !IMAGE.test(art)) return null;
  const mins = Math.round((Number(r?.trackTimeMillis) || 0) / 60000);
  const cert = String(r?.contentAdvisoryRating || "").slice(0, 10);
  const video = String(r?.previewUrl || "");
  return {
    cert,
    title: { key: `m${id}`, kind: "movie", id, title: name.slice(0, 200), year: String(r?.releaseDate || "").slice(0, 4), overview: String(r?.longDescription || r?.shortDescription || name).slice(0, 900), poster: art, backdrop: "", rating: 0, votes: 0, genres: genresOf(String(r?.primaryGenreName || "")) },
    details: { trailer: null, video: VIDEO.test(video) ? video : undefined, runtime: mins ? `${Math.floor(mins / 60) ? `${Math.floor(mins / 60)}h ` : ""}${mins % 60}m` : "", cast: [], where: ["Apple TV"], cert, tagline: "" },
  };
}

/** The Apple catalog: lists by lane and genre, search, and the details of anything it has handed out. */
export function createAppleCatalog(fetcher: typeof fetch) {
  const details = new Map<string, ScreenDetails & { cert: string }>();
  const feeds = new Map<string, { at: number; items: AppleItem[] }>();
  const keep = (items: AppleItem[]) => { for (const i of items) { details.set(i.title.key, { ...i.details, cert: i.details.cert }); if (details.size > 20000) details.delete(details.keys().next().value as string); } };
  const get = async (url: string) => {
    const r = await fetcher(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw Object.assign(new Error(`Apple ${r.status}`), { status: 502 });
    return r.json() as Promise<any>;
  };
  /** Apple's top 100 (in one genre, or overall), kept for 6 hours. */
  const feed = async (genre?: number): Promise<AppleItem[]> => {
    const k = String(genre || "");
    const hit = feeds.get(k);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.items;
    const json = await get(`https://itunes.apple.com/us/rss/topmovies/limit=100/${genre ? `genre=${genre}/` : ""}json`);
    const entries = Array.isArray(json?.feed?.entry) ? json.feed.entry : json?.feed?.entry ? [json.feed.entry] : [];
    const items = entries.map(fromFeedEntry).filter(Boolean) as AppleItem[];
    keep(items);
    feeds.set(k, { at: Date.now(), items });
    return items;
  };
  const PAGE = 20;
  const OTHER: GenreId[] = ["comedy", "action", "drama", "family", "scifi", "documentary", "romance", "thriller", "horror", "western"];
  return {
    /** A page of one lane. Students only ever get Apple's Kids & Family list. */
    async list(o: { lane: string; genre?: GenreId; from?: string; page: number; student: boolean }): Promise<ScreenTitle[]> {
      let g: number | undefined;
      let page = o.page;
      if (o.student) g = 4410;
      else if (o.genre) g = APPLE_GENRE[o.genre];
      else if (o.lane === "seed" && o.from) { const seen = [...feeds.values()].flatMap((f) => f.items).find((i) => i.title.key === o.from); g = seen?.title.genres[0] ? APPLE_GENRE[seen.title.genres[0]] : undefined; }
      else if (o.lane === "explore") { g = APPLE_GENRE[OTHER[(o.page - 1) % OTHER.length]]; page = Math.floor((o.page - 1) / OTHER.length) + 1; }
      const items = await feed(g);
      return items.slice((page - 1) * PAGE, page * PAGE).map((i) => i.title);
    },
    async search(q: string, student: boolean): Promise<ScreenTitle[]> {
      const json = await get(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=movie&entity=movie&limit=25&country=us`);
      const out = (Array.isArray(json?.results) ? json.results : []).map(fromSearchResult).filter(Boolean) as (AppleItem & { cert: string })[];
      keep(out);
      return out.filter((i) => !student || KID_SAFE(i.cert)).map((i) => i.title).slice(0, 20);
    },
    /** Details of a title this catalog listed or found; null if it never saw it (or a student may not see it). */
    async details(key: string, student: boolean): Promise<ScreenDetails | null> {
      let d = details.get(key);
      if (!d) {
        const id = /^m(\d{1,12})$/.exec(key)?.[1];
        if (id) { const json = await get(`https://itunes.apple.com/lookup?id=${id}&country=us`).catch(() => null); const r = fromSearchResult(json?.results?.[0]); if (r) { keep([r]); d = details.get(key); } }
      }
      if (!d || (student && !KID_SAFE(d.cert))) return null;
      return d;
    },
  };
}

export const APPLE_GENRES_COVERED = GENRES.filter((g) => APPLE_GENRE[g.id]).length;

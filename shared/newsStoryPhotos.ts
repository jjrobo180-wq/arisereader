// Real photos for the News plugin's stories (the owner, Jan 1, 2027: real pictures on every story, not a big letter).
// Google News RSS almost never carries a picture, so each story's photo is looked up once on the server
// (server/newsStoryPhotos.ts) and kept for everyone:
//   1. The story's own photo: the Google News link is turned into the publisher's address, and that page's
//      og:image / twitter:image is used (never a logo, a placeholder, a tracking pixel or Google's own icon; https only).
//   1b. When Google's link can't be turned into the publisher's address (it fails on the server for most stories:
//      Jan 1, 2027, no article photo in 22 lookups), the same headline is found in Bing News's public RSS feed,
//      which gives the publisher's address and a picture of the story; the article's og:image is still used first.
//   2. Otherwise a real, freely licensed photograph from Wikimedia Commons of who or what the headline names
//      (shared/warPhotos.ts reads and checks Commons' files: free licenses only, never AI-made, no maps, logos or flags).
//   3. Otherwise none (null): the card keeps its plain cover, and the story is looked up again a few hours later.
// Pure apart from the `fetchText` and `getJson` it's given, so it's tested with made-up answers
// (tests/news-story-photos.test.ts).
import { candidateOf, fold, isBroad, keywordsIn, namesIn, rejected, searchCommons, type Candidate, type GetJson } from "./warPhotos";

export type NewsPhoto = { src: string; kind: "article" | "commons"; credit?: string; page?: string };
/** A story to find a photo for, as the app sends it. */
export type NewsPhotoItem = { link: string; title: string; source: string };

/** How many stories one request may ask about. */
export const NEWS_PHOTO_BATCH = 20;
/** A story with no photo found is looked up again after this long (news photos often appear later). */
export const NEWS_PHOTO_RETRY_NONE_MS = 4 * 3_600_000;

/* ---------------- reading the web ---------------- */

export type FetchAsk = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  /** Stop reading after this many bytes. */
  maxBytes?: number;
  /** Stop reading once the page's <head> is over. */
  headOnly?: boolean;
};
/** Reads a page as text (following redirects); throws when it can't be reached at all. `url` is where it ended up. */
export type FetchText = (url: string, ask?: FetchAsk) => Promise<{ status: number; url: string; text: string }>;

export const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const GOOGLE_BATCH_URL = "https://news.google.com/_/DotsSplashUi/data/batchexecute";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", "#039": "'", "#x27": "'", "#x2f": "/", "#47": "/" };
const unescapeHtml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  const known = ENTITIES[e.toLowerCase()];
  if (known) return known;
  if (e[0] !== "#") return m;
  const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
});

const isGoogleHost = (host: string) => /(^|\.)(google\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleapis\.com)$/i.test(host);
const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ""; } };

/* ---------------- 1a. the publisher's address ---------------- */

/** The article id of a Google News link (news.google.com/rss/articles/<id>, /articles/<id> or /read/<id>), or "". */
export function googleArticleId(link: string): string {
  let u: URL;
  try { u = new URL(link); } catch { return ""; }
  if (u.hostname.toLowerCase() !== "news.google.com") return "";
  const m = u.pathname.match(/^\/(?:rss\/)?(?:articles|read)\/([A-Za-z0-9_-]{8,2000})\/?$/);
  return m ? m[1] : "";
}

function base64UrlBytes(id: string): Uint8Array | null {
  try {
    const b64 = id.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch { return null; }
}

/** An old-style Google News id is the publisher's address itself, base64-encoded (a small protobuf: 08 13 22 <length>
 *  <url> [d2 01 00]). The publisher's address, or "" when the id is a newer one (it decodes to "AU_yqL…", which only
 *  Google can turn into an address; see googleBatchBody) or isn't one at all. */
export function decodeOldGoogleId(id: string): string {
  const b = base64UrlBytes(id);
  if (!b || b.length < 6) return "";
  let i = 0;
  if (b[0] === 0x08 && b[1] === 0x13 && b[2] === 0x22) i = 3;
  // The length, as a protobuf varint.
  let len = 0, shift = 0;
  while (i < b.length && shift < 28) { const x = b[i++]; len |= (x & 0x7f) << shift; shift += 7; if (!(x & 0x80)) break; }
  const body = b.subarray(i, len > 0 && i + len <= b.length ? i + len : b.length);
  let text = "";
  for (const x of body) text += String.fromCharCode(x);
  if (text.startsWith("AU_yqL")) return "";
  const m = text.match(/^https?:\/\/[\x21-\x7e]+/) ?? text.match(/https?:\/\/[\x21-\x7e]+/);
  return m ? cleanArticleUrl(m[0]) : "";
}

/** A publisher's address fit to be read: http(s), not Google's own, at most 2000 characters; http becomes https. */
export function cleanArticleUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return ""; }
  if (u.protocol === "http:") u.protocol = "https:";
  if (u.protocol !== "https:" || !u.hostname.includes(".") || isGoogleHost(u.hostname) || u.username || u.password) return "";
  const s = u.toString();
  return s.length <= 2000 ? s : "";
}

/** The signature and time Google puts on a story's page (data-n-a-sg, data-n-a-ts), needed to ask it for the address. */
export function googleSignature(html: string): { sg: string; ts: string } | null {
  const sg = html.match(/\bdata-n-a-sg=["']([^"']{4,400})["']/)?.[1];
  const ts = html.match(/\bdata-n-a-ts=["'](\d{6,14})["']/)?.[1];
  return sg && ts ? { sg: unescapeHtml(sg), ts } : null;
}

/** The form Google's own page posts to batchexecute to turn an article id into its publisher's address (rpc Fbv4je). */
export function googleBatchBody(id: string, ts: string, sg: string): string {
  const inner = JSON.stringify(["garturlreq", [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]);
  return `f.req=${encodeURIComponent(JSON.stringify([[["Fbv4je", inner, null, "generic"]]]))}`;
}

/** The publisher's address out of batchexecute's answer ()]}'  then [["wrb.fr","Fbv4je","[\"garturlres\",\"<url>\",1]",…]]), or "". */
export function parseGoogleBatch(text: string): string {
  const body = text.replace(/^\)\]\}'\s*/, "");
  const found: string[] = [];
  const walk = (x: unknown, depth: number) => {
    if (!Array.isArray(x) || depth > 6 || found.length) return;
    if (x[0] === "wrb.fr" && typeof x[2] === "string") {
      try { const inner = JSON.parse(x[2]); if (Array.isArray(inner) && typeof inner[1] === "string") found.push(inner[1]); } catch { /* not this one */ }
      return;
    }
    for (const y of x) walk(y, depth + 1);
  };
  // The whole answer is JSON, or (with rt=c) JSON chunks, one per line, with their lengths between them.
  for (const chunk of [body, ...body.split("\n")]) {
    const t = chunk.trim();
    if (!t.startsWith("[")) continue;
    try { walk(JSON.parse(t), 0); } catch { /* not JSON */ }
    if (found.length) break;
  }
  if (!found.length) {
    const m = body.match(/garturlres\\+",\\+"(https?:[^"\\]+)/);
    if (m) found.push(m[1]);
  }
  return found.length ? cleanArticleUrl(found[0]) : "";
}

/** The publisher's address for a story's link: the link itself if it isn't Google's, an old id decoded, or the newer
 *  way (Google's article page gives a signature, and batchexecute the address). "" when it can't be found; every step
 *  that fails falls through to the next. Throws only if Google couldn't be reached at all. */
export async function publisherUrl(link: string, fetchText: FetchText): Promise<string> {
  const id = googleArticleId(link);
  if (!id) return hostOf(link) === "news.google.com" ? "" : cleanArticleUrl(link);
  const old = decodeOldGoogleId(id);
  if (old) return old;
  let reached = false, lastError: unknown = null;
  for (const page of [`https://news.google.com/articles/${id}`, `https://news.google.com/rss/articles/${id}`]) {
    let got: Awaited<ReturnType<FetchText>>;
    try { got = await fetchText(page, { headers: { "User-Agent": BROWSER_UA, Accept: "text/html" }, maxBytes: 600_000 }); reached = true; }
    catch (e) { lastError = e; continue; }
    // Some answers redirect straight to the publisher.
    const landed = cleanArticleUrl(got.url);
    if (landed) return landed;
    const sig = got.status < 400 ? googleSignature(got.text) : null;
    if (!sig) continue;
    try {
      const r = await fetchText(GOOGLE_BATCH_URL, {
        method: "POST", body: googleBatchBody(id, sig.ts, sig.sg), maxBytes: 200_000,
        headers: { "User-Agent": BROWSER_UA, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", Referer: "https://news.google.com/" },
      });
      const url = r.status < 400 ? parseGoogleBatch(r.text) : "";
      if (url) return url;
    } catch (e) { lastError = e; }
  }
  if (!reached && lastError) throw lastError;
  return "";
}

/* ---------------- 1b. the article's own photo ---------------- */

/** The part of a page before its <body>. */
export const headOf = (html: string) => { const m = /<\/head\s*>|<body[\s>]/i.exec(html); return m ? html.slice(0, m.index) : html; };

const attrsOf = (tag: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
};

const NOT_STORY_IMAGE = /(logo|placeholder|default|fallback|blank|spacer|transparent|favicon|apple-touch-icon|sprite|no[-_]?image|noimg|missing[-_]?image|1x1|pixel\.)/i;
/** A picture that isn't the story's own: a logo, a placeholder, a pixel, an icon or Google's own, or not https. */
export function notStoryImage(src: string): string | null {
  let u: URL;
  try { u = new URL(src); } catch { return "not an address"; }
  if (u.protocol !== "https:") return "not https";
  if (isGoogleHost(u.hostname)) return "Google's own";
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* keep as is */ }
  if (/\.(svg|gif|ico|bmp)$/i.test(path)) return "not a photo file";
  if (NOT_STORY_IMAGE.test(path) || NOT_STORY_IMAGE.test(u.search)) return "a logo or placeholder";
  if (/(?:^|[^0-9])\d{1,2}x\d{1,2}(?:[^0-9]|$)/.test(path)) return "tiny";
  for (const k of ["w", "width", "h", "height"]) { const v = u.searchParams.get(k); if (v && /^\d+$/.test(v) && +v < 100) return "tiny"; }
  return null;
}

const IMAGE_KEYS = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src", "image"];
/** The story's photo a page names in its <head> (og:image first, then twitter:image, then image_src), or "". */
export function articleImageOf(html: string, pageUrl: string): string {
  const head = headOf(html);
  const found: Record<string, string[]> = {};
  let width = 0, height = 0;
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrsOf(m[0]);
    const key = (a.property || a.name || a.itemprop || "").toLowerCase().trim();
    const value = unescapeHtml(a.content ?? "").trim();
    if (!key || !value) continue;
    if (key === "og:image:width") width = +value || 0;
    else if (key === "og:image:height") height = +value || 0;
    else if (IMAGE_KEYS.includes(key)) (found[key] ??= []).push(value);
  }
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrsOf(m[0]);
    if ((a.rel || "").toLowerCase() === "image_src" && a.href) (found.image_src ??= []).push(unescapeHtml(a.href).trim());
  }
  // A page that says its picture is tiny is showing an icon.
  const tinyOg = (width > 0 && width < 200) || (height > 0 && height < 120);
  for (const key of [...IMAGE_KEYS, "image_src"]) {
    if (tinyOg && key.startsWith("og:")) continue;
    for (const raw of found[key] ?? []) {
      let abs = "";
      try { abs = new URL(raw, pageUrl).toString(); } catch { continue; }
      if (abs.length <= 1000 && !notStoryImage(abs)) return abs;
    }
  }
  return "";
}

/* ---------------- 2. a real photo on Wikimedia Commons ---------------- */

/** News outlets' names: a story isn't about the paper that wrote it. */
const OUTLETS = /^(the )?(associated press|ap|reuters|afp|cnn|bbc|bbc news|nbc|nbc news|abc|abc news|cbs|cbs news|fox|fox news|fox business|msnbc|npr|pbs|new york times|nyt|washington post|wall street journal|wsj|usa today|bloomberg|cnbc|politico|axios|the hill|hill|guardian|al jazeera|yahoo|yahoo news|newsweek|time|forbes|business insider|insider|daily mail|independent|telegraph|times|post|news|google news|espn|the athletic|variety|deadline|people|tmz)$/i;
/** Words a headline is full of that don't name anyone (used to read Title Case Headlines, where every word is capitalized). */
const HEADLINE_WORDS = new Set(("says said signs sign wins win won loses lose lost dies died dead killed kills kill announces announced plans plan calls call faces face warns warn hits hit set sets gets get new report reports amid over deal bill vote votes " +
  "president governor court judge police man woman year years week weeks day days after before could would will may might more than about against back first last big top how why what who where when here now just still " +
  "live updates update news rules ruling rule case charged charges arrested accused fired resigns launches launch opens open closes close cuts cut raises rise rises falls fall drops drop jumps surges sees see tells tell asks ask " +
  "wants want fund funds brings bring gives give takes take makes make shows show reveals reveal finds find leaves leave returns return joins join backs back blocks block bans ban approves approve rejects reject passes pass fails fail nears ends end begins begin starts start " +
  "record high low price prices market markets stocks shares attack attacks strike strikes crash fire storm shooting death deaths home team game season star fans coach players series final finals talks trade tariffs tariff tax taxes budget " +
  "government shutdown officials official lawmakers leaders leader state city county school students workers people family kids children video photos photo watch exclusive opinion analysis explainer breaking latest " +
  "as in of on for to with at by from and or but is are was were be has have had its his her their this that these those into out up down off not no all some one two three four five new top best worst").split(" "));
/** Common headline words that are still what a story is about (searched for when it names no one). */
const THINGS = new Set("record price prices market markets stocks shares attack attacks strike strikes crash fire storm shooting death deaths home team game season fans coach players series final finals talks trade tariffs tariff tax taxes budget government shutdown lawmakers city county school students workers family children court judge police election elections bill deal war".split(" "));
/** Words that say a headline is news, not what it's about. */
const NEWS_FILLER = new Set("news live updates update video watch photos photo exclusive opinion analysis explainer report reports says said breaking latest amid could would after here what know need".split(" "));
/** People's titles before their names. */
const TITLES = new Set("mayor president vice governor gov senator sen rep representative congressman congresswoman judge justice chief dr doctor prof professor pope king queen prince princess sir dame lord lady gen general col colonel adm admiral secretary minister prime premier chancellor ambassador sheriff coach ceo founder former ex acting deputy assistant mr mrs ms officer detective trooper sgt lt capt captain rev reverend bishop cardinal speaker leader".split(" "));
const BEFORE_VERB = new Set("to will would could can may might should must shall won't can't".split(" "));
const LABEL = /^\s*(live|live updates|watch|video|breaking|breaking news|exclusive|opinion|analysis|explainer|update|updated|photos|listen|podcast|review|fact check)\s*[:|–—-]\s*/i;

export type NewsPhotoTerms = { names: string[]; keywords: string[]; queries: string[] };

/** What to search Commons for: the people, places and things a headline names (not its outlet), and its key words. */
export function newsPhotoTerms(title: string, source = ""): NewsPhotoTerms {
  let t = title.replace(/\s+/g, " ").trim();
  if (source && t.endsWith(` - ${source}`)) t = t.slice(0, -(source.length + 3));
  for (let i = 0; i < 3 && LABEL.test(t); i++) t = t.replace(LABEL, "");
  t = t.replace(/\s+\|\s+[^|]*$/, "").replace(/[‘’]/g, "'").replace(/[“”"]/g, " ");
  const words = t.split(" ").filter(Boolean);
  const letters = words.slice(1).filter((w) => /^[A-Za-z][a-z'-]{2,}$/.test(w) || /^[A-Z][A-Za-z'-]{2,}$/.test(w));
  const titleCase = letters.length >= 3 && letters.filter((w) => /^[a-z]/.test(w)).length <= 1;
  // In Title Case, and for the first word of any headline, a common word isn't a name ("Storm hits coast").
  const bare = (w: string) => w.toLowerCase().replace(/[^a-z']/g, "").replace(/'s$/, "");
  const lower = (w: string) => (HEADLINE_WORDS.has(bare(w)) ? w.toLowerCase() : w);
  // In Title Case the word after "to", "will"... is a verb ("To Fund", "Will Face").
  const read = words.map((w, i) => (i === 0 || titleCase ? (titleCase && i > 0 && BEFORE_VERB.has(bare(words[i - 1])) ? w.toLowerCase() : lower(w)) : w)).join(" ");
  const src = fold(source).trim().replace(/^the /, "");
  const isOutlet = (n: string) => { const f = fold(n).trim().replace(/^the /, ""); return OUTLETS.test(f) || (!!src && f === src); };
  // "Mayor Jane Ortiz" is Jane Ortiz.
  const untitled = (n: string) => { const w = n.split(" "); while (w.length > 1 && TITLES.has(bare(w[0]).replace(/\.$/, ""))) w.shift(); return w.join(" "); };
  const all = [...new Set(namesIn(read).map(untitled))].filter((n) => !isOutlet(n) && n.length > 1 && !NEWS_FILLER.has(fold(n)) && !TITLES.has(bare(n)));
  const names = [...all.filter((n) => !isBroad(n)), ...all.filter(isBroad)].slice(0, 4);
  const nameWords = new Set(names.flatMap((n) => fold(n).replace(/'s\b/g, "").split(/[^a-z0-9-]+/)));
  const srcWords = new Set(src.split(/[^a-z0-9-]+/));
  const keywords = keywordsIn(read).filter((w) => !nameWords.has(w) && !srcWords.has(w) && !NEWS_FILLER.has(w) && (!HEADLINE_WORDS.has(w) || THINGS.has(w))).slice(0, 4);
  const queries = (names.length
    ? [names.slice(0, 2), names.length > 1 ? [names[0]] : [], keywords.length ? [names[0], keywords[0]] : []]
    : [keywords.slice(0, 3), keywords.slice(0, 2)])
    .map((q) => q.join(" ").trim()).filter((q, i, xs) => q.length > 2 && xs.indexOf(q) === i).slice(0, 3);
  return { names, keywords, queries };
}

/** Photographs only: JPEG, PNG and WebP bitmaps. */
export const NEWS_PHOTO_FILES = /^image\/(jpeg|png|webp)$/;
const NOT_A_NEWS_PHOTO = /\b(flags?|crest|wordmark|logos?|logotype|graphs?|plots?|screenshots?|render(?:ing)?|3d model|clip ?art|vector|cartoons?|caricature|meme|collage|montage|illustrations?|drawings?|paintings?|posters?|maps?|diagrams?|charts?|infographics?|icons?|coats? of arms|seals?|symbols?|signs? of|silhouette|sketch)\b/i;

/** Why a Commons file isn't shown with a news story (null when it may be): made by AI, not a photograph, or too small. */
export function newsRejected(c: Candidate): string | null {
  const base = rejected(c, NEWS_PHOTO_FILES);
  if (base) return base;
  if (NOT_A_NEWS_PHOTO.test(c.file.replace(/[_-]/g, " ").replace(/\.[a-z]+$/i, ""))) return "not a photo";
  // Its description and categories ("Logos of companies", "Maps of Ohio", "Paintings by …").
  if (/\b(logos|flags|maps|diagrams|charts|paintings|drawings|illustrations|icons|coats of arms|infographics|svg|renderings|screenshots)\b/i.test(c.about)) return "not a photo";
  return null;
}

const hasWord = (hay: string, w: string) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(hay);
/** How well a Commons photo fits a headline: higher is better. */
export function scoreNewsPhoto(c: Candidate, t: NewsPhotoTerms, year = new Date().getFullYear()): number {
  if (newsRejected(c)) return -Infinity;
  const hay = fold(`${c.file.replace(/[_-]/g, " ")} ${c.about}`);
  let s = 0, named = 0;
  t.names.forEach((n, i) => {
    const f = fold(n);
    if (hasWord(hay, f)) { s += i === 0 ? 5 : 3; named++; }
    else { const last = f.split(" ").pop()!; if (f.includes(" ") && last.length > 3 && hasWord(hay, last)) { s += 2; named++; } }
  });
  let kw = 0;
  for (const k of t.keywords) if (kw < 3 && hasWord(hay, k.replace(/s$/, "")) ) { s += 1; kw++; }
  if (t.names.length && !named) s -= 5; // someone or somewhere else
  if (c.width >= 1200) s += 1;
  if (c.year !== null && c.year >= year - 8) s += 1; // how they look now
  return s;
}

/** The least a photo must score: the first name it names (or two others), or, for a headline with no names, two of its words. */
export const newsGoodEnough = (t: NewsPhotoTerms) => (t.names.length ? 5 : 2);

/** "Wikimedia Commons · Jane Doe · CC BY-SA 4.0" (who took it and its license, as free licenses ask). */
export const commonsCredit = (c: Pick<Candidate, "by" | "license">) => ["Wikimedia Commons", c.by && c.by !== "Unknown" ? c.by : "", c.license].filter(Boolean).join(" · ");

/** The best free Commons photograph for a headline, or null. Throws only if Commons couldn't be asked at all. */
export async function commonsNewsPhoto(title: string, source: string, getJson: GetJson): Promise<NewsPhoto | null> {
  const t = newsPhotoTerms(title, source);
  let best: { c: Candidate; s: number } | null = null, asked = 0, lastError: unknown = null;
  for (const q of t.queries) {
    let found: Candidate[];
    try { found = await searchCommons(q, getJson, 20); asked++; } catch (e) { lastError = e; continue; }
    for (const c of found) { const s = scoreNewsPhoto(c, t); if (s > (best?.s ?? -Infinity)) best = { c, s }; }
    if (best && best.s >= newsGoodEnough(t) + 3) break; // clearly right: no need to ask again
  }
  if (best && best.s >= newsGoodEnough(t)) return { src: best.c.src, kind: "commons", credit: commonsCredit(best.c).slice(0, 160), page: best.c.page };
  if (!asked && lastError) throw lastError;
  return null;
}

/* ---------------- the whole lookup ---------------- */

/** A story's real photo, best first: its own article's, else a fitting free photo from Commons, else null (none found).
 *  Throws only when nothing could be asked at all (so a network outage isn't kept as "no photo"). */
export async function findNewsPhoto(item: NewsPhotoItem, deps: { fetchText: FetchText; getJson: GetJson }): Promise<NewsPhoto | null> {
  let asked = 0, lastError: unknown = null;
  const credit = item.source ? { credit: item.source.slice(0, 80) } : {};
  /** A page's own photo, or "" when it has none or can't be read. */
  const photoOn = async (url: string) => {
    const page = await deps.fetchText(url, { headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9" }, maxBytes: 300_000, headOnly: true });
    const src = page.status < 400 ? articleImageOf(page.text, page.url || url) : "";
    return src ? { src, page: cleanArticleUrl(page.url || url) || url } : null;
  };
  let google = "";
  try {
    google = await publisherUrl(item.link, deps.fetchText);
    asked++;
    if (google) { const got = await photoOn(google); if (got) return { src: got.src, kind: "article", ...credit, page: got.page }; }
  } catch (e) { lastError = e; }
  // The same story in Bing News: its publisher's page first, then Bing's picture of it.
  try {
    const hit = await bingArticle(item, deps.fetchText);
    asked++;
    if (hit) {
      if (hit.url && hit.url !== google) { try { const got = await photoOn(hit.url); if (got) return { src: got.src, kind: "article", ...credit, page: got.page }; } catch { /* Bing's picture next */ } }
      if (hit.image) return { src: hit.image, kind: "article", ...credit, ...(hit.url ? { page: hit.url } : {}) };
    }
  } catch (e) { lastError = e; }
  try {
    const p = await commonsNewsPhoto(item.title, item.source, deps.getJson);
    asked++;
    if (p) return p;
  } catch (e) { lastError = e; }
  if (!asked && lastError) throw lastError;
  return null;
}

/* ---------------- 1b. the same story in Bing News ---------------- */

/** A Bing News picture at its own size (photos found before Jan 2, 2027 were asked for at 1000 × 560, blown up). */
export function bingAtOwnSize(src: string): string {
  try {
    const u = new URL(src);
    if (!/(^|\.)bing\.(com|net)$/i.test(u.hostname) || u.pathname !== "/th") return src;
    for (const k of ["w", "h", "c", "rs", "qlt", "dpr", "p"]) u.searchParams.delete(k);
    return u.toString();
  } catch { return src; }
}

/** A headline without the outlet Google adds at its end ("… - Reuters"). */
export function bareHeadline(title: string, source = ""): string {
  const t = title.replace(/\s+/g, " ").trim();
  const tail = source ? ` - ${source}`.toLowerCase() : "";
  return tail && t.toLowerCase().endsWith(tail) ? t.slice(0, -tail.length).trim() : t;
}
export const bingNewsUrl = (title: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(title)}&format=rss&setlang=en-us&cc=us`;
export type BingHit = { title: string; url: string; source: string; image: string };

const tagIn = (xml: string, tag: string) => {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(xml);
  return m ? unescapeHtml(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : "";
};
/** Bing News's RSS: each story's headline, the publisher's address (out of Bing's click link), the outlet and
 *  Bing's picture of it (made larger), any of them "" when missing. */
export function parseBingNews(xml: string): BingHit[] {
  const out: BingHit[] = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const it = m[1];
    let link = tagIn(it, "link");
    try { const u = new URL(link); if (/(^|\.)bing\.com$/i.test(u.hostname) && u.searchParams.get("url")) link = u.searchParams.get("url")!; } catch { link = ""; }
    let image = tagIn(it, "News:Image") || tagIn(it, "news:image");
    try {
      const u = new URL(image);
      if (u.protocol === "http:") u.protocol = "https:";
      // Bing's picture at its own size: asked for 1000 × 560 it was a small thumbnail blown up soft (the owner, Jan 2,
      // 2027: "others show horrible quality"); at its own size the app can tell it's small and frame it sharp.
      if (/(^|\.)bing\.(com|net)$/i.test(u.hostname) && u.pathname === "/th") for (const k of ["w", "h", "c", "rs", "qlt", "dpr", "p"]) u.searchParams.delete(k);
      image = u.protocol === "https:" && !notStoryImage(u.toString()) ? u.toString() : "";
    } catch { image = ""; }
    out.push({ title: tagIn(it, "title"), url: cleanArticleUrl(link), source: tagIn(it, "News:Source") || tagIn(it, "news:source"), image });
  }
  return out;
}

const wordsOf = (s: string) => new Set(fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2));
/** How much of one headline's words another has (0 to 1). */
export function headlineMatch(a: string, b: string): number {
  const x = wordsOf(a), y = wordsOf(b);
  if (!x.size || !y.size) return 0;
  let same = 0; for (const w of x) if (y.has(w)) same++;
  return same / Math.min(x.size, y.size);
}
/** The Bing story that is this one: most of the headline's words, the same outlet first. null when none is close. */
export function bestBingHit(hits: BingHit[], title: string, source = ""): BingHit | null {
  let best: BingHit | null = null, top = 0;
  const src = fold(source);
  for (const h of hits) {
    if (!h.url && !h.image) continue;
    let score = headlineMatch(title, h.title);
    if (src && fold(h.source).includes(src.slice(0, 8))) score += 0.15;
    if (score > top) { top = score; best = h; }
  }
  return top >= 0.6 ? best : null;
}
/** This story in Bing News, or null. Throws only when Bing couldn't be reached. */
export async function bingArticle(item: NewsPhotoItem, fetchText: FetchText): Promise<BingHit | null> {
  const title = bareHeadline(item.title, item.source);
  if (title.split(" ").length < 3) return null;
  const r = await fetchText(bingNewsUrl(title), { headers: { "User-Agent": BROWSER_UA, Accept: "application/rss+xml,application/xml,text/xml", "Accept-Language": "en-US,en;q=0.9" }, maxBytes: 400_000 });
  return r.status < 400 ? bestBingHit(parseBingNews(r.text), title, item.source) : null;
}

/* ---------------- Read more: a few lines of the article ---------------- */

export type NewsMore = { url: string; description: string; paragraphs: string[]; image?: string };
const BOILER = /(cookie|subscribe|sign up|newsletter|advertis|all rights reserved|©|click here|javascript|your browser|log ?in|download the app|follow us|share this|related:|read more|copyright|terms of (use|service)|privacy policy)/i;
/** What a Read more shows from the article: its description and its first few paragraphs (at most 3, about 900
 *  characters), so the story can be understood and the rest is read on the publisher's page. */
export function articleMore(html: string, pageUrl: string): NewsMore {
  const head = headOf(html);
  let description = "";
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrsOf(m[0]); const key = (a.property || a.name || "").toLowerCase();
    if ((key === "og:description" || key === "description" || key === "twitter:description") && a.content) { description = unescapeHtml(a.content).replace(/\s+/g, " ").trim(); if (key === "og:description") break; }
  }
  let body = html.slice(head.length).replace(/<(script|style|noscript|svg|header|footer|nav|aside|figure|form|button)\b[\s\S]*?<\/\1>/gi, " ");
  const articles = [...body.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)].map((m) => m[1]).sort((a, b) => b.length - a.length);
  if (articles[0] && articles[0].length > 500) body = articles[0];
  const paragraphs: string[] = []; let total = 0;
  for (const m of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = unescapeHtml(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (t.length < 60 || BOILER.test(t) || paragraphs.includes(t) || (description && t === description)) continue;
    const room = 900 - total;
    if (room < 80) break;
    const cut = t.length <= room ? t : (t.slice(0, room).replace(/[^.!?]*$/, "").trim() || `${t.slice(0, room - 1).trim()}…`);
    paragraphs.push(cut); total += cut.length;
    if (paragraphs.length >= 3) break;
  }
  const image = articleImageOf(html, pageUrl);
  return { url: cleanArticleUrl(pageUrl) || pageUrl, description: description.slice(0, 400), paragraphs, ...(image ? { image } : {}) };
}

/** The publisher's page for a story (Google's link turned into it, else Bing News's), read for Read more. */
export async function findNewsMore(item: NewsPhotoItem, fetchText: FetchText): Promise<NewsMore | null> {
  const read = (url: string) => fetchText(url, { headers: { "User-Agent": BROWSER_UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9" }, maxBytes: 900_000 }).catch(() => null);
  let url = "";
  try { url = await publisherUrl(item.link, fetchText); } catch { /* Bing next */ }
  let page = url ? await read(url) : null;
  let hit: BingHit | null = null;
  // Google's way failed, or its page couldn't be read: the same story through Bing News.
  if (!page || page.status >= 400) {
    try { hit = await bingArticle(item, fetchText); } catch { /* nothing */ }
    if (hit?.url && hit.url !== url) { url = hit.url; page = await read(url); }
  }
  if (!url) return null;
  if (!page || page.status >= 400) return hit?.image ? { url, description: "", paragraphs: [], image: hit.image } : null;
  const more = articleMore(page.text, page.url || url);
  if (!more.image && hit?.image) more.image = hit.image;
  return more;
}

/* ---------------- checking what comes in ---------------- */

/** A story as the app sent it, or null when it isn't one: an https link, a title; the source is optional. */
export function cleanNewsPhotoItem(x: any): NewsPhotoItem | null {
  const link = typeof x?.link === "string" ? x.link.trim() : "";
  const title = typeof x?.title === "string" ? x.title.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const source = typeof x?.source === "string" ? x.source.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  if (!link || link.length > 2000 || !/^https:\/\/[^\s"'<>]+$/i.test(link) || !title) return null;
  try { new URL(link); } catch { return null; }
  return { link, title, source };
}

/** A photo from the server, checked (https only), or null. */
export function cleanNewsPhoto(x: any): NewsPhoto | null {
  if (!x || typeof x.src !== "string" || !/^https:\/\/[^\s"'<>]+$/i.test(x.src) || (x.kind !== "article" && x.kind !== "commons")) return null;
  return {
    src: x.src, kind: x.kind,
    ...(typeof x.credit === "string" && x.credit ? { credit: x.credit.slice(0, 160) } : {}),
    ...(typeof x.page === "string" && /^https:\/\//i.test(x.page) ? { page: x.page } : {}),
  };
}

/* ---------------- what the app keeps (client/src/lib/newsPhotos.ts) ---------------- */

export type KeptNewsPhoto = { p: NewsPhoto | null; at: number };
/** A kept answer is good until a "none" gets old enough to ask again. */
export const keptIsFresh = (k: KeptNewsPhoto | undefined, now: number) => !!k && (k.p !== null || now - k.at < NEWS_PHOTO_RETRY_NONE_MS);

/** The stories to ask about now: not known (or a "none" that's old), not being asked, not waiting to ask again; each once. */
export function newsPhotosToAsk(items: NewsPhotoItem[], kept: (link: string) => KeptNewsPhoto | undefined, busy: (link: string) => boolean, now: number, limit = 60): NewsPhotoItem[] {
  const out = new Map<string, NewsPhotoItem>();
  for (const it of items) {
    if (out.size >= limit) break;
    if (!it?.link || out.has(it.link) || busy(it.link) || keptIsFresh(kept(it.link), now)) continue;
    out.set(it.link, it);
  }
  return [...out.values()];
}

/** The newest `max` answers, to keep on the phone. */
export function newestKept(all: Record<string, KeptNewsPhoto>, max = 500): Record<string, KeptNewsPhoto> {
  return Object.fromEntries(Object.entries(all).filter(([, k]) => k && typeof k.at === "number").sort((a, b) => b[1].at - a[1].at).slice(0, max));
}

/** How long to wait before asking again about a story the server left out (it's still being looked up): a few seconds,
 *  longer each time, at most two minutes. */
export const askAgainIn = (tries: number) => Math.min(4000 * 2 ** Math.max(0, tries - 1), 120_000);

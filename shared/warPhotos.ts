// Real photos for the History plugins (the owner, Jan 1, 2027: "I want real pictures for each slide graphic etc. I want
// the user to see real pics that describe the actual day or event. No AI generated photos."). Every story, every slide
// of the day's story and the Today card gets its own photo from Wikimedia Commons: free or public-domain archival
// photographs, many of them from national archives, with who took it and its license shown on it.
//
// How a photo is chosen for a story (or a line of "Life on this day"):
//   1. A Commons file picked by hand, if the story has one (shared/warPhotoPicks.ts).
//   2. The lead photo of the story's Wikipedia article (World War II has one for every story, shared/wartimeEvents.ts
//      WAR_ARTICLES; the other wars for their biggest stories), if it's free.
//   3. A search of Commons photos (JPEGs, free licenses only) for the people and places the story names, with its
//      year. Each file is scored: its name and description must mention who or where the story is about, a date in
//      the war's years counts for it and a modern date against it, archives (national archives, the Library of
//      Congress, the Imperial War Museum...) count for it, and drawings and paintings count against it.
//   Never: AI-made pictures (Commons' AI-generated categories, or words like Midjourney or Stable Diffusion), maps,
//   diagrams, flags, logos, stamps or reenactments. If nothing real is found, there's no photo: the card is drawn
//   plainly instead of showing a wrong picture.
// The server (server/wartimePhotos.ts) looks each one up once and keeps it, so a story always has the same photo.
// Pure apart from the `getJson` it's given, so it's tested with made-up answers (tests/war-photos.test.ts).
import type { PhotoPick } from "./warPhotoPicks";

export type WarPhoto = { src: string; by: string; license: string; page: string; file: string };
/** What a photo is wanted for: a story's title and words, or one line of the day's life, on a date. */
export type PhotoAsk = { title: string; text?: string; date: string; pick?: PhotoPick };
export type GetJson = (url: string) => Promise<any>;

export const WIKI_API = "https://en.wikipedia.org/w/api.php";
export const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const WIKI_PICTURE = /^https:\/\/(thumb|upload)\.wikimedia\.org\//;
const FREE_LICENSE = /^(cc|public domain|pd|cc0|gfdl|attribution|no restrictions|copyrighted free use)/i;
const plain = (html: unknown) => String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* ---------------- what to look for ---------------- */

const NOT_A_NAME = new Set(("The A An In On At As After Before With Without By For From To Into Over Under Two Three Four Five Six Seven Eight Nine Ten One First Second Third Last New Old Day Night Today Tonight It Its His Her Their They He She We You I This That These Those Why How What When Where Who Is Are Was Were Be And But Or Not No Yes So Then There Here All Some Many Most More Much Every Each Both Thousands Hundreds Millions Dozens Only Still Even Now Soon Later Early Late Back Down Up Out Off Across Around Along Near Inside Outside Against During Until Since While Because If Though Although Once Twice Men Women People Soldiers Troops " +
  "January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday Picture Life Around Home War Allied Allies").split(" "));
const JOIN = new Set(["of", "the", "de", "von", "van", "da", "del", "la", "le", "du", "al", "bin", "y"]);
/** Names too broad to find one day's photo by (a country, a side): searched for only after the specific ones. */
const BROAD = new Set(["germany", "german", "germans", "britain", "british", "england", "english", "france", "french", "poland", "polish", "japan", "japanese", "italy", "italian", "italians", "russia", "russian", "russians", "soviet", "soviets", "soviet union", "america", "american", "americans", "united states", "u.s.", "us", "china", "chinese", "korea", "korean", "koreans", "north korea", "south korea", "north korean", "south korean", "north koreans", "south koreans", "vietnam", "vietnamese", "north vietnam", "south vietnam", "north vietnamese", "south vietnamese", "union", "confederate", "confederates", "confederacy", "northern", "southern", "north", "south", "east", "west", "europe", "european", "asia", "pacific", "axis", "austria", "austria-hungary", "austrian", "austro-hungarian", "serbia", "serbian", "ottoman", "ottomans", "turkey", "turkish", "congress", "army", "navy", "marines", "u.s. marines", "u.s. army", "u.s. navy", "un", "united nations", "nato", "red army", "royal navy", "raf", "parliament", "senate", "house", "white house", "washington"]);
export const isBroad = (n: string) => BROAD.has(fold(n));
const DULL = new Set("that this with from into over their about again after before while where which when what will would could there they them then than have been being were also just only very more most some such says said each every make made take takes taken gets goes comes come first last next other another begins begin ends end starts start".split(" "));

/** The people and places a text names (runs of capitalized words: "Winston Churchill", "Battle of the Bulge"), in order. */
export function namesIn(text: string): string[] {
  const out: string[] = [];
  const words = text.replace(/[“”"()\[\]]/g, " ").split(/\s+/).filter(Boolean);
  let run: string[] = [];
  const flush = () => {
    while (run.length && (JOIN.has(run[run.length - 1]) || NOT_A_NAME.has(run[run.length - 1]))) run.pop();
    while (run.length && NOT_A_NAME.has(run[0].replace(/['’]s$/, ""))) run.shift();
    if (run.length && !JOIN.has(run[0])) {
      // "Germany's victory" is about Germany; "Pickett's Charge" keeps its name.
      const n = run.join(" ").replace(/['’]s$/, "");
      if (n.length > 1 && !out.includes(n)) out.push(n);
    }
    run = [];
  };
  for (const raw of words) {
    const bare = raw.replace(/[,;:!?]+$/, "");
    const abbr = /^(?:[A-Z]\.)+$/.test(bare);
    const end = /[,.;:!?]$/.test(raw) && !abbr;
    const w = abbr ? bare : bare.replace(/\.+$/, "");
    const cap = /^[A-ZÀ-Ý]/.test(w) && !/^[A-Z]$/.test(w);
    if (cap) run.push(w);
    else if (run.length && JOIN.has(w)) run.push(w);
    else flush();
    if (end) flush();
  }
  flush();
  return out;
}

/** The plain words of a title worth searching for ("invades", "surrender", "bombing"). */
export const keywordsIn = (text: string) => [...new Set(fold(text).replace(/['’]s\b/g, "").split(/[^a-z0-9-]+/).filter((w) => w.length >= 4 && !DULL.has(w) && !/^\d+$/.test(w)))];

export type PhotoTerms = { names: string[]; keywords: string[]; year: number; queries: string[] };
/** What to search Commons for: the people and places named (the title's first), the year, and the title's words. */
export function photoTerms(ask: PhotoAsk): PhotoTerms {
  const year = +ask.date.slice(0, 4);
  const titleNames = namesIn(ask.title), textNames = namesIn(ask.text ?? "");
  // The title's specific names first (it's what the story is about), then the words' (the fort, the ship, the general),
  // and countries and sides last.
  const all = [...new Set([...titleNames, ...textNames])];
  const names = [...titleNames.filter((n) => !isBroad(n)), ...textNames.filter((n) => !isBroad(n)), ...all.filter(isBroad)].filter((n, i, xs) => xs.indexOf(n) === i).slice(0, 5);
  const titleWords = new Set(titleNames.flatMap((n) => fold(n).replace(/['’]s\b/g, "").split(/[^a-z0-9-]+/)));
  const keywords = keywordsIn(ask.title).filter((w) => !titleWords.has(w)).slice(0, 4);
  const queries = (names.length
    ? [[...names.slice(0, 2), year], names.length > 1 ? [names[0], year] : [], keywords.length ? [names[0], keywords[0]] : []]
    : [[...keywords.slice(0, 3), year]])
    .map((q) => q.join(" ").trim()).filter((q, i, all) => q && q !== String(year) && all.indexOf(q) === i).slice(0, 3);
  return { names, keywords, year, queries };
}

/* ---------------- is it a real photo of this? ---------------- */

export type Candidate = {
  file: string; src: string; mime: string; width: number;
  by: string; license: string; page: string;
  /** Its description, object name and categories, as plain words. */
  about: string;
  /** The year it was taken, if Commons says. */
  year: number | null;
};

const AI_MADE = /\bai[- ]generated\b|\bgenerated (?:by|with|using) (?:an? )?(?:ai|artificial intelligence)\b|\bartificial intelligence\b|\bmidjourney\b|\bstable diffusion\b|\bdall[-·. ]?e\b|\btext-to-image\b|\bai art\b|\bcreated with ai\b/i;
const NOT_A_PHOTO = /\b(maps?|diagrams?|charts?|flags? of|coats? of arms|logos?|emblems?|insignia|seals? of|stamps?|postage|coins?|banknotes?|signatures?|locator|icons?|orthographic|svg|infographic|reenact\w*|re-enact\w*|living history|cosplay|toy|model kit|video game|screenshot)\b/i;
const ARTWORK = /\b(painting|oil on canvas|lithograph|chromolithograph|engraving|etching|drawing|illustration|sketch|cartoon|poster|woodcut|watercolou?r|artist'?s impression)\b/i;
const ARCHIVE = /national archives|\bnara\b|library of congress|imperial war museum|\biwm\b|bundesarchiv|u\.?s\.? army|u\.?s\.? navy|u\.?s\.? marine|marine corps|u\.?s\.? air force|australian war memorial|signal corps|naval history and heritage|national library|archives nationales|state archives|official photograph/i;

/** The year a Commons file was taken: its date, else a year in its name or description. */
export function yearOf(date: string, words: string): number | null {
  const m = /\b(1[789]\d\d|20[0-2]\d)\b/.exec(plain(date)) ?? /\b(1[789]\d\d|20[0-2]\d)\b/.exec(words);
  return m ? +m[1] : null;
}

/** Reads Commons' imageinfo for one page into a candidate, or null if it's not a free JPEG on Commons. */
export function candidateOf(page: any): Candidate | null {
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  const license = plain(meta.LicenseShortName?.value);
  const src = String(info.thumburl ?? info.url ?? "").replace(/\?utm_[^#]*$/, "");
  const pageUrl = String(info.descriptionurl ?? "");
  if (!FREE_LICENSE.test(license) || !WIKI_PICTURE.test(src) || !/^https:\/\/commons\.wikimedia\.org\//.test(pageUrl)) return null;
  const file = String(page.title ?? "").replace(/^File:/, "");
  const about = [plain(meta.ObjectName?.value), plain(meta.ImageDescription?.value), plain(meta.Categories?.value).replace(/\|/g, " · "), plain(meta.Credit?.value)].filter(Boolean).join(" · ").slice(0, 3000);
  return {
    file, src, mime: String(info.mime ?? ""), width: Number(info.width) || 0,
    by: (plain(meta.Artist?.value) || "Unknown").slice(0, 80), license: license.slice(0, 40), page: pageUrl,
    about, year: yearOf(String(meta.DateTimeOriginal?.value ?? ""), `${file} ${about}`),
  };
}

/** Never shown, whatever else: not a photograph, not free, too small, or made by AI. `files` is which kinds of file
 *  count as photographs (the History plugins take JPEG and TIFF scans; the News plugin also PNG and WebP). */
export function rejected(c: Candidate, files: RegExp = /^image\/(jpeg|tiff)$/): string | null {
  const words = `${c.file} ${c.about}`;
  if (AI_MADE.test(words)) return "AI-made";
  if (!files.test(c.mime)) return "not a photo file";
  if (c.width && c.width < 480) return "too small";
  if (NOT_A_PHOTO.test(c.file.replace(/[_-]/g, " ")) || NOT_A_PHOTO.test(c.about.split(" · ").slice(0, 2).join(" "))) return "not a photo";
  return null;
}

/** How well a file fits what it's for: higher is better. */
export function scorePhoto(c: Candidate, t: PhotoTerms, war: { start: string; end: string }): number {
  if (rejected(c)) return -Infinity;
  const hay = fold(`${c.file.replace(/[_-]/g, " ")} ${c.about}`);
  const from = +war.start.slice(0, 4), to = +war.end.slice(0, 4);
  let s = 0, named = 0;
  t.names.forEach((n, i) => {
    const f = fold(n);
    if (hay.includes(f)) { s += i === 0 ? 5 : 3; named++; }
    else { const last = f.split(" ").pop()!; if (f.includes(" ") && last.length > 3 && hay.includes(last)) { s += 2; named++; } }
  });
  for (const k of t.keywords) if (hay.includes(k.replace(/s$/, ""))) s += 1;
  if (c.year !== null) {
    if (c.year === t.year) s += 4;
    else if (c.year >= from - 1 && c.year <= to + 1) s += 2;
    else if (c.year > to + 3) s -= 6; // a memorial or a museum today, not the day itself
    else if (c.year < from - 10) s -= 3;
  }
  if (ARCHIVE.test(c.about) || ARCHIVE.test(c.file)) s += 2;
  if (ARTWORK.test(hay)) s -= 3;
  if (t.names.length && !named) s -= 5; // about someone or somewhere else
  return s;
}
/** The least a searched file must score to be shown. */
export const GOOD_ENOUGH = 5;

/* ---------------- asking Wikimedia ---------------- */

const II = "prop=imageinfo&iiprop=url%7Cmime%7Csize%7Cextmetadata&iiurlwidth=1280&iiextmetadatafilter=Artist%7CLicenseShortName%7CDateTimeOriginal%7CImageDescription%7CObjectName%7CCategories%7CCredit";
const asPhoto = (c: Candidate): WarPhoto => ({ src: c.src, by: c.by, license: c.license, page: c.page, file: c.file });

/** Commons files by name, read as candidates. */
export async function commonsFiles(files: string[], getJson: GetJson): Promise<Candidate[]> {
  if (!files.length) return [];
  const titles = files.map((f) => `File:${f.replace(/^File:/, "").replace(/_/g, " ")}`).join("|");
  const j = await getJson(`${COMMONS_API}?action=query&format=json&formatversion=2&${II}&titles=${encodeURIComponent(titles)}`);
  return (j?.query?.pages ?? []).map(candidateOf).filter((c: Candidate | null): c is Candidate => !!c);
}

/** A Wikipedia article's free lead photo (its file name on Commons), or "". */
export async function articlePhotoFile(article: string, getJson: GetJson): Promise<string> {
  const j = await getJson(`${WIKI_API}?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=name&pilicense=free&titles=${encodeURIComponent(article)}`);
  const p = (j?.query?.pages ?? [])[0];
  return p?.pageimage ? String(p.pageimage) : "";
}

/** Commons photos for a search, best first (files only, bitmaps only). */
export async function searchCommons(query: string, getJson: GetJson, limit = 20): Promise<Candidate[]> {
  const j = await getJson(`${COMMONS_API}?action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrlimit=${limit}&gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}&${II}`);
  const pages: any[] = [...(j?.query?.pages ?? [])].sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0));
  return pages.map(candidateOf).filter((c): c is Candidate => !!c);
}

/** The best real photo for a story or a line, or null when nothing real fits. Each step that fails (or finds nothing
 *  fit to show) goes on to the next; an error from Wikimedia is thrown only if no step could even be asked. */
export async function findWarPhoto(ask: PhotoAsk, war: { start: string; end: string }, getJson: GetJson): Promise<WarPhoto | null> {
  const t = photoTerms(ask);
  let asked = 0, lastError: unknown = null;
  const attempt = async <T,>(fn: () => Promise<T>): Promise<T | null> => { try { const v = await fn(); asked++; return v; } catch (e) { lastError = e; return null; } };
  // 1. A file picked by hand.
  if (ask.pick?.file) {
    const c = (await attempt(() => commonsFiles([ask.pick!.file!], getJson)))?.[0];
    if (c && !rejected(c)) return asPhoto(c);
  }
  // 2. The story's article's lead photo: it shows the event itself, so it only has to be a real, free photograph.
  if (ask.pick?.article) {
    const file = await attempt(() => articlePhotoFile(ask.pick!.article!, getJson));
    const c = file ? (await attempt(() => commonsFiles([file], getJson)))?.[0] : undefined;
    if (c && !rejected(c) && !(c.year !== null && c.year > +war.end.slice(0, 4) + 3)) return asPhoto(c);
  }
  // 3. Search Commons for who and where, with the year; the best file that scores high enough.
  let best: { c: Candidate; s: number } | null = null;
  for (const q of t.queries) {
    const found = await attempt(() => searchCommons(q, getJson));
    for (const c of found ?? []) { const s = scorePhoto(c, t, war); if (s > (best?.s ?? -Infinity)) best = { c, s }; }
    if (best && best.s >= GOOD_ENOUGH + 3) break; // clearly right: no need to ask again
  }
  if (best && best.s >= GOOD_ENOUGH) return asPhoto(best.c);
  if (!asked && lastError) throw lastError;
  return null;
}

/** A short, stable key for a line of text (for the photo kept for it). */
export function textKey(text: string): string {
  let h = 2166136261;
  for (const ch of fold(text).replace(/\s+/g, " ").trim()) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}
/** "Photo: Jane Doe, CC BY-SA 4.0, Wikimedia Commons" */
export const photoCredit = (p: Pick<WarPhoto, "by" | "license">) => `Photo: ${p.by && p.by !== "Unknown" ? `${p.by}, ` : ""}${p.license}, Wikimedia Commons`;

// A real picture for everything in the Wikipedia Feed (the owner, Jan 2, 2027: "All of the shit on wiki plugin should
// have pics", "Add pictures to it not ai pics"). Only pictures from Wikipedia and Wikimedia Commons, never drawn or
// made ones. For each article, the first of:
//   1. its page picture (pageimages, any license), when it's a photo (not a chart, map, logo or drawing);
//   2. the first photo in the article itself (the REST media list, in the article's order);
//   3. a photo on Wikimedia Commons found by the article's name;
//   4. its page picture even if it's a logo or drawing (Atari's logo is still Atari's real picture).
// The Subjects tiles each show a well-chosen article's picture (SUBJECT_PICS).
// Pure apart from the getJson it's given, so it's tested with made-up answers (tests/wiki-pics.test.ts). The server asks
// with its own User-Agent and keeps answers (server/wikiFeed.ts GET /api/wiki/pics); the app asks Wikipedia itself
// if the server can't be reached.
import { boringImage, WIKI_HOST, type TopicId } from "./wikiFeed";

export type GetJson = (url: string) => Promise<any>;

/** The article whose picture each Subjects tile shows: real photos that say the subject at a glance. */
export const SUBJECT_PICS: Record<TopicId, string> = {
  space: "Pillars of Creation", physics: "Lightning", biology: "Red-eyed tree frog", chemistry: "Laboratory glassware",
  mathematics: "Romanesco broccoli", "medicine-and-health": "Stethoscope", "earth-and-environment": "The Blue Marble",
  history: "Stonehenge", "military-and-warfare": "Aircraft carrier", biography: "Mount Rushmore", geographical: "Grand Canyon",
  architecture: "Taj Mahal", "visual-arts": "The Starry Night", music: "Piano", films: "Hollywood Sign", television: "Television set",
  literature: "Library", "video-games": "Game controller", sports: "Basketball (ball)", "food-and-drink": "Pizza",
  technology: "Smartphone", computing: "Personal computer", transportation: "Boeing 747", "philosophy-and-religion": "The Thinker",
  "business-and-economics": "New York Stock Exchange", fashion: "Sneakers", "comics-and-anime": "Comic book", engineering: "Golden Gate Bridge",
};

export const picsUrl = (titles: string[]) =>
  `${WIKI_HOST}/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=640&pilimit=max&pilicense=any&titles=${titles.slice(0, 20).map(encodeURIComponent).join("|")}`;
export const mediaListUrl = (title: string) => `${WIKI_HOST}/api/rest_v1/page/media-list/${encodeURIComponent(title.replace(/ /g, "_"))}`;
export const commonsUrl = (title: string) =>
  `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(`"${title.replace(/\s*\([^)]*\)\s*$/, "")}" filetype:bitmap`)}&prop=imageinfo&iiprop=url|mime&iiurlwidth=640`;

/** Only Wikimedia's own picture servers. */
export const isWikiPic = (s: unknown): s is string => typeof s === "string" && /^https:\/\/upload\.wikimedia\.org\/\S+$/.test(s) && s.length < 1000;
/** A photo: from Wikimedia and not a chart, map, logo, flag or drawing. */
export const isPhoto = (s: unknown, name = ""): s is string => isWikiPic(s) && !boringImage(s) && !(name && boringImage(name));

/** Each page's picture by the title asked for (Wikipedia may answer under a tidier or redirected title). */
export function leadPics(json: any): Record<string, string | null> {
  const q = json?.query;
  const back = new Map<string, string[]>();
  for (const r of [...(Array.isArray(q?.normalized) ? q.normalized : []), ...(Array.isArray(q?.redirects) ? q.redirects : [])]) {
    if (typeof r?.from === "string" && typeof r?.to === "string") back.set(r.to, [...(back.get(r.to) ?? []), r.from, ...(back.get(r.from) ?? [])]);
  }
  const out: Record<string, string | null> = {};
  for (const p of Array.isArray(q?.pages) ? q.pages : []) {
    if (typeof p?.title !== "string") continue;
    const src = isWikiPic(p?.thumbnail?.source) ? p.thumbnail.source : null;
    for (const name of [p.title, ...(back.get(p.title) ?? [])]) out[name] = src;
  }
  return out;
}

/** The first photo in an article, in its own order. */
export function firstArticlePhoto(json: any): string | undefined {
  for (const it of Array.isArray(json?.items) ? json.items : []) {
    if (it?.type !== "image") continue;
    const set: any[] = Array.isArray(it.srcset) ? it.srcset : [];
    let src = set.find((s) => s?.scale === "1.5x")?.src ?? set[0]?.src ?? it?.original?.source;
    if (typeof src !== "string") continue;
    if (src.startsWith("//")) src = `https:${src}`;
    if (isPhoto(src, `${it.title ?? ""} ${it.caption?.text ?? ""}`)) return src;
  }
  return undefined;
}

/** The best photo Commons found by name (photos, in search order). */
export function firstCommonsPhoto(json: any): string | undefined {
  const pages: any[] = Array.isArray(json?.query?.pages) ? [...json.query.pages].sort((a, b) => (a?.index ?? 0) - (b?.index ?? 0)) : [];
  for (const p of pages) {
    const ii = Array.isArray(p?.imageinfo) ? p.imageinfo[0] : null;
    if (!ii || !/^image\/(jpeg|png|webp)$/.test(String(ii.mime ?? ""))) continue;
    const src = ii.thumburl ?? ii.url;
    if (isPhoto(src, String(p?.title ?? ""))) return src;
  }
  return undefined;
}

/** A picture for each title (null: none anywhere). `deep` is how many without a page photo to look further for
 *  (the rest are left out, to be asked again). Throws only if Wikipedia couldn't be reached at all. */
export async function findPics(titles: string[], getJson: GetJson, deep = 16): Promise<Record<string, string | null>> {
  const want = [...new Set(titles.map((t) => (typeof t === "string" ? t.trim() : "")).filter(Boolean))].slice(0, 60);
  const lead: Record<string, string | null> = {};
  let reached = false;
  const batches: string[][] = [];
  for (let i = 0; i < want.length; i += 20) batches.push(want.slice(i, i + 20));
  await Promise.all(batches.map((b) => getJson(picsUrl(b)).then((j) => { if (j) { reached = true; Object.assign(lead, leadPics(j)); } }).catch(() => {})));
  if (!reached && want.length) throw new Error("Wikipedia couldn't be reached");
  const out: Record<string, string | null> = {};
  const further: string[] = [];
  for (const t of want) { const s = lead[t]; if (isPhoto(s)) out[t] = s; else further.push(t); }
  const look = further.slice(0, deep);
  let next = 0;
  const worker = async () => {
    while (next < look.length) {
      const t = look[next++];
      const src = (await getJson(mediaListUrl(t)).then(firstArticlePhoto).catch(() => undefined))
        ?? (await getJson(commonsUrl(t)).then(firstCommonsPhoto).catch(() => undefined))
        ?? lead[t] ?? null;
      out[t] = src;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return out;
}

/** Pictures from the server or kept, checked. */
export function cleanPics(x: any): Record<string, string | null> | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(x).slice(0, 200)) if (typeof k === "string" && k.length <= 255) out[k] = isWikiPic(v) ? v : null;
  return out;
}

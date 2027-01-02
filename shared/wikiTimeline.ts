// "What led to this" (the owner, Jan 1, 2027: "add a - what led to this thing happening or a timeline of articles that
// tells all the pieces - example - im reading ww2 then it refers me to read ww1 and maybe other events around the globe
// that contribute to it - be sure to add real pics"). For any article, the earlier articles it builds on, in order:
//   1. the article's sections: its Background, Causes, Origins, Prelude… sections (else its opening);
//   2. the articles those sections link to;
//   3. each one's year, description, opening line and picture (pageimages, any license, so real photos show);
//   4. only those from before the subject (and not centuries before), events first, best 8, oldest first.
// Pure apart from the getJson it's given, so it's tested with made-up answers (tests/wiki-timeline.test.ts). The server
// asks it with its own User-Agent and keeps answers (server/wikiFeed.ts GET /api/wiki/timeline); the app falls back to
// asking Wikipedia directly (its API allows it: origin=*).

export type TimelineItem = { title: string; year: number; why: string; image?: string };
export type Timeline = { title: string; year: number | null; items: TimelineItem[] };
export type GetJson = (url: string) => Promise<any>;

const HOST = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&redirects=1";
export const sectionsUrl = (title: string) => `${HOST}&action=parse&prop=sections&page=${encodeURIComponent(title)}`;
export const sectionLinksUrl = (title: string, section: number) => `${HOST}&action=parse&prop=links&section=${section}&page=${encodeURIComponent(title)}`;
export const pagesInfoUrl = (titles: string[]) =>
  `${HOST}&action=query&prop=pageimages|description|extracts&exintro=1&explaintext=1&exsentences=2&exlimit=max&piprop=thumbnail&pithumbsize=480&pilimit=max&pilicense=any&titles=${encodeURIComponent(titles.join("|"))}`;

/** Sections that tell what came before. */
export const BACKGROUND = /\b(background|causes?|origins?|prelude|lead[- ]up|antecedents?|precursors?|road to|events leading|history|beginnings|context)\b/i;
const EVENTY = /\b(war|treaty|invasion|revolution|crisis|depression|agreement|pact|battle|crash|rise|annexation|occupation|conference|collapse|uprising|coup|rebellion|independence|partition|election|assassination|act|incident|massacre|expedition|discovery|empire|republic|movement|era|dynasty|reforms?)\b/i;
const NOT_PIECES = /^(List|Lists|Index|Outline|Timeline|Category|Template|Help|Wikipedia|File|Portal|Glossary) /i;
const GENERIC = /^(United States|United Kingdom|France|Germany|Italy|Japan|China|Russia|Soviet Union|Europe|Asia|Africa|English language|History|World|Earth|Human|Country|Government|Military|Politics)$/i;

/** The first year in a text: 1939, 1914–1918 (→ 1914), 44 BC (→ -44), c. 1200. null when there's none. */
export function firstYear(text: string): number | null {
  const s = (text || "").replace(/\u2013|\u2014/g, "-");
  const bc = /\b(\d{1,4})\s?(BC|BCE)\b/.exec(s);
  const ad = /\b(1\d{3}|20[0-4]\d)\b(?!\s?(BC|BCE|km|kg|people|%))/.exec(s) ?? /\b(\d{2,3})\s?(AD|CE)\b/.exec(s);
  if (bc && (!ad || bc.index < ad.index)) return -Number(bc[1]);
  return ad ? Number(ad[1]) : null;
}

/** The sections to read links from: the background-like ones (up to 3), else the opening (0). */
export function backgroundSections(json: any): number[] {
  const secs: any[] = Array.isArray(json?.parse?.sections) ? json.parse.sections : [];
  const hits = secs.filter((s) => BACKGROUND.test(String(s?.line ?? "")) && Number(s?.toclevel ?? 1) <= 2).map((s) => Number(s.index)).filter((n) => Number.isFinite(n) && n > 0);
  return hits.length ? hits.slice(0, 3) : [0];
}

/** The article titles a section links to, in order, each once. */
export function sectionLinks(json: any): string[] {
  const links: any[] = Array.isArray(json?.parse?.links) ? json.parse.links : [];
  const out: string[] = [];
  for (const l of links) {
    const t = String(l?.title ?? "").trim();
    if (!t || l?.ns !== 0 || l?.exists === false || NOT_PIECES.test(t) || GENERIC.test(t) || out.includes(t)) continue;
    out.push(t);
  }
  return out;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);
const okImage = (src: unknown) => typeof src === "string" && src.startsWith("https://") && !/(logo|flag_of|coat_of_arms|icon|\.svg\.png$|symbol|seal_of|map)/i.test(src);

type Info = { title: string; description: string; extract: string; image?: string };
/** Each page's description, opening and picture, by title (and by the title it was asked as). */
export function pagesInfo(json: any): Record<string, Info> {
  const out: Record<string, Info> = {};
  const pages: any[] = Array.isArray(json?.query?.pages) ? json.query.pages : [];
  const back = new Map<string, string[]>();
  for (const r of [...(json?.query?.normalized ?? []), ...(json?.query?.redirects ?? [])]) {
    if (r?.from && r?.to) back.set(r.to, [...(back.get(r.to) ?? []), r.from, ...(back.get(r.from) ?? [])]);
  }
  for (const p of pages) {
    if (!p?.title || p?.missing) continue;
    const info: Info = { title: p.title, description: String(p.description ?? "").trim(), extract: String(p.extract ?? "").replace(/\s+/g, " ").trim(), ...(okImage(p?.thumbnail?.source) ? { image: p.thumbnail.source } : {}) };
    for (const name of [p.title, ...(back.get(p.title) ?? [])]) out[name] = info;
  }
  return out;
}

/** The pieces, picked: years before the subject (at most 400 years before), events first, then the order the
 *  article mentions them, the best `max`, oldest first. */
export function pickPieces(subject: string, subjectYear: number | null, linked: string[], info: Record<string, Info>, max = 8): TimelineItem[] {
  const seen = new Set<string>();
  const scored: { item: TimelineItem; score: number }[] = [];
  linked.forEach((t, order) => {
    const i = info[t];
    if (!i || i.title === subject || seen.has(i.title)) return;
    seen.add(i.title);
    const year = firstYear(i.description) ?? firstYear(i.extract.split(". ")[0] ?? "");
    if (year === null) return;
    if (subjectYear !== null && (year > subjectYear || year < subjectYear - 400)) return;
    const eventy = EVENTY.test(i.title) || EVENTY.test(i.description);
    const why = clip(cap(i.description) || i.extract.split(/(?<=\.)\s/)[0] || "", 130);
    if (!why) return;
    scored.push({ item: { title: i.title, year, why, ...(i.image ? { image: i.image } : {}) }, score: (eventy ? 10 : 0) + (i.image ? 2 : 0) - order * 0.05 });
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, max).map((x) => x.item).sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
}

/** The whole lookup for one article. Throws only if Wikipedia couldn't be reached at all. */
export async function findTimeline(title: string, getJson: GetJson, max = 8): Promise<Timeline> {
  const secs = await getJson(sectionsUrl(title));
  const subjectTitle = String(secs?.parse?.title ?? title);
  const which = backgroundSections(secs);
  const lists = await Promise.all(which.map((n) => getJson(sectionLinksUrl(subjectTitle, n)).catch(() => null)));
  let linked = [...new Set(lists.flatMap((j) => sectionLinks(j)))];
  if (linked.length < 6 && !which.includes(0)) linked = [...new Set([...linked, ...sectionLinks(await getJson(sectionLinksUrl(subjectTitle, 0)).catch(() => null))])];
  linked = linked.slice(0, 60);
  const batches: string[][] = [[subjectTitle, ...linked.slice(0, 19)]];
  for (let i = 19; i < linked.length; i += 20) batches.push(linked.slice(i, i + 20));
  const infos = await Promise.all(batches.map((b) => getJson(pagesInfoUrl(b)).then(pagesInfo).catch(() => ({} as Record<string, Info>))));
  const info: Record<string, Info> = Object.assign({}, ...infos);
  const me = info[subjectTitle];
  const year = me ? firstYear(me.description) ?? firstYear(me.extract.split(". ")[0] ?? "") : null;
  return { title: subjectTitle, year, items: pickPieces(subjectTitle, year, linked, info, max) };
}

/** A timeline from the server or kept, checked. */
export function cleanTimeline(x: any): Timeline | null {
  if (!x || typeof x.title !== "string" || !Array.isArray(x.items)) return null;
  const items = x.items.filter((i: any) => i && typeof i.title === "string" && Number.isFinite(i.year) && typeof i.why === "string").slice(0, 12)
    .map((i: any): TimelineItem => ({ title: i.title.slice(0, 200), year: Math.round(i.year), why: i.why.slice(0, 200), ...(okImage(i.image) ? { image: i.image } : {}) }));
  return { title: x.title.slice(0, 200), year: Number.isFinite(x.year) ? x.year : null, items };
}

/** How a year reads: 1939, 44 BC. */
export const yearText = (y: number) => (y < 0 ? `${-y} BC` : String(y));

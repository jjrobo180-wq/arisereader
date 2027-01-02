// "What led to this" (the owner, Jan 1, 2027: "add a - what led to this thing happening or a timeline of articles that
// tells all the pieces - example - im reading ww2 then it refers me to read ww1 and maybe other events around the globe
// that contribute to it - be sure to add real pics"; Jan 2: "The what led to this sometimes is irrelevant"). For any
// article, the earlier articles it really builds on, in order:
//   1. the article's opening and its Background, Causes, Origins, History, Development… sections, as wikitext, with
//      citations, templates and pictures taken out (that's where ISBN, publishers and authors came from);
//   2. the links in them, each scored by how tightly it's tied: named in the infobox as a predecessor or what it's
//      based on, in a sentence that says why ("led to", "following", "in response to", "based on", "successor to"…),
//      in the background or the opening, an event, and less for a person;
//   3. identifiers and standards (ISBN, DOI…), lists, disambiguation pages and plain places, languages and dates left
//      out unless a sentence says they caused it;
//   4. each one's own start year from Wikidata (founded, happened, started, published; a person's birth only when
//      there's nothing better), else the year in its description;
//   5. only those before the subject, at least a solid score, the best 8 (fewer rather than weak ones), oldest first.
// Pure apart from the getJson it's given, so it's tested with made-up answers (tests/wiki-timeline.test.ts). The server
// asks it with its own User-Agent and keeps answers (server/wikiFeed.ts GET /api/wiki/timeline); the app falls back to
// asking Wikipedia directly (its API allows it: origin=*).

export type TimelineItem = { title: string; year: number; why: string; image?: string };
export type Timeline = { title: string; year: number | null; items: TimelineItem[] };
export type GetJson = (url: string) => Promise<any>;

const HOST = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&redirects=1";
export const sectionsUrl = (title: string) => `${HOST}&action=parse&prop=sections&page=${encodeURIComponent(title)}`;
export const sectionTextUrl = (title: string, section: number) => `${HOST}&action=parse&prop=wikitext&section=${section}&page=${encodeURIComponent(title)}`;
export const pagesInfoUrl = (titles: string[]) =>
  `${HOST}&action=query&prop=pageimages|description|extracts|pageprops&ppprop=wikibase_item|disambiguation&exintro=1&explaintext=1&exsentences=2&exlimit=max&piprop=thumbnail&pithumbsize=480&pilimit=max&pilicense=any&titles=${encodeURIComponent(titles.join("|"))}`;
export const wikidataUrl = (ids: string[]) => `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=${ids.slice(0, 50).join("|")}`;

/** Sections that tell what came before. */
export const BACKGROUND = /\b(background|causes?|origins?|prelude|lead[- ]up|antecedents?|precursors?|road to|events leading|history|beginnings|context|development|conception|inception|creation|formation|founding|inspiration|predecessors?)\b/i;
const EVENTY = /\b(war|treaty|invasion|revolution|crisis|depression|agreement|pact|battle|crash|rise|annexation|occupation|conference|collapse|uprising|coup|rebellion|independence|partition|election|assassination|act|incident|massacre|expedition|discovery|empire|republic|movement|era|dynasty|reforms?|launch|console|invention|mission)\b/i;
const NOT_PIECES = /^(List|Lists|Index|Outline|Timeline|Category|Template|Help|Wikipedia|File|Portal|Glossary) /i;
const GENERIC = /^(United States|United Kingdom|France|Germany|Italy|Japan|China|Russia|Soviet Union|Europe|Asia|Africa|North America|South America|English language|History|World|Earth|Human|Country|Government|Military|Politics|Business|Company|Economy|Science|Technology)$/i;
/** Identifiers and standards: linked by citations, never a piece of what happened. */
const IDENT = /^(International Standard (Book|Serial) Number|ISBN|ISSN|Digital object identifier|DOI|OCLC|PubMed( Central)?|PMID|JSTOR|Bibcode|ArXiv|Semantic Scholar|S2CID|Library of Congress Control Number|LCCN|Wayback Machine|Internet Archive|Wikidata|Wikimedia Commons|Virtual International Authority File|Integrated Authority File|Handle System|Hdl|Archive\.(org|today)|Coordinated Universal Time|Geographic coordinate system)$/i;
/** What a plain place, date, unit or name is described as. */
const PLAIN = /^(country|sovereign state|city|town|village|capital|municipality|county|province|region|state of|u\.s\. state|federal state|island|continent|river|language|calendar year|year|decade|century|month|day|unit of|si unit|surname|family name|given name|male given name|female given name|wikimedia|identifier|international standard|numeric|book identifier|academic publisher|publisher|newspaper|magazine|website|news agency)\b|\b(city in|town in|capital (city )?of|country in|state of the united states|unit of (measurement|length|mass|time)|standard identifier|identifier for|disambiguation)\b/i;
const CAUSAL = /\b(led to|lead to|leading to|following|followed|in response to|response to|inspired|influenced|predecessor|successor (to|of)|succeeded|based on|developed from|derived from|grew out of|origins? (in|of)|caused|because of|due to|resulted|prompted|triggered|precursor|preceded|descended from|evolved from|adapted from|built on|success of|in the wake of|sparked|paved the way|originated|modeled (on|after)|modelled (on|after)|created by|designed by|invented by|founded by)\b/i;
const INFOBOX_CAUSE = /^\s*\|\s*(predecessors?|preceded_?by|precursors?|based_?on|derived_?from|influenced_?by|influences|causes?|origins?|previous|prior|inspired_?by|developer|designer|creator|inventor|founders?)\s*=(.*)$/i;
const HUMANISH = /\b(born|businessman|businesswoman|engineer|inventor|politician|actor|actress|singer|rapper|writer|author|novelist|scientist|executive|entrepreneur|philanthropist|footballer|player|artist|painter|musician|poet|physicist|chemist|mathematician|philosopher|king|queen|emperor|president|general|journalist|designer|producer|director)\b|\(\d{3,4}\s*[–-]\s*\d{3,4}\)|\b\d{4}\s*[–-]\s*\d{4}\)?$/i;

/** The first year in a text: 1939, 1914–1918 (→ 1914), 44 BC (→ -44), c. 1200. null when there's none. */
export function firstYear(text: string): number | null {
  const s = (text || "").replace(/\u2013|\u2014/g, "-");
  const bc = /\b(\d{1,4})\s?(BC|BCE)\b/.exec(s);
  const ad = /\b(1\d{3}|20[0-4]\d)\b(?!\s?(BC|BCE|km|kg|people|%))/.exec(s) ?? /\b(\d{2,3})\s?(AD|CE)\b/.exec(s);
  if (bc && (!ad || bc.index < ad.index)) return -Number(bc[1]);
  return ad ? Number(ad[1]) : null;
}

/** The sections to read links from besides the opening: the background-like ones (up to 3). */
export function backgroundSections(json: any): number[] {
  const secs: any[] = Array.isArray(json?.parse?.sections) ? json.parse.sections : [];
  return secs.filter((s) => BACKGROUND.test(String(s?.line ?? "")) && Number(s?.toclevel ?? 1) <= 2).map((s) => Number(s.index)).filter((n) => Number.isFinite(n) && n > 0).slice(0, 3);
}

/** One link found in the text, and how it's tied to the subject. */
export type Link = { title: string; lead: boolean; background: boolean; causal: boolean; infobox: boolean; order: number };

const linkTitle = (raw: string) => {
  const t = raw.split("#")[0].replace(/_/g, " ").replace(/\s+/g, " ").trim();
  if (!t || /^:|^[A-Za-z]{1,12}:/.test(t) && /^(:|file|image|category|wikipedia|template|help|portal|wikt|wiktionary|w|s|d|commons|wikisource|wikiquote|special|media|user|talk|draft|module|[a-z]{2,3}):/i.test(t)) return "";
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const LINK = /\[\[([^\[\]|]+)(?:\|[^\[\]]*)?\]\]/g;
/** Wikitext without citations, comments, templates, tables and pictures: only what the article says. */
export function plainText(wikitext: string): string {
  let s = String(wikitext || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
  for (let i = 0; i < 12 && /\{\{[^{}]*\}\}/.test(s); i++) s = s.replace(/\{\{[^{}]*\}\}/g, "");
  s = s.replace(/\{\|[\s\S]*?\|\}/g, "");
  for (let i = 0; i < 4; i++) s = s.replace(/\[\[(?:File|Image|Category):(?:[^\[\]]|\[\[[^\[\]]*\]\])*\]\]/gi, "");
  return s.replace(/<[^>]+>/g, " ").replace(/^=+.*=+\s*$/gm, "\n");
}

/** The links in a section's wikitext, with how each is tied: infobox cause fields, causal sentences. */
export function textLinks(wikitext: string, where: "lead" | "background", start = 0): Link[] {
  const out: Link[] = [];
  let order = start;
  const add = (title: string, flags: Partial<Link>) => {
    const t = linkTitle(title);
    if (!t) return;
    const had = out.find((l) => l.title === t);
    if (had) { had.causal ||= !!flags.causal; had.infobox ||= !!flags.infobox; return; }
    out.push({ title: t, lead: where === "lead", background: where === "background", causal: !!flags.causal, infobox: !!flags.infobox, order: order++ });
  };
  // Infobox fields like predecessor = [[Magnavox Odyssey]] (read before templates are taken out).
  for (const line of String(wikitext || "").split("\n")) {
    const m = INFOBOX_CAUSE.exec(line);
    if (m) for (const l of m[2].matchAll(LINK)) add(l[1], { infobox: true });
  }
  const text = plainText(wikitext);
  for (const para of text.split(/\n+/)) {
    if (/^\s*[|!*:;]/.test(para) && !/^\s*\*/.test(para)) continue;
    for (const sentence of para.split(/(?<=[.!?])\s+(?=[A-Z\[\'"])/)) {
      const causal = CAUSAL.test(sentence.replace(LINK, (_, a) => a));
      for (const l of sentence.matchAll(LINK)) add(l[1], { causal });
    }
  }
  return out;
}

/** Links from several sections, each once, its ties joined. */
export function mergeLinks(lists: Link[][]): Link[] {
  const by = new Map<string, Link>();
  let order = 0;
  for (const list of lists) for (const l of list) {
    const had = by.get(l.title);
    if (had) { had.lead ||= l.lead; had.background ||= l.background; had.causal ||= l.causal; had.infobox ||= l.infobox; }
    else by.set(l.title, { ...l, order: order++ });
  }
  return [...by.values()].filter((l) => !NOT_PIECES.test(l.title) && !GENERIC.test(l.title) && !IDENT.test(l.title));
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);
const okImage = (src: unknown) => typeof src === "string" && src.startsWith("https://") && !/(flag_of|coat_of_arms|\bicon\b|seal_of|locator|_map\b)/i.test(src);

export type Info = { title: string; description: string; extract: string; image?: string; qid?: string; disambiguation?: boolean };
/** Each page's description, opening, picture and Wikidata item, by title (and by the title it was asked as). */
export function pagesInfo(json: any): Record<string, Info> {
  const out: Record<string, Info> = {};
  const pages: any[] = Array.isArray(json?.query?.pages) ? json.query.pages : [];
  const back = new Map<string, string[]>();
  for (const r of [...(json?.query?.normalized ?? []), ...(json?.query?.redirects ?? [])]) {
    if (r?.from && r?.to) back.set(r.to, [...(back.get(r.to) ?? []), r.from, ...(back.get(r.from) ?? [])]);
  }
  for (const p of pages) {
    if (!p?.title || p?.missing) continue;
    const qid = typeof p?.pageprops?.wikibase_item === "string" && /^Q\d+$/.test(p.pageprops.wikibase_item) ? p.pageprops.wikibase_item : undefined;
    const info: Info = { title: p.title, description: String(p.description ?? "").trim(), extract: String(p.extract ?? "").replace(/\s+/g, " ").trim(),
      ...(okImage(p?.thumbnail?.source) ? { image: p.thumbnail.source } : {}), ...(qid ? { qid } : {}), ...(p?.pageprops && "disambiguation" in p.pageprops ? { disambiguation: true } : {}) };
    for (const name of [p.title, ...(back.get(p.title) ?? [])]) out[name] = info;
  }
  return out;
}

/** The year a thing itself began, from Wikidata: founded or made (P571), happened (P585), started (P580), published or
 *  released (P577), discovered (P575), opened (P1619), first flight (P606), in service (P729); a person's birth (P569)
 *  only when there's none of those. */
export type WhenInfo = { year: number | null; human: boolean };
const START_PROPS = ["P571", "P585", "P580", "P577", "P575", "P1619", "P606", "P729"];
const timeYear = (claims: any[] | undefined): number | null => {
  const years = (Array.isArray(claims) ? claims : []).filter((c) => c?.rank !== "deprecated")
    .map((c) => /^([+-])0*(\d{1,9})-/.exec(String(c?.mainsnak?.datavalue?.value?.time ?? ""))).filter(Boolean)
    .map((m) => (m![1] === "-" ? -Number(m![2]) : Number(m![2])));
  return years.length ? Math.min(...years) : null;
};
export function wikidataWhen(json: any): Record<string, WhenInfo> {
  const out: Record<string, WhenInfo> = {};
  for (const [id, e] of Object.entries<any>(json?.entities ?? {})) {
    const claims = e?.claims ?? {};
    const human = (claims.P31 ?? []).some((c: any) => c?.mainsnak?.datavalue?.value?.id === "Q5");
    let year: number | null = null;
    for (const p of START_PROPS) { year = timeYear(claims[p]); if (year !== null) break; }
    if (year === null) year = timeYear(claims.P569);
    out[id] = { year, human };
  }
  return out;
}

/** How tightly a link is tied to the subject, before anything is known about it. */
export const tieScore = (l: Link) => (l.infobox ? 8 : 0) + (l.causal ? 5 : 0) + (l.background ? 3 : 0) + (l.lead ? 2 : 0);
/** The score a piece needs to be shown: fewer pieces rather than weak ones. */
export const MIN_SCORE = 5;

/** The pieces, picked: tightly tied, before the subject (at most 400 years before unless a sentence ties them), the
 *  best `max`, oldest first. */
export function pickPieces(subject: string, subjectYear: number | null, links: Link[], info: Record<string, Info>, when: Record<string, WhenInfo> = {}, max = 8): TimelineItem[] {
  const seen = new Set<string>([subject]);
  const scored: { item: TimelineItem; score: number }[] = [];
  for (const l of links) {
    const i = info[l.title];
    if (!i || seen.has(i.title) || i.disambiguation || NOT_PIECES.test(i.title) || GENERIC.test(i.title) || IDENT.test(i.title)) continue;
    seen.add(i.title);
    const strong = l.causal || l.infobox;
    if (!strong && PLAIN.test(i.description)) continue;
    const w = i.qid ? when[i.qid] : undefined;
    const human = w ? w.human : HUMANISH.test(i.description);
    // A person's year is when their part began ("Dictator of Germany from 1933"), else their birth.
    const textYear = firstYear(i.description) ?? firstYear(i.extract.split(". ")[0] ?? "");
    const year = human ? textYear ?? w?.year ?? null : w?.year ?? textYear;
    if (year === null) continue;
    if (subjectYear !== null && (year > subjectYear || (!strong && year < subjectYear - 400))) continue;
    const eventy = EVENTY.test(i.title) || EVENTY.test(i.description);
    const score = tieScore(l) + (eventy ? 3 : 0) + (i.image ? 1 : 0) - (human ? 2 : 0) - l.order * 0.02;
    if (score < MIN_SCORE) continue;
    const why = clip(cap(i.description) || i.extract.split(/(?<=\.)\s/)[0] || "", 130);
    if (!why) continue;
    scored.push({ item: { title: i.title, year, why, ...(i.image ? { image: i.image } : {}) }, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, max).map((x) => x.item).sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
}

/** The whole lookup for one article. Throws only if Wikipedia couldn't be reached at all. */
export async function findTimeline(title: string, getJson: GetJson, max = 8): Promise<Timeline> {
  const secs = await getJson(sectionsUrl(title));
  if (!secs) throw new Error("Wikipedia couldn't be reached");
  const subjectTitle = String(secs?.parse?.title ?? title);
  const which = [0, ...backgroundSections(secs)];
  const texts = await Promise.all(which.map((n) => getJson(sectionTextUrl(subjectTitle, n)).catch(() => null)));
  const links = mergeLinks(texts.map((j, k) => textLinks(String(j?.parse?.wikitext ?? ""), which[k] === 0 ? "lead" : "background")))
    .sort((a, b) => tieScore(b) - tieScore(a) || a.order - b.order).slice(0, 59);
  const batches: string[][] = [[subjectTitle, ...links.slice(0, 19).map((l) => l.title)]];
  for (let i = 19; i < links.length; i += 20) batches.push(links.slice(i, i + 20).map((l) => l.title));
  const infos = await Promise.all(batches.map((b) => getJson(pagesInfoUrl(b)).then(pagesInfo).catch(() => ({} as Record<string, Info>))));
  const info: Record<string, Info> = Object.assign({}, ...infos);
  const me = info[subjectTitle];
  // Wikidata only for the subject and the pieces that could make it (a person's penalty is the only thing it lowers).
  const could = links.filter((l) => { const i = info[l.title]; return i?.qid && tieScore(l) + 3 + 1 >= MIN_SCORE; }).slice(0, 40).map((l) => info[l.title]!.qid!);
  const ids = [...new Set([...(me?.qid ? [me.qid] : []), ...could])];
  const when: Record<string, WhenInfo> = ids.length ? await getJson(wikidataUrl(ids)).then(wikidataWhen).catch(() => ({})) : {};
  const year = (me?.qid ? when[me.qid]?.year : null) ?? (me ? firstYear(me.description) ?? firstYear(me.extract.split(". ")[0] ?? "") : null);
  return { title: subjectTitle, year, items: pickPieces(subjectTitle, year, links, info, when, max) };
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

// Current news for the Arise LifeHub: headlines read from Google News RSS feeds.
export type RelatedHeadline = { title: string; source: string; link: string };
export type Headline = { title: string; source: string; link: string; published: string; image?: string; related?: RelatedHeadline[] };
export const NEWS_TOPICS = [
  { id: "breaking", label: "Breaking" },
  { id: "top", label: "Top stories" }, { id: "local", label: "Local" }, { id: "NATION", label: "U.S." }, { id: "WORLD", label: "World" },
  { id: "BUSINESS", label: "Business" }, { id: "TECHNOLOGY", label: "Tech" }, { id: "HEALTH", label: "Health" },
  { id: "SCIENCE", label: "Science" }, { id: "SPORTS", label: "Sports" }, { id: "ENTERTAINMENT", label: "Entertainment" },
] as const;
export type NewsTopic = typeof NEWS_TOPICS[number]["id"];
const TAIL = "hl=en-US&gl=US&ceid=US:en";

/** The feed for a topic, or for a search (a town for Local, or any words). Null when the request isn't usable. */
export function newsFeedUrl(topic: string, query = ""): string | null {
  const q = query.replace(/[^\p{L}\p{N} ,.'&-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (topic === "breaking") return `https://news.google.com/rss/search?q=${encodeURIComponent("breaking news when:6h")}&${TAIL}`;
  if (topic === "search" || topic === "local") return q ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&${TAIL}` : null;
  if (topic === "top") return `https://news.google.com/rss?${TAIL}`;
  return NEWS_TOPICS.some((t) => t.id === topic) ? `https://news.google.com/rss/headlines/section/topic/${topic}?${TAIL}` : null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decodeEntities = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m);
const decode = (s: string) => decodeEntities(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const rawTag = (item: string, name: string) => { const m = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? decodeEntities(m[1]) : ""; };
const tag = (item: string, name: string) => { const m = item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i")); return m ? decode(m[1]) : ""; };
const safeHttps = (u: string) => { const clean = decodeEntities(u).trim(); return /^https:\/\/[^\s"'<>]+$/i.test(clean) ? clean.slice(0, 500) : ""; };

function extractImage(item: string, rawDesc: string): string {
  const attr = item.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (attr) {
    const type = attr[0].match(/\btype=["']([^"']+)["']/i)?.[1] || "";
    if (!/enclosure/i.test(attr[0]) || /^image\//i.test(type)) {
      const ok = safeHttps(attr[1]);
      if (ok) return ok;
    }
  }
  const img = rawDesc.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
  return img ? safeHttps(img[1]) : "";
}

function extractRelated(rawDesc: string, leadTitle: string, leadSource: string): RelatedHeadline[] {
  const out: RelatedHeadline[] = [];
  const seen = new Set<string>([leadTitle.toLowerCase()]);
  const seenSrc = new Set<string>(leadSource ? [leadSource.toLowerCase()] : []);
  for (const li of rawDesc.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
    const block = li[1];
    const anchor = block.match(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;
    const link = safeHttps(anchor[1]);
    let title = decode(anchor[2]);
    const fontSource = block.match(/<font[^>]*>([\s\S]*?)<\/font>/i);
    let source = fontSource ? decode(fontSource[1]) : "";
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)).trim();
    if (!source) {
      const dash = title.lastIndexOf(" - ");
      if (dash > 12 && dash < title.length - 2) { source = title.slice(dash + 3).trim(); title = title.slice(0, dash).trim(); }
    }
    if (!link || !title) continue;
    const tKey = title.toLowerCase();
    const sKey = source.toLowerCase();
    if (seen.has(tKey) || (sKey && seenSrc.has(sKey))) continue;
    seen.add(tKey);
    if (sKey) seenSrc.add(sKey);
    out.push({ title: title.slice(0, 300), source: source.slice(0, 80), link });
    if (out.length >= 8) break;
  }
  return out;
}

/** Reads an RSS document into headlines (newest first, at most `limit`), dropping repeats. */
export function parseNewsRss(xml: string, limit = 30): Headline[] {
  const out: Headline[] = [];
  const seen = new Set<string>();
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const item = m[1];
    const source = tag(item, "source");
    let title = tag(item, "title");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)).trim();
    const link = tag(item, "link");
    const time = Date.parse(tag(item, "pubDate"));
    if (!title || !/^https:\/\//.test(link) || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    const rawDesc = rawTag(item, "description");
    const image = extractImage(item, rawDesc);
    const related = extractRelated(rawDesc, title, source);
    out.push({
      title: title.slice(0, 300),
      source: source.slice(0, 80),
      link,
      published: Number.isFinite(time) ? new Date(time).toISOString() : "",
      ...(image ? { image } : {}),
      ...(related.length ? { related } : {}),
    });
  }
  return out.sort((a, b) => b.published.localeCompare(a.published)).slice(0, limit);
}

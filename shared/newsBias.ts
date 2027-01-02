// Both Sides / Ground News classification and story clustering for Arise News.
// Classifies real news outlets by political lean, factuality, and ownership, groups matching headlines across
// outlets (from Google News RSS related items and title keyword overlap), and flags Blindspots honestly.
import type { Headline } from "./todoNews";

export type BiasSide = "L" | "C" | "R";
export type BiasLean = "Left" | "Lean Left" | "Center" | "Lean Right" | "Right";
export type Factuality = "Very High" | "High" | "Mixed" | "Unknown";

export type OutletMeta = {
  side: BiasSide;
  lean: BiasLean;
  factuality: Factuality;
  owner: string;
};

export type ClusterEntry = {
  title: string;
  source: string;
  link: string;
  published: string;
  image?: string;
  meta: OutletMeta;
  known: boolean;
};

export type NewsCluster = {
  id: string;
  lead: ClusterEntry;
  topic: string;
  outlets: number;
  knownOutlets: number;
  l: number;
  c: number;
  r: number;
  counts: Record<BiasSide, number>;
  singleSource: boolean;
  blindspot: "Blindspot for the Left" | "Blindspot for the Right" | null;
  factuality: Factuality;
  sides: Partial<Record<BiasSide, ClusterEntry[]>>;
  all: ClusterEntry[];
  skew: number;
  breaking: boolean;
};

const M = (side: BiasSide, lean: BiasLean, factuality: Factuality, owner: string): OutletMeta => ({ side, lean, factuality, owner });

const OUTLET_META: Record<string, OutletMeta> = {
  // Center / Wire services
  "ap news": M("C", "Center", "Very High", "Nonprofit cooperative"),
  "associated press": M("C", "Center", "Very High", "Nonprofit cooperative"),
  "the associated press": M("C", "Center", "Very High", "Nonprofit cooperative"),
  "reuters": M("C", "Center", "Very High", "Thomson Reuters"),
  "bbc": M("C", "Center", "High", "Public broadcaster (UK)"),
  "bbc news": M("C", "Center", "High", "Public broadcaster (UK)"),
  "pbs": M("C", "Center", "Very High", "Public broadcasting"),
  "pbs newshour": M("C", "Center", "Very High", "Public broadcasting"),
  "pbs news": M("C", "Center", "Very High", "Public broadcasting"),
  "c-span": M("C", "Center", "Very High", "Nonprofit network"),
  "bloomberg": M("C", "Center", "High", "Bloomberg L.P."),
  "bloomberg.com": M("C", "Center", "High", "Bloomberg L.P."),
  "bloomberg news": M("C", "Center", "High", "Bloomberg L.P."),
  "financial times": M("C", "Center", "Very High", "Nikkei Inc."),
  "the economist": M("C", "Center", "High", "Economist Group"),
  "the hill": M("C", "Center", "High", "Nexstar Media Group"),
  "axios": M("C", "Center", "High", "Cox Enterprises"),
  "usa today": M("C", "Center", "High", "Gannett"),
  "cnbc": M("C", "Center", "High", "NBCUniversal"),
  "forbes": M("C", "Center", "High", "Integrated Whale Media"),
  "marketwatch": M("C", "Center", "High", "Dow Jones / News Corp"),
  "barron's": M("C", "Center", "High", "Dow Jones / News Corp"),
  "newsweek": M("C", "Center", "High", "Newsweek Publishing"),
  "christian science monitor": M("C", "Center", "Very High", "First Church of Christ, Scientist"),
  "straight arrow news": M("C", "Center", "High", "Independent"),
  "newsnation": M("C", "Center", "High", "Nexstar Media Group"),
  "the weather channel": M("C", "Center", "High", "IBM / Allen Media"),
  "weather.com": M("C", "Center", "High", "IBM / Allen Media"),
  "abc news": M("C", "Center", "High", "Walt Disney"),
  "cbs news": M("C", "Center", "High", "Paramount Global"),
  "techcrunch": M("C", "Center", "High", "Yahoo / Apollo"),
  "the verge": M("C", "Center", "High", "Vox Media"),
  "wired": M("C", "Center", "High", "Condé Nast"),
  "ars technica": M("C", "Center", "Very High", "Condé Nast"),
  "scientific american": M("C", "Center", "Very High", "Springer Nature"),
  "nature": M("C", "Center", "Very High", "Springer Nature"),
  "espn": M("C", "Center", "High", "Walt Disney / Hearst"),
  "the athletic": M("C", "Center", "High", "New York Times Co."),
  "yahoo finance": M("C", "Center", "High", "Apollo Global"),
  "yahoo news": M("C", "Center", "High", "Apollo Global"),
  "business insider": M("C", "Center", "High", "Axel Springer"),
  "insider": M("C", "Center", "High", "Axel Springer"),
  "colorado sun": M("C", "Center", "High", "Public benefit corporation"),
  "the colorado sun": M("C", "Center", "High", "Public benefit corporation"),
  "denverite": M("C", "Center", "High", "Colorado Public Radio"),
  "9news": M("C", "Center", "High", "TEGNA"),
  "cbs news colorado": M("C", "Center", "High", "Paramount Global"),
  "fox31 denver": M("C", "Center", "High", "Nexstar Media Group"),

  // Lean Left & Left
  "npr": M("L", "Lean Left", "Very High", "Public radio nonprofit"),
  "the new york times": M("L", "Lean Left", "High", "New York Times Co."),
  "new york times": M("L", "Lean Left", "High", "New York Times Co."),
  "nyt": M("L", "Lean Left", "High", "New York Times Co."),
  "the washington post": M("L", "Lean Left", "High", "Nash Holdings"),
  "washington post": M("L", "Lean Left", "High", "Nash Holdings"),
  "the guardian": M("L", "Lean Left", "High", "Scott Trust"),
  "cnn": M("L", "Lean Left", "Mixed", "Warner Bros. Discovery"),
  "nbc news": M("L", "Lean Left", "High", "NBCUniversal"),
  "politico": M("L", "Lean Left", "High", "Axel Springer"),
  "time": M("L", "Lean Left", "High", "Marc & Lynne Benioff"),
  "time magazine": M("L", "Lean Left", "High", "Marc & Lynne Benioff"),
  "los angeles times": M("L", "Lean Left", "High", "Nant Capital"),
  "la times": M("L", "Lean Left", "High", "Nant Capital"),
  "san francisco chronicle": M("L", "Lean Left", "High", "Hearst"),
  "the boston globe": M("L", "Lean Left", "High", "Boston Globe Media"),
  "chicago tribune": M("C", "Center", "High", "Alden Global Capital"),
  "denver post": M("L", "Lean Left", "High", "Alden Global Capital"),
  "the denver post": M("L", "Lean Left", "High", "Alden Global Capital"),
  "seattle times": M("L", "Lean Left", "High", "Seattle Times Co."),
  "miami herald": M("L", "Lean Left", "High", "McClatchy"),
  "the atlantic": M("L", "Lean Left", "High", "Emerson Collective"),
  "vox": M("L", "Lean Left", "High", "Vox Media"),
  "propublica": M("L", "Lean Left", "Very High", "Nonprofit newsroom"),
  "the new yorker": M("L", "Lean Left", "High", "Condé Nast"),
  "msnbc": M("L", "Left", "Mixed", "NBCUniversal"),
  "huffpost": M("L", "Left", "Mixed", "BuzzFeed Inc."),
  "the huffington post": M("L", "Left", "Mixed", "BuzzFeed Inc."),
  "slate": M("L", "Left", "High", "Graham Holdings"),
  "mother jones": M("L", "Left", "High", "Foundation for National Progress"),
  "the nation": M("L", "Left", "High", "Independent"),
  "the intercept": M("L", "Left", "High", "First Look Media"),
  "democracy now": M("L", "Left", "High", "Independent nonprofit"),
  "rolling stone": M("L", "Left", "Mixed", "Penske Media"),
  "vanity fair": M("L", "Lean Left", "Mixed", "Condé Nast"),
  "daily beast": M("L", "Left", "Mixed", "IAC"),
  "the daily beast": M("L", "Left", "Mixed", "IAC"),
  "salon": M("L", "Left", "Mixed", "Salon.com LLC"),
  "raw story": M("L", "Left", "Mixed", "Independent"),
  "jacobin": M("L", "Left", "Mixed", "Independent"),
  "common dreams": M("L", "Left", "Mixed", "Nonprofit"),
  "new republic": M("L", "Left", "High", "Independent"),
  "the new republic": M("L", "Left", "High", "Independent"),
  "variety": M("L", "Lean Left", "High", "Penske Media"),
  "the hollywood reporter": M("L", "Lean Left", "High", "Penske Media"),
  "esquire": M("L", "Lean Left", "High", "Hearst"),
  "al jazeera": M("L", "Lean Left", "High", "Qatari Media Corp"),
  "al jazeera english": M("L", "Lean Left", "High", "Qatari Media Corp"),

  // Lean Right & Right
  "the wall street journal": M("R", "Lean Right", "Very High", "Dow Jones / News Corp"),
  "wall street journal": M("R", "Lean Right", "Very High", "Dow Jones / News Corp"),
  "wsj": M("R", "Lean Right", "Very High", "Dow Jones / News Corp"),
  "fox business": M("R", "Lean Right", "High", "Fox Corporation"),
  "fox news": M("R", "Right", "Mixed", "Fox Corporation"),
  "fox news digital": M("R", "Right", "Mixed", "Fox Corporation"),
  "new york post": M("R", "Right", "Mixed", "News Corp"),
  "ny post": M("R", "Right", "Mixed", "News Corp"),
  "washington examiner": M("R", "Lean Right", "High", "Clarity Media Group"),
  "the washington times": M("R", "Lean Right", "Mixed", "Operations Holdings"),
  "washington times": M("R", "Lean Right", "Mixed", "Operations Holdings"),
  "the dispatch": M("R", "Lean Right", "High", "Independent"),
  "reason": M("R", "Lean Right", "High", "Reason Foundation"),
  "reason magazine": M("R", "Lean Right", "High", "Reason Foundation"),
  "national review": M("R", "Right", "High", "National Review Inc."),
  "the american conservative": M("R", "Right", "High", "Nonprofit"),
  "the epoch times": M("R", "Right", "Mixed", "Epoch Media Group"),
  "the daily wire": M("R", "Right", "Mixed", "Daily Wire LLC"),
  "daily wire": M("R", "Right", "Mixed", "Daily Wire LLC"),
  "breitbart": M("R", "Right", "Mixed", "Breitbart News Network"),
  "breitbart news": M("R", "Right", "Mixed", "Breitbart News Network"),
  "the federalist": M("R", "Right", "Mixed", "FDRLST Media"),
  "daily caller": M("R", "Right", "Mixed", "Daily Caller Inc."),
  "the daily caller": M("R", "Right", "Mixed", "Daily Caller Inc."),
  "townhall": M("R", "Right", "Mixed", "Salem Media Group"),
  "newsmax": M("R", "Right", "Mixed", "Newsmax Media"),
  "zerohedge": M("R", "Right", "Mixed", "Independent"),
  "zero hedge": M("R", "Right", "Mixed", "Independent"),
  "realclearpolitics": M("R", "Lean Right", "High", "RealClear Holdings"),
  "the free press": M("R", "Lean Right", "High", "Independent"),
  "the telegraph": M("R", "Lean Right", "High", "Telegraph Media Group"),
  "daily mail": M("R", "Right", "Mixed", "DMG Media"),
  "the spectator": M("R", "Lean Right", "High", "Spectator Ltd."),
  "the blaze": M("R", "Right", "Mixed", "Blaze Media"),
  "blaze media": M("R", "Right", "Mixed", "Blaze Media"),
  "the hill opinion": M("C", "Center", "High", "Nexstar Media Group"),
  "dallas morning news": M("C", "Center", "High", "DallasNews Corp."),
  "houston chronicle": M("L", "Lean Left", "High", "Hearst"),
  "star tribune": M("L", "Lean Left", "High", "Star Tribune Media"),
  "the atlanta journal-constitution": M("L", "Lean Left", "High", "Cox Enterprises"),
  "arizona republic": M("C", "Center", "High", "Gannett"),
  "deseret news": M("R", "Lean Right", "High", "Deseret Management Corp."),
};

const UNKNOWN_META: OutletMeta = M("C", "Center", "Unknown", "Independent / Local");

const normalizeOutlet = (source: string) =>
  source.toLowerCase().replace(/\.(com|org|net|co\.uk)$/i, "").replace(/[^a-z0-9' -]+/g, " ").replace(/\s+/g, " ").trim();

export function lookupOutlet(source: string): { meta: OutletMeta; known: boolean } {
  const key = normalizeOutlet(source);
  if (!key) return { meta: UNKNOWN_META, known: false };
  if (OUTLET_META[key]) return { meta: OUTLET_META[key], known: true };
  const bare = key.replace(/^the /, "");
  if (OUTLET_META[bare]) return { meta: OUTLET_META[bare], known: true };
  for (const [k, v] of Object.entries(OUTLET_META)) {
    const kb = k.replace(/^the /, "");
    if (kb.length >= 4 && (bare.startsWith(`${kb} `) || bare.endsWith(` ${kb}`))) return { meta: v, known: true };
  }
  return { meta: UNKNOWN_META, known: false };
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "will", "have", "has", "had",
  "into", "over", "after", "about", "what", "when", "where", "who", "how", "why", "out", "new", "now", "more",
  "than", "its", "their", "they", "them", "says", "said", "could", "would", "should", "can", "may", "amid",
  "as", "at", "by", "in", "of", "on", "to", "up", "is", "be", "it", "an", "or", "no", "not", "all", "one",
  "news", "report", "reports", "live", "updates", "breaking", "watch", "video", "today", "just",
]);

function titleTokens(title: string): Set<string> {
  const words = title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/);
  const out = new Set<string>();
  for (const w of words) if (w.length >= 3 && !STOP.has(w)) out.add(w);
  return out;
}

function similar(a: Set<string>, b: Set<string>): boolean {
  if (a.size < 2 || b.size < 2) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  if (shared < 2) return false;
  const union = a.size + b.size - shared;
  return shared / Math.max(1, union) >= 0.36 || (shared >= 3 && shared / Math.min(a.size, b.size) >= 0.6);
}

const FACT_RANK: Record<Factuality, number> = { "Very High": 4, High: 3, Mixed: 2, Unknown: 1 };

function summaryFactuality(entries: ClusterEntry[]): Factuality {
  const rated = entries.filter((e) => e.meta.factuality !== "Unknown");
  if (!rated.length) return "Unknown";
  const count: Partial<Record<Factuality, number>> = {};
  for (const e of rated) count[e.meta.factuality] = (count[e.meta.factuality] || 0) + 1;
  return (Object.entries(count) as [Factuality, number][])
    .sort((a, b) => b[1] - a[1] || FACT_RANK[b[0]] - FACT_RANK[a[0]])[0][0];
}

export function isBreakingHeadline(published: string, nowMs = Date.now()): boolean {
  if (!published) return false;
  const ms = Date.parse(published);
  if (!Number.isFinite(ms)) return false;
  const age = nowMs - ms;
  return age >= -5 * 60_000 && age <= 90 * 60_000;
}

function toEntry(h: { title: string; source: string; link: string; published?: string; image?: string }): ClusterEntry {
  const { meta, known } = lookupOutlet(h.source);
  return { title: h.title, source: h.source || "Unknown outlet", link: h.link, published: h.published || "", ...(h.image ? { image: h.image } : {}), meta, known };
}

/** Clusters RSS headlines (merging related RSS links + similar titles) and computes L/C/R balance and Blindspots. */
export function clusterNews(items: Headline[], topicLabel = "News", nowMs = Date.now()): NewsCluster[] {
  const groups: Array<{ tokens: Set<string>; lead: ClusterEntry; entries: ClusterEntry[]; seenSrc: Set<string>; seenLink: Set<string> }> = [];

  const addToGroup = (g: typeof groups[number], e: ClusterEntry) => {
    if (g.seenLink.has(e.link)) return;
    const sk = normalizeOutlet(e.source);
    if (sk && g.seenSrc.has(sk)) return;
    g.seenLink.add(e.link);
    if (sk) g.seenSrc.add(sk);
    g.entries.push(e);
    if (!g.lead.image && e.image) g.lead = { ...g.lead, image: e.image };
  };

  for (const h of items) {
    const lead = toEntry(h);
    const tokens = titleTokens(h.title);
    let target = groups.find((g) => similar(g.tokens, tokens));
    if (!target) {
      target = { tokens, lead, entries: [], seenSrc: new Set(), seenLink: new Set() };
      groups.push(target);
    }
    addToGroup(target, lead);
    if (h.related?.length) {
      for (const rel of h.related) addToGroup(target, toEntry(rel));
    }
  }

  return groups.map((g, idx) => {
    const counts: Record<BiasSide, number> = { L: 0, C: 0, R: 0 };
    const sides: Partial<Record<BiasSide, ClusterEntry[]>> = {};
    for (const e of g.entries) {
      counts[e.meta.side]++;
      (sides[e.meta.side] ||= []).push(e);
    }
    const total = g.entries.length;
    const knownOutlets = g.entries.filter((e) => e.known).length;
    const l = Math.round((counts.L / total) * 100);
    const c = Math.round((counts.C / total) * 100);
    const r = Math.max(0, 100 - l - c);
    const skew = Math.abs(l - r);
    let blindspot: NewsCluster["blindspot"] = null;
    if (total >= 2) {
      if (r >= 65 && l <= 15) blindspot = "Blindspot for the Left";
      else if (l >= 65 && r <= 15) blindspot = "Blindspot for the Right";
    }
    return {
      id: `${idx}:${g.lead.link}`,
      lead: g.lead,
      topic: topicLabel,
      outlets: total,
      knownOutlets,
      l,
      c,
      r,
      counts,
      singleSource: total === 1,
      blindspot,
      factuality: summaryFactuality(g.entries),
      sides,
      all: g.entries,
      skew,
      breaking: isBreakingHeadline(g.lead.published, nowMs),
    };
  });
}

// Per-device personal reading balance tracker ("Your feed: XL · XC · XR").
export const BIAS_READS_KEY = "arise-news-bias-v1";
export type BiasCounts = Record<BiasSide, number>;

export function readBiasCounts(): BiasCounts {
  try {
    const raw = JSON.parse(localStorage.getItem(BIAS_READS_KEY) || "null");
    if (raw && typeof raw === "object") {
      return { L: Math.max(0, Number(raw.L) || 0), C: Math.max(0, Number(raw.C) || 0), R: Math.max(0, Number(raw.R) || 0) };
    }
  } catch { /* ignore storage errors */ }
  return { L: 0, C: 0, R: 0 };
}

export function addBiasRead(side: BiasSide, prev?: BiasCounts): BiasCounts {
  const base = prev ?? readBiasCounts();
  const next = { ...base, [side]: base[side] + 1 };
  try { localStorage.setItem(BIAS_READS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function biasSplit(counts: BiasCounts): { l: number; c: number; r: number; total: number } {
  const total = counts.L + counts.C + counts.R;
  if (!total) return { l: 0, c: 0, r: 0, total: 0 };
  const l = Math.round((counts.L / total) * 100);
  const c = Math.round((counts.C / total) * 100);
  return { l, c, r: Math.max(0, 100 - l - c), total };
}

export const SIDE_LABEL: Record<BiasSide, string> = { L: "Left", C: "Center", R: "Right" };
export const SIDE_COLOR: Record<BiasSide, string> = { L: "#2563eb", C: "#64748b", R: "#dc2626" };

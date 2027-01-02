// Podcasts about a news story (the owner, Jan 1, 2027: "add a podcast button that shows what's in the podcast app about
// that specific news story"). News's Podcasts button searches the podcast app's own catalog (GET /api/earshot/search,
// Apple Podcasts through the server) with the people and words the headline names, and shows the recent episodes that
// are really about it, best match first. Tapping one opens it in Arise Podcasts (?go=podster&s=…&e=…), where it plays
// the way every episode does there (ads skipped).
import type { PodEpisode } from "./earshot";
import { bareHeadline, headlineMatch, newsPhotoTerms } from "./newsStoryPhotos";

/** How far back an episode can be and still be about today's news. */
export const STORY_PODCAST_DAYS = 21;
export const STORY_PODCAST_MAX = 12;

/** What to search the podcast catalog for: who the headline names, then its main words (at most 3 searches). */
export function storyPodcastQueries(title: string, source = ""): string[] {
  const head = bareHeadline(title, source);
  const t = newsPhotoTerms(head, source);
  const out = [...t.queries];
  if (t.keywords.length >= 2) out.push(t.keywords.slice(0, 2).join(" "));
  if (!out.length) out.push(head.split(" ").slice(0, 6).join(" "));
  return out.map((q) => q.replace(/\s+/g, " ").trim()).filter((q, i, xs) => q.length > 2 && xs.indexOf(q) === i).slice(0, 3);
}

type Ep = Pick<PodEpisode, "id" | "showId" | "show" | "title" | "date"> & Partial<PodEpisode>;
/** The episodes about the story: from the last three weeks, with enough of the headline's words (or a name it
 *  names), best match first and then newest, each once. */
export function rankStoryEpisodes<T extends Ep>(eps: readonly T[], title: string, source = "", now = Date.now(), days = STORY_PODCAST_DAYS): T[] {
  const head = bareHeadline(title, source);
  const names = newsPhotoTerms(head, source).names.map((n) => n.toLowerCase());
  const since = now - days * 86_400_000;
  const seen = new Set<string>();
  const scored: { e: T; score: number; at: number }[] = [];
  for (const e of eps) {
    if (!e?.id || seen.has(e.id)) continue;
    const at = Date.parse(e.date || "");
    if (!Number.isFinite(at) || at < since || at > now + 86_400_000) continue;
    const text = `${e.title} ${(e.about ?? "").slice(0, 400)}`;
    const named = names.some((n) => text.toLowerCase().includes(n));
    const score = headlineMatch(head, text) + (named ? 0.3 : 0);
    if (score < 0.35) continue;
    seen.add(e.id);
    scored.push({ e, score, at });
  }
  return scored.sort((a, b) => b.score - a.score || b.at - a.at).slice(0, STORY_PODCAST_MAX).map((x) => x.e);
}

/** The link that opens an episode in Arise Podcasts: in LifeHub or FamilyHub where it is, and LifeHub from WorkHub
 *  (WorkHub opens podcasts there, like its other LifeHub plugins). */
export function podcastEpisodeLink(hash: string, showId: string, episodeId: string): string {
  const base = (hash.split("?")[0] || "#/lifehub").replace(/^#\/workhub\b.*/, "#/lifehub");
  return `${base.startsWith("#/") ? base : "#/lifehub"}?go=podster&s=${encodeURIComponent(showId)}&e=${encodeURIComponent(episodeId)}`;
}

// Two sheets for a News story (the owner, Jan 1, 2027):
//  - Read more ("add a read more button that allows more information about the news article"): the story's photo,
//    headline and summary, the article's description and first few paragraphs (server: POST /api/arise-todo/news/more),
//    how the other outlets headline it, and the publisher's page for the rest.
//  - Podcasts ("add a podcast button that shows what's in the podcast app about that specific news story"): recent
//    episodes in Arise Podcasts' catalog about the story (shared/newsPodcasts.ts); tapping one opens it in Arise Podcasts.
// Both use the Compare all 3 sides sheet's look (newsSwipe.css .nsf-sheet).
import { useEffect, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { Bookmark, BookmarkCheck, ExternalLink, Headphones, Podcast, Share2, X } from "lucide-react";
import { ago } from "@shared/dailyReads";
import { SIDE_LABEL, type BiasSide, type ClusterEntry, type NewsCluster } from "@shared/newsBias";
import { podcastEpisodeLink, rankStoryEpisodes } from "@shared/newsPodcasts";
import type { PodEpisode } from "@shared/earshot";
import type { NewsMore } from "@shared/newsStoryPhotos";
import { API_BASE } from "@/lib/queryClient";
import { lockPageScroll } from "@/lib/scrollLock";

function useSheet(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    const release = lockPageScroll();
    return () => { window.removeEventListener("keydown", onKey, true); release(); };
  }, [onClose]);
}
const portal = (node: ReactElement) => (typeof document !== "undefined" ? createPortal(node, document.body) : node);
const authed = (token: string | null | undefined): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

/** Read more about one story. */
export function StoryMoreSheet({ cluster, photoSrc, token, saved, onSave, onShare, onOpenArticle, onPodcasts, onClose }: {
  cluster: NewsCluster; photoSrc?: string; token: string | null | undefined; saved: boolean;
  onSave: () => void; onShare: (title: string, url: string) => void; onOpenArticle: (e: ClusterEntry) => void; onPodcasts: () => void; onClose: () => void;
}) {
  useSheet(onClose);
  const lead = cluster.lead;
  const [more, setMore] = useState<NewsMore | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetch(`${API_BASE}/api/arise-todo/news/more`, { method: "POST", headers: { "Content-Type": "application/json", ...authed(token) }, body: JSON.stringify({ link: lead.link, title: lead.title, source: lead.source }) })
      .then((r) => (r.ok ? r.json() : null)).then((b) => { if (live) setMore(b?.more ?? null); }).catch(() => { if (live) setMore(null); });
    return () => { live = false; };
  }, [lead.link, lead.title, lead.source, token]);
  const summary = ((lead as ClusterEntry & { summary?: string }).summary || "").trim();
  const picture = more?.image || photoSrc || lead.image || "";
  const [badPic, setBadPic] = useState(false);
  const others = (["L", "C", "R"] as BiasSide[]).flatMap((s) => (cluster.sides[s] ?? []).map((e) => ({ e, s }))).filter(({ e }) => e.link !== lead.link).slice(0, 6);
  const readUrl = more?.url || lead.link;
  return portal(
    <div className="nsf-sheet-wrap" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid="news-more-sheet">
      <section className="nsf-sheet" role="dialog" aria-modal="true" aria-labelledby="nsf-more-title">
        <div className="nsf-grab" aria-hidden />
        <button type="button" onClick={onClose} aria-label="Close" className="nsf-close"><X size={16} /></button>
        <p className="nsf-label nsf-more-kicker">{lead.source || "News"}{lead.published ? ` · ${ago(lead.published, Date.now())}` : ""} · {cluster.outlets} {cluster.outlets === 1 ? "outlet" : "outlets"}</p>
        <h2 id="nsf-more-title" className="nsf-more-title">{lead.title}</h2>
        {picture && !badPic && <img src={picture} alt="" className="nsf-more-pic" referrerPolicy="no-referrer" decoding="async" onError={() => setBadPic(true)} />}
        {summary && <p className="nsf-more-text">{summary}</p>}
        {more === undefined && <div className="nsf-more-wait" aria-busy="true"><i /><i /><i /><span>Getting more from {lead.source || "the article"}…</span></div>}
        {more && (more.description || more.paragraphs.length > 0) && <div className="nsf-more-article">
          <p className="nsf-label">From {lead.source || "the article"}</p>
          {more.description && more.description !== summary && <p className="nsf-more-text nsf-more-desc">{more.description}</p>}
          {more.paragraphs.map((p, i) => <p key={i} className="nsf-more-text">{p}</p>)}
        </div>}
        {more === null && !summary && <p className="nsf-sub">{lead.source || "The publisher"} doesn't share a preview of this one. The full story is on their site.</p>}
        <a href={readUrl} target="_blank" rel="noopener noreferrer" onClick={() => onOpenArticle(lead)} className="nsf-more-read" data-testid="news-more-read">
          Read the full story on {lead.source || "the site"} <ExternalLink size={16} aria-hidden />
        </a>
        {others.length > 0 && <div className="nsf-more-others">
          <p className="nsf-label">How others cover it</p>
          {others.map(({ e, s }) => (
            <a key={e.link} href={e.link} target="_blank" rel="noopener noreferrer" onClick={() => onOpenArticle(e)} className={`nsf-side-${s}`}>
              <p>{e.title}</p><small><b>{SIDE_LABEL[s]}</b> · {e.source}</small>
            </a>
          ))}
        </div>}
        <div className="nsf-sheet-btns">
          <button type="button" onClick={onPodcasts}><Podcast size={16} />Podcasts</button>
          <button type="button" onClick={onSave} aria-pressed={saved}>{saved ? <><BookmarkCheck size={16} />Saved</> : <><Bookmark size={16} />Save</>}</button>
          <button type="button" onClick={() => onShare(lead.title, lead.link)} aria-label="Share"><Share2 size={15} /></button>
          <button type="button" className="nsf-go" onClick={onClose}>Done</button>
        </div>
      </section>
    </div>,
  );
}

const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);

/* The episodes about a story, asked once and kept for 20 minutes, so the sheet opens with them ready: the feed asks
   for the story on screen after a moment (prefetchStoryPods), before the Podcasts button is tapped. The server looks
   in the news episodes it already keeps first (GET /api/earshot/story-pods). */
const podsKept = new Map<string, { at: number; eps: PodEpisode[] }>();
const podsAsking = new Map<string, Promise<PodEpisode[] | null>>();
const podsKey = (title: string, source: string) => `${title}|${source}`;
function storyPodsNow(title: string, source = ""): PodEpisode[] | null {
  const k = podsKept.get(podsKey(title, source));
  return k && Date.now() - k.at < 20 * 60_000 ? k.eps : null;
}
/** The episodes, or null when Arise Podcasts couldn't be reached. */
export function loadStoryPods(title: string, source = "", token: string | null | undefined): Promise<PodEpisode[] | null> {
  const ready = storyPodsNow(title, source);
  if (ready) return Promise.resolve(ready);
  const key = podsKey(title, source);
  let job = podsAsking.get(key);
  if (!job) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12_000);
    job = fetch(`${API_BASE}/api/earshot/story-pods?title=${encodeURIComponent(title)}&source=${encodeURIComponent(source)}`, { headers: authed(token), signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        const eps = rankStoryEpisodes((Array.isArray(b?.episodes) ? b.episodes as PodEpisode[] : []).filter((e) => /^https:\/\//i.test(e.audio || "")), title, source);
        podsKept.set(key, { at: Date.now(), eps });
        if (podsKept.size > 200) podsKept.delete(podsKept.keys().next().value!);
        return eps;
      })
      .catch(() => null)
      .finally(() => { clearTimeout(timer); podsAsking.delete(key); });
    podsAsking.set(key, job);
  }
  return job;
}
export const prefetchStoryPods = (title: string, source: string, token: string | null | undefined) => { void loadStoryPods(title, source, token); };

/** The podcast episodes about one story. */
export function StoryPodcastsSheet({ cluster, token, onClose }: { cluster: NewsCluster; token: string | null | undefined; onClose: () => void }) {
  useSheet(onClose);
  const lead = cluster.lead;
  const [eps, setEps] = useState<PodEpisode[] | null>(() => storyPodsNow(lead.title, lead.source));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const ready = storyPodsNow(lead.title, lead.source);
    if (ready) { setEps(ready); return; }
    setEps(null); setFailed(false);
    loadStoryPods(lead.title, lead.source, token).then((got) => { if (live) { setEps(got ?? []); setFailed(got === null); } });
    return () => { live = false; };
  }, [lead.title, lead.source, token]);
  const open = (e: PodEpisode) => { onClose(); window.location.hash = podcastEpisodeLink(window.location.hash, e.showId, e.id); };
  return portal(
    <div className="nsf-sheet-wrap" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid="news-podcasts-sheet">
      <section className="nsf-sheet" role="dialog" aria-modal="true" aria-labelledby="nsf-pods-title">
        <div className="nsf-grab" aria-hidden />
        <button type="button" onClick={onClose} aria-label="Close" className="nsf-close"><X size={16} /></button>
        <h2 id="nsf-pods-title">Podcasts about this story</h2>
        <p className="nsf-sub">{lead.title}</p>
        {eps === null && <div className="nsf-more-wait" aria-busy="true"><i /><i /><i /><span>Looking in Arise Podcasts…</span></div>}
        {eps && eps.length > 0 && <ul className="nsf-pods">{eps.map((e) => (
          <li key={e.id}><button type="button" onClick={() => open(e)} data-testid="news-podcast-episode">
            {e.art ? <img src={e.art} alt="" referrerPolicy="no-referrer" decoding="async" /> : <span className="nsf-pods-art" aria-hidden><Podcast size={22} /></span>}
            <span className="nsf-pods-text"><b>{e.title}</b><small>{e.show}{e.date ? ` · ${ago(e.date, Date.now())}` : ""}{e.secs ? ` · ${mins(e.secs)}` : ""}</small></span>
            <span className="nsf-pods-play" aria-hidden><Headphones size={18} /></span>
          </button></li>
        ))}</ul>}
        {eps && !eps.length && <p className="nsf-sub">{failed ? "Arise Podcasts couldn't be reached. Try again in a moment." : "No podcast episodes about this story yet. They usually come within a day of big news."}</p>}
        <div className="nsf-sheet-btns"><button type="button" className="nsf-go" onClick={onClose}>Done</button></div>
      </section>
    </div>,
  );
}

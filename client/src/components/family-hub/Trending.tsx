// What's trending (a premium plugin, Dec 15, 2026): what people in the United States are searching for right now
// (Google Trends) and the stories people are reading most (Wikipedia). The same three ways to read as News: Live (the
// ranked list, with what's new since you last looked), Swipe and Digest, plus Saved. A trend can be followed in News.
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Hash, RefreshCw, Search, TrendingUp } from "lucide-react";
import type { MostRead, TrendingSearch } from "@shared/lifePlugins";
import { ago, cleanFollows, readId, trafficNumber } from "@shared/dailyReads";
import { useLifeFeed } from "./useLifeFeed";
import { Empty, Panel, plain, soft, type SectionProps } from "./ui";
import {
  Badge, Chips, DigestGroup, DigestRow, IconButton, Loading, ReadsHead, SavedList, SwipeDeck, TimelineRow, shareRead, useNewSinceLastVisit, useOpened, useReadView, useSaved,
  type ReadItem, type SwipeCard,
} from "./reads/ReadsKit";

type Feed = { searches: TrendingSearch[]; mostRead: MostRead[]; updatedAt: string };
type Tab = "searches" | "mostRead";
const REFRESH_MS = 10 * 60_000;
const searchUrl = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

export default function Trending({ family, setFamily, say }: SectionProps) {
  const [round, setRound] = useState(0);
  const [tab, setTab] = useState<Tab>("searches");
  const [view, setView] = useReadView("trending", family, setFamily);
  const saved = useSaved(family, setFamily, say);
  const { opened, mark } = useOpened("trending");
  const feed = useLifeFeed<Feed>("/api/lifehub/trending", round);
  // A quiet refresh while the page is open: trends move fast.
  useEffect(() => { const t = window.setInterval(() => { if (document.visibilityState === "visible") setRound((r) => r + 1); }, REFRESH_MS); return () => window.clearInterval(t); }, []);
  const searches = feed.data?.searches ?? [], mostRead = feed.data?.mostRead ?? [];
  const sid = (t: TrendingSearch) => readId("trending", `search:${t.title.toLowerCase()}`);
  const mid = (a: MostRead) => readId("trending", `read:${a.url}`);
  const newSearches = useNewSinceLastVisit("trending:searches", useMemo(() => searches.map(sid), [searches]));
  const newReads = useNewSinceLastVisit("trending:mostRead", useMemo(() => mostRead.map(mid), [mostRead]));
  const top = Math.max(1, ...searches.map((t) => trafficNumber(t.traffic)));
  const topViews = Math.max(1, ...mostRead.map((a) => a.views));
  const follows = family.news.follows ?? [];
  const follow = (w: string) => {
    const next = cleanFollows([...follows, w]);
    if (next.length === follows.length) { say(follows.some((x) => x.toLowerCase() === w.toLowerCase()) ? `Already following ${w} in News.` : "You can follow up to 12 in News."); return; }
    setFamily((f) => ({ ...f, news: { ...f.news, follows: next } }));
    say(`Following ${w} in News`);
  };
  const followed = (w: string) => follows.some((x) => x.toLowerCase() === w.toLowerCase());
  const searchItem = (t: TrendingSearch): ReadItem => ({ id: sid(t), kind: "trending", title: t.title, detail: t.news[0]?.title || (t.traffic ? `${t.traffic} searches` : "Trending search"), url: t.news[0]?.url || searchUrl(t.title), source: t.news[0]?.source || "Google Trends" });
  const readItem = (a: MostRead): ReadItem => ({ id: mid(a), kind: "trending", title: a.title, detail: a.extract.slice(0, 300), url: a.url, source: "Wikipedia" });

  const head = <ReadsHead kind="trending" eyebrow="What's trending" live={view === "live"} tint="#e11d48" view={view} setView={setView} savedCount={saved.saved.filter((s) => s.kind === "trending").length}
    title="What everyone's talking about"
    blurb={<>Top searches in the United States right now, and the stories people are reading most.{feed.data?.updatedAt ? ` Updated ${ago(feed.data.updatedAt)}.` : ""}</>}
    action={<button type="button" onClick={() => setRound((r) => r + 1)} className={plain} disabled={feed.busy}><RefreshCw size={15} className={feed.busy ? "animate-spin" : ""} />Refresh</button>} />;

  const followButton = (w: string) => <IconButton label={followed(w) ? `Following ${w} in News` : `Follow ${w} in News`} on={followed(w)} onClick={() => follow(w)}><Hash size={16} /></IconButton>;

  const searchRow = (t: TrendingSearch, i: number) => {
    const id = sid(t), pct = Math.round((trafficNumber(t.traffic) / top) * 100);
    return <TimelineRow key={id} tag={`#${i + 1}`} tagColor="#e11d48" isNew={newSearches.has(id)} faded={opened.has(id)}
      meta={t.traffic ? <span className="inline-flex items-center gap-2">{t.traffic} searches<span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:w-24"><span className="block h-full rounded-full bg-rose-400" style={{ width: `${Math.max(6, pct)}%` }} /></span></span> : undefined}
      title={t.title} href={searchUrl(t.title)} image={t.image || undefined} onOpen={() => mark(id)}
      after={t.news.length ? <span className="mt-1 block space-y-1">{t.news.slice(0, 2).map((n, j) => <a key={j} href={n.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1 text-sm text-slate-500 hover:text-violet-700"><span className="min-w-0">{n.title}{n.source && <span className="text-slate-400"> · {n.source}</span>}</span><ExternalLink size={12} className="mt-1 shrink-0" /></a>)}</span> : undefined}
      saved={saved.isSaved(id)} onSave={() => saved.toggle(searchItem(t))} onShare={() => shareRead(`Trending now: ${t.title}`, searchUrl(t.title), say)} extra={followButton(t.title)} />;
  };
  const readRow = (a: MostRead, i: number) => {
    const id = mid(a);
    return <TimelineRow key={id} tag={`#${i + 1}`} tagColor="#2563eb" isNew={newReads.has(id)} faded={opened.has(id)}
      meta={<span className="inline-flex items-center gap-2">{a.views.toLocaleString()} reads<span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:w-24"><span className="block h-full rounded-full bg-blue-400" style={{ width: `${Math.max(6, Math.round((a.views / topViews) * 100))}%` }} /></span></span>}
      title={a.title} detail={a.extract ? <span className="line-clamp-2">{a.extract}</span> : undefined} href={a.url} image={a.image || undefined} onOpen={() => mark(id)}
      saved={saved.isSaved(id)} onSave={() => saved.toggle(readItem(a))} onShare={() => shareRead(a.title, a.url, say)} />;
  };

  const body = (() => {
    if (view === "saved") return <SavedList kind="trending" family={family} setFamily={setFamily} say={say} />;
    if (feed.busy && !feed.data) return <Loading text="Checking what's hot…" />;
    if (feed.error && !feed.data) return <Panel><Empty icon={<TrendingUp />} title="Trends can't be reached right now" action={<button type="button" onClick={() => setRound((r) => r + 1)} className={soft}><RefreshCw size={15} />Try again</button>}>{feed.error}</Empty></Panel>;
    if (view === "digest") {
      const rising = [...searches.filter((t) => newSearches.has(sid(t)))].slice(0, 4);
      return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="trending-digest">
        {rising.length > 0 && <DigestGroup title="New since you last looked" color="#16a34a" count={rising.length}>
          {rising.map((t) => <DigestRow key={sid(t)} badge={<Badge name={t.title} />} title={t.title} meta={t.traffic ? `${t.traffic} searches` : undefined} href={searchUrl(t.title)} onOpen={() => mark(sid(t))} saved={saved.isSaved(sid(t))} onSave={() => saved.toggle(searchItem(t))} />)}
        </DigestGroup>}
        <DigestGroup title="Top searches" color="#e11d48" count={searches.length} more={<button type="button" onClick={() => { setTab("searches"); setView("live"); }} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">See all →</button>}>
          {searches.slice(0, 5).map((t, i) => <DigestRow key={sid(t)} badge={<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-sm font-black text-rose-600">{i + 1}</span>} title={t.title} meta={t.news[0]?.title || (t.traffic ? `${t.traffic} searches` : undefined)} href={searchUrl(t.title)} onOpen={() => mark(sid(t))} saved={saved.isSaved(sid(t))} onSave={() => saved.toggle(searchItem(t))} />)}
        </DigestGroup>
        <DigestGroup title="Most read" color="#2563eb" count={mostRead.length} more={<button type="button" onClick={() => { setTab("mostRead"); setView("live"); }} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">See all →</button>}>
          {mostRead.slice(0, 5).map((a, i) => <DigestRow key={mid(a)} badge={<span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-sm font-black text-blue-600">{i + 1}</span>} title={a.title} meta={`${a.views.toLocaleString()} reads`} href={a.url} onOpen={() => mark(mid(a))} saved={saved.isSaved(mid(a))} onSave={() => saved.toggle(readItem(a))} />)}
        </DigestGroup>
      </div>;
    }
    if (view === "swipe") {
      const cards: SwipeCard[] = tab === "searches"
        ? searches.map((t, i) => ({ id: sid(t), color: "#e11d48", tag: `#${i + 1} search`, kicker: t.traffic ? `${t.traffic} searches` : "Trending", title: t.title, sub: t.news[0] ? `${t.news[0].title}${t.news[0].source ? ` · ${t.news[0].source}` : ""}` : undefined, image: t.image || undefined, href: t.news[0]?.url || searchUrl(t.title), item: searchItem(t) }))
        : mostRead.map((a, i) => ({ id: mid(a), color: "#2563eb", tag: `#${i + 1} most read`, kicker: `${a.views.toLocaleString()} reads`, title: a.title, sub: a.extract ? a.extract.slice(0, 220) : undefined, image: a.image || undefined, href: a.url, item: readItem(a) }));
      return <SwipeDeck cards={cards} isSaved={saved.isSaved} onSave={(item) => saved.toggle(item)} onOpen={(c) => mark(c.id)} emptyText="Nothing trending right now." say={say} />;
    }
    const rows = tab === "searches" ? searches.map(searchRow) : mostRead.map(readRow);
    return <div className="rounded-[1.5rem] bg-white px-4 pb-2 pt-2 shadow-[0_3px_16px_#17152b08] ring-1 ring-[#e7e8f0] sm:px-6">
      {rows.length ? <ol className="divide-y divide-slate-100">{rows}</ol> : <Empty icon={<TrendingUp />} title="Nothing here right now.">Try the other list, or refresh in a bit.</Empty>}
      <p className="pb-2 pt-1 text-[11px] text-slate-400">{tab === "searches" ? <>From Google Trends, United States. <Search size={11} className="inline" /> opens a search; # follows it in News.</> : "From Wikipedia's most-read articles, yesterday."}</p>
    </div>;
  })();

  return <div className="space-y-5">
    {head}
    {view !== "saved" && view !== "digest" && <Chips label="Which list" value={tab} onChange={setTab} items={[{ id: "searches", label: "Trending searches", count: searches.length || undefined }, { id: "mostRead", label: "Most read", count: mostRead.length || undefined }]} />}
    {body}
  </div>;
}

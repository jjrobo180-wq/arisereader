// News (a premium plugin, Dec 15, 2026): live headlines by topic, your town's news, words you follow and search, in
// three ways to read: Live (a timeline that grows as stories come in), Swipe (one story at a time) and Digest (a few
// from each topic), plus Saved to read later. The owner picked prototypes 3, 4 and 5 and asked for all of them in one.
// Alerts (headlines, a morning brief, followed words) are set in Notifications; the bell here opens them.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, EyeOff, Hash, MapPin, Newspaper, Plus, RefreshCw, Scale, Search, Settings2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { NEWS_TOPICS, type Headline } from "@shared/todoNews";
import { ago, cleanFollows, grouped, readId, timeGroup } from "@shared/dailyReads";
import { SIDE_COLOR, addBiasRead, clusterNews, type ClusterEntry, type NewsCluster } from "@shared/newsBias";
import { Empty, Panel, inputClass, plain, primary, soft, type SectionProps } from "./ui";
import {
  AlertsButton, Badge, Chips, DigestGroup, DigestRow, IconButton, Loading, NewBanner, ReadsHead, SavedList, Timeline, TimelineRow,
  openNotificationSettings, shareRead, useNewSinceLastVisit, useOpened, useReadView, useSaved, type ReadItem,
} from "./reads/ReadsKit";
import NewsSwipeFeed, { BiasBar, StorySidesSheet, type SwipeTabId } from "./NewsSwipeFeed";

const TOPIC_COLOR: Record<string, string> = {
  breaking: "#dc2626", top: "#e11d48", local: "#db2777", NATION: "#2563eb", WORLD: "#0d9488", BUSINESS: "#ca8a04", TECHNOLOGY: "#7c3aed",
  HEALTH: "#16a34a", SCIENCE: "#0891b2", SPORTS: "#ea580c", ENTERTAINMENT: "#c026d3", search: "#475569", follow: "#4f46e5",
};
const REFRESH_MS = 5 * 60_000;
type Feed = { items: Headline[]; busy: boolean; error: string; updatedAt: string };
const none: Feed = { items: [], busy: false, error: "", updatedAt: "" };

/** One feed (a topic, a town, a followed word or a search), with a quiet refresh every few minutes. */
function useHeadlines(topic: string, q: string, round: number, enabled = true) {
  const { token } = useAuth();
  const [feed, setFeed] = useState<Feed>(none);
  const [waiting, setWaiting] = useState<Headline[] | null>(null);
  const items = useRef<Headline[]>([]);
  const load = useCallback((quiet: boolean, signal?: AbortSignal) => {
    if (!quiet) setFeed((s) => ({ ...s, busy: true, error: "" }));
    return fetch(`${API_BASE}/api/arise-todo/news?topic=${encodeURIComponent(topic)}&q=${encodeURIComponent(q)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal })
      .then(async (r) => { const b = await r.json().catch(() => null); if (!r.ok) throw new Error(b?.message || "The news can't be reached right now."); return b; })
      .then((b) => {
        const next: Headline[] = b.items || [];
        if (quiet && items.current.length) {
          const had = new Set(items.current.map((h) => h.link));
          if (next.some((h) => !had.has(h.link))) setWaiting(next); // shown with the "new stories" button
          return;
        }
        items.current = next; setWaiting(null);
        setFeed({ items: next, busy: false, error: "", updatedAt: b.updatedAt || "" });
      })
      .catch((e: Error) => { if (!signal?.aborted && !quiet) setFeed({ ...none, error: e.message }); });
  }, [topic, q, token]);
  useEffect(() => {
    if (!enabled) { items.current = []; setFeed(none); setWaiting(null); return; }
    const ctrl = new AbortController();
    items.current = []; setWaiting(null);
    void load(false, ctrl.signal);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, REFRESH_MS);
    return () => { ctrl.abort(); window.clearInterval(timer); };
  }, [load, round, enabled]);
  const fresh = waiting ? waiting.filter((h) => !items.current.some((x) => x.link === h.link)).length : 0;
  const showNew = () => { if (!waiting) return; items.current = waiting; setFeed((s) => ({ ...s, items: waiting, updatedAt: new Date().toISOString() })); setWaiting(null); };
  return { ...feed, fresh, showNew };
}

export default function News({ family, setFamily, say }: SectionProps) {
  const prefs = family.news;
  const follows = prefs.follows ?? [];
  const muted = prefs.muted ?? [];
  const alerts = family.notify.news;
  const [view, setView] = useReadView("news", family, setFamily);
  const saved = useSaved(family, setFamily, say);
  const { opened, mark } = useOpened("news");
  const topics = NEWS_TOPICS.filter((t) => prefs.topics.includes(t.id));
  const [tab, setTab] = useState<string>(topics[0]?.id || "top"); // a topic id, "blindspots", "follow:<word>" or "search"
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [custom, setCustom] = useState(false);
  const [placeDraft, setPlaceDraft] = useState(prefs.place);
  const [followDraft, setFollowDraft] = useState("");
  const [round, setRound] = useState(0);
  const [sidesCluster, setSidesCluster] = useState<NewsCluster | null>(null);
  const setPrefs = (patch: Partial<typeof prefs>) => setFamily((f) => ({ ...f, news: { ...f.news, ...patch } }));

  const follow = tab.startsWith("follow:") ? tab.slice(7) : "";
  const topic = follow ? "search" : tab === "blindspots" ? "top" : tab;
  const q = follow || (tab === "local" ? prefs.place : tab === "search" ? search : "");
  const needsPlace = tab === "local" && !prefs.place;
  const feed = useHeadlines(topic, q, round, view !== "saved" && view !== "digest" && !needsPlace && (tab !== "search" || !!search));
  const visible = useMemo(() => feed.items.filter((h) => !muted.includes(h.source)), [feed.items, muted]);
  const ids = useMemo(() => visible.map((h) => readId("news", h.link)), [visible]);
  const isNew = useNewSinceLastVisit(`news:${tab}`, ids);
  const color = TOPIC_COLOR[follow ? "follow" : tab === "blindspots" ? "top" : tab] || "#475569";
  const label = (t: string) =>
    t.startsWith("follow:") ? t.slice(7)
      : t === "search" ? `“${search}”`
        : t === "blindspots" ? "Blindspots"
          : NEWS_TOPICS.find((x) => x.id === t)?.label || "News";

  const clusters = useMemo(() => clusterNews(visible, label(tab)), [visible, tab, search]);
  const blindspotClusters = useMemo(() => clusters.filter((c) => c.blindspot !== null), [clusters]);
  const swipeClusters = useMemo(() => {
    if (tab !== "blindspots") return clusters;
    if (blindspotClusters.length > 0) return blindspotClusters;
    // Honest fallback when no strict blindspot appears in the current RSS batch: show largest coverage gaps first.
    return [...clusters].sort((a, b) => Number(!a.singleSource) === Number(!b.singleSource) ? b.skew - a.skew || b.outlets - a.outlets : Number(!b.singleSource) - Number(!a.singleSource));
  }, [tab, clusters, blindspotClusters]);
  const liveClusters = useMemo(() => new Map(clusters.map((c) => [c.lead.link, c])), [clusters]);

  const asItem = (h: Pick<Headline, "title" | "source" | "link">, t = tab): ReadItem => ({ id: readId("news", h.link), kind: "news", title: h.title, detail: label(t), url: h.link, source: h.source });
  const mute = (source: string) => { if (!source) return; setPrefs({ muted: [...muted, source].slice(0, 40) }); say(`You won't see ${source} here. Undo in Topics.`); };
  const addFollow = (w: string) => {
    const next = cleanFollows([...follows, w]);
    if (next.length === follows.length) { say(follows.length >= 12 ? "You can follow up to 12." : "Already following that."); return; }
    setPrefs({ follows: next }); setFollowDraft(""); setTab(`follow:${next[next.length - 1]}`); say(`Following ${next[next.length - 1]}`);
  };
  const turnOnAlerts = () => setFamily((f) => ({ ...f, notify: { ...f.notify, news: { ...f.notify.news, on: true, follow: { ...f.notify.news.follow, on: f.news.follows?.length ? true : f.notify.news.follow.on } } } }));

  const savePlace = (next: string) => {
    const clean = next.trim().slice(0, 60);
    setPrefs({ place: clean });
    setPlaceDraft(clean);
    say(clean ? `Local news for ${clean}` : "Town cleared");
  };

  // Always show Breaking first (even for accounts saved before Breaking was added to NEWS_TOPICS).
  const topicChips = topics.some((t) => t.id === "breaking")
    ? topics
    : [NEWS_TOPICS[0], ...topics];

  const chips = [
    ...topicChips.map((t) => ({
      id: t.id as string,
      label: t.id === "breaking"
        ? <><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />Breaking</>
        : t.id === "local" && prefs.place ? <><MapPin size={13} />{prefs.place.split(",")[0]}</> : t.label,
    })),
    { id: "blindspots", label: <><Scale size={13} />Blindspots</> },
    ...follows.map((w) => ({ id: `follow:${w}`, label: <><Hash size={13} />{w}</> })),
    ...(search ? [{ id: "search", label: <><Search size={13} />{search}</> }] : []),
  ];

  const activeSwipeTab: SwipeTabId =
    tab === "breaking" || tab === "local" || tab === "blindspots" ? tab : "top";

  const head = <ReadsHead kind="news" eyebrow="News" live={view === "live"} tint="#e11d48" view={view} setView={setView} savedCount={saved.saved.filter((s) => s.kind === "news").length}
    title={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
    blurb="Breaking headlines, local stories, and Both Sides bias coverage across outlets. Swipe in Reels or Photo + Paper mode, or read Live."
    action={<>
      <AlertsButton on={alerts.on || alerts.brief.on || alerts.follow.on} />
      <button type="button" onClick={() => setCustom(!custom)} aria-expanded={custom} className={plain}><Settings2 size={15} />Topics</button>
      <button type="button" onClick={() => setRound((r) => r + 1)} className={plain} aria-label="Refresh"><RefreshCw size={15} className={feed.busy ? "animate-spin" : ""} /></button>
    </>} />;

  const settings = custom && <Panel eyebrow="Make it yours" title="Topics, town and follows">
    <p className="text-xs font-bold text-slate-600">Topics</p>
    <div className="mt-2 flex flex-wrap gap-1.5">{NEWS_TOPICS.map((t) => { const on = prefs.topics.includes(t.id); return <button key={t.id} type="button" onClick={() => setPrefs({ topics: on ? prefs.topics.filter((x) => x !== t.id) : [...prefs.topics, t.id] })} aria-pressed={on} disabled={on && prefs.topics.length === 1}
      className={`min-h-9 rounded-xl px-3 text-xs font-bold ring-1 ${on ? "bg-[#232139] text-white ring-[#232139]" : "bg-white text-slate-600 ring-slate-200"}`}>{t.label}</button>; })}</div>
    <div className="mt-5 grid gap-5 md:grid-cols-2">
      <form onSubmit={(e) => { e.preventDefault(); savePlace(placeDraft); }}>
        <label className="text-xs font-bold text-slate-600" htmlFor="news-town">Your town, for Local</label>
        <div className="mt-2 flex gap-2"><input id="news-town" value={placeDraft} onChange={(e) => setPlaceDraft(e.target.value)} placeholder="Denver, CO" className={inputClass} /><button type="submit" className={primary}>Save</button></div>
      </form>
      <form onSubmit={(e) => { e.preventDefault(); if (followDraft.trim()) addFollow(followDraft); }}>
        <label className="text-xs font-bold text-slate-600" htmlFor="news-follow">Follow a word: a team, a company, a person, a place</label>
        <div className="mt-2 flex gap-2"><input id="news-follow" value={followDraft} onChange={(e) => setFollowDraft(e.target.value)} placeholder="Broncos" maxLength={40} className={inputClass} /><button type="submit" className={primary} disabled={!followDraft.trim()}><Plus size={15} />Follow</button></div>
        {follows.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{follows.map((w) => <span key={w} className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-indigo-50 pl-3 text-xs font-bold text-indigo-700">#{w}
          <button type="button" onClick={() => { setPrefs({ follows: follows.filter((x) => x !== w) }); if (tab === `follow:${w}`) setTab(topics[0]?.id || "top"); }} aria-label={`Stop following ${w}`} className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:text-indigo-900"><X size={13} /></button></span>)}</div>}
      </form>
    </div>
    {muted.length > 0 && <div className="mt-5"><p className="text-xs font-bold text-slate-600">Hidden outlets</p><div className="mt-2 flex flex-wrap gap-1.5">{muted.map((m) => <button key={m} type="button" onClick={() => setPrefs({ muted: muted.filter((x) => x !== m) })} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-600 hover:bg-slate-200"><EyeOff size={13} />{m}<X size={12} /></button>)}</div></div>}
  </Panel>;

  const alertCard = view === "live" && !alerts.on && !alerts.brief.on && !alerts.follow.on && <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50 p-4 ring-1 ring-rose-100" data-testid="news-alert-card">
    <BellRing size={20} className="shrink-0 text-rose-600" />
    <p className="min-w-0 flex-1 text-sm text-slate-700"><b className="text-slate-900">Get the news on your phone.</b> Headlines through the day, a morning brief and alerts for what you follow.</p>
    <button type="button" onClick={() => { turnOnAlerts(); say("News alerts are on. Change them any time in Notifications."); }} className={primary}>Turn on</button>
    <button type="button" onClick={openNotificationSettings} className={plain}>Settings</button>
  </div>;

  const bar = <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
    <div className="min-w-0 sm:flex-1"><Chips label="Topics" value={tab} onChange={setTab} items={chips} /></div>
    <form onSubmit={(e) => { e.preventDefault(); const s = draft.trim(); if (s) { setSearch(s); setTab("search"); if (view === "digest" || view === "saved") setView("live"); } }} className="flex gap-2">
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search the news" aria-label="Search the news" className={inputClass + " !min-h-10 flex-1 sm:w-48 sm:flex-none"} />
      <button type="submit" className={soft} aria-label="Search"><Search size={15} /></button>
    </form>
  </div>;

  const openEntry = (e: ClusterEntry) => { mark(readId("news", e.link)); addBiasRead(e.meta.side); };

  const body = (() => {
    if (view === "saved") return <SavedList kind="news" family={family} setFamily={setFamily} say={say} />;
    if (view === "digest") return <Digest topics={topicChips.map((t) => t.id)} follows={follows} place={prefs.place} muted={muted} round={round} saved={saved} opened={opened} mark={mark} say={say}
      open={(t) => { setTab(t); setView("live"); }} />;
    if (view === "swipe") {
      return (
        <NewsSwipeFeed
          clusters={swipeClusters}
          rawCount={visible.length}
          blindspotCount={blindspotClusters.length}
          activeTab={activeSwipeTab}
          onSelectTab={(next) => setTab(next)}
          place={prefs.place}
          onSavePlace={savePlace}
          busy={feed.busy}
          error={feed.error}
          onRefresh={() => setRound((r) => r + 1)}
          color={color}
          isSaved={(link) => saved.isSaved(readId("news", link))}
          onToggleSave={(entry, t) => saved.toggle(asItem(entry, t === "Breaking" ? "breaking" : tab))}
          onMute={mute}
          onOpen={mark}
          onShare={(title, url) => shareRead(title, url, say)}
          readIdFor={(link) => readId("news", link)}
        />
      );
    }
    if (needsPlace) return <Panel><Empty icon={<MapPin size={26} />} title="Where are you?" action={<form onSubmit={(e) => { e.preventDefault(); if (placeDraft.trim()) savePlace(placeDraft); }} className="flex gap-2"><input value={placeDraft} onChange={(e) => setPlaceDraft(e.target.value)} placeholder="Denver, CO" aria-label="Your town" className={inputClass} /><button type="submit" className={primary}>Show</button></form>}>Type your town or city to see its news.</Empty></Panel>;
    if (feed.error) return <Panel><Empty icon={<Newspaper size={26} />} title="No news right now" action={<button type="button" onClick={() => setRound((r) => r + 1)} className={soft}>Try again</button>}>{feed.error}</Empty></Panel>;
    if (feed.busy && !visible.length) return <Loading text="Getting the news…" />;
    if (!visible.length) return <Panel><Empty icon={<Newspaper size={26} />} title="No stories found">Try another topic or search.</Empty></Panel>;
    const now = new Date();
    const rows = tab === "blindspots" ? swipeClusters.map((c) => c.lead) : visible;
    return <div className="space-y-2">
      <NewBanner count={feed.fresh} onClick={feed.showNew} label={feed.fresh === 1 ? "new story" : "new stories"} />
      <div className="rounded-[1.5rem] bg-white px-4 pb-2 pt-4 shadow-[0_3px_16px_#17152b08] ring-1 ring-[#e7e8f0] sm:px-6">
        <Timeline groups={grouped(rows, (h) => timeGroup(h.published, now)).map((g) => ({ group: g.group, items: g.items.map((h) => {
          const id = readId("news", h.link);
          const cluster = liveClusters.get(h.link);
          return <TimelineRow key={h.link} tag={label(tab)} tagColor={color} meta={<>{h.source}{h.published ? ` · ${ago(h.published)}` : ""}</>} title={h.title} href={h.link}
            faded={opened.has(id)} isNew={isNew.has(id)} big={h === rows[0]} saved={saved.isSaved(id)} onSave={() => saved.toggle(asItem(h))} onShare={() => shareRead(h.title, h.link, say)} onOpen={() => mark(id)}
            after={cluster && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <div className="w-24"><BiasBar l={cluster.l} c={cluster.c} r={cluster.r} /></div>
                <button
                  type="button"
                  onClick={() => setSidesCluster(cluster)}
                  className="inline-flex min-h-7 items-center gap-1 rounded-full bg-slate-100 px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                >
                  <Scale size={11} />
                  {cluster.outlets > 1 ? `${cluster.outlets} outlets · ${cluster.l}L/${cluster.c}C/${cluster.r}R` : <span style={{ color: SIDE_COLOR[cluster.lead.meta.side] }}>{cluster.lead.known ? cluster.lead.meta.lean : "Unrated"}</span>}
                </button>
                {cluster.blindspot && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-zinc-950">{cluster.blindspot}</span>}
              </div>
            )}
            extra={h.source ? <IconButton label={`Hide ${h.source}`} onClick={() => mute(h.source)}><EyeOff size={15} /></IconButton> : undefined} />;
        }) }))} />
      </div>
      <p className="px-1 text-[11px] text-slate-400">Headlines via Google News{feed.updatedAt ? `, updated ${ago(feed.updatedAt)}` : ""}. Stories belong to their publishers. New stories show up on their own every few minutes.</p>
    </div>;
  })();

  return <div className="space-y-5">
    {head}
    {settings}
    {alertCard}
    {view !== "saved" && view !== "digest" && view !== "swipe" && bar}
    {body}
    {sidesCluster && (
      <StorySidesSheet
        cluster={sidesCluster}
        saved={saved.isSaved(readId("news", sidesCluster.lead.link))}
        onSave={() => saved.toggle(asItem(sidesCluster.lead))}
        onClose={() => setSidesCluster(null)}
        onOpenArticle={openEntry}
        onShare={(title, url) => shareRead(title, url, say)}
      />
    )}
  </div>;
}

/** Digest: three from each of your topics and each word you follow. */
function Digest({ topics, follows, place, muted, round, saved, opened, mark, say, open }: {
  topics: string[]; follows: string[]; place: string; muted: string[]; round: number; saved: ReturnType<typeof useSaved>; opened: Set<string>; mark: (id: string) => void; say: (m: string) => void; open: (tab: string) => void;
}) {
  const { token } = useAuth();
  const groups = useMemo(() => [
    ...topics.filter((t) => t !== "local" || place).slice(0, 8).map((t) => ({ tab: t, topic: t, q: t === "local" ? place : "", title: t === "local" ? `Local · ${place.split(",")[0]}` : NEWS_TOPICS.find((x) => x.id === t)?.label || t, color: TOPIC_COLOR[t] || "#475569" })),
    ...follows.slice(0, 6).map((w) => ({ tab: `follow:${w}`, topic: "search", q: w, title: `# ${w}`, color: TOPIC_COLOR.follow })),
  ], [topics, follows, place]);
  const [data, setData] = useState<Record<string, Headline[] | "error">>({});
  useEffect(() => {
    const ctrl = new AbortController();
    setData({});
    for (const g of groups) {
      fetch(`${API_BASE}/api/arise-todo/news?topic=${encodeURIComponent(g.topic)}&q=${encodeURIComponent(g.q)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: ctrl.signal })
        .then(async (r) => { if (!r.ok) throw new Error(); return (await r.json()).items as Headline[]; })
        .then((items) => setData((d) => ({ ...d, [g.tab]: items })))
        .catch(() => { if (!ctrl.signal.aborted) setData((d) => ({ ...d, [g.tab]: "error" })); });
    }
    return () => ctrl.abort();
  }, [groups, round, token]);
  const seen = new Set<string>(); // a story in two topics shows once
  const total = Object.values(data).reduce((n, v) => n + (Array.isArray(v) ? Math.min(3, v.length) : 0), 0);
  return <div className="space-y-4" data-testid="news-digest">
    <p className="text-sm text-slate-500">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · {total ? `${total} stories, three from each` : "Putting your digest together…"}</p>
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{groups.map((g) => {
      const v = data[g.tab];
      const list = Array.isArray(v) ? v.filter((h) => !muted.includes(h.source) && !seen.has(h.link)).slice(0, 3) : [];
      list.forEach((h) => seen.add(h.link));
      return <DigestGroup key={g.tab} title={g.title} color={g.color} count={Array.isArray(v) ? v.length : undefined}
        more={<button type="button" onClick={() => open(g.tab)} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">See all {g.title.replace(/^# /, "")} →</button>}>
        {v === undefined ? <li className="py-6"><span className="block h-4 w-2/3 animate-pulse rounded bg-slate-100" /></li>
          : v === "error" || !list.length ? <li className="py-4 text-sm text-slate-500">{v === "error" ? "Couldn't load these right now." : "Nothing new here."}</li>
          : list.map((h) => { const id = readId("news", h.link); return <DigestRow key={h.link} badge={<Badge name={h.source || g.title} />} title={<span className={opened.has(id) ? "text-slate-400" : ""}>{h.title}</span>}
              meta={<>{h.source}{h.published ? ` · ${ago(h.published)}` : ""}</>} href={h.link} onOpen={() => mark(id)} saved={saved.isSaved(id)}
              onSave={() => saved.toggle({ id, kind: "news", title: h.title, detail: g.title, url: h.link, source: h.source })} />; })}
      </DigestGroup>;
    })}</div>
    <p className="text-[11px] text-slate-400">Headlines via Google News. Stories belong to their publishers.</p>
  </div>;
}


// News (a premium plugin, Dec 15, 2026): live headlines by topic, your town's news, words you follow and search.
// Opening it shows one full-screen swipe page (the owner, Jan 1, 2027: "I want a full swipe page, not the other stuff
// ... make sure to add the menu bar"; NewsSwipeFeed.tsx): the stories edge to edge under the hub's own menu bar, with
// no page head over them. The other ways to read (Live, a timeline that grows as stories come in; Digest, a few from
// each topic; Saved, to read later), Topics, town and follows, alerts, refresh and search are in the ••• sheet on the
// swipe page. Alerts (headlines, a morning brief, followed words) are set in Notifications; the sheet opens them.
// The same component in every hub: LifeHub and FamilyHub (lifeApps.tsx) and WorkHub (teacher-hub/WorkReadsApp.tsx).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bell, BellRing, Bookmark, Check, ChevronRight, EyeOff, Hash, Layers, MapPin, Newspaper, Plus, RefreshCw, Scale, Search, Settings2, X, Zap } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { lockPageScroll } from "@/lib/scrollLock";
import { NEWS_TOPICS, type Headline } from "@shared/todoNews";
import { ago, cleanFollows, grouped, readId, timeGroup, type ReadView } from "@shared/dailyReads";
import { SIDE_COLOR, addBiasRead, biasSplit, clusterNews, readBiasCounts, type ClusterEntry, type NewsCluster } from "@shared/newsBias";
import { Empty, Panel, inputClass, plain, primary, soft, type SectionProps } from "./ui";
import {
  AlertsButton, Badge, Chips, DigestGroup, DigestRow, IconButton, Loading, NewBanner, ReadsHead, SavedList, Timeline, TimelineRow,
  openNotificationSettings, shareRead, useNewSinceLastVisit, useOpened, useSaved, type ReadItem,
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

const SWIPE_TABS: readonly SwipeTabId[] = ["breaking", "top", "blindspots", "local"];
const noop = () => {};

export default function News({ family, setFamily, say }: SectionProps) {
  const { token } = useAuth();
  const prefs = family.news;
  const follows = prefs.follows ?? [];
  const muted = prefs.muted ?? [];
  const alerts = family.notify.news;
  // News always opens on the swipe page; Live, Digest and Saved are a tap away in •••, for this visit.
  const [view, setView] = useState<ReadView>("swipe");
  const saved = useSaved(family, setFamily, say);
  const quietSaved = useSaved(family, setFamily, noop); // the swipe page says it itself, with its own toast
  const { opened, mark } = useOpened("news");
  const topics = NEWS_TOPICS.filter((t) => prefs.topics.includes(t.id));
  const [tab, setTab] = useState<string>("top"); // a topic id, "blindspots", "follow:<word>" or "search"
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [custom, setCustom] = useState(false);
  const [menu, setMenu] = useState(false);
  const [placeDraft, setPlaceDraft] = useState(prefs.place);
  const [followDraft, setFollowDraft] = useState("");
  const [round, setRound] = useState(0);
  const [sidesCluster, setSidesCluster] = useState<NewsCluster | null>(null);
  const setPrefs = (patch: Partial<typeof prefs>) => setFamily((f) => ({ ...f, news: { ...f.news, ...patch } }));
  useEffect(() => { setPlaceDraft(prefs.place); }, [prefs.place]);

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
  // The swipe page hides an outlet with its own Undo.
  const muteQuiet = (source: string) => { if (!source) return; setFamily((f) => ({ ...f, news: { ...f.news, muted: [...(f.news.muted ?? []).filter((m) => m !== source), source].slice(-40) } })); };
  const unmute = (source: string) => setFamily((f) => ({ ...f, news: { ...f.news, muted: (f.news.muted ?? []).filter((m) => m !== source) } }));
  const addFollow = (w: string) => {
    const next = cleanFollows([...follows, w]);
    if (next.length === follows.length) { say(follows.length >= 12 ? "You can follow up to 12." : "Already following that."); return; }
    setPrefs({ follows: next }); setFollowDraft(""); setTab(`follow:${next[next.length - 1]}`); say(`Following ${next[next.length - 1]}`);
  };
  const alertsOn = alerts.on || alerts.brief.on || alerts.follow.on;
  const turnOnAlerts = () => setFamily((f) => ({ ...f, notify: { ...f.notify, news: { ...f.notify.news, on: true, follow: { ...f.notify.news.follow, on: f.news.follows?.length ? true : f.notify.news.follow.on } } } }));

  const savePlace = (next: string) => {
    const clean = next.trim().slice(0, 60);
    setPrefs({ place: clean });
    setPlaceDraft(clean);
    say(clean ? `Local news for ${clean}` : "Town cleared");
  };
  const runSearch = (raw: string) => {
    const s = raw.trim();
    if (!s) return false;
    setSearch(s); setTab("search");
    return true;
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

  // The swipe page's four tabs; anything else picked (a followed word, a search, another topic from Live) shows as a
  // fifth tab after Local, with a way back to For you.
  const swipeTab: SwipeTabId = (SWIPE_TABS as readonly string[]).includes(tab) ? tab as SwipeTabId : "top";
  const extraTab = (SWIPE_TABS as readonly string[]).includes(tab) ? null
    : { label: follow ? `#${follow}` : tab === "search" ? `“${search}”` : label(tab) };

  const openEntry = (e: ClusterEntry) => { mark(readId("news", e.link)); addBiasRead(e.meta.side); };
  const savedCount = saved.saved.filter((s) => s.kind === "news").length;
  const goView = (v: ReadView) => { setMenu(false); setView(v); if (v === "live" && tab === "blindspots") setTab("top"); };

  // Topics, town and follows: the same settings in the ••• sheet and on Live's page.
  const settingsBody = (inSheet: boolean) => {
    const chip = (on: boolean) => inSheet ? "" : `min-h-9 rounded-xl px-3 text-xs font-bold ring-1 ${on ? "bg-[#232139] text-white ring-[#232139]" : "bg-white text-slate-600 ring-slate-200"}`;
    return <>
      <p className={inSheet ? "nsf-form-label" : "text-xs font-bold text-slate-600"}>Topics</p>
      <div className={inSheet ? "nsf-chips" : "mt-2 flex flex-wrap gap-1.5"}>{NEWS_TOPICS.map((t) => { const on = prefs.topics.includes(t.id); return <button key={t.id} type="button" onClick={() => setPrefs({ topics: on ? prefs.topics.filter((x) => x !== t.id) : [...prefs.topics, t.id] })} aria-pressed={on} disabled={on && prefs.topics.length === 1}
        className={chip(on)}>{inSheet && on && <Check size={14} />}{t.label}</button>; })}</div>
      <div className={inSheet ? "" : "mt-5 grid gap-5 md:grid-cols-2"}>
        <form onSubmit={(e) => { e.preventDefault(); savePlace(placeDraft); }} className={inSheet ? "nsf-form" : ""}>
          <label className={inSheet ? "" : "text-xs font-bold text-slate-600"} htmlFor={inSheet ? "news-town-sheet" : "news-town"}>Your town, for Local</label>
          <div className={inSheet ? "" : "mt-2 flex gap-2"}><input id={inSheet ? "news-town-sheet" : "news-town"} value={placeDraft} onChange={(e) => setPlaceDraft(e.target.value)} placeholder="Denver, CO" className={inSheet ? "" : inputClass} /><button type="submit" className={inSheet ? "" : primary}>Save</button></div>
        </form>
        <form onSubmit={(e) => { e.preventDefault(); if (followDraft.trim()) addFollow(followDraft); }} className={inSheet ? "nsf-form" : ""}>
          <label className={inSheet ? "" : "text-xs font-bold text-slate-600"} htmlFor={inSheet ? "news-follow-sheet" : "news-follow"}>Follow a word: a team, a company, a person, a place</label>
          <div className={inSheet ? "" : "mt-2 flex gap-2"}><input id={inSheet ? "news-follow-sheet" : "news-follow"} value={followDraft} onChange={(e) => setFollowDraft(e.target.value)} placeholder="Broncos" maxLength={40} className={inSheet ? "" : inputClass} /><button type="submit" className={inSheet ? "" : primary} disabled={!followDraft.trim()}><Plus size={15} />Follow</button></div>
          {follows.length > 0 && <div className={inSheet ? "nsf-chips" : "mt-2 flex flex-wrap gap-1.5"}>{follows.map((w) => <span key={w} className={inSheet ? "" : "inline-flex min-h-9 items-center gap-1 rounded-xl bg-indigo-50 pl-3 text-xs font-bold text-indigo-700"}>#{w}
            <button type="button" onClick={() => { setPrefs({ follows: follows.filter((x) => x !== w) }); if (tab === `follow:${w}`) setTab("top"); }} aria-label={`Stop following ${w}`} className={inSheet ? "" : "inline-flex h-9 w-9 items-center justify-center rounded-xl hover:text-indigo-900"}><X size={13} /></button></span>)}</div>}
        </form>
      </div>
      {muted.length > 0 && <div className={inSheet ? "nsf-form" : "mt-5"}><p className={inSheet ? "nsf-form-label" : "text-xs font-bold text-slate-600"}>Hidden outlets (tap to show again)</p><div className={inSheet ? "nsf-chips" : "mt-2 flex flex-wrap gap-1.5"}>{muted.map((m) => <button key={m} type="button" onClick={() => setPrefs({ muted: muted.filter((x) => x !== m) })} className={inSheet ? "" : "inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-600 hover:bg-slate-200"}><EyeOff size={13} />{m}<X size={12} /></button>)}</div></div>}
    </>;
  };

  // ••• on the swipe page: the other ways to read, search, topics, town and follows, alerts and refresh.
  const balance = biasSplit(readBiasCounts());
  const menuSheet = menu && <MenuSheet onClose={() => setMenu(false)}>
    <h2 id="news-menu-title">News</h2>
    <p className="nsf-sub">Other ways to read, your topics and town, and alerts.</p>
    <form className="nsf-search" role="search" onSubmit={(e) => { e.preventDefault(); if (runSearch(draft)) setMenu(false); }}>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search the news" aria-label="Search the news" enterKeyHint="search" />
      <button type="submit" aria-label="Search"><Search size={16} /></button>
    </form>
    <p className="nsf-label">Other ways to read</p>
    <button type="button" className="nsf-opt" onClick={() => goView("live")} data-testid="news-menu-live"><span><Zap size={18} />Live</span><small>A timeline as stories come in <ChevronRight size={14} className="nsf-inline-icon" /></small></button>
    <button type="button" className="nsf-opt" onClick={() => goView("digest")} data-testid="news-menu-digest"><span><Check size={18} />Digest</span><small>A few from each topic <ChevronRight size={14} className="nsf-inline-icon" /></small></button>
    <button type="button" className="nsf-opt" onClick={() => goView("saved")} data-testid="news-menu-saved"><span><Bookmark size={18} />Saved</span><small>{savedCount ? `${savedCount} to read` : "Read later"} <ChevronRight size={14} className="nsf-inline-icon" /></small></button>
    {follows.length > 0 && <>
      <p className="nsf-label">Words you follow</p>
      <div className="nsf-chips">{follows.map((w) => <button key={w} type="button" aria-pressed={tab === `follow:${w}`} onClick={() => { setTab(`follow:${w}`); setMenu(false); }}><Hash size={13} />{w}</button>)}</div>
    </>}
    <p className="nsf-label">Make it yours</p>
    <button type="button" className="nsf-opt" onClick={() => setCustom(!custom)} aria-expanded={custom} data-testid="news-menu-topics"><span><Settings2 size={18} />Topics, town and follows</span><small>{prefs.place ? prefs.place.split(",")[0] : "No town yet"} <ChevronRight size={14} className="nsf-inline-icon" style={{ transform: custom ? "rotate(90deg)" : undefined }} /></small></button>
    {custom && <div className="nsf-settings">{settingsBody(true)}</div>}
    <p className="nsf-label">Alerts</p>
    <button type="button" className="nsf-opt" onClick={() => { if (alertsOn) openNotificationSettings(); else { turnOnAlerts(); say("News alerts are on. Change them any time in Notifications."); } }} data-testid="news-menu-alerts">
      <span><BellRing size={18} />News alerts</span><span className={`nsf-pill ${alertsOn ? "is-on" : ""}`}>{alertsOn ? "On" : "Turn on"}</span></button>
    <button type="button" className="nsf-opt" onClick={() => { setMenu(false); openNotificationSettings(); }}><span><Bell size={18} />Notification settings</span><small>Brief, follows, days <ChevronRight size={14} className="nsf-inline-icon" /></small></button>
    <button type="button" className="nsf-opt" onClick={() => { setRound((r) => r + 1); setMenu(false); }} data-testid="news-menu-refresh"><span><RefreshCw size={18} />Refresh</span><small>{feed.updatedAt ? `Updated ${ago(feed.updatedAt)}` : "Get the latest"}</small></button>
    {balance.total > 0 && <p className="nsf-balance">What you've read on this device: Left {balance.l}% · Center {balance.c}% · Right {balance.r}%</p>}
    <p className="nsf-balance">Headlines via Google News. Stories belong to their publishers.</p>
  </MenuSheet>;

  if (view === "swipe") {
    return <>
      <NewsSwipeFeed
        clusters={needsPlace ? [] : swipeClusters}
        blindspotCount={blindspotClusters.length}
        activeTab={swipeTab}
        onSelectTab={(next) => setTab(next)}
        extraTab={extraTab}
        onClearExtra={() => setTab("top")}
        place={prefs.place}
        onSavePlace={savePlace}
        busy={feed.busy}
        error={needsPlace ? "" : feed.error}
        updatedAt={feed.updatedAt}
        fresh={feed.fresh}
        onShowNew={feed.showNew}
        onRefresh={() => setRound((r) => r + 1)}
        onMenu={() => setMenu(true)}
        menuOpen={menu}
        token={token}
        isSaved={(link) => saved.isSaved(readId("news", link))}
        onToggleSave={(entry, t) => quietSaved.toggle(asItem(entry, t === "Breaking" ? "breaking" : tab))}
        onMute={muteQuiet}
        onUnmute={unmute}
        onOpen={mark}
        onShare={(title, url) => shareRead(title, url, say)}
        readIdFor={(link) => readId("news", link)}
      />
      {menuSheet}
    </>;
  }

  // Live, Digest and Saved: the page as before, with Swipe in its switch to go back to the full-screen stories.
  const head = <ReadsHead kind="news" eyebrow="News" live={view === "live"} tint="#e11d48" view={view} setView={(v) => setView(v)} savedCount={savedCount}
    title={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
    blurb="Breaking headlines, local stories, and how the left, center and right cover them. Swipe goes back to the full-screen stories."
    action={<>
      <AlertsButton on={alertsOn} />
      <button type="button" onClick={() => setCustom(!custom)} aria-expanded={custom} className={plain}><Settings2 size={15} />Topics</button>
      <button type="button" onClick={() => setRound((r) => r + 1)} className={plain} aria-label="Refresh"><RefreshCw size={15} className={feed.busy ? "animate-spin" : ""} /></button>
      <button type="button" onClick={() => setView("swipe")} className={primary} data-testid="news-back-to-swipe"><Layers size={15} />Swipe</button>
    </>} />;

  const settings = custom && <Panel eyebrow="Make it yours" title="Topics, town and follows">{settingsBody(false)}</Panel>;

  const alertCard = view === "live" && !alertsOn && <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50 p-4 ring-1 ring-rose-100" data-testid="news-alert-card">
    <BellRing size={20} className="shrink-0 text-rose-600" />
    <p className="min-w-0 flex-1 text-sm text-slate-700"><b className="text-slate-900">Get the news on your phone.</b> Headlines through the day, a morning brief and alerts for what you follow.</p>
    <button type="button" onClick={() => { turnOnAlerts(); say("News alerts are on. Change them any time in Notifications."); }} className={primary}>Turn on</button>
    <button type="button" onClick={openNotificationSettings} className={plain}>Settings</button>
  </div>;

  const bar = <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
    <div className="min-w-0 sm:flex-1"><Chips label="Topics" value={tab} onChange={setTab} items={chips} /></div>
    <form onSubmit={(e) => { e.preventDefault(); if (runSearch(draft) && (view === "digest" || view === "saved")) setView("live"); }} className="flex gap-2">
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search the news" aria-label="Search the news" className={inputClass + " !min-h-10 flex-1 sm:w-48 sm:flex-none"} />
      <button type="submit" className={soft} aria-label="Search"><Search size={15} /></button>
    </form>
  </div>;

  const body = (() => {
    if (view === "saved") return <SavedList kind="news" family={family} setFamily={setFamily} say={say} />;
    if (view === "digest") return <Digest topics={topicChips.map((t) => t.id)} follows={follows} place={prefs.place} muted={muted} round={round} saved={saved} opened={opened} mark={mark} say={say}
      open={(t) => { setTab(t); setView("live"); }} />;
    if (needsPlace) return <Panel><Empty icon={<MapPin size={26} />} title="Where are you?" action={<form onSubmit={(e) => { e.preventDefault(); if (placeDraft.trim()) savePlace(placeDraft); }} className="flex gap-2"><input value={placeDraft} onChange={(e) => setPlaceDraft(e.target.value)} placeholder="Denver, CO" aria-label="Your town" className={inputClass} /><button type="submit" className={primary}>Show</button></form>}>Type your town or city to see its news.</Empty></Panel>;
    if (feed.error) return <Panel><Empty icon={<Newspaper size={26} />} title="No news right now" action={<button type="button" onClick={() => setRound((r) => r + 1)} className={soft}>Try again</button>}>{feed.error}</Empty></Panel>;
    if (feed.busy && !visible.length) return <Loading text="Getting the news…" />;
    if (!visible.length) return <Panel><Empty icon={<Newspaper size={26} />} title="No stories found">Try another topic or search.</Empty></Panel>;
    const now = new Date();
    const rows: Pick<Headline, "title" | "source" | "link" | "published">[] = tab === "blindspots" ? swipeClusters.map((c) => c.lead) : visible;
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
    {view === "live" && bar}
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

/** The ••• sheet: white, from the bottom (centered on a computer), over the stories and the menu bar. */
function MenuSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); } };
    window.addEventListener("keydown", onKey, true);
    const release = lockPageScroll();
    panel.current?.focus({ preventScroll: true });
    return () => { window.removeEventListener("keydown", onKey, true); release(); };
  }, []);
  const close = useCallback(() => closeRef.current(), []);
  const sheet = <div className="nsf-sheet-wrap kb-sheet" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) close(); }} data-testid="news-menu">
    <section ref={panel} tabIndex={-1} className="nsf-sheet" role="dialog" aria-modal="true" aria-labelledby="news-menu-title">
      <div className="nsf-grab" aria-hidden />
      <button type="button" onClick={close} aria-label="Close" className="nsf-close"><X size={16} /></button>
      {children}
    </section>
  </div>;
  return typeof document !== "undefined" ? createPortal(sheet, document.body) : sheet;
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
        more={<button type="button" onClick={() => open(g.tab)} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">See all {g.title.replace(/^# /, "")}<ChevronRight size={14} className="ml-0.5 inline-block align-[-2px]" aria-hidden /></button>}>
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


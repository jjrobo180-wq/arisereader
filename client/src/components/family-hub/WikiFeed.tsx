// Arise Wiki (LifeHub section "wiki"): every Wikipedia article as an endless, full-screen swipe feed that learns what
// you like (the algorithm is shared/wikiFeed.ts). Cards come straight from Wikipedia's public API. Tap a card for the
// whole article with every link working (links open inside, as deep as you like, with Back). Like (or double-tap),
// comment, save, share, or "Not for me". Taste, likes and saves are kept on this device and on the account
// (server/wikiFeed.ts), so every device shares them. Mature topics are filtered by default, and always for students.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type MutableRefObject, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bookmark, ChevronLeft, ChevronRight, ChevronUp, Clock, EyeOff, Flag, Heart, History, Loader2, MessageCircle, Play, Search, Send, Share2, Trash2, X } from "lucide-react";
import { QpButton, QpChips, QpEmpty, QpHead, QpPage, QpRow, QpSection, QpSheet, QpSwitch, QpTabs, QpTag } from "../quiet-plugin/QuietKit";
import { cleanTimeline, findTimeline, yearText, type Timeline } from "@shared/wikiTimeline";
import { cleanPics, findPics, SUBJECT_PICS } from "@shared/wikiPics";
import "./recipes.css";
import { SwipeFeed, type SwipeFeedHandle } from "@/components/swipe/SwipeFeed";
import { tap } from "@/lib/celebrate";
import { API_BASE } from "@/lib/queryClient";
import { loadArticle } from "./wikiArticle";
import {
  budgetFor, cleanProfile, dwellSignal, interleave, laneUrl, learn, learnSearch, learnSubtopic, markSeen, mergeProfiles, newProfile, pageUrl, pickLane, pickSearch, pickSeed, pickTopic,
  frontPage, relatedUrl, searchPageUrl, short, subLabel, SUBTOPICS, suggestions, suggestUrl, titlesUrl, toCards, toggleSave, TOPICS, trendTitles, trendUrl, unlike, weave,
  paginate, shelfInfo, type Block, type FrontPage, type FrontStory, type Lane, type Signal, type WikiCard, type WikiProfile,
} from "@shared/wikiFeed";

type Props = { say: (m: string) => void; token?: string | null; student?: boolean; userId?: number };
type Stats = { likes: number; comments: number; shares: number };
type Comment = { id: string; author: string; text: string; at: string; mine: boolean };

const KEY = (uid?: number) => `arise-wiki-profile:${uid ?? "me"}`;
const readLocal = (uid?: number): WikiProfile | null => { try { const v = localStorage.getItem(KEY(uid)); return v ? cleanProfile(JSON.parse(v)) : null; } catch { return null; } };
const writeLocal = (uid: number | undefined, p: WikiProfile) => { try { localStorage.setItem(KEY(uid), JSON.stringify(p)); } catch { /* this visit only */ } };
const getJson = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const random = Math.random;
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const laneLabel: Record<Lane, string> = { seed: "More like what you love", topic: "Picked for you", search: "From your search", trend: "Trending today", explore: "Discover" };

/** The interest profile: this device's copy, merged with the account's, saved to both. */
function useProfile(token: string | null | undefined, uid: number | undefined, student: boolean) {
  const [profile, setProfile] = useState<WikiProfile | null>(() => readLocal(uid));
  const [synced, setSynced] = useState(false);
  const ref = useRef(profile);
  ref.current = profile;
  const auth = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : undefined), [token]);
  useEffect(() => {
    if (!auth) { setSynced(true); return; }
    let live = true;
    fetch(`${API_BASE}/api/wiki/profile`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (!live) return;
      const theirs = b?.profile ? cleanProfile(b.profile) : null;
      if (theirs) setProfile((mine) => (mine ? mergeProfiles(mine, theirs) : theirs));
    }).catch(() => {}).finally(() => live && setSynced(true));
    return () => { live = false; };
  }, [auth]);
  // Saved here at once, and to the account a few seconds after the last change (and when the page closes).
  const timer = useRef<number>();
  const push = useCallback(() => {
    const p = ref.current;
    if (!p || !auth) return;
    void fetch(`${API_BASE}/api/wiki/profile`, { method: "PUT", keepalive: true, headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ profile: p }) }).catch(() => {});
  }, [auth]);
  useEffect(() => {
    if (!profile) return;
    writeLocal(uid, profile);
    if (!synced) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(push, 4000);
  }, [profile, synced, uid, push]);
  useEffect(() => { const bye = () => push(); window.addEventListener("pagehide", bye); return () => { window.removeEventListener("pagehide", bye); push(); }; }, [push]);
  const forced = student ? (p: WikiProfile) => ({ ...p, matureOff: undefined }) : (p: WikiProfile) => p;
  return { profile: profile ? forced(profile) : null, setProfile, ref, synced, auth };
}

/** What the feed is showing: For you, a search, one subject (and everything like it), or a whole topic. */
export type FeedMode = { kind: "you" } | { kind: "search"; q: string } | { kind: "focus"; title: string } | { kind: "topic"; id: string };
export const modeKey = (m: FeedMode) => (m.kind === "you" ? "you" : m.kind === "search" ? `s:${m.q}` : m.kind === "focus" ? `f:${m.title}` : `t:${m.id}`);

/**
 * The endless feed. For you: batches from the learning lanes, woven together. A search: its results in order, best
 * first, two at a time with one "more like the top result" between, page after page; when they run out, more like
 * what you liked in it. A subject: that article, then everything like it. A topic: its best-known articles mixed with
 * its subtopics. More is fetched as you near the end, so none of them ends.
 */
function useFeed(profileRef: MutableRefObject<WikiProfile | null>, student: boolean, onSearched: (q: string, top: string | null) => void) {
  const [cards, setCards] = useState<WikiCard[]>([]);
  const [mode, setModeState] = useState<FeedMode>({ kind: "you" });
  const [error, setError] = useState(false);
  const modeRef = useRef<FeedMode>(mode);
  const pool = useRef<WikiCard[]>([]);
  const inFeed = useRef(new Set<string>());
  const busy = useRef(0); // which mode's fetch is running (a new mode makes an old fetch's answer ignored)
  const gen = useRef(0);
  const page = useRef(0);
  const anchor = useRef<string | null>(null);
  const trend = useRef<{ day: string; titles: string[] } | null>(null);

  const filterFor = (focused: boolean) => {
    const p = profileRef.current ?? newProfile();
    // A search shows what you asked for even if you've seen it; For you never repeats.
    return { seen: focused ? [...inFeed.current] : [...p.seen, ...inFeed.current], nope: p.nope, matureOff: student ? false : p.matureOff };
  };
  const trending = async (): Promise<string[]> => {
    const d = new Date(), day = d.toISOString().slice(0, 10);
    if (trend.current?.day !== day) {
      let json = await getJson(trendUrl(d));
      if (!json?.mostread) json = await getJson(trendUrl(new Date(d.getTime() - 86_400_000)));
      trend.current = { day, titles: trendTitles(json).sort(() => random() - 0.5) };
    }
    const p = profileRef.current;
    const skip = new Set([...(p?.seen ?? []), ...inFeed.current]);
    const out = trend.current.titles.filter((t) => !skip.has(t)).slice(0, 10);
    trend.current.titles = trend.current.titles.filter((t) => !out.includes(t));
    return out;
  };
  const batch = async (lane: Lane): Promise<WikiCard[]> => {
    const p = profileRef.current ?? newProfile();
    if (lane === "trend") {
      const titles = await trending();
      if (!titles.length) return batch("explore");
      return toCards(await getJson(titlesUrl(titles)), "trend", undefined, filterFor(false));
    }
    const from = lane === "seed" ? pickSeed(p, random) : lane === "topic" ? pickTopic(p, random) : lane === "search" ? pickSearch(p, random) : null;
    if ((lane === "seed" || lane === "topic" || lane === "search") && !from) return batch("explore");
    return toCards(await getJson(laneUrl(lane, from, random)), lane, from ?? undefined, filterFor(false));
  };
  const forYou = async (want: number) => {
    for (let tries = 0; pool.current.length < want && tries < 3; tries++) {
      const p = profileRef.current ?? newProfile();
      const lanes = Array.from({ length: 4 }, () => pickLane(p, random));
      const got = (await Promise.all(lanes.map((l) => batch(l).catch(() => [])))).flat();
      pool.current.push(...got.filter((c) => !inFeed.current.has(c.title) && !pool.current.some((x) => x.title === c.title)).sort(() => random() - 0.5));
    }
    const { out, rest } = weave(pool.current, want);
    pool.current = rest.slice(0, 60);
    return out;
  };
  /** Something you liked or stayed on in this feed, to find more like when the asked-for results run out. */
  const lovedHere = () => {
    const p = profileRef.current;
    const here = [...inFeed.current];
    const good = (p?.seeds ?? []).filter((s) => s.w > 0 && here.includes(s.title)).sort((a, b) => b.at - a.at);
    return good.length ? good[Math.floor(random() * Math.min(3, good.length))].title : anchor.current;
  };
  const focused = async (m: Exclude<FeedMode, { kind: "you" }>): Promise<WikiCard[]> => {
    const n = page.current++;
    const f = filterFor(true);
    const get = async (url: string, lane: Lane, from?: string) => toCards(await getJson(url), lane, from, f);
    let primary: WikiCard[] = [], related: WikiCard[] = [];
    if (m.kind === "search") {
      primary = n < 6 ? await get(searchPageUrl(m.q, n), "search", m.q) : [];
      if (n === 0) { anchor.current = primary[0]?.title ?? null; onSearched(m.q, anchor.current); }
      const like = n < 3 ? anchor.current : lovedHere();
      if (like) related = await get(relatedUrl(like, n < 3 ? n : Math.floor(random() * 3)), "seed", like);
    } else if (m.kind === "focus") {
      if (n === 0) { anchor.current = m.title; primary = await get(titlesUrl([m.title]), "seed", m.title); }
      const more = await get(relatedUrl(m.title, Math.min(n, 8)), "seed", m.title);
      primary = [...primary, ...(n < 9 ? more : [])];
      if (n >= 2) { const like = lovedHere(); if (like && like !== m.title) related = await get(relatedUrl(like, Math.floor(random() * 3)), "seed", like); }
    } else {
      const subs = SUBTOPICS[m.id as keyof typeof SUBTOPICS] ?? [];
      const sub = subs[Math.floor(random() * subs.length)];
      const [a, b] = await Promise.all([get(laneUrl("topic", m.id, random), "topic", m.id), sub ? get(relatedUrl(sub, Math.floor(random() * 3)), "seed", sub) : Promise.resolve([])]);
      primary = a.sort(() => random() - 0.5); related = b.sort(() => random() - 0.5);
    }
    return interleave(primary, related).filter((c) => !inFeed.current.has(c.title));
  };
  const more = useCallback(async (want = 8) => {
    const g = gen.current;
    if (busy.current === g + 1) return;
    busy.current = g + 1;
    setError(false);
    try {
      const m = modeRef.current;
      let out = m.kind === "you" ? await forYou(want) : await focused(m);
      // A search with nothing left to show keeps going with For you, so it never just stops.
      if (m.kind !== "you" && !out.length) out = await focused(m);
      if (m.kind !== "you" && !out.length) out = await forYou(want);
      if (g !== gen.current) return;
      for (const c of out) inFeed.current.add(c.title);
      if (out.length) setCards((cs) => [...cs, ...out]);
      else if (!inFeed.current.size) setError(true);
    } catch {
      if (g === gen.current && !inFeed.current.size) setError(true);
    } finally { if (busy.current === g + 1) busy.current = 0; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student]);
  const setMode = useCallback((m: FeedMode) => {
    gen.current++; busy.current = 0;
    modeRef.current = m; setModeState(m); setError(false);
    setCards([]); pool.current = []; inFeed.current = new Set(); page.current = 0; anchor.current = null;
    // After this render, so a profile set in the same tap (picks, a search) is what the first batch uses.
    window.setTimeout(() => void more(8), 0);
  }, [more]);
  /** A tapped link: inserts that article right after `afterTitle` and returns its exact index. */
  const insertLinked = useCallback(async (afterTitle: string, title: string): Promise<number | null> => {
    const p = profileRef.current ?? newProfile();
    const [card] = toCards(await getJson(titlesUrl([title])), "seed", afterTitle, { seen: [], nope: p.nope, matureOff: student ? false : p.matureOff }, 0);
    if (!card) return null;
    card.linkedFrom = afterTitle;
    inFeed.current.add(card.title);
    let insertAt = 0;
    setCards((cs) => {
      const rest = cs.filter((x) => x.title !== card.title);
      const i = rest.findIndex((x) => x.title === afterTitle);
      insertAt = i >= 0 ? i + 1 : 0;
      return [...rest.slice(0, insertAt), card, ...rest.slice(insertAt)];
    });
    return insertAt;
  }, [profileRef, student]);
  return { cards, more, mode, setMode, insertLinked, error };
}

/** Comments on an article, in a sheet from the bottom. */
function Comments({ title, auth, onClose, onPosted }: { title: string; auth?: Record<string, string>; onClose: () => void; onPosted: (n: number) => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  const [canPost, setCanPost] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void fetch(`${API_BASE}/api/wiki/comments?title=${encodeURIComponent(title)}`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).then((b) => { setList(b?.comments ?? []); setCanPost(!!b?.canPost); }).catch(() => setList([]));
  }, [title, auth]);
  const post = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setNote("");
    const r = await fetch(`${API_BASE}/api/wiki/comments`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ title, text }) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) { setNote(b?.message || "Couldn't post that. Try again."); return; }
    setList((l) => [b.comment, ...(l ?? [])]); setText(""); onPosted(1); tap("success");
  };
  const remove = async (c: Comment) => {
    const r = await fetch(`${API_BASE}/api/wiki/comments/${encodeURIComponent(c.id)}?title=${encodeURIComponent(title)}`, { method: "DELETE", headers: auth }).catch(() => null);
    if (r?.ok) { setList((l) => (l ?? []).filter((x) => x.id !== c.id)); onPosted(-1); }
  };
  const report = async (c: Comment) => {
    await fetch(`${API_BASE}/api/wiki/comments/${encodeURIComponent(c.id)}/report`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ title }) }).catch(() => null);
    setList((l) => (l ?? []).filter((x) => x.id !== c.id)); setNote("Reported. Thanks for keeping it kind.");
  };
  return <div className="qp"><QpSheet title={list ? `${list.length} comment${list.length === 1 ? "" : "s"}` : "Comments"} onClose={onClose} testId="wiki-comments">
    {list === null ? <p className="qp-muted" style={{ textAlign: "center", padding: "24px 0" }}>Loading…</p>
      : !list.length ? <QpEmpty>No comments yet. {canPost ? "Start the conversation." : ""}</QpEmpty>
      : <div className="qp-list">{list.map((c) => <div key={c.id} className="qp-row" style={{ alignItems: "flex-start" }}>
        <span className="qp-avatar" style={{ width: 32, height: 32, background: "#787774", fontSize: 13 }}>{c.author.slice(0, 1)}</span>
        <span className="qp-row-main"><span className="qp-row-sub" style={{ marginTop: 0 }}>{c.author} · {new Date(c.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span><span className="qp-row-title" style={{ whiteSpace: "pre-wrap", marginTop: 2 }}>{c.text}</span></span>
        {c.mine ? <button type="button" onClick={() => remove(c)} aria-label="Delete your comment" className="qp-icon-btn"><Trash2 size={16} /></button>
          : <button type="button" onClick={() => report(c)} aria-label="Report this comment" className="qp-icon-btn"><Flag size={15} /></button>}
      </div>)}</div>}
    {note && <p className="qp-note is-warn" style={{ marginTop: 10 }}>{note}</p>}
    {canPost ? <div className="rcp-row-btns" style={{ marginTop: 14, flexWrap: "nowrap" }}>
      <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void post(); }} maxLength={500} placeholder="Add a comment" aria-label="Your comment" className="qp-field" style={{ flex: 1 }} />
      <QpButton kind="main" onClick={() => void post()} disabled={!text.trim() || busy} label="Post comment">{busy ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}</QpButton>
    </div> : <p className="qp-muted" style={{ fontSize: 12.5, marginTop: 12, textAlign: "center" }}>Student accounts can read comments.</p>}
  </QpSheet></div>;
}

const TEXT_CSS = `
.wk-text{font-size:16px;line-height:1.6;color:var(--q-text)}
.wk-text p{margin:0 0 .85em}
.wk-text a[data-wiki]{color:var(--q-strong);font-weight:600;text-decoration:underline;text-decoration-color:var(--q-faint);text-underline-offset:3px;text-decoration-thickness:1px;cursor:pointer}
.wk-text a[data-wiki]:hover{text-decoration-color:var(--q-strong)}
.wk-text h3{font-size:20px;font-weight:700;line-height:1.2;letter-spacing:-.01em;color:var(--q-strong);margin:.4em 0 .5em}
.wk-text li{position:relative;padding-left:1.05em;margin:0 0 .55em;list-style:none}
.wk-text ul{margin:0;padding:0}
.wk-text li:before{content:"";position:absolute;left:0;top:.62em;width:5px;height:5px;border-radius:50%;background:var(--q-faint)}
.wk-text figure{margin:.2em 0 .9em}
.wk-text figure img{width:100%;max-height:34dvh;object-fit:cover;border-radius:10px}
.wk-text figcaption{font-size:12.5px;line-height:1.4;color:var(--q-muted);margin-top:.45em}
.qp.wkq-card{position:relative;height:100%;width:100%;overflow:hidden;background:var(--q-bg);padding:0;border-radius:0;display:flex;flex-direction:column;user-select:none}
.wkq-hero{position:relative;flex:none;height:42%;background:var(--q-raised);overflow:hidden}
.wkq-hero > img,.wkq-hero > .wkq-pic{position:absolute;inset:0;width:100%;height:100%}
.wkq-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;padding:16px 18px max(14px,env(safe-area-inset-bottom));overflow:hidden}
.wkq-from{font-size:13px;color:var(--q-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wkq-title{margin:0;font-size:26px;line-height:1.18;font-weight:700;letter-spacing:-.02em;color:var(--q-strong);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.wkq-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;color:var(--q-muted)}
.wkq-meta > span:first-child{display:inline-flex;align-items:center;gap:4px}
.wkq-sum{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;font-size:15px;line-height:1.5}
.wkq-sum p{margin:0}
.wkq-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.wkq-acts{display:flex;gap:6px;align-items:center}
.wkq-act{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:0 10px!important;border-radius:8px;background:var(--q-raised)!important;color:var(--q-text)!important;font-size:13px;font-weight:500}
.wkq-act[aria-pressed="true"]{color:var(--q-strong)!important}
.wkq-led{display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px!important;border-radius:10px;box-shadow:0 0 0 1px var(--q-line);background:var(--q-card)!important;text-align:left;color:var(--q-text)!important}
.wkq-led > span{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.wkq-led b{font-size:14px;color:var(--q-strong)}
.wkq-led small{font-size:12.5px;color:var(--q-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wkq-foot{margin-top:auto;text-align:center;font-size:12.5px;color:var(--q-faint)}
.wkq-pic{display:grid;place-items:center;width:100%;height:100%;font-size:28px;font-weight:700;color:#37352f}
.wkq-home .rcp-card-pic > *,.wkq-home .rcp-book-pic > *{position:absolute;inset:0;width:100%;height:100%}
.wkq-home .rcp-book-pic{position:relative}
.wkq-home .rcp-linkcard > .rcp-thumb{flex:none;width:56px;height:56px;display:block}
.wkq-art-pic{position:relative;display:block;width:100%;height:min(36dvh,62vw);border-radius:10px;overflow:hidden;margin:.2em 0 .9em;background:var(--q-raised)}
.wkq-art-pic > *{position:absolute;inset:0;width:100%;height:100%;border-radius:0!important;max-height:none!important}
.qp.wkq-led-page{position:fixed;inset:0;z-index:600;display:flex;flex-direction:column;background:var(--q-bg);padding:0;border-radius:0;overscroll-behavior:contain}
.wkq-led-head{flex:none;display:flex;align-items:center;gap:8px;min-height:56px;padding:max(10px,var(--sat,env(safe-area-inset-top))) 12px 8px;border-bottom:1px solid var(--q-line);background:var(--q-bg)}
.wkq-led-head h2{flex:1;min-width:0;margin:0;font-size:16px;font-weight:700;color:var(--q-strong);text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wkq-led-back{display:inline-flex;align-items:center;gap:2px;min-height:44px;max-width:42%;padding:0 8px 0 2px!important;font-size:14.5px;font-weight:600;color:var(--q-strong)!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wkq-led-back span{overflow:hidden;text-overflow:ellipsis}
.wkq-led-crumbs{flex:none;display:flex;gap:4px;align-items:center;overflow-x:auto;scrollbar-width:none;padding:8px 16px 0;font-size:12.5px;color:var(--q-muted);white-space:nowrap}
.wkq-led-crumbs button{padding:4px 2px!important;color:var(--q-muted)!important;font-size:12.5px;text-decoration:underline;text-decoration-color:var(--q-line);text-underline-offset:3px}
.wkq-led-crumbs b{color:var(--q-strong);font-weight:600}
.wkq-led-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:14px 18px max(20px,env(safe-area-inset-bottom))}
.wkq-led-inner{max-width:620px;margin:0 auto}
.wkq-led-item{flex:1;min-height:0;display:flex;flex-direction:column;touch-action:pan-x}
.wkq-led-item .wkq-hero{height:38%}
.wkq-led-item .wkq-body{overflow:hidden}
.wkq-led-nav{display:flex;gap:8px;margin-top:auto}
.wkq-led-nav > *{flex:1}
.wkq-led-nav button{width:100%;justify-content:center}
.wkq-tl{list-style:none;margin:0;padding:0;position:relative}
.wkq-tl li{position:relative;padding-left:64px}
.wkq-tl li::before{content:"";position:absolute;left:52px;top:0;bottom:0;width:1px;background:var(--q-line)}
.wkq-tl li:first-child::before{top:26px}.wkq-tl li:last-child::before{bottom:calc(100% - 26px)}
.wkq-tl-year{position:absolute;left:0;top:16px;width:44px;text-align:right;font-size:13px;font-weight:700;color:var(--q-strong);font-variant-numeric:tabular-nums}
.wkq-tl-dot{position:absolute;left:48px;top:21px;width:9px;height:9px;border-radius:50%;background:var(--q-strong);box-shadow:0 0 0 3px var(--q-bg)}
.wkq-tl button{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:8px 4px!important;text-align:left;border-radius:8px}
.wkq-tl button:hover{background:var(--q-hover)!important}
.wkq-tl-pic{width:52px;height:52px;flex:none;border-radius:8px;overflow:hidden;position:relative;background:var(--q-raised)}
.wkq-tl-pic > *{position:absolute;inset:0;width:100%;height:100%}
.wkq-tl-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.wkq-tl-text b{font-size:14.5px;font-weight:600;color:var(--q-strong);line-height:1.3}
.wkq-tl-text small{font-size:12.5px;color:var(--q-muted);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.qp .wkq-topbtn{display:inline-flex;align-items:center;gap:4px;min-height:40px;padding:0 14px;border-radius:20px;background:rgba(255,255,255,.94);color:#191919;font-size:13.5px;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}
`;
const TINTS = ["#fbecdd", "#e7f3f8", "#edf3ec", "#fbf3db", "#f6f3f9", "#fdebec", "#eeeae4"];
const tint = (s: string) => TINTS[hash(s) % TINTS.length];

/** Pictures found for articles that came without one (most-read entries, liked titles, timeline pieces…), asked of
 *  the server a few dozen at a time (shared/wikiPics.ts: the page photo, the first photo in the article, or one on
 *  Commons), else of Wikipedia here. Kept while the app is open. */
const picStore = new Map<string, string | null>();
const picAsked = new Set<string>();
const picWaiting = new Set<string>();
const picListeners = new Set<() => void>();
let picTimer: number | undefined;
function wantPic(title: string) {
  if (!title || picStore.has(title) || picAsked.has(title)) return;
  picAsked.add(title); picWaiting.add(title);
  if (picTimer === undefined) picTimer = window.setTimeout(() => void flushPics(), 60);
}
async function flushPics() {
  picTimer = undefined;
  const all = [...picWaiting]; picWaiting.clear();
  for (let i = 0; i < all.length; i += 40) {
    const b = all.slice(i, i + 40);
    let got: Record<string, string | null> | null = null;
    try {
      const token = timelineToken.current;
      const r = await fetch(`${API_BASE}/api/wiki/pics?titles=${encodeURIComponent(b.join("|"))}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (r.ok) got = cleanPics((await r.json())?.pics);
    } catch { /* asked here instead */ }
    if (!got || !Object.keys(got).length) got = await findPics(b, getJson, 12).catch(() => null);
    for (const t of b) { if (got && t in got) picStore.set(t, got[t]); else picAsked.delete(t); }
    picListeners.forEach((f) => f());
  }
}
function useFoundPic(title: string | null): string | undefined {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!title) return;
    const f = () => redraw((n) => n + 1);
    picListeners.add(f);
    wantPic(title);
    return () => { picListeners.delete(f); };
  }, [title]);
  return title ? picStore.get(title) ?? undefined : undefined;
}

/** A Wikipedia picture, the real one (no referrer: Wikimedia's servers refuse some apps' referrers). With none (or
 *  one that won't load), the article's own picture is looked up; only when there's truly none anywhere, the Recipes
 *  plugin's soft tile with the first letter, filling the whole box. `letter` names the tile when `title` is the
 *  article looked up rather than what's shown (a Subjects tile). */
function WikiPic({ src, title, letter, className = "", style, eager }: { src?: string; title: string; letter?: string; className?: string; style?: CSSProperties; eager?: boolean }) {
  const [bad, setBad] = useState<string[]>([]);
  const own = src && !bad.includes(src) ? src : undefined;
  const found = useFoundPic(own ? null : title);
  const show = own ?? (found && !bad.includes(found) ? found : undefined);
  if (show) return <img key={show} src={show} alt="" referrerPolicy="no-referrer" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} onError={() => setBad((b) => [...b, show])} className={`rcp-photo ${className}`} style={{ objectFit: "cover", ...style }} />;
  const name = letter ?? title;
  return <span aria-hidden className={`wkq-pic ${className}`} style={{ background: tint(name), ...style }}>{name.charAt(0).toUpperCase()}</span>;
}
const minutesOf = (c: Pick<WikiCard, "extract">, blocks?: Block[] | null) => {
  const chars = blocks?.length ? blocks.reduce((n, b) => n + (b.kind === "img" ? 0 : b.text || 0), 0) : (c.extract?.length ?? 0) * 6;
  return Math.max(1, Math.round(chars / 5.5 / 230));
};

/** What led to this: from the server (kept for everyone), else asked of Wikipedia here. */
const timelineCache = new Map<string, Timeline | null>();
function useTimeline(title: string, on: boolean): Timeline | null | undefined {
  const [t, setT] = useState<Timeline | null | undefined>(() => timelineCache.get(title));
  useEffect(() => {
    if (!on || timelineCache.has(title)) { setT(timelineCache.get(title)); return; }
    let live = true;
    void (async () => {
      let got: Timeline | null = null;
      try {
        const token = timelineToken.current;
        const r = await fetch(`${API_BASE}/api/wiki/timeline?title=${encodeURIComponent(title)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (r.ok) got = cleanTimeline((await r.json())?.timeline);
      } catch { /* asked here instead */ }
      if (!got) got = await findTimeline(title, (u) => fetch(u).then((r) => (r.ok ? r.json() : null))).catch(() => null);
      timelineCache.set(title, got);
      if (live) setT(got);
    })();
    return () => { live = false; };
  }, [title, on]);
  return t;
}
const timelineToken: { current: string | null } = { current: null };

/** The timeline itself: year, picture, article and why it matters; tap one to read it next. */
function TimelineList({ title, onOpen }: { title: string; onOpen: (t: string, index: number) => void }) {
  const t = useTimeline(title, true);
  if (t === undefined) return <div className="qp-list" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="qp-row"><span className="wkq-tl-pic" /><span className="qp-row-main"><span className="qp-bar" style={{ width: `${70 - i * 12}%` }}><span style={{ width: 0 }} /></span></span></div>)}<p className="qp-muted" style={{ fontSize: 12.5, marginTop: 8 }}>Finding what led to {title}…</p></div>;
  if (!t || !t.items.length) return <p className="qp-note">Wikipedia doesn't list the earlier pieces for this one.</p>;
  return <ol className="wkq-tl" data-testid="wiki-timeline">
    {t.items.map((i, k) => <li key={i.title}>
      <span className="wkq-tl-year">{yearText(i.year)}</span><span className="wkq-tl-dot" aria-hidden />
      <button type="button" onClick={() => onOpen(i.title, k)} data-testid="wiki-led-open">
        <span className="wkq-tl-pic"><WikiPic src={i.image} title={i.title} /></span>
        <span className="wkq-tl-text"><b>{i.title}</b><small>{i.why}</small></span>
      </button>
    </li>)}
    {t.year !== null && <li><span className="wkq-tl-year">{yearText(t.year)}</span><span className="wkq-tl-dot" aria-hidden /><div style={{ padding: "16px 4px", fontSize: 14.5, fontWeight: 600, color: "var(--q-strong)" }}>{t.title}</div></li>}
  </ol>;
}

/** The screen's size, kept current, for laying out pages. */
function useScreen() {
  const [size, setSize] = useState(() => ({ w: typeof window === "undefined" ? 390 : window.innerWidth, h: typeof window === "undefined" ? 844 : window.innerHeight }));
  useEffect(() => { const on = () => setSize({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return size;
}

function PageBlocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => b.kind === "h" ? <h3 key={i} dangerouslySetInnerHTML={{ __html: b.html }} />
    : b.kind === "img" ? <figure key={i}><img src={b.src} alt={b.caption || ""} loading="lazy" referrerPolicy="no-referrer" draggable={false} />{b.caption && <figcaption>{b.caption}</figcaption>}</figure>
    : b.kind === "li" ? <ul key={i}><li dangerouslySetInnerHTML={{ __html: b.html }} /></ul>
    : <p key={i} dangerouslySetInnerHTML={{ __html: b.html }} />)}</>;
}

/** Drawn on the page itself (over the swipe screen and its controls), not inside the card. */
const toPage = (el: ReactNode) => (typeof document !== "undefined" ? createPortal(el, document.body) : el);

/** One piece of What led to this, read without leaving the list: its photo, year, title, why, the opening, the
 *  whole article if you want it, and What led to *it*. Swipe up for the next piece, down for the one before. */
function LedItem({ item, n, of, full, onFull, onPrev, onNext, onDeeper }: {
  item: { title: string; year: number; why: string; image?: string }; n: number; of: number; full: boolean;
  onFull: () => void; onPrev: (() => void) | null; onNext: (() => void) | null; onDeeper: () => void;
}) {
  const [blocks, setBlocks] = useState<Block[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setBlocks(undefined);
    void loadArticle(item.title, item.image).then((b) => { if (live) setBlocks(b); });
    return () => { live = false; };
  }, [item.title, item.image]);
  const start = useRef<{ y: number; x: number } | null>(null);
  const noLinks = (e: ReactMouseEvent) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); };
  const opening = blocks?.find((b) => b.kind === "p");
  if (full) return <div className="wkq-led-scroll" onClick={noLinks}><div className="wkq-led-inner">
    <p className="wkq-from">{yearText(item.year)} · {n} of {of}</p>
    <h2 className="wkq-title" style={{ WebkitLineClamp: "unset", margin: "4px 0 12px" }}>{item.title}</h2>
    <span className="wkq-art-pic"><WikiPic src={item.image} title={item.title} eager /></span>
    <div className="wk-text">{blocks === undefined ? <p className="qp-muted" style={{ display: "flex", alignItems: "center", gap: 8 }}><Loader2 size={16} className="animate-spin" />Loading the whole article…</p>
      : blocks && blocks.length ? <PageBlocks blocks={blocks} /> : <p>{item.why}</p>}</div>
    <p className="qp-muted" style={{ fontSize: 12, marginTop: 18 }}>Text from Wikipedia (CC BY-SA 4.0).</p>
    <div className="wkq-led-nav" style={{ marginTop: 14 }}>
      <QpButton onClick={onDeeper} testId="wiki-led-deeper"><History size={15} />What led to this one</QpButton>
    </div>
  </div></div>;
  return <div className="wkq-led-item" data-testid="wiki-led-item"
    onTouchStart={(e) => { const t = e.touches[0]; start.current = t ? { y: t.clientY, x: t.clientX } : null; }}
    onTouchEnd={(e) => {
      const s = start.current, t = e.changedTouches[0]; start.current = null;
      if (!s || !t) return;
      const dy = t.clientY - s.y, dx = t.clientX - s.x;
      if (Math.abs(dy) < 60 || Math.abs(dy) < Math.abs(dx)) return;
      if (dy < 0 && onNext) { tap(); onNext(); } else if (dy > 0 && onPrev) { tap(); onPrev(); }
    }}>
    <div className="wkq-hero"><WikiPic src={item.image} title={item.title} eager /></div>
    <div className="wkq-body" onClick={noLinks}>
      <p className="wkq-from">{yearText(item.year)} · {n} of {of}</p>
      <h2 className="wkq-title">{item.title}</h2>
      <p className="wkq-meta">{item.why}</p>
      <div className="wkq-sum wk-text">{opening && opening.kind === "p" ? <p dangerouslySetInnerHTML={{ __html: opening.html }} /> : blocks === undefined ? <p className="qp-muted">Loading…</p> : null}</div>
      <div className="wkq-row">
        <QpButton kind="main" onClick={onFull} testId="wiki-led-read">Read article</QpButton>
        <QpButton onClick={onDeeper} testId="wiki-led-deeper"><History size={15} />What led to this one</QpButton>
      </div>
      <div className="wkq-led-nav">
        <span><QpButton onClick={() => onPrev?.()} disabled={!onPrev} testId="wiki-led-prev"><ChevronUp size={15} />Previous</QpButton></span>
        <span><QpButton onClick={() => onNext?.()} disabled={!onNext} testId="wiki-led-next">Next<ChevronUp size={15} style={{ transform: "rotate(180deg)" }} /></QpButton></span>
      </div>
      <p className="wkq-foot">{onNext ? `Swipe up for the next piece · ${n} of ${of}` : `${n} of ${of}`}</p>
    </div>
  </div>;
}

/**
 * What led to this, as its own screen over everything (the owner, Jan 2, 2027: "I can't go back and see the next
 * article it just goes away"). The list, oldest first; tap one to read it here, then Back to What led to this (where
 * you were in the list), or swipe to the next and previous piece; What led to this one opens that piece's own
 * timeline, with the chain on top to go back up. One close button leaves it all, back to where you were.
 */
function LedTo({ root, start = null, onClose }: { root: string; start?: number | null; onClose: () => void }) {
  type Level = { title: string; at: number | null; full: boolean };
  const [levels, setLevels] = useState<Level[]>([{ title: root, at: start, full: false }]);
  const lv = levels[levels.length - 1];
  const t = useTimeline(lv.title, true);
  const scroller = useRef<HTMLDivElement>(null);
  const kept = useRef(new Map<string, number>());
  const set = (patch: Partial<Level>) => setLevels((ls) => [...ls.slice(0, -1), { ...ls[ls.length - 1], ...patch }]);
  const listKey = `${levels.length}:${lv.title}`;
  useEffect(() => {
    if (lv.at === null && scroller.current) scroller.current.scrollTop = kept.current.get(listKey) ?? 0;
  }, [lv.at, listKey, t]);
  const open = (k: number) => { if (scroller.current) kept.current.set(listKey, scroller.current.scrollTop); tap(); set({ at: k, full: false }); };
  const back = () => {
    tap();
    if (lv.full) set({ full: false });
    else if (lv.at !== null) set({ at: null });
    else if (levels.length > 1) setLevels((ls) => ls.slice(0, -1));
    else onClose();
  };
  const items = t?.items ?? [];
  const item = lv.at !== null ? items[lv.at] : undefined;
  const backLabel = lv.full ? (item?.title ?? "Back") : lv.at !== null ? "Back to What led to this" : levels.length > 1 ? levels[levels.length - 2].title : "";
  return toPage(<div className="qp wkq-led-page" role="dialog" aria-modal="true" aria-label="What led to this" data-testid="wiki-led-sheet"
    onClick={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
    <div className="wkq-led-head">
      {backLabel ? <button type="button" className="wkq-led-back" onClick={back} data-testid="wiki-led-back"><ChevronLeft size={20} aria-hidden /><span>{backLabel}</span></button> : <span style={{ width: 44 }} />}
      <h2>{lv.at === null ? "What led to this" : item ? `${lv.at + 1} of ${items.length}` : ""}</h2>
      <button type="button" className="qp-icon-btn" onClick={() => { tap(); onClose(); }} aria-label="Close What led to this" data-testid="wiki-led-close"><X size={20} /></button>
    </div>
    {levels.length > 1 && <nav className="wkq-led-crumbs" aria-label="Where you are">
      {levels.map((l, i) => i < levels.length - 1
        ? <span key={i}><button type="button" onClick={() => { tap(); setLevels((ls) => ls.slice(0, i + 1).map((x, j) => (j === i ? { ...x, full: false } : x))); }}>{l.title}</button> ›</span>
        : <b key={i}>{l.title}</b>)}
    </nav>}
    {lv.at !== null && item
      ? <LedItem key={`${listKey}:${lv.at}`} item={item} n={lv.at + 1} of={items.length} full={lv.full} onFull={() => set({ full: true })}
          onPrev={lv.at > 0 ? () => set({ at: lv.at! - 1, full: false }) : null}
          onNext={lv.at < items.length - 1 ? () => set({ at: lv.at! + 1, full: false }) : null}
          onDeeper={() => { tap(); setLevels((ls) => [...ls, { title: item.title, at: null, full: false }]); }} />
      : <div className="wkq-led-scroll" ref={scroller}><div className="wkq-led-inner">
          <p className="qp-sub" style={{ margin: "0 0 12px" }}>The pieces that came before {lv.title}, oldest first. Tap one to read it; you can come back here and read the next.</p>
          <TimelineList title={lv.title} onOpen={(_, k) => open(k)} />
        </div></div>}
  </div>);
}

/** The whole article, in the To Do look, with What led to this at the end. Links open that article next. */
function ArticleSheet({ c, blocks, onClose, onLink, onSave, saved, onShare }: {
  c: WikiCard; blocks: Block[] | null | undefined; onClose: () => void; onLink: (title: string) => void;
  onSave: () => void; saved: boolean; onShare: () => void;
}) {
  const onTap = (e: ReactMouseEvent) => {
    const a = (e.target as HTMLElement).closest("a[data-wiki]");
    if (a) { e.preventDefault(); e.stopPropagation(); tap(); onClose(); onLink(a.getAttribute("data-wiki") || ""); }
  };
  const [ledAt, setLedAt] = useState<number | null>(null);
  // On the page itself, so it sits over the swipe screen's X and top buttons (they showed through before).
  return toPage(<div className="qp" onClick={(e) => e.stopPropagation()}><QpSheet title={c.title} onClose={onClose} testId="wiki-article">
    {c.description && <p className="qp-sub" style={{ marginTop: -6 }}>{c.description.charAt(0).toUpperCase() + c.description.slice(1)}</p>}
    <div onClick={onTap} className="wk-text" style={{ marginTop: 12 }}>
      <span className="wkq-art-pic"><WikiPic src={c.image} title={c.title} eager /></span>
      {blocks === undefined ? <p className="qp-muted" style={{ display: "flex", alignItems: "center", gap: 8 }}><Loader2 size={16} className="animate-spin" />Loading the whole article…</p>
        : blocks && blocks.length > 0 ? <PageBlocks blocks={blocks} />
        : <p>{c.extract}</p>}
    </div>
    <QpSection title="What led to this"><TimelineList title={c.title} onOpen={(_, k) => setLedAt(k)} /></QpSection>
    <p className="qp-muted" style={{ fontSize: 12, marginTop: 18 }}>Text from Wikipedia (CC BY-SA 4.0).</p>
    <div className="wkq-row" style={{ marginTop: 12 }}>
      <QpButton kind="main" onClick={onClose}>Done</QpButton>
      <QpButton onClick={onSave}><Bookmark size={15} fill={saved ? "currentColor" : "none"} />{saved ? "Saved" : "Save for later"}</QpButton>
      <QpButton onClick={onShare}><Share2 size={15} />Share</QpButton>
    </div>
  </QpSheet>{ledAt !== null && <LedTo root={c.title} start={ledAt} onClose={() => setLedAt(null)} />}</div>);
}

/**
 * One swipe card, like a recipe page (the owner, Jan 1, 2027: "1 like one"): the article's real photo on top, then
 * where it came from, the title, reading time and tags, the opening, Read article and Save for later, like,
 * comments, share and Not for me, and What led to this. Links in the opening open that article as the next card.
 */
function Card({ c, liked, saved, stats, active, near, n, of, onLike, onSave, onComment, onShare, onNope, onLink, onPage }: {
  c: WikiCard; liked: boolean; saved: boolean; stats?: Stats; active: boolean; near: boolean; n: number; of: number;
  onLike: () => void; onSave: () => void; onComment: () => void; onShare: () => void; onNope: () => void; onLink: (title: string) => void; onPage: (page: number, of: number) => void;
}) {
  const [burst, setBurst] = useState(0);
  const [blocks, setBlocks] = useState<Block[] | null | undefined>(undefined);
  const [reading, setReading] = useState(false);
  const [led, setLed] = useState(false);
  const lastTap = useRef(0);
  useScreen();
  const timeline = useTimeline(c.title, active);

  useEffect(() => {
    if (!(active || near) || blocks !== undefined) return;
    let live = true;
    void loadArticle(c.title, c.image).then((b) => { if (live) setBlocks(b); });
    return () => { live = false; };
  }, [active, near, c.title, c.image, blocks]);

  const tall = !!c.image && (c.imageH ?? 0) > (c.imageW ?? 1) * 1.05;
  const count = useMemo(() => (blocks?.length ? paginate(blocks, 600, 600).length : 1), [blocks]);
  const tapped = (e: ReactMouseEvent) => {
    const a = (e.target as HTMLElement).closest("a[data-wiki]");
    if (a) { e.preventDefault(); e.stopPropagation(); tap(); onLink(a.getAttribute("data-wiki") || ""); return; }
    const t = Date.now();
    if (t - lastTap.current < 300) { if (!liked) onLike(); setBurst((b) => b + 1); lastTap.current = 0; }
    else lastTap.current = t;
  };
  const openReader = () => { setReading(true); onPage(1, Math.max(2, count)); };
  const from = c.linkedFrom ? `From ${c.linkedFrom}` : c.from === c.title ? "Your pick" : c.lane === "seed" && c.from ? `Because you read ${subLabel(c.from)}` : c.lane === "search" && c.from ? `From your search: ${c.from}` : c.lane === "topic" && c.from ? `Picked for you · ${TOPICS.find((t) => t.id === c.from)?.label ?? ""}` : laneLabel[c.lane];
  const opening = blocks?.[0]?.kind === "p" ? blocks[0].html : "";
  const tag = c.description ? c.description.charAt(0).toUpperCase() + c.description.slice(1) : "";
  const stop = (f: () => void) => (e: ReactMouseEvent) => { e.stopPropagation(); f(); };

  return <div className="qp wkq-card" onClick={tapped} data-testid="wiki-card">
    <div className="wkq-hero"><WikiPic src={c.image} title={c.title} eager={active} style={tall ? { objectPosition: "center 20%" } : undefined} /></div>
    {burst > 0 && <Heart key={burst} aria-hidden className="pointer-events-none absolute left-1/2 top-[30%] z-20 h-24 w-24 -translate-x-1/2 -translate-y-1/2 animate-[wvpop_.8s_ease-out_forwards] fill-[#e03e3e] text-[#e03e3e] drop-shadow-xl" />}
    <div className="wkq-body">
      <p className="wkq-from">{from}</p>
      <h2 className="wkq-title">{c.title}</h2>
      <p className="wkq-meta"><span><Clock size={13} aria-hidden />{minutesOf(c, blocks)} min</span>{tag && <QpTag>{tag.length > 34 ? `${tag.slice(0, 33)}…` : tag}</QpTag>}{count > 1 && <QpTag>{count} sections</QpTag>}</p>
      <div className="wkq-sum wk-text">{opening ? <p dangerouslySetInnerHTML={{ __html: opening }} /> : <p>{c.extract.replace(/\n/g, " ")}</p>}</div>
      <div className="wkq-row" style={{ marginTop: 2 }}>
        <span onClick={stop(openReader)}><QpButton kind="main" testId="wiki-read-more">Read article</QpButton></span>
        <span onClick={stop(onSave)}><QpButton testId="wiki-save"><Bookmark size={15} fill={saved ? "currentColor" : "none"} />{saved ? "Saved" : "Save for later"}</QpButton></span>
      </div>
      <div className="wkq-acts">
        <button type="button" className="wkq-act" aria-pressed={liked} aria-label={liked ? "Unlike" : "Like"} onClick={stop(onLike)} data-testid="wiki-like"><Heart size={16} fill={liked ? "#e03e3e" : "none"} color={liked ? "#e03e3e" : "currentColor"} />{short(stats?.likes ?? 0)}</button>
        <button type="button" className="wkq-act" aria-label="Comments" onClick={stop(onComment)}><MessageCircle size={16} />{short(stats?.comments ?? 0)}</button>
        <button type="button" className="wkq-act" aria-label="Share" onClick={stop(onShare)}><Share2 size={15} /></button>
        <button type="button" className="wkq-act" aria-label="Not for me" onClick={stop(onNope)}><EyeOff size={15} /></button>
      </div>
      <button type="button" className="wkq-led" onClick={stop(() => setLed(true))} data-testid="wiki-led">
        <History size={18} aria-hidden />
        <span><b>What led to this</b><small>{timeline === undefined ? "The pieces that came before" : timeline?.items.length ? timeline.items.slice(0, 3).map((i) => i.title).join(" · ") : "The pieces that came before"}</small></span>
        <ChevronRight size={16} aria-hidden />
      </button>
      <p className="wkq-foot">{n < of ? `Swipe up for the next article · ${n} of ${of}` : `${n} of ${of}`}</p>
    </div>
    {reading && <ArticleSheet c={c} blocks={blocks} onClose={() => setReading(false)} onLink={onLink} onSave={onSave} saved={saved} onShare={onShare} />}
    {led && <LedTo root={c.title} onClose={() => setLed(false)} />}
  </div>;
}

/** A search box with title suggestions as you type. Enter searches (a swipe feed of results); a suggestion opens
 *  that article's feed. */
/** How the feed works, shown until they've used it a while: the moves, plainly. */
function HowItWorks() {
  const [open, setOpen] = useState(false);
  const rows: [string, string][] = [
    ["Swipe up", "Next article. Swipe down to go back."],
    ["Double-tap", "Like it. Save for later keeps it."],
    ["Tap a link", "Opens that article next, right after this one."],
    ["What led to this", "The earlier pieces behind the article, oldest first."],
    ["Not for me", "Shows you less like it."],
    ["Just read", "The longer you stay on something, the more like it you'll get."],
  ];
  return <div className="qp-card" style={{ marginTop: 14, padding: 0 }} data-testid="wiki-how">
    <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="qp-row" style={{ padding: "8px 12px", fontWeight: 600, color: "var(--q-strong)" }}><span className="qp-row-main">How it works</span><ChevronUp size={16} style={{ transform: open ? "none" : "rotate(180deg)" }} /></button>
    {open && <dl style={{ margin: 0, padding: "4px 12px 12px", display: "grid", gap: 6 }}>{rows.map(([k, v]) => <div key={k} style={{ display: "flex", gap: 8, fontSize: 13 }}><dt style={{ width: 96, flex: "none", fontWeight: 600, color: "var(--q-strong)" }}>{k}</dt><dd style={{ margin: 0, color: "var(--q-muted)" }}>{v}</dd></div>)}</dl>}
  </div>;
}

function SearchBox({ onSearch, onPick, autoFocus = false }: { onSearch: (q: string) => void; onPick: (title: string, typed: string) => void; dark?: boolean; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const [hints, setHints] = useState<string[]>([]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHints([]); return; }
    let live = true;
    const t = window.setTimeout(() => { void getJson(suggestUrl(term)).then((j) => { if (live) setHints(suggestions(j)); }); }, 220);
    return () => { live = false; window.clearTimeout(t); };
  }, [q]);
  const go = () => { const term = q.trim(); if (term) { setHints([]); onSearch(term); } };
  return <div style={{ position: "relative" }}>
    <form onSubmit={(e) => { e.preventDefault(); go(); }}>
      <label className="rcp-search" style={{ marginTop: 0 }}><Search size={16} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus} enterKeyHint="search" placeholder="Search any article" aria-label="Search Wikipedia" data-testid="wiki-search" /></label>
    </form>
    {hints.length > 0 && <div className="qp-card" style={{ marginTop: 6, padding: 0 }} data-testid="wiki-suggestions">
      <div className="qp-list">
        <QpRow title={<b>Swipe through "{q.trim()}"</b>} start={<Search size={15} />} onClick={go} />
        {hints.map((h) => <QpRow key={h} title={h} start={<Thumb s={{ title: h }} className="" />} onClick={() => { setHints([]); onPick(h, q.trim()); }} />)}
      </div>
    </div>}
  </div>;
}

/** Today's front page from Wikipedia's featured feed (today's, or yesterday's while today's isn't out yet). */
function useFront(matureOff: boolean): FrontPage | null | undefined {
  const [front, setFront] = useState<FrontPage | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void (async () => {
      const d = new Date();
      let json = await getJson(trendUrl(d));
      if (!json?.tfa && !json?.mostread) json = await getJson(trendUrl(new Date(d.getTime() - 86_400_000)));
      if (live) setFront(json ? frontPage(json, matureOff) : null);
    })();
    return () => { live = false; };
  }, [matureOff]);
  return front;
}
const views = (n?: number) => (!n ? "" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M reads` : n >= 1e3 ? `${Math.round(n / 1e3)}K reads` : `${n} reads`);
const bigPicture = (s: Pick<FrontStory, "image" | "imageW" | "imageH">) => !!s.image && (s.imageW ?? 0) >= 520 && (s.imageH ?? 0) <= (s.imageW ?? 0) * 1.1;
function Thumb({ s, className }: { s: { title: string; image?: string }; className: string }) {
  return <span className={`rcp-thumb ${className}`} style={{ position: "relative", display: "block" }}><WikiPic src={s.image} title={s.title} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", fontSize: 16 }} /></span>;
}

/** Pictures and descriptions for the Saved and Liked shelves: a liked article only keeps its title, and a saved
 *  one may have been saved before it had a picture. Asked of Wikipedia 20 at a time, kept while the page is open. */
const shelfCache: Record<string, { image?: string; description?: string }> = {};
function useShelfInfo(titles: string[]) {
  const [info, setInfo] = useState<Record<string, { image?: string; description?: string }>>(() => ({ ...shelfCache }));
  const want = titles.slice(-120).filter((t) => !(t in shelfCache));
  const key = want.join("|");
  useEffect(() => {
    if (!want.length) return;
    let gone = false;
    const batches: string[][] = [];
    for (let i = 0; i < want.length; i += 20) batches.push(want.slice(i, i + 20));
    void Promise.all(batches.map((b) => fetch(titlesUrl(b)).then((r) => (r.ok ? r.json() : null)).then((j) => { const got = shelfInfo(j); for (const t of b) shelfCache[t] = got[t] ?? {}; }).catch(() => {})))
      .then(() => { if (!gone) setInfo({ ...shelfCache }); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return info;
}

export default function WikiFeed({ say, token, student = false, userId }: Props) {
  const { profile, setProfile, ref, auth } = useProfile(token, userId, student);
  const onSearched = useCallback((q: string, top: string | null) => setProfile((p) => learnSearch(p ?? newProfile(), q, top)), [setProfile]);
  const { cards, more, mode, setMode, insertLinked, error: feedError } = useFeed(ref, student, onSearched);
  const front = useFront(!student && !!profile?.matureOff);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [commenting, setCommenting] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [picks, setPicks] = useState<string[]>([]);
  const [subPicks, setSubPicks] = useState<string[]>([]);
  const [step, setStep] = useState<1 | 2>(1);
  const [tab, setTab] = useState<"saved" | "liked">("saved");
  const [homeTab, setHomeTab] = useState<"you" | "subjects" | "saved" | "history">("you");
  const feedRef = useRef<SwipeFeedHandle>(null);
  const shownAt = useRef<{ i: number; t: number }>({ i: -1, t: 0 });
  const acted = useRef(new Set<string>());

  const signal = useCallback((c: Pick<WikiCard, "title" | "lane" | "from">, s: Signal) => setProfile((p) => learn(p ?? newProfile(), c, s)), [setProfile]);

  // How long each card stayed is the strongest signal of all: learned when you move on (unless you already did
  // something with it, which says more).
  const leave = useCallback(() => {
    const { i, t } = shownAt.current;
    const c = cards[i];
    if (c && t && !acted.current.has(c.title)) signal(c, dwellSignal((Date.now() - t) / 1000, (c.extract?.length ?? 0) + (c.description?.length ?? 0) + 120));
  }, [cards, signal]);
  const visited = useRef(new Set<string>());
  const onIndex = (i: number) => {
    if (searching) return;
    leave();
    // Swiping back to a card you already passed is like re-watching: it counts as real interest.
    const back = cards[i];
    if (back && i < shownAt.current.i && visited.current.has(back.title) && !acted.current.has(back.title)) signal(back, "dwell");
    if (back) visited.current.add(back.title);
    shownAt.current = { i, t: Date.now() };
    setIndex(i);
    const c = cards[i];
    if (c) setProfile((p) => markSeen(p ?? newProfile(), [c.title]));
  };
  useEffect(() => {
    if (!open) return;
    const titles = cards.map((c) => c.title).filter((t) => !stats[t]).slice(-30);
    if (!titles.length || !auth) return;
    void fetch(`${API_BASE}/api/wiki/stats?titles=${encodeURIComponent(titles.join("|"))}`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).then((b) => b?.stats && setStats((s) => ({ ...s, ...b.stats }))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards.length, open, auth]);

  // The first card arrives after the loading screen: start its clock then.
  const firstTitle = cards[0]?.title;
  useEffect(() => {
    if (!open || !firstTitle || index !== 0) return;
    shownAt.current = { i: 0, t: Date.now() };
    setProfile((p) => markSeen(p ?? newProfile(), [firstTitle]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstTitle, open]);

  /** Opens the feed in a mode (For you, a search, a subject, a topic), from the top. */
  const openFeed = (m: FeedMode) => {
    leave();
    shownAt.current = { i: -1, t: 0 };
    setIndex(0); setSearching(false); setOpen(true);
    if (modeKey(m) !== modeKey(mode) || !cards.length) setMode(m);
  };
  const searchFor = (q: string) => openFeed({ kind: "search", q });
  const pickTitle = (title: string, typed: string) => { setProfile((p) => learnSearch(p ?? newProfile(), typed || title, title)); openFeed({ kind: "focus", title }); };
  const openTopic = (id: string) => { setProfile((p) => { const q = p ?? newProfile(); return { ...q, topics: { ...q.topics, [id]: Math.min(20, (q.topics[id] || 0) + 2) }, updatedAt: Date.now() }; }); openFeed({ kind: "topic", id }); };
  const close = () => { leave(); shownAt.current = { i: -1, t: 0 }; setOpen(false); };
  const react = (title: string, kind: "like" | "unlike" | "share") => {
    if (!auth) return;
    void fetch(`${API_BASE}/api/wiki/react`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ title, kind }) }).then((r) => (r.ok ? r.json() : null)).then((b) => b && setStats((s) => ({ ...s, [title]: b }))).catch(() => {});
  };
  const like = (c: WikiCard) => {
    const isLiked = profile?.liked.includes(c.title);
    acted.current.add(c.title);
    if (isLiked) { setProfile((p) => unlike(p ?? newProfile(), c.title)); react(c.title, "unlike"); }
    else { signal(c, "like"); react(c.title, "like"); tap(); }
    setStats((s) => { const x = s[c.title] ?? { likes: 0, comments: 0, shares: 0 }; return { ...s, [c.title]: { ...x, likes: Math.max(0, x.likes + (isLiked ? -1 : 1)) } }; });
  };
  const save = (c: WikiCard) => {
    const was = profile?.saved.some((s) => s.title === c.title);
    acted.current.add(c.title);
    setProfile((p) => { const q = toggleSave(p ?? newProfile(), c); return was ? q : learn(q, c, "save"); });
    tap(); say(was ? "Removed from saved." : "Saved. Find it under Saved.");
  };
  const share = async (c: Pick<WikiCard, "title" | "url" | "lane" | "from" | "description">) => {
    acted.current.add(c.title);
    const url = c.url || pageUrl(c.title);
    try {
      if (navigator.share) await navigator.share({ title: c.title, text: c.description ? `${c.title}: ${c.description}` : c.title, url });
      else { await navigator.clipboard.writeText(url); say("Link copied."); }
      signal(c, "share"); react(c.title, "share");
    } catch { /* closed the share sheet */ }
  };
  // Reading on into an article says a lot: turning to page 2 counts like opening it, page 4 like staying a while.
  const depth = useRef(new Map<string, number>());
  const onPage = (c: WikiCard, page: number) => {
    const was = depth.current.get(c.title) ?? 0;
    if (page <= was) return;
    depth.current.set(c.title, page);
    if (was < 1 && page >= 1) signal(c, "open");
    if (was < 3 && page >= 3) signal(c, "dwell");
  };
  const openLink = async (c: WikiCard, title: string) => {
    if (!title || title === c.title) return;
    signal(c, "link");
    const insertAt = await insertLinked(c.title, title);
    if (insertAt !== null) window.setTimeout(() => feedRef.current?.goTo(insertAt), 60);
    else say(student ? "That article isn't available here." : "Couldn't open that one. Check your connection.");
  };
  const nope = (c: WikiCard) => { acted.current.add(c.title); signal(c, "nope"); say("Got it, less like that."); feedRef.current?.next(); };

  const fromCard = (title: string): WikiCard => cards.find((c) => c.title === title) ?? { title, description: "", extract: "", url: pageUrl(title), lane: "explore" };
  const pages: ReactNode[] = cards.map((c, i) => <Card key={c.title} c={c} n={i + 1} of={cards.length} active={i === index} near={Math.abs(i - index) === 1} liked={!!profile?.liked.includes(c.title)} saved={!!profile?.saved.some((s) => s.title === c.title)} stats={stats[c.title]}
    onLike={() => like(c)} onSave={() => save(c)} onComment={() => setCommenting(c.title)} onShare={() => void share(c)} onNope={() => nope(c)} onLink={(t) => void openLink(c, t)} onPage={(pg) => onPage(c, pg)} />);
  if (open && !cards.length) {
    pages.push(feedError ? (
      <div key="error" className="qp wkq-card" style={{ alignItems: "center", justifyContent: "center", gap: 10, padding: 24, textAlign: "center" }}>
        <p style={{ fontWeight: 600, color: "var(--q-strong)", fontSize: 16 }}>Couldn't load Wikipedia right now</p>
        <p className="qp-muted">Check your connection and try again.</p>
        <QpButton kind="main" onClick={() => void more(8)}>Try again</QpButton>
      </div>
    ) : (
      <div key="loading" className="qp wkq-card" style={{ alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, color: "var(--q-muted)" }}><Loader2 className="animate-spin" size={20} />{mode.kind === "search" ? `Finding "${mode.q}"…` : "Finding articles for you…"}</div>
    ));
  }

  const onboarding = !profile || (profile.n === 0 && !Object.keys(profile.topics).length && !profile.seeds.length);
  const shelf = useShelfInfo(tab === "saved" ? (profile?.saved ?? []).map((x) => x.title) : (profile?.liked ?? []));
  const list = (tab === "saved" ? [...(profile?.saved ?? [])].reverse() : [...(profile?.liked ?? [])].reverse().map((t) => ({ title: t, description: "", image: undefined as string | undefined })))
    .map((x) => ({ ...x, image: x.image || shelf[x.title]?.image, description: x.description || shelf[x.title]?.description || "" }));
  const recent = [...(profile?.searches ?? [])].sort((a, b) => b.at - a.at).slice(0, 8);
  const modeLabel = mode.kind === "you" ? "For you" : mode.kind === "search" ? mode.q : mode.kind === "focus" ? subLabel(mode.title) : TOPICS.find((t) => t.id === mode.id)?.label ?? "Topic";

  const top = <div className="flex max-w-[calc(100vw-5rem)] items-center gap-2">
    <button type="button" onClick={() => openFeed({ kind: "you" })} aria-pressed={mode.kind === "you"} className={`min-h-10 shrink-0 rounded-full px-3.5 text-[13.5px] font-semibold shadow ${mode.kind === "you" ? "bg-white text-[#191919]" : "bg-white/80 text-[#37352f]"}`}>For you</button>
    {mode.kind !== "you" && <span className="inline-flex min-h-10 min-w-0 items-center gap-1 rounded-full bg-white py-0 pl-3.5 pr-1 text-[13.5px] font-semibold text-[#191919] shadow">
      <span className="truncate">{modeLabel}</span>
      <button type="button" onClick={() => openFeed({ kind: "you" })} aria-label="Back to For you" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5"><X size={15} /></button>
    </span>}
    <button type="button" onClick={() => setSearching(true)} aria-label="Search" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#37352f] shadow" data-testid="wiki-feed-search"><Search size={18} /></button>
  </div>;

  timelineToken.current = token ?? null;
  const readLately = [...(profile?.seen ?? [])].reverse().slice(0, 30);
  const lately = useShelfInfo(readLately);
  const gridCards = front ? [...front.mostRead.slice(0, 8)] : [];
  const topicChip = (id: string, label: string) => <button key={id} type="button" className="qp-chip" onClick={() => openTopic(id)}>{label}</button>;

  return <QpPage testId="wiki-feed" className="rcp wkq-home">
    <style>{TEXT_CSS}</style>
    <style>{"@keyframes wvpop{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}25%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}70%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-70%) scale(.9)}}"}</style>
    {/* The Recipes plugin's look (the owner, Jan 1, 2027: "look at the recipe plugin and match that theme/style"). */}
    <QpHead title="Wikipedia Feed" sub="Every article, one swipe at a time"
      actions={!onboarding ? <QpButton kind="main" onClick={() => openFeed({ kind: "you" })} testId="wiki-open">{cards.length && mode.kind === "you" ? "Keep swiping" : "Swipe"}</QpButton> : undefined} />
    <QpTabs value={homeTab} onChange={setHomeTab} label="Wikipedia" tabs={[
      { id: "you", label: "For you", testId: "wiki-tab-you" }, { id: "subjects", label: "Subjects", testId: "wiki-tab-subjects" },
      { id: "saved", label: "Saved", count: profile?.saved.length || undefined, testId: "wiki-tab-saved" }, { id: "history", label: "History", testId: "wiki-tab-history" }]} />

    {homeTab === "you" && <>
      {onboarding ? (step === 1 ? <div>
        <p style={{ fontWeight: 600, color: "var(--q-strong)", margin: "0 0 10px" }}>What are you into? Pick a few.</p>
        <div className="qp-chips" style={{ flexWrap: "wrap" }}>{TOPICS.map((t) => { const on = picks.includes(t.id); return <button key={t.id} type="button" className="qp-chip" aria-pressed={on} onClick={() => setPicks((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}>{t.label}</button>; })}</div>
        <div className="rcp-row-btns" style={{ marginTop: 16 }}>
          <QpButton kind="main" disabled={!picks.length} onClick={() => setStep(2)} testId="wiki-next">{picks.length ? "Next" : "Pick at least one"}</QpButton>
          <QpButton kind="plain" onClick={() => { setProfile(newProfile([])); openFeed({ kind: "you" }); }}>Surprise me</QpButton>
        </div>
      </div> : <div>
        <p style={{ fontWeight: 600, color: "var(--q-strong)", margin: "0 0 4px" }}>Now get specific. What in these?</p>
        {picks.map((id) => <QpSection key={id} title={TOPICS.find((t) => t.id === id)?.label}>
          <div className="qp-chips" style={{ flexWrap: "wrap" }}>{(SUBTOPICS[id as keyof typeof SUBTOPICS] ?? []).map((title) => { const on = subPicks.includes(title); return <button key={title} type="button" className="qp-chip" aria-pressed={on} onClick={() => setSubPicks((p) => (on ? p.filter((x) => x !== title) : [...p, title]))}>{subLabel(title)}</button>; })}</div>
        </QpSection>)}
        <div className="rcp-row-btns" style={{ marginTop: 16 }}>
          <QpButton kind="main" onClick={() => { setProfile(newProfile(picks, Date.now(), subPicks)); openFeed({ kind: "you" }); }} testId="wiki-start"><Play size={14} fill="currentColor" />Start swiping</QpButton>
          <QpButton kind="plain" onClick={() => setStep(1)}>Back</QpButton>
        </div>
      </div>) : <>
        <SearchBox onSearch={searchFor} onPick={pickTitle} />
        <div className="rcp-chips"><div className="qp-chips is-scroll" style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none" }}>
          <button type="button" className="qp-chip" aria-pressed="true" onClick={() => openFeed({ kind: "you" })}>All</button>
          {recent.slice(0, 3).map((r) => <button key={`s:${r.q}`} type="button" className="qp-chip" onClick={() => searchFor(r.q)}>{r.q}</button>)}
          {TOPICS.slice(0, 8).map((t) => topicChip(t.id, t.label))}
        </div></div>
      </>}

      {front === undefined ? <div className="rcp-grid" aria-busy="true">{[0, 1, 2, 3].map((i) => <span key={i} className="rcp-card"><span className="rcp-card-pic" /></span>)}</div>
        : front && <>
          {gridCards.length > 0 && <div className="rcp-grid" data-testid="wiki-most-read">
            {gridCards.map((m) => <button key={m.title} type="button" className="rcp-card" onClick={() => openFeed({ kind: "focus", title: m.title })}>
              <span className="rcp-card-pic"><WikiPic src={m.image} title={m.title} /></span>
              <span className="rcp-card-title">{m.title}</span>
              <span className="rcp-card-meta">{[m.description ? m.description.charAt(0).toUpperCase() + m.description.slice(1) : "", views(m.views)].filter(Boolean).join(" · ") || "Most read today"}</span>
            </button>)}
          </div>}
          {front.featured && <button type="button" className="rcp-linkcard" onClick={() => openFeed({ kind: "focus", title: front.featured!.title })} data-testid="wiki-featured">
            <Thumb s={front.featured} className="" />
            <span><b>Today's featured article</b><span>{front.featured.title}</span></span>
            <ChevronRight size={16} color="var(--q-faint)" aria-hidden />
          </button>}
          {front.onThisDay.length > 0 && <QpSection title="On this day" testId="wiki-on-this-day"><div className="qp-card is-tight"><div className="qp-list">
            {front.onThisDay.slice(0, 5).map((e) => <QpRow key={`${e.year}${e.title}`} title={e.text} sub={String(e.year)} start={<Thumb s={e} className="" />} onClick={() => openFeed({ kind: "focus", title: e.title })} />)}
          </div></div></QpSection>}
        </>}

      {readLately.length > 0 && <QpSection title="Read lately"><div className="qp-card is-tight"><div className="qp-list">
        {readLately.slice(0, 5).map((t) => <QpRow key={t} title={t} sub={lately[t]?.description ? lately[t]!.description!.charAt(0).toUpperCase() + lately[t]!.description!.slice(1) : "Read"} start={<Thumb s={{ title: t, image: lately[t]?.image }} className="" />} onClick={() => openFeed({ kind: "focus", title: t })} />)}
      </div></div></QpSection>}
      {(profile?.n ?? 0) < 25 && !onboarding && <HowItWorks />}
    </>}

    {homeTab === "subjects" && <div className="rcp-books" data-testid="wiki-browse">
      {TOPICS.map((t) => <button key={t.id} type="button" className="rcp-book" onClick={() => openTopic(t.id)}>
        <span className="rcp-book-pic"><WikiPic title={SUBJECT_PICS[t.id as keyof typeof SUBJECT_PICS] ?? t.label} letter={t.label} /></span>
        <span className="rcp-book-name">{t.label}</span>
        <span className="rcp-card-meta">{(SUBTOPICS[t.id as keyof typeof SUBTOPICS] ?? []).slice(0, 2).map(subLabel).join(", ")}</span>
      </button>)}
    </div>}

    {homeTab === "saved" && <>
      <div className="rcp-chips" style={{ marginTop: 0 }}><QpChips value={tab} onChange={setTab} options={[["saved", `Saved ${profile?.saved.length ?? 0}`], ["liked", `Liked ${profile?.liked.length ?? 0}`]]} label="Show" /></div>
      {!list.length ? <div style={{ marginTop: 14 }}><QpEmpty title={tab === "saved" ? "Nothing saved yet" : "Nothing liked yet"}>{tab === "saved" ? "Tap Save for later on any article to keep it here." : "Tap the heart (or double-tap an article) to like it."}</QpEmpty></div>
        : <div className="rcp-grid">
          {list.slice(0, 120).map((x) => <button key={x.title} type="button" className="rcp-card" onClick={() => openFeed({ kind: "focus", title: x.title })}>
            <span className="rcp-card-pic"><WikiPic src={x.image} title={x.title} /></span>
            <span className="rcp-card-title">{x.title}</span>
            {x.description && <span className="rcp-card-meta">{x.description.charAt(0).toUpperCase() + x.description.slice(1)}</span>}
          </button>)}
        </div>}
    </>}

    {homeTab === "history" && <>
      {recent.length > 0 && <QpSection title="Searched"><div className="qp-chips" style={{ flexWrap: "wrap" }}>{recent.map((r) => <button key={r.q} type="button" className="qp-chip" onClick={() => searchFor(r.q)}>{r.q}</button>)}</div></QpSection>}
      <QpSection title={`Read · ${(profile?.seen.length ?? 0).toLocaleString()}`}>{readLately.length ? <div className="qp-card is-tight"><div className="qp-list">
        {readLately.map((t) => <QpRow key={t} title={t} sub={lately[t]?.description || ""} start={<Thumb s={{ title: t, image: lately[t]?.image }} className="" />} onClick={() => openFeed({ kind: "focus", title: t })} />)}
      </div></div> : <QpEmpty>What you read shows up here.</QpEmpty>}</QpSection>
      {!student && profile && <QpSection><div className="qp-card"><div className="qp-row" style={{ boxShadow: "none" }}><span className="qp-row-main"><span className="qp-row-title">Filter mature topics</span></span><QpSwitch on={!profile.matureOff} label="Filter mature topics" onChange={(on) => setProfile((p) => ({ ...(p ?? newProfile()), matureOff: on ? undefined : true, updatedAt: Date.now() }))} /></div></div></QpSection>}
    </>}

    {open && <SwipeFeed key={modeKey(mode)} ref={feedRef} pages={pages} label="Arise Wiki" onClose={close} onIndex={onIndex} onNearEnd={() => void more(8)} top={top} />}
    {open && searching && <div className="qp" style={{ position: "fixed", inset: 0, zIndex: 540, background: "var(--q-bg)", padding: "max(1rem,var(--sat,env(safe-area-inset-top))) 16px 0" }} role="dialog" aria-modal="true" aria-label="Search">
      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}><p style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "var(--q-strong)" }}>Search and swipe</p><button type="button" onClick={() => setSearching(false)} aria-label="Close search" className="qp-icon-btn"><X size={18} /></button></div>
        <SearchBox autoFocus onSearch={searchFor} onPick={pickTitle} />
        {recent.length > 0 && <div className="qp-chips" style={{ flexWrap: "wrap", marginTop: 12 }}>{recent.map((r) => <button key={r.q} type="button" onClick={() => searchFor(r.q)} className="qp-chip">{r.q}</button>)}</div>}
      </div>
    </div>}
    {commenting && <Comments title={commenting} auth={auth} onClose={() => setCommenting(null)} onPosted={(n) => {
      if (n > 0) { acted.current.add(commenting); signal(fromCard(commenting), "comment"); }
      setStats((s) => { const x = s[commenting] ?? { likes: 0, comments: 0, shares: 0 }; return { ...s, [commenting]: { ...x, comments: Math.max(0, x.comments + n) } }; });
    }} />}
  </QpPage>;
}

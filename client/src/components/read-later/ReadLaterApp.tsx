// Arise Read Later (Dec 20, 2026): save articles, read them in a clean reader, highlight and review, like Pocket and
// Readwise. A premium plugin in every hub (#/pro?app=readlater, opened inside the hub by pages/ProApps.tsx). The list,
// highlights and reader settings are the person's app data ("readlater"); each article's text is kept by the server
// (server/readLater.ts) and on this device once opened, so it reads offline. Rules: shared/readLater.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, BookMarked, Check, Copy, ExternalLink, Highlighter, Link2, Loader2, Pause, Play, Plus, RefreshCw, Search, Share2, Sparkles, Square, Star, Tag, Trash2, Type, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/lib/cloudDocs";
import { preloadAiVoice, sayAI, stopAiVoice, voicePieces } from "@/lib/aiVoice";
import { API_BASE } from "@/lib/queryClient";
import { AppHead, Empty, Seg, Sheet, ago, copyText, deviceStore, newId, useToast } from "@/components/premium-kit/kit";
import {
  HIGHLIGHT_COLORS, READ_LIMITS, allTags, cleanReadLater, cleanTag, dailyReview, highlightsMarkdown, listItems, overlaps,
  type Highlight, type HighlightColor, type ListFilter, type ReadItem, type ReadLaterData, type ReaderLook,
} from "@shared/readLater";

const cache = deviceStore("readlater");
type Article = { html: string; text: string };
type View = { name: "list" } | { name: "read"; id: string } | { name: "highlights" } | { name: "review" };

async function api<T>(token: string | null, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body?.message || "That didn't work. Check your connection and try again.");
  return body as T;
}

const isNight = () => typeof document !== "undefined" && !!document.querySelector(".todo-night, .hub-night, html[data-hub-night='1']");
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export default function ReadLaterApp() {
  const { token } = useAuth();
  const { data, setData, loaded } = useAppData<ReadLaterData>("readlater", cleanReadLater);
  const [view, setView] = useState<View>({ name: "list" });
  const [adding, setAdding] = useState<"" | "link" | "text">("");
  const { say, node: toast } = useToast();
  const update = useCallback((fn: (d: ReadLaterData) => ReadLaterData) => setData((d) => cleanReadLater(fn(d))), [setData]);
  const changeItem = useCallback((id: string, fn: (i: ReadItem) => ReadItem) => update((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? fn(i) : i)) })), [update]);

  const save = useCallback(async (body: { url?: string; text?: string; title?: string }) => {
    const r = await api<{ item: ReadItem }>(token, "/api/read-later/save", { method: "POST", body: JSON.stringify(body) });
    update((d) => ({ ...d, items: [r.item, ...d.items] }));
    return r.item;
  }, [token, update]);

  // Saved from the bookmarklet or another app: #/pro?app=readlater&save=<link>.
  useEffect(() => {
    if (!token || !loaded) return;
    const q = new URLSearchParams(window.location.hash.split("?")[1] || "");
    let link = q.get("save") || "";
    if (link) { q.delete("save"); window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash.split("?")[0]}?${q.toString()}`); }
    try { link = link || sessionStorage.getItem("arise-readlater-save") || ""; sessionStorage.removeItem("arise-readlater-save"); } catch { /* none */ }
    if (!/^https?:\/\//.test(link)) return;
    if (data.items.some((i) => i.url === link)) { say("That's already in your list."); return; }
    say("Saving…");
    save({ url: link }).then((it) => say(`Saved “${it.title}”.`)).catch((e) => say(e.message));
  }, [token, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = (id: string) => {
    update((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }));
    void cache.del(id).catch(() => {});
    void api(token, `/api/read-later/article/${id}`, { method: "DELETE" }).catch(() => {});
    say("Deleted.");
  };

  const item = view.name === "read" ? data.items.find((i) => i.id === view.id) : undefined;
  return <div className="pk-root mx-auto max-w-4xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#e0583c" }} data-testid="readlater-app">
    {view.name === "read" && item
      ? <Reader item={item} look={data.look} token={token} onBack={() => setView({ name: "list" })} change={(fn) => changeItem(item.id, fn)} setLook={(look) => update((d) => ({ ...d, look }))} onDelete={() => { remove(item.id); setView({ name: "list" }); }} say={say} />
      : <>
        <AppHead icon={<BookMarked className="h-6 w-6" />} title="Read Later" sub={(() => { const n = data.items.reduce((t, i) => t + i.highlights.length, 0); return `${data.items.filter((i) => !i.archived).length} to read · ${n} highlight${n === 1 ? "" : "s"}`; })()}
          right={<><button type="button" className="pk-btn pk-primary" onClick={() => setAdding("link")} data-testid="rl-add"><Plus className="h-4 w-4" />Save a link</button></>} />
        <Seg label="Read Later pages" value={view.name as "list" | "highlights" | "review"} onChange={(v) => setView({ name: v } as View)} options={[{ id: "list", label: "My list" }, { id: "highlights", label: "Highlights" }, { id: "review", label: "Daily review" }]} />
        {view.name === "list" && <ListView data={data} loaded={loaded} open={(id) => { setView({ name: "read", id }); window.scrollTo({ top: 0 }); }} change={changeItem} remove={remove} onAdd={() => setAdding("link")} onPaste={() => setAdding("text")} />}
        {view.name === "highlights" && <HighlightsView data={data} open={(id) => setView({ name: "read", id })} say={say} />}
        {view.name === "review" && <ReviewView data={data} update={update} open={(id) => setView({ name: "read", id })} />}
      </>}
    {adding && <AddSheet mode={adding} setMode={setAdding} onClose={() => setAdding("")} save={save} known={data.items} say={say} onOpen={(id) => { setAdding(""); setView({ name: "read", id }); }} />}
    {toast}
  </div>;
}

function AddSheet({ mode, setMode, onClose, save, known, say, onOpen }: { mode: "link" | "text"; setMode: (m: "link" | "text") => void; onClose: () => void; save: (b: { url?: string; text?: string; title?: string }) => Promise<ReadItem>; known: ReadItem[]; say: (m: string) => void; onOpen: (id: string) => void }) {
  const [url, setUrl] = useState(""); const [title, setTitle] = useState(""); const [text, setText] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const pasteLink = async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (/^https?:\/\//.test(t)) setUrl(t); else setErr("There's no link on your clipboard."); } catch { setErr("Long-press the box and choose Paste."); } };
  const go = async () => {
    setErr("");
    if (mode === "link") {
      const u = url.trim(); if (!/^https?:\/\/\S+\.\S+/.test(u)) return setErr("Paste a full link that starts with https://");
      const dupe = known.find((i) => i.url === u); if (dupe) { say("That's already in your list."); onOpen(dupe.id); return; }
    } else if (text.trim().length < 20) return setErr("Paste at least a few sentences.");
    setBusy(true);
    try { const it = await save(mode === "link" ? { url: url.trim() } : { text, title }); say(`Saved “${it.title}”.`); onClose(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Sheet title={mode === "link" ? "Save a link" : "Save some text"} onClose={onClose} testId="rl-add-sheet">
    <Seg label="What to save" value={mode} onChange={setMode} options={[{ id: "link", label: "A link" }, { id: "text", label: "Pasted text" }]} />
    {mode === "link" ? <div className="mt-4 space-y-2">
      <div className="flex gap-2"><input autoFocus className="pk-input" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" onKeyDown={(e) => { if (e.key === "Enter") void go(); }} data-testid="rl-url" />
        <button type="button" className="pk-btn pk-second" onClick={pasteLink}><Copy className="h-4 w-4" />Paste</button></div>
      <p className="pk-faint text-xs">Arise saves a clean copy of the article to read on any device, even offline. Pages behind a sign-in or a paywall can't be saved this way: paste their text instead.</p>
    </div> : <div className="mt-4 space-y-2">
      <input className="pk-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" maxLength={300} />
      <textarea className="pk-input min-h-[10rem]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the article's text here" data-testid="rl-text" />
    </div>}
    {err && <p className="pk-bad mt-3 text-sm font-semibold" role="alert">{err}</p>}
    <div className="mt-5 flex justify-end gap-2"><button type="button" className="pk-btn pk-second" onClick={onClose}>Cancel</button>
      <button type="button" className="pk-btn pk-primary" onClick={() => void go()} disabled={busy} data-testid="rl-save">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{busy ? "Saving…" : "Save"}</button></div>
    {mode === "link" && typeof window !== "undefined" && !/Capacitor/i.test(navigator.userAgent) && <Bookmarklet />}
  </Sheet>;
}

/** A button for a computer's bookmarks bar that saves the page you're on. */
function Bookmarklet() {
  const href = `javascript:void(window.open(${JSON.stringify(`${window.location.origin}/#/pro?app=readlater&save=`)}+encodeURIComponent(location.href)))`;
  return <div className="pk-raised mt-5 p-4 text-sm"><p className="font-bold">Save from any page on a computer</p>
    <p className="pk-sub mt-1">Drag this button to your bookmarks bar. On any article, click it to save it here.</p>
    <a href={href} onClick={(e) => e.preventDefault()} className="pk-btn pk-second mt-3" draggable>+ Read Later</a></div>;
}

function ListView({ data, loaded, open, change, remove, onAdd, onPaste }: { data: ReadLaterData; loaded: boolean; open: (id: string) => void; change: (id: string, fn: (i: ReadItem) => ReadItem) => void; remove: (id: string) => void; onAdd: () => void; onPaste: () => void }) {
  const [filter, setFilter] = useState<ListFilter>("unread");
  const [q, setQ] = useState(""); const [tag, setTag] = useState("");
  const tags = allTags(data.items);
  const shown = useMemo(() => listItems(data.items, filter, q, tag), [data.items, filter, q, tag]);
  if (!data.items.length) return loaded ? <Empty icon={<BookMarked className="h-6 w-6" />} title="Nothing saved yet" text="Save articles, recipes and stories to read later, without ads or pop-ups. Highlight the best parts and Arise brings them back each day." action={<><button type="button" className="pk-btn pk-primary" onClick={onAdd}><Link2 className="h-4 w-4" />Save a link</button><button type="button" className="pk-btn pk-second" onClick={onPaste}>Paste text</button></>} /> : <p className="pk-faint py-10 text-center">Loading your list…</p>;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[12rem] flex-1"><Search className="pk-faint pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" /><input className="pk-input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, sites and highlights" data-testid="rl-search" /></div>
      <div className="flex flex-wrap gap-2">{(["unread", "favorites", "archive", "all"] as const).map((f) => <button key={f} type="button" className="pk-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === "unread" ? "To read" : f === "favorites" ? "Favorites" : f === "archive" ? "Archive" : "All"}</button>)}</div>
    </div>
    {tags.length > 0 && <div className="flex flex-wrap gap-2">{tags.map((t) => <button key={t} type="button" className="pk-chip" aria-pressed={tag === t} onClick={() => setTag(tag === t ? "" : t)}><Tag className="h-3.5 w-3.5" />{t}</button>)}</div>}
    {shown.length ? <ul className="grid gap-3 sm:grid-cols-2">{shown.map((i) => <li key={i.id} className="pk-card flex flex-col overflow-hidden" data-testid="rl-item">
      <button type="button" className="flex flex-1 gap-3 p-4 text-left" onClick={() => open(i.id)}>
        <div className="min-w-0 flex-1">
          <p className="pk-faint truncate text-xs font-bold uppercase tracking-wide">{i.site || "Saved"}</p>
          <p className="mt-1 line-clamp-2 font-black leading-snug">{i.title}</p>
          {i.excerpt && <p className="pk-sub mt-1 line-clamp-2 text-sm">{i.excerpt}</p>}
          <p className="pk-faint mt-2 text-xs">{i.minutes} min read · saved {ago(i.addedAt)}{i.highlights.length ? ` · ${i.highlights.length} highlight${i.highlights.length === 1 ? "" : "s"}` : ""}</p>
        </div>
        {i.image && <img src={i.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-xl object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />}
      </button>
      {i.progress > 0.02 && !i.archived && <div className="pk-bar mx-4 h-1"><span style={{ width: `${Math.round(i.progress * 100)}%` }} /></div>}
      <div className="flex items-center gap-1 px-2 pb-2 pt-1">
        <button type="button" className="pk-icon-btn" aria-pressed={i.favorite} aria-label={i.favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => change(i.id, (x) => ({ ...x, favorite: !x.favorite }))}><Star className="h-4 w-4" fill={i.favorite ? "currentColor" : "none"} /></button>
        <button type="button" className="pk-icon-btn" aria-label={i.archived ? "Move back to my list" : "Archive"} onClick={() => change(i.id, (x) => ({ ...x, archived: !x.archived, ...(x.archived ? {} : { readAt: new Date().toISOString() }) }))} data-testid="rl-archive">{i.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}</button>
        <span className="flex-1" />
        <button type="button" className="pk-icon-btn" aria-label="Delete" onClick={() => { if (window.confirm(`Delete “${i.title}” and its highlights?`)) remove(i.id); }}><Trash2 className="h-4 w-4" /></button>
      </div>
    </li>)}</ul> : <p className="pk-sub py-8 text-center text-sm">{filter === "archive" ? "Nothing archived yet. Archive what you've finished to keep your list short." : "Nothing here."}</p>}
  </div>;
}

// ─── The reader ──────────────────────────────────────────────────────────────
/** Wraps each highlight's span of the article's text in <mark>. The text itself never changes, so a highlight's
 *  place (characters from the start) always points at the same words. */
function paintHighlights(root: HTMLElement, hs: Highlight[], night: boolean) {
  for (const h of hs) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const hits: { node: Text; from: number; to: number }[] = [];
    let at = 0, n: Node | null;
    while ((n = walker.nextNode())) {
      const len = (n as Text).data.length;
      const from = Math.max(h.start, at), to = Math.min(h.end, at + len);
      if (from < to) hits.push({ node: n as Text, from: from - at, to: to - at });
      at += len;
      if (at >= h.end) break;
    }
    for (const { node, from, to } of hits) {
      const mid = node.splitText(from); mid.splitText(to - from);
      const m = document.createElement("mark");
      m.dataset.h = h.id; m.style.background = night ? HIGHLIGHT_COLORS[h.color].night : HIGHLIGHT_COLORS[h.color].bg; m.style.color = "inherit"; m.style.borderRadius = "3px"; m.style.cursor = "pointer";
      if (h.note) m.style.borderBottom = "2px dotted currentColor";
      mid.parentNode!.insertBefore(m, mid); m.appendChild(mid);
    }
  }
}

function Reader({ item, look, token, onBack, change, setLook, onDelete, say }: { item: ReadItem; look: ReaderLook; token: string | null; onBack: () => void; change: (fn: (i: ReadItem) => ReadItem) => void; setLook: (l: ReaderLook) => void; onDelete: () => void; say: (m: string) => void }) {
  const [art, setArt] = useState<Article | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<{ start: number; end: number; quote: string; x: number; y: number } | null>(null);
  const [editing, setEditing] = useState<Highlight | null>(null);
  const [showLook, setShowLook] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const night = look.theme === "night" || (look.theme === "auto" && isNight());

  const load = useCallback(async () => {
    setErr("");
    const local = await cache.get<Article>(item.id).catch(() => undefined);
    if (local) { setArt(local); return; }
    try { const a = await api<Article>(token, `/api/read-later/article/${item.id}`); setArt(a); void cache.set(item.id, a).catch(() => {}); }
    catch (e: any) { setErr(e.message); }
  }, [item.id, token]);
  useEffect(() => { void load(); }, [load]);

  // The article, with its highlights painted on.
  useEffect(() => {
    const el = body.current; if (!el || !art) return;
    el.innerHTML = art.html;
    paintHighlights(el, item.highlights, night);
  }, [art, item.highlights, night]);

  // Picks up where they left off, once.
  const restored = useRef(false);
  useEffect(() => {
    if (!art || restored.current) return; restored.current = true;
    if (item.progress > 0.03 && item.progress < 0.97) requestAnimationFrame(() => {
      const kids = Array.from(body.current?.children ?? []);
      kids[Math.min(kids.length - 1, Math.floor(kids.length * item.progress))]?.scrollIntoView({ block: "center" });
    });
  }, [art]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reading progress, from how much of the article has scrolled past (any scrolling box, so it works inside a hub).
  const progress = useRef(item.progress);
  const [pct, setPct] = useState(item.progress);
  useEffect(() => {
    let t = 0;
    const on = () => {
      const el = body.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const p = Math.max(0, Math.min(1, (window.innerHeight - r.top) / Math.max(1, r.height)));
      setPct(p);
      if (Math.abs(p - progress.current) > 0.05 || (p > 0.97 && progress.current < 0.97)) {
        window.clearTimeout(t);
        t = window.setTimeout(() => { progress.current = p; change((i) => ({ ...i, progress: Math.max(i.progress, p), ...(p > 0.97 && !i.readAt ? { readAt: new Date().toISOString() } : {}) })); }, 900);
      }
    };
    window.addEventListener("scroll", on, { capture: true, passive: true });
    return () => { window.removeEventListener("scroll", on, { capture: true } as any); window.clearTimeout(t); };
  }, [change]);

  // Selecting text offers to highlight it.
  useEffect(() => {
    let t = 0;
    const check = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const s = window.getSelection(); const el = body.current;
        if (!s || s.isCollapsed || !el || !s.rangeCount) return setSel(null);
        const r = s.getRangeAt(0);
        if (!el.contains(r.commonAncestorContainer)) return setSel(null);
        const pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset);
        const start = pre.toString().length; const quote = r.toString(); const end = start + quote.length;
        if (!quote.trim() || quote.length > READ_LIMITS.quote) return setSel(null);
        const box = r.getBoundingClientRect();
        setSel({ start, end, quote: quote.trim(), x: Math.min(window.innerWidth - 150, Math.max(150, box.left + box.width / 2)), y: box.bottom + 10 });
      }, 220);
    };
    document.addEventListener("selectionchange", check);
    return () => { document.removeEventListener("selectionchange", check); window.clearTimeout(t); };
  }, []);

  const addHighlight = (color: HighlightColor, withNote = false) => {
    if (!sel) return;
    if (overlaps(item.highlights, sel.start, sel.end)) { say("Part of that is already highlighted. Tap the highlight to change it."); return; }
    const h: Highlight = { id: newId(), start: sel.start, end: sel.end, quote: sel.quote, note: "", color, at: new Date().toISOString() };
    change((i) => ({ ...i, highlights: [...i.highlights, h] }));
    window.getSelection()?.removeAllRanges(); setSel(null);
    if (withNote) setEditing(h);
  };
  const onBodyClick = (e: React.MouseEvent) => {
    const m = (e.target as HTMLElement).closest("mark[data-h]") as HTMLElement | null;
    if (m && window.getSelection()?.isCollapsed) { const h = item.highlights.find((x) => x.id === m.dataset.h); if (h) setEditing(h); }
  };

  const share = async () => {
    const link = item.url;
    if (!link) return;
    if (navigator.share) { try { await navigator.share({ title: item.title, url: link }); return; } catch { /* closed */ } }
    say((await copyText(link)) ? "Link copied." : link);
  };

  const paper = look.theme === "paper";
  const style: React.CSSProperties = {
    fontFamily: look.font === "serif" ? "Charter, 'Iowan Old Style', Georgia, 'Times New Roman', serif" : "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif",
    fontSize: look.size, lineHeight: look.spacing, maxWidth: look.width === "narrow" ? "38rem" : "52rem",
    ...(paper ? { background: "#f8f1e3", color: "#3b2f20" } : look.theme === "night" ? { background: "#141414", color: "#e7e5e0" } : {}),
  };
  return <article className="space-y-4" data-testid="rl-reader">
    <div className="sticky top-0 z-20 -mx-1 flex items-center gap-1 rounded-b-2xl px-1 py-1.5" style={{ background: "color-mix(in srgb, var(--pk-card) 92%, transparent)", backdropFilter: "blur(8px)" }}>
      <button type="button" className="pk-icon-btn" onClick={onBack} aria-label="Back to my list" data-testid="rl-back"><ArrowLeft className="h-5 w-5" /></button>
      <span className="flex-1" />
      <Listen text={art?.text || ""} say={say} />
      <button type="button" className="pk-icon-btn" aria-label="Text settings" onClick={() => setShowLook(true)} data-testid="rl-look"><Type className="h-5 w-5" /></button>
      <button type="button" className="pk-icon-btn" aria-pressed={item.favorite} aria-label="Favorite" onClick={() => change((i) => ({ ...i, favorite: !i.favorite }))}><Star className="h-5 w-5" fill={item.favorite ? "currentColor" : "none"} /></button>
      <button type="button" className="pk-icon-btn" aria-label="Tags" onClick={() => setShowTags(true)}><Tag className="h-5 w-5" /></button>
      {item.url && <button type="button" className="pk-icon-btn" aria-label="Share" onClick={() => void share()}><Share2 className="h-5 w-5" /></button>}
      <button type="button" className="pk-icon-btn" aria-label={item.archived ? "Move back to my list" : "Archive"} onClick={() => { change((i) => ({ ...i, archived: !i.archived, readAt: i.readAt || new Date().toISOString() })); if (!item.archived) { say("Archived."); onBack(); } }}>{item.archived ? <ArchiveRestore className="h-5 w-5" /> : <Archive className="h-5 w-5" />}</button>
      <button type="button" className="pk-icon-btn" aria-label="Delete" onClick={() => { if (window.confirm("Delete this article and its highlights?")) onDelete(); }}><Trash2 className="h-5 w-5" /></button>
      <div className="pk-bar absolute inset-x-2 bottom-0 h-0.5"><span style={{ width: `${pct * 100}%` }} /></div>
    </div>
    <div className="mx-auto rounded-3xl px-4 py-6 sm:px-8" style={style}>
      <p className="text-xs font-bold uppercase tracking-wide opacity-60">{item.site}{item.minutes ? ` · ${item.minutes} min read` : ""}</p>
      <h1 className="mt-2 text-[1.6em] font-black leading-tight">{item.title}</h1>
      {item.byline && <p className="mt-2 text-[0.8em] opacity-70">{item.byline}</p>}
      {item.url && <a href={item.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[0.7em] font-bold opacity-70 underline"><ExternalLink className="h-3.5 w-3.5" />Open the original</a>}
      {item.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{item.tags.map((t) => <span key={t} className="pk-badge">#{t}</span>)}</div>}
      <hr className="my-6 opacity-20" />
      {err ? <div className="text-center"><p className="font-bold">{err}</p><button type="button" className="pk-btn pk-second mt-3" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</button></div>
        : !art ? <div className="grid place-items-center py-16 opacity-60"><Loader2 className="h-6 w-6 animate-spin" /></div>
        : <div ref={body} onClick={onBodyClick} className="rl-body [&_a]:underline [&_blockquote]:my-4 [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:opacity-90 [&_figcaption]:text-[0.75em] [&_figcaption]:opacity-70 [&_h1]:mt-8 [&_h1]:text-[1.35em] [&_h1]:font-black [&_h2]:mt-8 [&_h2]:text-[1.25em] [&_h2]:font-black [&_h3]:mt-6 [&_h3]:text-[1.1em] [&_h3]:font-bold [&_img]:my-4 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:p-3 [&_pre]:text-[0.8em] [&_table]:my-4 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:p-1.5 [&_th]:border [&_th]:p-1.5 [&_ul]:list-disc [&_ul]:pl-6" data-testid="rl-body" />}
      {art && <div className="mt-10 flex flex-wrap justify-center gap-2 text-[16px]">
        {!item.archived && <button type="button" className="pk-btn pk-primary" onClick={() => { change((i) => ({ ...i, archived: true, progress: 1, readAt: i.readAt || new Date().toISOString() })); say("Done! Archived."); onBack(); }} data-testid="rl-finish"><Check className="h-4 w-4" />Finished: archive it</button>}
      </div>}
    </div>
    {sel && <div className="fixed z-[70] flex -translate-x-1/2 items-center gap-1 rounded-2xl p-1.5 shadow-xl" style={{ left: sel.x, top: Math.min(window.innerHeight - 70, sel.y), background: "var(--pk-text)" }} data-testid="rl-sel-bar" onMouseDown={(e) => e.preventDefault()}>
      {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => <button key={c} type="button" aria-label={`Highlight ${HIGHLIGHT_COLORS[c].label}`} className="h-8 w-8 rounded-full ring-2 ring-white/40" style={{ background: HIGHLIGHT_COLORS[c].bg }} onClick={() => addHighlight(c)} data-testid={`rl-hl-${c}`} />)}
      <button type="button" className="ml-1 inline-flex h-8 items-center gap-1 rounded-xl px-2 text-sm font-bold" style={{ color: "var(--pk-card)" }} onClick={() => addHighlight("yellow", true)}><Highlighter className="h-4 w-4" />Note</button>
    </div>}
    {editing && <HighlightSheet h={item.highlights.find((x) => x.id === editing.id) ?? editing} onClose={() => setEditing(null)} onChange={(h) => change((i) => ({ ...i, highlights: i.highlights.map((x) => (x.id === h.id ? h : x)) }))} onDelete={() => { change((i) => ({ ...i, highlights: i.highlights.filter((x) => x.id !== editing.id) })); setEditing(null); say("Highlight removed."); }} />}
    {showLook && <LookSheet look={look} setLook={setLook} onClose={() => setShowLook(false)} />}
    {showTags && <TagsSheet item={item} change={change} onClose={() => setShowTags(false)} />}
  </article>;
}

function HighlightSheet({ h, onChange, onDelete, onClose }: { h: Highlight; onChange: (h: Highlight) => void; onDelete: () => void; onClose: () => void }) {
  const [note, setNote] = useState(h.note);
  return <Sheet title="Highlight" onClose={() => { if (note !== h.note) onChange({ ...h, note }); onClose(); }}>
    <blockquote className="pk-raised border-l-4 p-3 text-sm italic" style={{ borderColor: HIGHLIGHT_COLORS[h.color].bg }}>{h.quote}</blockquote>
    <div className="mt-3 flex gap-2">{(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => <button key={c} type="button" aria-label={HIGHLIGHT_COLORS[c].label} aria-pressed={h.color === c} className="h-9 w-9 rounded-full" style={{ background: HIGHLIGHT_COLORS[c].bg, outline: h.color === c ? "3px solid var(--pk-accent)" : "none", outlineOffset: 2 }} onClick={() => onChange({ ...h, color: c, note })} />)}</div>
    <label className="mt-4 block"><span className="pk-label">Your note</span><textarea autoFocus className="pk-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={READ_LIMITS.note} placeholder="Why it matters, what it reminds you of…" data-testid="rl-note" /></label>
    <div className="mt-5 flex justify-between gap-2"><button type="button" className="pk-btn pk-danger" onClick={onDelete}><Trash2 className="h-4 w-4" />Remove</button><button type="button" className="pk-btn pk-primary" onClick={() => { onChange({ ...h, note }); onClose(); }} data-testid="rl-note-save">Save</button></div>
  </Sheet>;
}

function LookSheet({ look, setLook, onClose }: { look: ReaderLook; setLook: (l: ReaderLook) => void; onClose: () => void }) {
  return <Sheet title="Text" onClose={onClose}>
    <div className="space-y-4">
      <div className="flex items-center gap-3"><span className="pk-label m-0 w-20">Size</span><button type="button" className="pk-btn pk-second w-12" onClick={() => setLook({ ...look, size: Math.max(14, look.size - 1) })} aria-label="Smaller">A−</button><span className="w-10 text-center font-black">{look.size}</span><button type="button" className="pk-btn pk-second w-12" onClick={() => setLook({ ...look, size: Math.min(30, look.size + 1) })} aria-label="Bigger">A+</button></div>
      <div className="flex items-center gap-3"><span className="pk-label m-0 w-20">Font</span><Seg label="Font" value={look.font} onChange={(font) => setLook({ ...look, font })} options={[{ id: "serif", label: "Book" }, { id: "sans", label: "Clean" }]} /></div>
      <div className="flex items-center gap-3"><span className="pk-label m-0 w-20">Width</span><Seg label="Width" value={look.width} onChange={(width) => setLook({ ...look, width })} options={[{ id: "narrow", label: "Narrow" }, { id: "wide", label: "Wide" }]} /></div>
      <div className="flex items-center gap-3"><span className="pk-label m-0 w-20">Page</span><Seg label="Page colour" value={look.theme} onChange={(theme) => setLook({ ...look, theme })} options={[{ id: "auto", label: "Match app" }, { id: "paper", label: "Paper" }, { id: "night", label: "Night" }]} /></div>
      <label className="flex items-center gap-3"><span className="pk-label m-0 w-20">Spacing</span><input type="range" min={1.3} max={2.1} step={0.05} value={look.spacing} onChange={(e) => setLook({ ...look, spacing: Number(e.target.value) })} className="flex-1" style={{ accentColor: "var(--pk-accent)" }} /></label>
    </div>
  </Sheet>;
}

function TagsSheet({ item, change, onClose }: { item: ReadItem; change: (fn: (i: ReadItem) => ReadItem) => void; onClose: () => void }) {
  const [t, setT] = useState("");
  const add = () => { const c = cleanTag(t); if (c) change((i) => ({ ...i, tags: [...new Set([...i.tags, c])] })); setT(""); };
  return <Sheet title="Tags" onClose={onClose}>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}><input autoFocus className="pk-input" value={t} onChange={(e) => setT(e.target.value)} placeholder="cooking, work, someday…" maxLength={30} data-testid="rl-tag-input" /><button type="submit" className="pk-btn pk-primary">Add</button></form>
    <div className="mt-4 flex flex-wrap gap-2">{item.tags.length ? item.tags.map((x) => <span key={x} className="pk-chip">#{x}<button type="button" aria-label={`Remove ${x}`} onClick={() => change((i) => ({ ...i, tags: i.tags.filter((y) => y !== x) }))}><X className="h-3.5 w-3.5" /></button></span>) : <p className="pk-sub text-sm">No tags yet.</p>}</div>
  </Sheet>;
}

/** Reads the article aloud in an Arise AI voice (lib/aiVoice.ts, never the phone's robot voice), a piece at a time,
 *  so Pause and Play pick up where it stopped. */
function Listen({ text, say }: { text: string; say: (m: string) => void }) {
  const [state, setState] = useState<"off" | "loading" | "on">("off");
  const [rate, setRate] = useState(1);
  const at = useRef(0);
  const run = useRef(0);
  const pieces = useMemo(() => (text ? voicePieces(text, 900) : []), [text]);
  useEffect(() => () => { run.current++; stopAiVoice(); }, []);
  const play = async (from: number, r = rate) => {
    const me = ++run.current; setState("loading");
    for (let i = from; i < pieces.length; i++) {
      at.current = i;
      if (i + 1 < pieces.length) void preloadAiVoice(pieces[i + 1]).catch(() => {});
      const ok = await sayAI(pieces[i], { rate: r, onStart: () => { if (run.current === me) setState("on"); }, onError: (m) => say(m) });
      if (run.current !== me) return;
      if (!ok) { setState("off"); return; }
    }
    at.current = 0; setState("off");
  };
  const stop = () => { run.current++; stopAiVoice(); setState("off"); };
  if (!pieces.length) return null;
  return <div className="flex items-center">
    {state === "off" ? <button type="button" className="pk-icon-btn" aria-label={at.current ? "Keep listening" : "Listen"} onClick={() => void play(at.current)} data-testid="rl-listen"><Play className="h-5 w-5" /></button>
      : <>
        <button type="button" className="pk-icon-btn" aria-label="Pause" onClick={stop}>{state === "loading" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Pause className="h-5 w-5" />}</button>
        <button type="button" className="pk-icon-btn" aria-label="Stop and start over" onClick={() => { stop(); at.current = 0; }}><Square className="h-4 w-4" /></button>
        <button type="button" className="pk-chip min-h-8 px-2" aria-label="Speed" onClick={() => { const r = rate >= 1.75 ? 0.75 : rate + 0.25; setRate(r); void play(at.current, r); }}>{rate}×</button>
      </>}
  </div>;
}

function HighlightsView({ data, open, say }: { data: ReadLaterData; open: (id: string) => void; say: (m: string) => void }) {
  const [q, setQ] = useState("");
  const withHs = data.items.filter((i) => i.highlights.length).map((i) => ({ i, hs: i.highlights.filter((h) => !q.trim() || `${h.quote} ${h.note} ${i.title}`.toLowerCase().includes(q.trim().toLowerCase())) })).filter((x) => x.hs.length);
  if (!data.items.some((i) => i.highlights.length)) return <Empty icon={<Highlighter className="h-6 w-6" />} title="No highlights yet" text="Open an article and select any words to highlight them. Add a note to remember why." />;
  return <div className="space-y-3">
    <div className="relative"><Search className="pk-faint pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" /><input className="pk-input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your highlights" /></div>
    {withHs.map(({ i, hs }) => <section key={i.id} className="pk-card p-4">
      <div className="flex items-start gap-2"><button type="button" className="min-w-0 flex-1 text-left" onClick={() => open(i.id)}><p className="font-black leading-snug">{i.title}</p><p className="pk-faint text-xs">{i.site} · {i.highlights.length} highlight{i.highlights.length === 1 ? "" : "s"}</p></button>
        <button type="button" className="pk-btn pk-second min-h-9 px-3" onClick={async () => say((await copyText(highlightsMarkdown(i))) ? "Copied as Markdown, ready for your notes." : "Couldn't copy.")}><Copy className="h-4 w-4" />Copy</button></div>
      <ul className="mt-3 space-y-2">{hs.map((h) => <li key={h.id} className="border-l-4 pl-3 text-sm" style={{ borderColor: HIGHLIGHT_COLORS[h.color].bg }}><p>{h.quote}</p>{h.note && <p className="pk-accent-text mt-1 font-semibold">{h.note}</p>}</li>)}</ul>
    </section>)}
  </div>;
}

function ReviewView({ data, update, open }: { data: ReadLaterData; update: (fn: (d: ReadLaterData) => ReadLaterData) => void; open: (id: string) => void }) {
  const day = todayKey();
  const picks = useMemo(() => dailyReview(data.items, day), [data.items, day]);
  const seen = data.reviewedOn === day ? data.reviewed : [];
  const left = picks.filter((p) => !seen.includes(p.h.id));
  const cur = left[0];
  if (!picks.length) return <Empty icon={<Sparkles className="h-6 w-6" />} title="Your daily review" text="Each day, Arise brings back five of your highlights so the best ideas stick. Highlight a few passages to start." />;
  if (!cur) return <Empty icon={<Check className="h-6 w-6" />} title="Done for today" text={`You reviewed ${picks.length} highlight${picks.length === 1 ? "" : "s"}. Come back tomorrow for a new set.`} />;
  const next = () => update((d) => ({ ...d, reviewedOn: day, reviewed: [...(d.reviewedOn === day ? d.reviewed : []), cur.h.id] }));
  return <div className="space-y-3" data-testid="rl-review">
    <div className="pk-bar"><span style={{ width: `${((picks.length - left.length) / picks.length) * 100}%` }} /></div>
    <div className="pk-card p-6 sm:p-8">
      <p className="pk-faint text-xs font-bold uppercase tracking-wide">{picks.length - left.length + 1} of {picks.length}</p>
      <blockquote className="mt-4 text-xl font-semibold leading-relaxed" style={{ fontFamily: "Charter, Georgia, serif" }}>“{cur.h.quote}”</blockquote>
      {cur.h.note && <p className="pk-accent-text mt-4 font-semibold">{cur.h.note}</p>}
      <button type="button" className="pk-sub mt-5 block text-left text-sm font-bold underline" onClick={() => open(cur.item.id)}>{cur.item.title}</button>
      <div className="mt-6 flex justify-end"><button type="button" className="pk-btn pk-primary" onClick={next} data-testid="rl-review-next">Next</button></div>
    </div>
  </div>;
}


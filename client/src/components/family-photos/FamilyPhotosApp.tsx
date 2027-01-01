// Family Photos (shared/familyPhotos.ts, server/familyPhotos.ts): the family's own photo feed, a premium plugin that
// opens inside LifeHub, FamilyHub and WorkHub. The owner picked prototype 1, "Family Feed" (Dec 14, 2026): the
// family along the top, then posts of photos and videos with hearts and comments. Drawn in Todo Super App's new look
// (QuietKit), so it follows the hub's day and night. The owner can turn on a share link (anyone with it sees the
// feed and adds photos with no account: pages/FamilyPhotosShare.tsx); people who join from it with an account get
// videos, hearts and comments too.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Play, Copy, FolderPlus, Heart, ImagePlus, Link2, Loader2, LogOut, MessageCircle, MoreHorizontal, Pencil, Plus, RefreshCw, Send, Share2, Trash2, UserMinus, Video, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { formatBytes } from "@shared/driveApp";
import {
  FP_LIMITS, FP_OPEN_KEY, agoText, fpShareUrl, mediaWords, postHeadline, type FpMedia, type FpOp, type FpPage, type FpPostView,
} from "@shared/familyPhotos";
import { QpBar, QpButton, QpChips, QpEmpty, QpHead, QpIconButton, QpPage, QpSheet, QpSwitch, QpTabs } from "@/components/quiet-plugin/QuietKit";
import { FpFace, FpMosaic, FpViewer, makeId, preparePicked, sendAll, shortName, type Picked } from "./fpParts";
import { FpLibrary, type LibTab } from "./FpLibrary";
import { memoriesOf, slideshowLength, type FpLibItem } from "@shared/familyPhotos";
import { IosHero, IosPage, IosRow, IosSheet, IosTabs } from "@/components/ios/IosKit";

/** Layout D, the owner's pick (Dec 31, 2026): a memory plays big as a slideshow; the family's memories, photos,
 *  albums and feed sit in the sheet below it. */
export const FP_ACCENT = { day: "#0064D2", night: "#0A84FF" };

type Person = { id: number; name: string };
type Space = { key: string; kind: "family" | "me" | "joined"; name: string; owner: boolean; ownerId: number; ownerName: string; members: Person[]; joined: Person[] };
type FeedRef = { key: string; name: string; kind: "family" | "me" | "joined" };
type Loaded = { feed: FpPage; urls: Record<string, string>; feeds: FeedRef[]; me: number; usedBytes: number; limitBytes: number; link: { token: string; on: boolean } | null; space: Space };

const remember = (key: string, value?: string | null) => {
  try { if (value === undefined) return localStorage.getItem(key) || ""; if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* not kept on this device */ }
  return value || "";
};
const first = shortName;

export default function FamilyPhotosApp() {
  const { token, user } = useAuth();
  const [feedKey, setFeedKey] = useState(() => remember(FP_OPEN_KEY));
  const [data, setData] = useState<Loaded | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  const [moreBusy, setMoreBusy] = useState(false);
  const [viewing, setViewing] = useState<{ post: FpPostView; index: number } | null>(null);
  const [composing, setComposing] = useState<Picked[] | null>(null);
  const [sharing, setSharing] = useState(false);
  // Feed, Photos (every photo by month), Albums and Memories (Dec 31, 2026).
  const [tab, setTab] = useState<"feed" | LibTab>("memories");
  const [lib, setLib] = useState<{ key: string; items: FpLibItem[] } | null>(null);
  const [libBusy, setLibBusy] = useState(false);
  const [libError, setLibError] = useState("");
  const [gridView, setGridView] = useState<{ media: FpMedia[]; index: number; title?: string } | null>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const asking = useRef(new Set<string>());

  const call = useCallback(async (path: string, body?: unknown) => {
    const res = await fetch(`${API_BASE}${path}`, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error((out as any).message || "Something went wrong. Try again."), { status: res.status });
    return out as any;
  }, [token]);

  const load = useCallback(async (key = feedKey) => {
    setState((s) => (s === "ready" ? s : "loading"));
    try {
      const d: Loaded = await call(`/api/family-photos${key ? `?feed=${encodeURIComponent(key)}` : ""}`);
      setData(d); setUrls((u) => ({ ...u, ...d.urls })); setState("ready"); setError("");
      if (key !== d.space.key) setFeedKey(d.space.key);
    } catch (e: any) {
      // A feed they were taken out of: back to their own.
      if (e?.status === 403 && key) { remember(FP_OPEN_KEY, null); setFeedKey(""); return void load(""); }
      setError(e?.message || ""); setState("error");
    }
  }, [call, feedKey]);
  useEffect(() => { if (token) void load(feedKey); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 3800); return () => window.clearTimeout(t); }, [toast]);

  const loadLibrary = useCallback(async (key: string) => {
    setLibBusy(true); setLibError("");
    try { const d = await call(`/api/family-photos/library?feed=${encodeURIComponent(key)}`); setLib({ key, items: d.items || [] }); }
    catch (e: any) { setLibError(e?.message || ""); }
    setLibBusy(false);
  }, [call]);
  // The library follows the feed: loaded when a library page opens, and again after any change to the feed.
  const feedStamp = data ? `${data.space.key}|${data.feed.total}|${data.feed.posts.map((p) => `${p.id}${p.album ?? ""}${p.hearted ? 1 : 0}`).join(",").slice(0, 4000)}` : "";
  // Loaded straight away: the memory on top and the Memories list come from it.
  useEffect(() => { if (data) void loadLibrary(data.space.key); }, [feedStamp]); // eslint-disable-line react-hooks/exhaustive-deps
  const albumNames = useMemo(() => [...new Set([...(lib?.items ?? []).map((i) => i.album || ""), ...(data?.feed.posts ?? []).map((p) => p.album || "")].filter(Boolean))].slice(0, 40), [lib, data]);
  const today = new Date().toLocaleDateString("en-CA");

  const pickFeed = (key: string) => { if (key === data?.space.key) return; remember(FP_OPEN_KEY, key); setFeedKey(key); void load(key); };

  /** Full-size links (to view, play or download), asked for as they're needed and kept for the visit. */
  const want = useCallback((paths: string[]) => {
    const missing = paths.filter((p) => p && !urls[p] && !asking.current.has(p));
    if (!missing.length || !data) return;
    missing.forEach((p) => asking.current.add(p));
    call("/api/family-photos/urls", { feed: data.space.key, paths: missing }).then((d) => setUrls((u) => ({ ...u, ...d.urls }))).catch(() => {}).finally(() => missing.forEach((p) => asking.current.delete(p)));
  }, [call, urls, data]);

  const send = useCallback(async (op: FpOp): Promise<boolean> => {
    if (!data) return false;
    try {
      const d = await call("/api/family-photos/op", { feed: data.space.key, op, shown: data.feed.posts.length });
      setData((x) => (x ? { ...x, feed: d.feed, usedBytes: d.usedBytes } : x)); setUrls((u) => ({ ...u, ...d.urls }));
      return true;
    } catch (e: any) { setToast(e.message); return false; }
  }, [call, data]);

  const more = async () => {
    if (!data || moreBusy) return;
    const last = data.feed.posts[data.feed.posts.length - 1];
    setMoreBusy(true);
    try {
      const d: Loaded = await call(`/api/family-photos?feed=${encodeURIComponent(data.space.key)}&before=${encodeURIComponent(last.id)}`);
      setData((x) => (x ? { ...x, feed: { ...d.feed, posts: [...x.feed.posts, ...d.feed.posts.filter((p) => !x.feed.posts.some((q) => q.id === p.id))] } } : x));
      setUrls((u) => ({ ...u, ...d.urls }));
    } catch (e: any) { setToast(e.message); }
    setMoreBusy(false);
  };

  const pickFiles = async (list: FileList | null) => {
    const files = [...(list || [])];
    if (!files.length) return;
    const room = FP_LIMITS.media - (composing?.length || 0);
    const { picked, skipped } = await preparePicked(files.slice(0, Math.max(0, room)));
    if (skipped.length) setToast("Family Photos takes photos and videos.");
    if (files.length > room) setToast(`Up to ${FP_LIMITS.media} in one post.`);
    if (picked.length) setComposing((c) => [...(c || []), ...picked]);
  };

  const download = async (m: FpMedia) => {
    if (!data) return;
    try { const d = await call("/api/family-photos/urls", { feed: data.space.key, paths: [m.path], download: true }); if (d.urls[m.path]) window.open(d.urls[m.path], "_blank"); }
    catch (e: any) { setToast(e.message); }
  };

  const space = data?.space;
  const people = useMemo(() => (space ? [...space.members, ...space.joined.filter((j) => !space.members.some((m) => m.id === j.id))] : []), [space]);
  const title = space ? (space.kind === "me" ? "My photos" : space.name) : "Family Photos";
  const sub = !space ? "" : space.kind === "family" ? `Private to ${space.name}${space.joined.length ? ` and ${space.joined.length} more` : ""}`
    : space.kind === "joined" ? `${space.ownerName ? `${first(space.ownerName)}'s family feed` : "A family feed"} · you joined from a link`
    : space.joined.length ? `Shared with ${space.joined.length} ${space.joined.length === 1 ? "person" : "people"}` : "Only you so far. Share a link to bring the family in.";

  const libItems = lib && space && lib.key === space.key ? lib.items : null;
  const memories = useMemo(() => memoriesOf(libItems ?? [], today), [libItems, today]);
  const hero = memories[0];
  const heroItem = hero?.items.find((it) => it.media.kind !== "video") ?? hero?.items[0];
  const heroSrc = heroItem ? urls[heroItem.media.path] || urls[heroItem.media.thumbPath || ""] || "" : "";
  useEffect(() => { if (heroItem) want([heroItem.media.path]); }, [heroItem?.media.path]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowThumbs = useMemo(() => memories.slice(0, 12).map((m) => (m.items.find((it) => it.media.kind !== "video") ?? m.items[0]).media), [memories]);
  useEffect(() => { const p = rowThumbs.map((m) => m.thumbPath || m.path); if (p.length) want(p); }, [rowThumbs]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = (m: { items: FpLibItem[]; label: string }) => setGridView({ media: m.items.map((it) => it.media), index: 0, title: m.label });
  const ready = state === "ready";

  return <IosPage accent={FP_ACCENT} testId="family-photos" className="fp-ios">
    <input ref={pickRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void pickFiles(e.target.files); e.target.value = ""; }} data-testid="fp-file" />
    <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void pickFiles(e.target.files); e.target.value = ""; }} />

    <IosHero height={430}>
      {heroSrc ? <img src={heroSrc} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        : <div aria-hidden style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, #F4A261, #E76F51 55%, #264653)" }} />}
      <div aria-hidden style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 240, background: "linear-gradient(transparent, rgba(0,0,0,.6))" }} />
      <div style={{ position: "absolute", top: 12, left: 16, right: 16, display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button type="button" className="fp-hero-btn" onClick={() => setSharing(true)} disabled={!ready} aria-label="Share Family Photos" data-testid="fp-share"><Link2 size={17} /></button>
        <button type="button" className="fp-hero-btn" onClick={() => pickRef.current?.click()} disabled={!ready} aria-label="Post photos or videos" data-testid="fp-add"><Plus size={19} /></button>
      </div>
      <button type="button" onClick={() => hero && play(hero)} disabled={!hero} data-testid="fp-hero-play"
        style={{ position: "absolute", left: 20, right: 20, bottom: 52, color: "#fff", textAlign: "left" }}>
        <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: ".4px", opacity: .9 }}>{hero ? hero.kicker : state === "loading" ? "OPENING…" : "FAMILY PHOTOS"}</div>
        <div style={{ fontSize: 30, fontWeight: 700, lineHeight: "34px" }}>{hero ? hero.label : ready ? "Your memories start here" : "Family Photos"}</div>
        {hero && <div style={{ display: "flex", gap: 6, marginTop: 12 }} aria-hidden>{hero.items.slice(0, 6).map((it, i) => <span key={it.media.id} style={{ flex: 1, height: 3, borderRadius: 2, background: `rgba(255,255,255,${i < 2 ? 1 : .4})` }} />)}</div>}
        {hero && <span style={{ position: "absolute", right: 0, bottom: 20, display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: 22, background: "rgba(0,0,0,.35)" }} aria-label="Play slideshow"><Play size={18} fill="currentColor" /></span>}
      </button>
    </IosHero>

    <IosSheet testId="fp-sheet">
      <div style={{ padding: "8px 16px 2px", display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <div style={{ minWidth: 0 }}><h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Family Photos</h1>
          {sub && <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--sec)" }}>{space?.kind === "family" ? title + " · " : ""}{sub}</p>}</div>
        <button type="button" onClick={() => setTab("photos")} style={{ color: "var(--a)", fontSize: 15, flex: "none" }}>See All</button>
      </div>
      {data && data.feeds.length > 1 && <div style={{ padding: "8px 16px 0" }}><QpChips scroll label="Feeds" value={data.space.key} options={data.feeds.map((f) => [f.key, f.name] as [string, string])} onChange={pickFeed} /></div>}
      <div style={{ paddingTop: 6 }}><IosTabs value={tab} onChange={setTab} label="Family Photos pages" tabs={[{ id: "memories", label: "Memories", testId: "fp-tab-memories" }, { id: "photos", label: "Library", testId: "fp-tab-photos" }, { id: "albums", label: "Albums", testId: "fp-tab-albums" }, { id: "feed", label: "Feed", testId: "fp-tab-feed" }]} /></div>

      {state === "loading" && !data ? <p style={{ padding: "48px 0", textAlign: "center", color: "var(--sec)" }}><Loader2 size={18} className="qp-spin" style={{ display: "inline", marginRight: 8, verticalAlign: -3 }} />Opening the photos…</p>
      : state === "error" ? <QpPage><QpEmpty title="Family Photos couldn't open just now." action={<QpButton onClick={() => void load()}>Try again</QpButton>}>{error}</QpEmpty></QpPage>
      : data && space ? (tab === "memories" ? <div data-testid="fp-memory-rows">
          {memories.length ? memories.map((m, i) => {
            const media = rowThumbs[i] ?? m.items[0].media, src = urls[media.thumbPath || media.path] || "";
            return <IosRow key={m.key} onClick={() => play(m)} height={72} testId="fp-memory-row"
              lead={<span style={{ width: 56, height: 56, borderRadius: 8, overflow: "hidden", background: "var(--fill)", display: "block" }}>{src ? <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}</span>}
              title={m.label} sub={`${m.items.length} ${m.items.length === 1 ? "photo" : "photos"} · ${slideshowLength(m.items)} slideshow`} />;
          }) : libBusy || !libItems ? <p style={{ padding: "32px 0", textAlign: "center", color: "var(--sec)" }}>Opening your memories…</p>
            : <div className="ios-empty"><b>No memories yet</b>Post photos and videos, and each month and each day in years past comes back here as a slideshow.
                <div style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}><button type="button" className="ios-pill is-fill" onClick={() => pickRef.current?.click()}><ImagePlus size={15} />Post photos</button><button type="button" className="ios-pill" onClick={() => cameraRef.current?.click()}><Camera size={15} />Take a photo</button></div></div>}
        </div>
        : <QpPage className="fp-app fp-in-sheet">
        {tab !== "feed" ? <FpLibrary tab={tab} items={libItems} loading={libBusy} error={libError} urls={urls} want={want} today={today}
          onOpen={(media, index, title) => setGridView({ media, index, title })} /> : <>
        <div className="fp-people" aria-label="People in this feed" data-testid="fp-people">
          {people.map((p) => <span key={p.id} className="fp-person" title={p.name}><FpFace name={p.name} size={52} ring={p.id === data.me} /><span>{p.id === data.me ? "You" : first(p.name)}</span></span>)}
          <button type="button" className="fp-person" onClick={() => setSharing(true)} data-testid="fp-invite"><span className="fp-person-add"><Plus size={20} /></span><span>Invite</span></button>
        </div>
        <button type="button" className="fp-compose" onClick={() => pickRef.current?.click()} data-testid="fp-compose">
          <FpFace name={user?.displayName || "You"} size={36} />
          <span>Share photos or a video{space.kind === "family" ? " with the family" : ""}…</span>
          <span className="fp-compose-icons" aria-hidden><ImagePlus size={20} /><Video size={20} /></span>
        </button>

        {data.feed.posts.length ? <div data-testid="fp-feed">
          {data.feed.posts.map((p) => <Post key={p.id} post={p} urls={urls} me={data.me} send={send} open={(index) => setViewing({ post: p, index })} albumNames={albumNames} />)}
          {data.feed.more && <div style={{ textAlign: "center", marginTop: 16 }}><QpButton onClick={() => void more()} disabled={moreBusy} testId="fp-more">{moreBusy ? <Loader2 size={15} className="qp-spin" /> : null}Show older posts</QpButton></div>}
        </div> : <QpEmpty title={space.kind === "joined" ? "No photos here yet" : "Start the family's feed"}
          action={<div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}><QpButton kind="main" onClick={() => pickRef.current?.click()}><ImagePlus size={16} />Post photos</QpButton><QpButton onClick={() => cameraRef.current?.click()}><Camera size={16} />Take a photo</QpButton></div>}>
          Post photos and videos with a line about them. Everyone in the feed sees them, hearts and comments.{space.owner ? " Share a link so grandparents and friends can see them and add their own, no account needed." : ""}
        </QpEmpty>}
        </>}
        </QpPage>) : null}
    </IosSheet>

    {composing && data && <Compose picked={composing} setPicked={setComposing} feedKey={data.space.key} feedName={title} call={call} pickMore={() => pickRef.current?.click()}
      done={(d, warning) => { setComposing(null); setData((x) => (x ? { ...x, feed: d.feed, usedBytes: d.usedBytes } : x)); setUrls((u) => ({ ...u, ...d.urls })); setToast(warning || "Posted."); }} />}
    {sharing && data && <ShareSheet data={data} call={call} close={() => setSharing(false)} setToast={setToast}
      changed={(link) => setData((x) => (x ? { ...x, link } : x))} send={send} reload={() => void load(data.space.key)}
      leave={async () => { if (await send({ op: "unjoin", userId: data.me })) { setSharing(false); remember(FP_OPEN_KEY, null); setFeedKey(""); void load(""); } }} />}
    {gridView && <FpViewer media={gridView.media} start={gridView.index} urls={urls} want={want} close={() => setGridView(null)} onDownload={(m) => void download(m)} caption={gridView.title} />}
    {viewing && <FpViewer media={viewing.post.media} start={viewing.index} urls={urls} want={want} close={() => setViewing(null)} onDownload={(m) => void download(m)} caption={viewing.post.caption} />}
    {toast && <div className="fp-toast" role="status">{toast}</div>}
  </IosPage>;
}

/** One post: who and when, the words, the photos, hearts and comments. */
function Post({ post, urls, me, send, open, albumNames }: { post: FpPostView; urls: Record<string, string>; me: number; send: (op: FpOp) => Promise<boolean>; open: (index: number) => void; albumNames: string[] }) {
  const [all, setAll] = useState(false);
  const [say, setSay] = useState("");
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [album, setAlbum] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const shown = all ? post.comments : post.comments.slice(-2);
  const comment = async () => { const t = say.trim(); if (!t) return; setSay(""); if (!(await send({ op: "comment", postId: post.id, id: makeId(), text: t }))) setSay(t); };
  const heartWords = post.heartNames.map(first);
  return <article className="fp-post" data-testid="fp-post">
    <div className="fp-post-head">
      <FpFace name={post.by.name} size={38} />
      <div className="fp-post-who">
        <span className="fp-post-title">{postHeadline(post.mine ? "You" : post.by.kind === "guest" ? post.by.name : first(post.by.name), post.media)}{post.by.kind === "guest" && <span className="fp-guest">Guest</span>}</span>
        <span className="fp-post-sub">{agoText(post.at)}</span>
      </div>
      {(post.canEdit || post.canRemove) && <QpIconButton onClick={() => { setMenu(true); setSure(false); }} label="Post options" testId="fp-post-menu"><MoreHorizontal size={18} /></QpIconButton>}
    </div>
    {post.caption && <p className="fp-caption">{post.caption}</p>}
    <FpMosaic media={post.media} urls={urls} onOpen={open} testId="fp-mosaic" />
    <div className="fp-actions">
      <button type="button" className="fp-act" aria-pressed={post.hearted} onClick={() => void send({ op: "heart", id: post.id, on: !post.hearted })} aria-label={post.hearted ? "Take back your heart" : "Heart this"} data-testid="fp-heart">
        <Heart size={19} fill={post.hearted ? "currentColor" : "none"} />{post.hearts || ""}
      </button>
      <button type="button" className="fp-act" onClick={() => setAll(true)} aria-label="Comments" data-testid="fp-comments"><MessageCircle size={19} />{post.comments.length || ""}</button>
    </div>
    {post.hearts > 0 && heartWords.length > 0 && <p className="fp-hearted-by">{heartWords.length <= 3 ? `${heartWords.join(", ")} loved this` : `${heartWords.slice(0, 2).join(", ")} and ${post.hearts - 2} more loved this`}</p>}
    {(post.comments.length > 0 || all) && <div className="fp-comments">
      {post.comments.length > 2 && !all && <button type="button" className="fp-show-all" onClick={() => setAll(true)}>See all {post.comments.length} comments</button>}
      {shown.map((c) => <div key={c.id} className="fp-comment">
        <FpFace name={c.by.name} size={28} />
        <span className="fp-comment-body"><b>{c.mine ? "You" : first(c.by.name)}</b>{c.text}</span>
        {c.canRemove && <button type="button" className="fp-comment-del" onClick={() => void send({ op: "uncomment", postId: post.id, id: c.id })} aria-label="Delete comment"><X size={14} /></button>}
      </div>)}
    </div>}
    <form className="fp-say" onSubmit={(e) => { e.preventDefault(); void comment(); }}>
      <input value={say} onChange={(e) => setSay(e.target.value)} placeholder="Add a comment…" aria-label="Add a comment" maxLength={FP_LIMITS.comment} data-testid="fp-say" />
      {say.trim() && <QpIconButton onClick={() => void comment()} label="Send comment"><Send size={17} /></QpIconButton>}
    </form>

    {menu && <QpSheet title="Post" onClose={() => setMenu(false)} testId="fp-post-sheet">
      {album !== null ? <div className="qp-form" data-testid="fp-album-form">
        <input className="qp-field" value={album} onChange={(e) => setAlbum(e.target.value)} maxLength={FP_LIMITS.album} autoFocus aria-label="Album name" placeholder="Album name, like Summer 2026" list="fp-album-names" />
        <datalist id="fp-album-names">{albumNames.map((n) => <option key={n} value={n} />)}</datalist>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <QpButton kind="main" testId="fp-album-save" onClick={async () => { if (await send({ op: "album", id: post.id, album })) { setAlbum(null); setMenu(false); } }}>Save</QpButton>
          {post.album && <QpButton onClick={async () => { if (await send({ op: "album", id: post.id, album: "" })) { setAlbum(null); setMenu(false); } }}>Take out of {post.album}</QpButton>}
          <QpButton onClick={() => setAlbum(null)}>Cancel</QpButton>
        </div>
      </div> : editing !== null ? <div className="qp-form">
        <textarea className="qp-field" value={editing} onChange={(e) => setEditing(e.target.value)} maxLength={FP_LIMITS.caption} autoFocus aria-label="Caption" placeholder="What was happening?" />
        <div style={{ display: "flex", gap: 8 }}><QpButton kind="main" onClick={async () => { if (await send({ op: "caption", id: post.id, caption: editing })) { setEditing(null); setMenu(false); } }}>Save</QpButton><QpButton onClick={() => setEditing(null)}>Cancel</QpButton></div>
      </div> : <div className="qp-list">
        {post.canEdit && <button type="button" className="qp-row" onClick={() => setAlbum(post.album || "")} data-testid="fp-album"><FolderPlus size={17} /><span className="qp-row-main"><span className="qp-row-title">{post.album ? `In ${post.album} · change album` : "Add to an album"}</span></span></button>}
        {post.canEdit && <button type="button" className="qp-row" onClick={() => setEditing(post.caption)}><Pencil size={17} /><span className="qp-row-main"><span className="qp-row-title">{post.caption ? "Edit the caption" : "Add a caption"}</span></span></button>}
        {post.canRemove && (sure
          ? <div className="qp-note is-bad" style={{ marginTop: 8 }}><p style={{ margin: "0 0 10px" }}>Delete this post and its {post.media.length === 1 ? (post.media[0].kind === "video" ? "video" : "photo") : `${post.media.length} files`} for everyone? This can't be undone.</p>
            <div style={{ display: "flex", gap: 8 }}><QpButton kind="danger" testId="fp-delete-yes" onClick={async () => { if (await send({ op: "remove", id: post.id })) setMenu(false); }}><Trash2 size={15} />Delete for everyone</QpButton><QpButton onClick={() => setSure(false)}>Keep it</QpButton></div></div>
          : <button type="button" className="qp-row" onClick={() => setSure(true)} data-testid="fp-delete"><Trash2 size={17} className="qp-bad" /><span className="qp-row-main"><span className="qp-row-title qp-bad">Delete post</span>{post.by.kind === "guest" ? <span className="qp-row-sub">Added by {post.by.name} from the share link</span> : null}</span></button>)}
      </div>}
    </QpSheet>}
  </article>;
}

/** A new post: the picked photos and videos, a line about them, and Post (with how far the upload has got). */
function Compose({ picked, setPicked, feedKey, feedName, call, pickMore, done }: {
  picked: Picked[]; setPicked: (p: Picked[] | null) => void; feedKey: string; feedName: string; call: (path: string, body?: unknown) => Promise<any>;
  pickMore: () => void; done: (d: { feed: FpPage; urls: Record<string, string>; usedBytes: number }, warning: string) => void;
}) {
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState<{ sent: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const close = () => { if (busy) return; picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)); setPicked(null); };
  const post = async () => {
    setBusy({ sent: 0, total: 1 }); setError("");
    const r = await sendAll(picked, (p) => call("/api/family-photos/upload-url", { feed: feedKey, type: p.type, size: p.file.size, thumbSize: p.thumb?.size || 0 }), (sent, total) => setBusy({ sent, total }));
    if (!r.media.length) { setBusy(null); setError(r.error || "Nothing uploaded. Try again."); return; }
    try {
      const d = await call("/api/family-photos/op", { feed: feedKey, op: { op: "post", id: makeId(), caption, media: r.media } });
      picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
      done(d, r.error ? `Posted ${r.media.length} of ${picked.length}. ${r.error}` : "");
    } catch (e: any) { setBusy(null); setError(e.message); }
  };
  const videos = picked.filter((p) => p.kind === "video").length;
  const pct = busy ? Math.min(100, Math.round((busy.sent / busy.total) * 100)) : 0;
  return <QpSheet title="New post" onClose={close} testId="fp-compose-sheet">
    <div className="qp-form">
      <div className="fp-picked">
        {picked.map((p) => <div key={p.key}>
          {p.preview ? <img src={p.preview} alt="" /> : null}
          {p.kind === "video" && <span className="fp-play" aria-hidden><Video size={14} /></span>}
          {!busy && <button type="button" className="fp-unpick" onClick={() => { if (p.preview) URL.revokeObjectURL(p.preview); const rest = picked.filter((x) => x.key !== p.key); setPicked(rest.length ? rest : null); }} aria-label="Take this out"><X size={14} /></button>}
        </div>)}
        {!busy && picked.length < FP_LIMITS.media && <button type="button" className="fp-picked-add" onClick={pickMore} aria-label="Add more"><Plus size={22} /></button>}
      </div>
      <textarea className="qp-field" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={FP_LIMITS.caption} placeholder="Say something about it (optional)" aria-label="Caption" disabled={!!busy} data-testid="fp-caption" />
      {error && <p className="qp-note is-bad" role="alert">{error}</p>}
      {busy ? <div><div className="fp-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Uploading"><span style={{ width: `${pct}%` }} /></div>
        <p className="qp-muted" style={{ margin: "8px 0 0", fontSize: 13 }}>Uploading{videos ? " (videos take a little longer)" : ""}… {pct}%</p></div>
        : <QpButton kind="main" big wide onClick={() => void post()} testId="fp-post-it">Post {mediaWords(picked).replace(/^a /, "1 ")} to {feedName}</QpButton>}
    </div>
  </QpSheet>;
}

/** Sharing: the link (the owner turns it on, copies it, makes a new one), and who's in the feed. */
function ShareSheet({ data, call, close, setToast, changed, send, reload, leave }: {
  data: Loaded; call: (path: string, body?: unknown) => Promise<any>; close: () => void; setToast: (t: string) => void;
  changed: (link: Loaded["link"]) => void; send: (op: FpOp) => Promise<boolean>; reload: () => void; leave: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [freshSure, setFreshSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const { space, link } = data;
  const url = link?.on ? fpShareUrl(link.token, typeof window !== "undefined" ? window.location.origin : undefined) : "";
  const change = async (action: "on" | "off" | "new") => {
    setBusy(true);
    try { const d = await call("/api/family-photos/link", { feed: space.key, action }); changed(d.link); if (action === "new") setToast("New link made. The old one doesn't work any more."); }
    catch (e: any) { setToast(e.message); }
    setBusy(false); setFreshSure(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setToast("Press and hold the link to copy it."); }
  };
  const shareIt = async () => { try { await (navigator as any).share({ title: `${space.name} · Family Photos`, text: "See our family photos and add yours:", url }); } catch { /* closed */ } };
  const pct = data.limitBytes ? data.usedBytes / data.limitBytes : 0;
  return <QpSheet title="Share Family Photos" onClose={close} testId="fp-share-sheet">
    <div className="qp-form">
      <div>
        {space.owner ? <div className="qp-setting" style={{ boxShadow: "none", paddingTop: 0 }}>
          <span style={{ flex: 1 }}><b className="qp-strong" style={{ display: "block" }}>Share with a link</b><span className="qp-muted" style={{ fontSize: 13 }}>Anyone with the link can see the photos and add their own. No account needed.</span></span>
          <QpSwitch on={!!link?.on} onChange={(v) => void change(v ? "on" : "off")} label="Share with a link" testId="fp-link-switch" />
        </div> : !link?.on ? <p className="qp-note">Only {space.ownerName ? first(space.ownerName) : "the feed's owner"} can share this feed with a link.</p> : null}
        {link?.on && <>
          <div className="fp-link" style={{ marginTop: 10 }}>
            <input readOnly value={url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} data-testid="fp-link" />
            <QpButton kind="main" onClick={() => void copy()} testId="fp-copy">{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy"}</QpButton>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            {typeof navigator !== "undefined" && "share" in navigator && <QpButton onClick={() => void shareIt()}><Share2 size={15} />Send…</QpButton>}
            {space.owner && (freshSure
              ? <QpButton kind="danger" disabled={busy} onClick={() => void change("new")} testId="fp-new-link-yes"><RefreshCw size={15} />Yes, make a new link</QpButton>
              : <QpButton kind="plain" disabled={busy} onClick={() => setFreshSure(true)} testId="fp-new-link"><RefreshCw size={15} />Make a new link</QpButton>)}
          </div>
          {freshSure && <p className="qp-muted" style={{ fontSize: 13, margin: "6px 0 0" }}>The old link stops working at once. People who already joined stay in.</p>}
          <p className="qp-note" style={{ marginTop: 12 }}>Guests can see the feed and add photos. With a free Todo Super App account they can join to share videos, heart and comment.</p>
        </>}
      </div>

      <div>
        <p className="qp-label">In this feed</p>
        <div className="qp-list">
          {space.members.map((m) => <div key={m.id} className="qp-row"><FpFace name={m.name} size={30} /><span className="qp-row-main"><span className="qp-row-title">{m.id === data.me ? `${m.name} (you)` : m.name}</span><span className="qp-row-sub">{m.id === space.ownerId ? (space.members.length > 1 ? "Family owner" : "Owner") : "Family"}</span></span></div>)}
          {space.joined.map((j) => <div key={j.id} className="qp-row"><FpFace name={j.name} size={30} /><span className="qp-row-main"><span className="qp-row-title">{j.id === data.me ? `${j.name} (you)` : j.name}</span><span className="qp-row-sub">Joined from the link</span></span>
            {space.owner && <QpIconButton onClick={async () => { if (await send({ op: "unjoin", userId: j.id })) reload(); }} label={`Take ${first(j.name)} out`}><UserMinus size={17} /></QpIconButton>}
          </div>)}
        </div>
        {space.kind === "joined" && <div style={{ marginTop: 10 }}><QpButton kind="danger" onClick={leave} testId="fp-leave"><LogOut size={15} />Leave this feed</QpButton></div>}
      </div>

      {space.owner && <div>
        <p className="qp-label">Storage</p>
        <QpBar value={pct} tone={pct > 0.9 ? "bad" : "accent"} label="Storage used" />
        <p className="qp-muted" style={{ fontSize: 13, margin: "6px 0 0" }}>{formatBytes(data.usedBytes)} of {formatBytes(data.limitBytes)} · {pct > 0.9 ? "Almost full. Todo Super App Unlimited has 50 GB." : "Photos and videos use your Arise storage space."}</p>
      </div>}
    </div>
  </QpSheet>;
}

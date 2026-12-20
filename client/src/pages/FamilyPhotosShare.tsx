// The page a Family Photos share link opens (arisetodo.com/app#/family-photos/<link>), no account needed: the
// family's feed to look through, and Add photos under the name a guest types. Videos, hearts and comments need a
// free Todo Super App account: the page says so where they'd be, and a signed-in visitor can join the feed in one tap
// (then it's in their own Family Photos plugin). In arisetodo.com's own look: dark, Inter, amber.
// The website's page only: the iPhone app leaves it out (script/todoBundle.mjs).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useRoute } from "wouter";
import { Camera, Heart, ImagePlus, Loader2, Lock, MessageCircle, MoreHorizontal, Plus, Trash2, Video, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import {
  FP_ACCOUNT_WORDS, FP_GUEST_KEY, FP_GUEST_NAME_KEY, FP_JOIN_PENDING_KEY, FP_LIMITS, FP_OPEN_KEY, agoText, postHeadline,
  type FpPage, type FpPostView,
} from "@shared/familyPhotos";
import { FpFace, FpMosaic, FpViewer, makeId, preparePicked, sendAll, shortName, type Picked } from "@/components/family-photos/fpParts";

const store = (key: string, value?: string | null) => {
  try { if (value === undefined) return localStorage.getItem(key) || ""; if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* not kept */ }
  return value || "";
};
/** This browser's own secret, made once, so a guest can take back what they posted from here. */
function guestSecret(): string {
  let s = store(FP_GUEST_KEY);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(s)) {
    const bytes = new Uint8Array(18); crypto.getRandomValues(bytes);
    s = Array.from(bytes, (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b & 63]).join("");
    store(FP_GUEST_KEY, s);
  }
  return s;
}
const first = shortName;

type Loaded = { name: string; people: number; feed: FpPage; urls: Record<string, string> };

export default function FamilyPhotosShare() {
  const [, params] = useRoute("/family-photos/:token");
  const [, go] = useLocation();
  const token = params?.token || "";
  const { user, token: auth } = useAuth();
  const me = useMemo(guestSecret, []);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [viewing, setViewing] = useState<{ post: FpPostView; index: number } | null>(null);
  const [composing, setComposing] = useState<Picked[] | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [moreBusy, setMoreBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const pickRef = useRef<HTMLInputElement>(null);
  const asking = useRef(new Set<string>());
  const base = `${API_BASE}/api/public/family-photos/${encodeURIComponent(token)}`;

  const post = useCallback(async (path: string, body: unknown) => {
    const res = await fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error((out as any).message || "Something went wrong. Try again."), { status: res.status, code: (out as any).code });
    return out as any;
  }, [base]);

  useEffect(() => {
    let live = true;
    fetch(`${base}?me=${encodeURIComponent(me)}`).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || "This link isn't working."); return d as Loaded; })
      .then((d) => { if (!live) return; setData(d); setUrls((u) => ({ ...u, ...d.urls })); document.title = `${d.name} · Family Photos`; })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [base, me]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 4200); return () => window.clearTimeout(t); }, [toast]);
  // The whole page is the website's dark look, past the edges too (overscroll on a phone).
  useEffect(() => { const b = document.body.style.background; document.body.style.background = "#0b0b0d"; return () => { document.body.style.background = b; }; }, []);

  const want = useCallback((paths: string[]) => {
    const missing = paths.filter((p) => p && !urls[p] && !asking.current.has(p));
    if (!missing.length) return;
    missing.forEach((p) => asking.current.add(p));
    post("/urls", { paths: missing }).then((d) => setUrls((u) => ({ ...u, ...d.urls }))).catch(() => {}).finally(() => missing.forEach((p) => asking.current.delete(p)));
  }, [post, urls]);

  const more = async () => {
    if (!data || moreBusy) return;
    setMoreBusy(true);
    try {
      const last = data.feed.posts[data.feed.posts.length - 1];
      const r = await fetch(`${base}?me=${encodeURIComponent(me)}&before=${encodeURIComponent(last.id)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      setData((x) => (x ? { ...x, feed: { ...d.feed, posts: [...x.feed.posts, ...d.feed.posts] } } : x)); setUrls((u) => ({ ...u, ...d.urls }));
    } catch (e: any) { setToast(e?.message || "Couldn't load more. Try again."); }
    setMoreBusy(false);
  };

  const pickFiles = async (list: FileList | null) => {
    const files = [...(list || [])];
    if (!files.length) return;
    const room = FP_LIMITS.guestMedia - (composing?.length || 0);
    const { picked } = await preparePicked(files.slice(0, Math.max(0, room)));
    const photos = picked.filter((p) => p.kind === "photo");
    picked.filter((p) => p.kind === "video").forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
    if (photos.length < picked.length) setAccount("Videos are for people with an account.");
    else if (files.length > room) setToast(`Up to ${FP_LIMITS.guestMedia} photos at a time.`);
    if (photos.length) setComposing((c) => [...(c || []), ...photos]);
  };

  const join = async () => {
    setJoining(true);
    try {
      const res = await fetch(`${API_BASE}/api/family-photos/join`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}` }, body: JSON.stringify({ token }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || "Couldn't join just now.");
      store(FP_OPEN_KEY, d.feed); store(FP_JOIN_PENDING_KEY, null);
      go("/lifehub?go=pro&app=family-photos");
    } catch (e: any) { setToast(e.message); setJoining(false); }
  };
  const signUp = (create: boolean) => { store(FP_JOIN_PENDING_KEY, token); go(create ? "/signin?create" : "/signin"); };

  if (error) return <main className="fps fps-center" data-testid="fp-share-page">
    <Brand />
    <div className="fps-card" style={{ textAlign: "center", maxWidth: 420 }}>
      <Camera size={36} className="fps-amber" style={{ margin: "0 auto 10px" }} />
      <h1 className="fps-h2">This photo link isn't on</h1>
      <p className="fps-muted">{error}</p>
    </div>
  </main>;

  return <main className="fps" data-testid="fp-share-page">
    <div className="fps-wrap">
      <Brand right={!user ? <button type="button" className="fps-link" onClick={() => signUp(false)}>Sign in</button> : null} />
      <header className="fps-hero">
        <p className="fps-kicker">FAMILY PHOTOS</p>
        <h1 className="fps-h1">{data ? data.name : " "}</h1>
        <p className="fps-muted">{data ? `${data.feed.total} ${data.feed.total === 1 ? "post" : "posts"} · shared with you by link` : "Opening the photos…"}</p>
        <button type="button" className="fps-btn is-amber is-big" onClick={() => pickRef.current?.click()} disabled={!data} data-testid="fp-guest-add"><ImagePlus size={19} />Add your photos</button>
        <p className="fps-faint" style={{ margin: "8px 0 0", fontSize: 13 }}>No account needed</p>
        <input ref={pickRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void pickFiles(e.target.files); e.target.value = ""; }} />
      </header>

      <section className="fps-card fps-account" data-testid="fp-account-card">
        {user ? <>
          <p style={{ margin: 0 }}><b>Signed in as {first(user.displayName)}.</b> Join {data?.name || "this feed"} to share videos, heart and comment. It'll be in your Family Photos in Todo Super App.</p>
          <button type="button" className="fps-btn is-amber" onClick={() => void join()} disabled={joining} data-testid="fp-join">{joining ? <Loader2 size={16} className="fp-spin" /> : <Plus size={16} />}Join this feed</button>
        </> : <>
          <p style={{ margin: 0 }}><b>Want to share videos, heart and comment?</b> Make a free Todo Super App account and you'll join {data?.name || "this feed"}.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="fps-btn is-white" onClick={() => signUp(true)} data-testid="fp-create">Create free account</button>
            <button type="button" className="fps-btn" onClick={() => signUp(false)}>I have one</button>
          </div>
        </>}
      </section>

      {!data ? <p className="fps-muted" style={{ textAlign: "center", padding: "40px 0" }}><Loader2 size={20} className="fp-spin" /></p>
        : data.feed.posts.length ? <div className="fps-feed" data-testid="fp-feed">
          {data.feed.posts.map((p) => <GuestPost key={p.id} post={p} urls={urls} open={(index) => setViewing({ post: p, index })} locked={(what) => setAccount(what)}
            remove={async () => { try { const d = await post("/remove", { me, id: p.id }); setData((x) => (x ? { ...x, feed: d.feed } : x)); setUrls((u) => ({ ...u, ...d.urls })); setToast("Deleted."); } catch (e: any) { setToast(e.message); } }} />)}
          {data.feed.more && <div style={{ textAlign: "center", marginTop: 16 }}><button type="button" className="fps-btn" onClick={() => void more()} disabled={moreBusy}>{moreBusy && <Loader2 size={15} className="fp-spin" />}Show older posts</button></div>}
        </div>
        : <div className="fps-card" style={{ textAlign: "center" }}><p style={{ margin: "0 0 4px", fontWeight: 700 }}>No photos yet</p><p className="fps-muted" style={{ margin: 0 }}>Be the first: add some of yours.</p></div>}

      <footer className="fps-foot">Photos here are private to the family and people they gave this link. <a href="/" className="fps-link">Made with Todo Super App</a></footer>
    </div>

    {composing && data && <GuestCompose picked={composing} setPicked={setComposing} name={data.name} pickMore={() => pickRef.current?.click()}
      upload={(p) => post("/upload-url", { type: p.type, size: p.file.size, thumbSize: p.thumb?.size || 0 })}
      publish={async (body) => { const d = await post("/post", { ...body, me, id: makeId() }); setData((x) => (x ? { ...x, feed: d.feed } : x)); setUrls((u) => ({ ...u, ...d.urls })); }}
      done={(msg) => { setComposing(null); setToast(msg); }} />}
    {account !== null && <AccountSheet why={account} name={data?.name || "this feed"} signedIn={!!user} close={() => setAccount(null)} signUp={signUp} join={() => void join()} />}
    {viewing && <FpViewer media={viewing.post.media} start={viewing.index} urls={urls} want={want} close={() => setViewing(null)} caption={viewing.post.caption} />}
    {toast && <div className="fp-toast" role="status">{toast}</div>}
  </main>;
}

function Brand({ right }: { right?: ReactNode }) {
  return <div className="fps-brand"><a href="/" className="fps-logo">Todo <span>Super App</span><small className="fps-by">by Arise</small><i aria-hidden /></a>{right}</div>;
}

/** A post as a guest sees it: hearts and comments show, and tapping them says they need an account. */
function GuestPost({ post, urls, open, locked, remove }: { post: FpPostView; urls: Record<string, string>; open: (i: number) => void; locked: (why: string) => void; remove: () => Promise<void> }) {
  const [menu, setMenu] = useState(false);
  const [sure, setSure] = useState(false);
  return <article className="fp-post" data-testid="fp-post">
    <div className="fp-post-head">
      <FpFace name={post.by.name} size={38} />
      <div className="fp-post-who">
        <span className="fp-post-title">{postHeadline(post.mine ? "You" : post.by.kind === "guest" ? post.by.name : first(post.by.name), post.media)}{post.by.kind === "guest" && !post.mine && <span className="fp-guest">Guest</span>}</span>
        <span className="fp-post-sub">{agoText(post.at)}</span>
      </div>
      {post.canRemove && <button type="button" className="fp-act" onClick={() => { setMenu((m) => !m); setSure(false); }} aria-label="Post options" aria-expanded={menu}><MoreHorizontal size={18} /></button>}
    </div>
    {menu && <div className="fps-menu">{sure
      ? <><span>Delete your post for everyone?</span><button type="button" className="fps-btn is-danger" onClick={() => void remove()} data-testid="fp-guest-delete-yes"><Trash2 size={15} />Delete</button><button type="button" className="fps-btn" onClick={() => setMenu(false)}>Keep</button></>
      : <button type="button" className="fps-btn is-danger" onClick={() => setSure(true)} data-testid="fp-guest-delete"><Trash2 size={15} />Delete my post</button>}</div>}
    {post.caption && <p className="fp-caption">{post.caption}</p>}
    <FpMosaic media={post.media} urls={urls} onOpen={open} />
    <div className="fp-actions">
      <button type="button" className="fp-act" onClick={() => locked("Hearts are for people with an account.")} aria-label="Heart this (needs an account)" data-testid="fp-guest-heart"><Heart size={19} />{post.hearts || ""}<Lock size={12} className="fp-locked" /></button>
      <button type="button" className="fp-act" onClick={() => locked("Comments are for people with an account.")} aria-label="Comment (needs an account)"><MessageCircle size={19} />{post.comments.length || ""}<Lock size={12} className="fp-locked" /></button>
    </div>
    {post.comments.length > 0 && <div className="fp-comments">
      {post.comments.slice(-3).map((c) => <div key={c.id} className="fp-comment"><FpFace name={c.by.name} size={28} /><span className="fp-comment-body"><b>{first(c.by.name)}</b>{c.text}</span></div>)}
    </div>}
  </article>;
}

/** A guest's post: their name (kept on this device), the photos, a line about them. */
function GuestCompose({ picked, setPicked, name, pickMore, upload, publish, done }: {
  picked: Picked[]; setPicked: (p: Picked[] | null) => void; name: string; pickMore: () => void;
  upload: (p: Picked) => Promise<any>; publish: (body: { name: string; caption: string; media: unknown[] }) => Promise<void>; done: (msg: string) => void;
}) {
  const [who, setWho] = useState(() => store(FP_GUEST_NAME_KEY));
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const close = () => { if (busy !== null) return; picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)); setPicked(null); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); });
  const go = async () => {
    const n = who.trim();
    if (!n) { setError("Type your name so the family knows who shared these."); return; }
    store(FP_GUEST_NAME_KEY, n); setError(""); setBusy(0);
    const r = await sendAll(picked, upload, (sent, total) => setBusy(Math.min(100, Math.round((sent / total) * 100))));
    if (!r.media.length) { setBusy(null); setError(r.error || "Nothing uploaded. Try again."); return; }
    try {
      await publish({ name: n, caption, media: r.media });
      picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
      done(r.error ? `Posted ${r.media.length} of ${picked.length}. ${r.error}` : `Thanks, ${first(n)}! Your photos are in.`);
    } catch (e: any) { setBusy(null); setError(e.message); }
  };
  return <div className="fps-sheet-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div className="fps-sheet" role="dialog" aria-modal="true" aria-label="Add your photos" data-testid="fp-guest-compose">
      <div className="fps-sheet-head"><h2 className="fps-h2" style={{ margin: 0, flex: 1 }}>Add to {name}</h2><button type="button" className="fp-round" onClick={close} aria-label="Close"><X size={19} /></button></div>
      <div className="fp-picked">
        {picked.map((p) => <div key={p.key}>{p.preview ? <img src={p.preview} alt="" /> : null}
          {busy === null && <button type="button" className="fp-unpick" onClick={() => { if (p.preview) URL.revokeObjectURL(p.preview); const rest = picked.filter((x) => x.key !== p.key); setPicked(rest.length ? rest : null); }} aria-label="Take this out"><X size={14} /></button>}</div>)}
        {busy === null && picked.length < FP_LIMITS.guestMedia && <button type="button" className="fp-picked-add" onClick={pickMore} aria-label="Add more photos"><Plus size={22} /></button>}
      </div>
      <label className="fps-field"><span>Your name</span><input value={who} onChange={(e) => { setWho(e.target.value); if (e.target.value.trim()) setError(""); }} maxLength={FP_LIMITS.name} placeholder="Like Aunt Sue" autoComplete="name" disabled={busy !== null} data-testid="fp-guest-name" /></label>
      <label className="fps-field"><span>Say something (optional)</span><textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={FP_LIMITS.caption} placeholder="From the reunion!" disabled={busy !== null} /></label>
      <p className="fps-faint" style={{ margin: 0, fontSize: 13 }}><Video size={13} style={{ display: "inline", verticalAlign: -2, marginRight: 4 }} />{FP_ACCOUNT_WORDS}</p>
      {error && <p className="fps-error" role="alert">{error}</p>}
      {busy !== null ? <div><div className="fp-progress" role="progressbar" aria-valuenow={busy} aria-valuemin={0} aria-valuemax={100} aria-label="Uploading"><span style={{ width: `${busy}%` }} /></div><p className="fps-muted" style={{ margin: "8px 0 0", fontSize: 13 }}>Uploading… {busy}%</p></div>
        : <button type="button" className="fps-btn is-amber is-big is-wide" onClick={() => void go()} data-testid="fp-guest-post">Post {picked.length} {picked.length === 1 ? "photo" : "photos"}</button>}
    </div>
  </div>;
}

/** What an account adds, and how to get one (or join, when they're signed in). */
function AccountSheet({ why, name, signedIn, close, signUp, join }: { why: string; name: string; signedIn: boolean; close: () => void; signUp: (create: boolean) => void; join: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [close]);
  return <div className="fps-sheet-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div className="fps-sheet" role="dialog" aria-modal="true" aria-label="Get a free account" data-testid="fp-account-sheet">
      <div className="fps-sheet-head"><h2 className="fps-h2" style={{ margin: 0, flex: 1 }}>{why}</h2><button type="button" className="fp-round" onClick={close} aria-label="Close"><X size={19} /></button></div>
      <ul className="fps-perks">
        <li><Video size={18} />Share videos with the family</li>
        <li><Heart size={18} />Heart the photos you love</li>
        <li><MessageCircle size={18} />Comment and talk together</li>
        <li><Camera size={18} />{name} in your own Todo Super App</li>
      </ul>
      {signedIn ? <button type="button" className="fps-btn is-amber is-big is-wide" onClick={join}>Join {name}</button>
        : <><button type="button" className="fps-btn is-amber is-big is-wide" onClick={() => signUp(true)}>Create a free account</button>
          <button type="button" className="fps-btn is-wide" onClick={() => signUp(false)} style={{ marginTop: 8 }}>I have an account</button></>}
      <p className="fps-faint" style={{ margin: "10px 0 0", fontSize: 13, textAlign: "center" }}>Free. You can still add photos without one.</p>
    </div>
  </div>;
}

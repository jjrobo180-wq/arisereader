// Arise Memories (shared/memories.ts, server/memories.ts): the family photo vault, a premium plugin that
// opens inside LifeHub, FamilyHub and WorkHub. Photos, AI search, albums, On this day and the yearbook.
// The family's photos are private to the family: there are no share links anywhere in it.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  BookHeart, Camera, Check, ChevronLeft, ChevronRight, Download, FolderPlus, Heart, Images, Loader2, Lock, MapPin, Pencil, Plus,
  Printer, Search, Sparkles, Trash2, Upload, Users, X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { esc, printPage } from "@/components/pro/kit";
import { formatBytes } from "@shared/driveApp";
import {
  buildYearbook, describeQuery, emptyVault, exifDay, onThisDay, parseMemoryQuery, photoYears, searchMemories, sortPhotos, yearsAgoText,
  MEMORY_TYPES, type MemoriesVault, type MemoryAlbum, type MemoryOp, type MemoryPhoto, type NewPhoto, type PhotoPatch,
} from "@shared/memories";
import "./memories.css";

type Space = { kind: "family" | "me"; name: string; members: { id: number; name: string }[]; owner: boolean };
type Tab = "photos" | "albums" | "today" | "yearbook";
const TABS: { id: Tab; label: string }[] = [{ id: "photos", label: "Photos" }, { id: "albums", label: "Albums" }, { id: "today", label: "On this day" }, { id: "yearbook", label: "Yearbook" }];
const PAGE = 60;
const pad = (n: number) => String(n).padStart(2, "0");
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dayText = (k: string) => { const d = new Date(`${k}T12:00:00`); return Number.isNaN(+d) ? k : d.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }); };
const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** The day a photo was taken: its own EXIF date when there is one, else the file's date. */
async function takenDay(file: File): Promise<string> {
  try {
    const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    let text = ""; for (let i = 0; i < head.length; i++) text += String.fromCharCode(head[i]);
    const d = exifDay(text); if (d) return d;
  } catch { /* fall back to the file date */ }
  const d = new Date(file.lastModified || Date.now());
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A small JPEG copy (480 px) for the grid, so a screen of photos doesn't load a screen of 5 MB files. Null when the browser can't draw it (some HEIC). */
async function thumbnail(file: File): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 480 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    return await new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/jpeg", 0.8));
  } catch { return null; }
}

function put(url: string, body: Blob, type: string): Promise<void> {
  return fetch(url, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "false" }, body }).then((r) => { if (!r.ok) throw new Error(`status ${r.status}`); });
}

export default function MemoriesApp() {
  const { token } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const [vault, setVault] = useState<MemoriesVault>(emptyVault);
  const [space, setSpace] = useState<Space | null>(null);
  const [usage, setUsage] = useState({ used: 0, limit: 0 });
  const [me, setMe] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("photos");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [viewing, setViewing] = useState<{ list: MemoryPhoto[]; index: number } | null>(null);
  const [upload, setUpload] = useState<{ done: number; total: number } | null>(null);
  const [night, setNight] = useState(false);
  const pickRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const asking = useRef(new Set<string>());

  const call = useCallback(async (path: string, body?: unknown) => {
    const res = await fetch(`${API_BASE}${path}`, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error((data as any).message || "Something went wrong. Try again."), { status: res.status });
    return data as any;
  }, [token]);

  const load = useCallback(() => {
    setState("loading");
    call("/api/memories").then((d) => { setVault(d.vault); setSpace(d.space); setUsage({ used: d.usedBytes, limit: d.limitBytes }); setMe(d.me); setState("ready"); })
      .catch(() => setState("error"));
  }, [call]);
  useEffect(() => { if (token) load(); }, [token, load]);
  // Night: whatever the hub around it is wearing (todo-night, hub-night), also for the viewer drawn over the page.
  useEffect(() => {
    const check = () => setNight(!!rootRef.current?.closest(".todo-night, .hub-night, .dark") || document.body.classList.contains("todo-night") || document.body.classList.contains("hub-night"));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { attributes: true, attributeFilter: ["class"], subtree: true });
    return () => mo.disconnect();
  }, []);
  useEffect(() => { if (!notice) return; const t = window.setTimeout(() => setNotice(""), 4000); return () => window.clearTimeout(t); }, [notice]);

  const send = useCallback(async (op: MemoryOp): Promise<boolean> => {
    try { const d = await call("/api/memories/op", { op }); setVault(d.vault); setUsage((u) => ({ ...u, used: d.usedBytes })); return true; }
    catch (e: any) { setNotice(e.message); return false; }
  }, [call]);

  /** Signed links for the photos on screen, asked for in batches and kept for the visit. */
  const want = useCallback((paths: string[]) => {
    const missing = paths.filter((p) => p && !urls[p] && !asking.current.has(p)).slice(0, 120);
    if (!missing.length) return;
    missing.forEach((p) => asking.current.add(p));
    call("/api/memories/urls", { paths: missing }).then((d) => setUrls((u) => ({ ...u, ...d.urls }))).catch(() => {}).finally(() => missing.forEach((p) => asking.current.delete(p)));
  }, [call, urls]);
  const thumbOf = (p: MemoryPhoto) => urls[p.thumbPath || p.path] || (p.thumbPath ? urls[p.path] : "");

  const people = useMemo(() => [...new Set([...vault.people, ...(space?.members.map((m) => m.name.split(" ")[0]) || [])])].filter(Boolean), [vault.people, space]);

  async function addFiles(list: FileList | null) {
    const files = [...(list || [])].filter((f) => MEMORY_TYPES[f.type] || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(f.name));
    if (!files.length) { if (list?.length) setNotice("Memories keeps photos: JPEG, PNG, HEIC, WebP or GIF."); return; }
    setUpload({ done: 0, total: files.length });
    const added: NewPhoto[] = [];
    for (const file of files) {
      try {
        const type = MEMORY_TYPES[file.type] ? file.type : /\.png$/i.test(file.name) ? "image/png" : /\.hei[cf]$/i.test(file.name) ? "image/heic" : "image/jpeg";
        const [day, thumb] = await Promise.all([takenDay(file), thumbnail(file)]);
        const link = await call("/api/memories/upload-url", { name: file.name, size: file.size, type, thumbSize: thumb?.size || 0 });
        await put(link.signedUrl, file, type);
        let thumbPath: string | undefined;
        if (thumb && link.thumbUrl) { try { await put(link.thumbUrl, thumb, "image/jpeg"); thumbPath = link.thumbPath; } catch { /* the full photo shows instead */ } }
        added.push({ id: link.id, path: link.path, ...(thumbPath ? { thumbPath } : {}), name: file.name.slice(0, 120), size: file.size + (thumbPath ? thumb!.size : 0), contentType: type, takenAt: day });
      } catch (e: any) {
        setNotice(e?.status === 413 ? e.message : `${file.name} didn't upload. ${e?.message || ""}`.trim());
        if (e?.status === 413) break;
      }
      setUpload((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    if (added.length && (await send({ op: "add", photos: added }))) {
      setNotice(`${added.length} photo${added.length === 1 ? "" : "s"} added.`);
      void lookAt(added.map((p) => p.id));
    }
    setUpload(null);
  }

  /** The AI looks at new photos one at a time, in the background, so search can find what's in them. */
  async function lookAt(ids: string[]) {
    for (const id of ids) {
      try { const d = await call("/api/memories/describe", { id }); if (d.photo) setVault((v) => ({ ...v, photos: v.photos.map((p) => (p.id === id ? d.photo : p)) })); }
      catch (e: any) { if ([402, 403, 429, 503].includes(e?.status)) return; }
    }
  }

  const open = (list: MemoryPhoto[], index: number) => setViewing({ list, index });
  const pct = usage.limit ? Math.min(100, (usage.used / usage.limit) * 100) : 0;

  return <div ref={rootRef} className="memories-app p-3 sm:p-5" data-night={night ? "1" : undefined} data-testid="memories-app">
    <header className="flex flex-wrap items-start gap-3">
      <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm" style={{ background: "linear-gradient(135deg, #c2410c, #e11d48)" }}><Images size={24} /></span>
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-black leading-tight">Memories</h1>
        <p className="m-soft flex flex-wrap items-center gap-1.5 text-[13px] font-semibold" data-testid="memories-space">
          <Lock size={13} />{space?.kind === "family" ? <>Shared with {space.name} · {space.members.length} {space.members.length === 1 ? "person" : "people"}, nobody else</> : <>Only you. Join a FamilyHub to share with your family.</>}
        </p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="m-btn" onClick={() => cameraRef.current?.click()} aria-label="Take a photo"><Camera size={17} /></button>
        <button type="button" className="m-btn m-btn-primary" onClick={() => pickRef.current?.click()} disabled={!!upload || state !== "ready"} data-testid="memories-upload">
          {upload ? <><Loader2 size={16} className="animate-spin" />{upload.done}/{upload.total}</> : <><Upload size={16} />Add photos</>}
        </button>
      </div>
      <input ref={pickRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
    </header>

    <div className="mt-3 flex items-center gap-3" data-testid="memories-meter">
      <div className="m-meter flex-1"><span style={{ width: `${usage.used > 0 ? Math.max(1, pct) : 0}%` }} /></div>
      <span className="m-faint shrink-0 text-xs font-semibold">{formatBytes(usage.used)} of {usage.limit ? formatBytes(usage.limit) : "…"}</span>
    </div>

    <nav className="mt-4 flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Memories">
      {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="m-tab" onClick={() => setTab(t.id)} data-testid={`memories-tab-${t.id}`}>{t.label}</button>)}
    </nav>

    {notice && <p className="m-card mt-3 px-4 py-3 text-sm font-semibold" role="status">{notice}</p>}

    <div className="mt-4">
      {state === "loading" ? <p className="m-soft py-16 text-center text-sm font-semibold"><Loader2 size={18} className="mr-2 inline animate-spin" />Opening your photos…</p>
        : state === "error" ? <div className="m-card p-6 text-center"><p className="font-bold">Memories couldn't open just now.</p><button type="button" className="m-btn mt-3" onClick={load}>Try again</button></div>
        : tab === "photos" ? <PhotosTab vault={vault} people={people} want={want} thumbOf={thumbOf} open={open} send={send} canDelete={(p) => !!space?.owner || p.addedBy === me} onAdd={() => pickRef.current?.click()} />
        : tab === "albums" ? <AlbumsTab vault={vault} want={want} thumbOf={thumbOf} open={open} send={send} />
        : tab === "today" ? <TodayTab vault={vault} want={want} thumbOf={thumbOf} open={open} />
        : <YearbookTab vault={vault} want={want} thumbOf={thumbOf} urls={urls} call={call} />}
    </div>

    {viewing && <Viewer night={night} list={viewing.list} index={viewing.index} setIndex={(i) => setViewing((v) => (v ? { ...v, index: i } : v))} close={() => setViewing(null)}
      vault={vault} people={people} urls={urls} want={want} send={send} call={call} lookAt={lookAt} canDelete={(p) => !!space?.owner || p.addedBy === me} />}
  </div>;
}

type GridProps = { want: (paths: string[]) => void; thumbOf: (p: MemoryPhoto) => string; open: (list: MemoryPhoto[], index: number) => void };

function Grid({ photos, want, thumbOf, open, select, testid = "memories-grid" }: GridProps & { photos: MemoryPhoto[]; select?: { on: Set<string>; toggle: (id: string) => void }; testid?: string }) {
  const [shown, setShown] = useState(PAGE);
  const list = photos.slice(0, shown);
  useEffect(() => { want(list.map((p) => p.thumbPath || p.path)); }, [list, want]);
  return <>
    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2 lg:grid-cols-6" data-testid={testid}>
      {list.map((p, i) => <button key={p.id} type="button" className="m-tile" aria-pressed={select ? select.on.has(p.id) : undefined} aria-label={p.caption || p.aiCaption || `Photo from ${dayText(p.takenAt)}`}
        onClick={() => (select ? select.toggle(p.id) : open(photos, i))}>
        {thumbOf(p) ? <img src={thumbOf(p)} alt="" loading="lazy" /> : null}
        {select && <span className="m-check">{select.on.has(p.id) && <Check size={14} />}</span>}
        {p.favorite && <Heart size={16} fill="currentColor" className="m-fav-dot" />}
      </button>)}
    </div>
    {photos.length > shown && <div className="mt-3 text-center"><button type="button" className="m-btn" onClick={() => setShown((n) => n + PAGE)}>Show more ({photos.length - shown})</button></div>}
  </>;
}

function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return <div className="m-card flex flex-col items-center px-6 py-12 text-center">
    <span className="m-accent mb-3">{icon}</span>
    <p className="text-lg font-black">{title}</p>
    <p className="m-soft mt-1 max-w-md text-sm">{body}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>;
}

function PhotosTab({ vault, people, send, canDelete, onAdd, ...grid }: GridProps & { vault: MemoriesVault; people: string[]; send: (op: MemoryOp) => Promise<boolean>; canDelete: (p: MemoryPhoto) => boolean; onAdd: () => void }) {
  const [q, setQ] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [toAlbum, setToAlbum] = useState(false);
  const query = useMemo(() => parseMemoryQuery(q, people), [q, people]);
  const found = useMemo(() => (q.trim() ? searchMemories(vault, query) : sortPhotos(vault.photos)), [q, query, vault]);
  const years = useMemo(() => photoYears(vault.photos).slice(0, 4), [vault.photos]);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chip = (label: string) => { const on = q.toLowerCase().split(/\s+/).includes(label.toLowerCase()); return <button key={label} type="button" className="m-chip" aria-pressed={on} onClick={() => setQ((s) => (on ? s.replace(new RegExp(`\\b${label}\\b`, "i"), "").replace(/\s+/g, " ").trim() : `${s} ${label}`.trim()))}>{label}</button>; };
  const done = () => { setSelecting(false); setPicked(new Set()); setToAlbum(false); };
  if (!vault.photos.length) return <Empty icon={<Images size={40} />} title="Start your family's vault" body="Add photos from your phone or computer. Tag who's in them, make albums together, and search for any moment the way you'd say it." action={<button type="button" className="m-btn m-btn-primary" onClick={onAdd}><Upload size={16} />Add photos</button>} />;
  const mine = [...picked].map((id) => vault.photos.find((p) => p.id === id)).filter((p): p is MemoryPhoto => !!p);
  return <div className="space-y-3">
    <div className="relative">
      <Search size={18} className="m-faint absolute left-4 top-1/2 -translate-y-1/2" />
      <input value={q} onChange={(e) => setQ(e.target.value)} className="m-input m-search" placeholder="Try “Grandma at the beach, 2024”" aria-label="Search photos" data-testid="memories-search" />
    </div>
    <div className="flex gap-1.5 overflow-x-auto pb-1">{chip("favorites")}{people.slice(0, 8).map(chip)}{years.map((y) => chip(String(y)))}</div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="m-soft text-sm font-semibold" data-testid="memories-found">{q.trim() ? <>{found.length} found{describeQuery(query) ? <> · {describeQuery(query)}</> : null}</> : <>{vault.photos.length} photo{vault.photos.length === 1 ? "" : "s"}</>}</p>
      <button type="button" className="m-btn" onClick={() => (selecting ? done() : setSelecting(true))}>{selecting ? "Done" : "Select"}</button>
    </div>
    {selecting && <div className="m-card flex flex-wrap items-center gap-2 p-3">
      <span className="text-sm font-bold">{picked.size} selected</span>
      <button type="button" className="m-btn" disabled={!picked.size} onClick={() => setToAlbum((x) => !x)}><FolderPlus size={16} />Add to album</button>
      <button type="button" className="m-btn" disabled={!picked.size} onClick={async () => { for (const p of mine) if (!p.favorite) await send({ op: "edit", id: p.id, patch: { favorite: true } }); done(); }}><Heart size={16} />Favorite</button>
      <button type="button" className="m-btn m-btn-danger" disabled={!mine.some(canDelete)} onClick={async () => { if (await send({ op: "remove", ids: mine.filter(canDelete).map((p) => p.id) })) done(); }}><Trash2 size={16} />Delete{mine.some((p) => !canDelete(p)) ? " mine" : ""}</button>
      {toAlbum && <div className="flex w-full flex-wrap gap-1.5">{vault.albums.length ? vault.albums.map((a) => <button key={a.id} type="button" className="m-chip" onClick={async () => { if (await send({ op: "album-add", albumId: a.id, ids: [...picked] })) done(); }}>{a.name}</button>) : <span className="m-soft text-sm">Make an album in Albums first.</span>}</div>}
    </div>}
    {found.length ? <Grid photos={found} {...grid} select={selecting ? { on: picked, toggle } : undefined} />
      : <Empty icon={<Search size={36} />} title="No photos match" body={`Nothing for “${q.trim()}” yet. Search looks at who's tagged, the date, places, captions and what the AI saw in each photo. Tag people on a photo to find them by name.`} />}
  </div>;
}

function AlbumsTab({ vault, send, ...grid }: GridProps & { vault: MemoriesVault; send: (op: MemoryOp) => Promise<boolean> }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [naming, setNaming] = useState<{ id?: string; name: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const album = vault.albums.find((a) => a.id === openId) || null;
  const inAlbum = (a: MemoryAlbum) => sortPhotos(vault.photos.filter((p) => p.albumIds.includes(a.id)));
  const coverOf = (a: MemoryAlbum) => vault.photos.find((p) => p.id === a.coverId) || inAlbum(a)[0];
  useEffect(() => { grid.want(vault.albums.map(coverOf).filter((p): p is MemoryPhoto => !!p).map((p) => p.thumbPath || p.path)); }); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!naming?.name.trim()) return;
    const ok = naming.id ? await send({ op: "album-rename", id: naming.id, name: naming.name }) : await send({ op: "album-new", id: makeId(), name: naming.name });
    if (ok) setNaming(null);
  };
  const namer = naming && <div className="m-card flex flex-wrap gap-2 p-3">
    <input autoFocus value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") void save(); }} className="m-input min-w-0 flex-1" placeholder="Album name, like Summer at the lake" aria-label="Album name" data-testid="memories-album-name" />
    <button type="button" className="m-btn m-btn-primary" onClick={() => void save()}>{naming.id ? "Rename" : "Make album"}</button>
    <button type="button" className="m-btn" onClick={() => setNaming(null)}>Cancel</button>
  </div>;
  if (album) {
    const photos = inAlbum(album);
    const others = sortPhotos(vault.photos.filter((p) => !p.albumIds.includes(album.id)));
    return <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="m-btn" onClick={() => { setOpenId(null); setAdding(false); }}><ChevronLeft size={16} />Albums</button>
        <h2 className="min-w-0 flex-1 truncate text-xl font-black">{album.name}</h2>
        <button type="button" className="m-btn" onClick={() => setNaming({ id: album.id, name: album.name })} aria-label="Rename album"><Pencil size={15} /></button>
        <button type="button" className="m-btn m-btn-danger" onClick={async () => { if (await send({ op: "album-remove", id: album.id })) setOpenId(null); }} aria-label="Delete album (photos stay)"><Trash2 size={15} /></button>
      </div>
      {namer}
      {adding ? <>
        <div className="m-card flex flex-wrap items-center gap-2 p-3"><span className="text-sm font-bold">Pick photos to add · {picked.size}</span>
          <button type="button" className="m-btn m-btn-primary" disabled={!picked.size} onClick={async () => { if (await send({ op: "album-add", albumId: album.id, ids: [...picked] })) { setAdding(false); setPicked(new Set()); } }}>Add</button>
          <button type="button" className="m-btn" onClick={() => { setAdding(false); setPicked(new Set()); }}>Cancel</button></div>
        <Grid photos={others} {...grid} select={{ on: picked, toggle: (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }) }} />
      </> : <>
        <button type="button" className="m-btn" onClick={() => setAdding(true)} disabled={!others.length}><Plus size={16} />Add photos to this album</button>
        {photos.length ? <Grid photos={photos} {...grid} testid="memories-album-grid" /> : <p className="m-soft py-8 text-center text-sm">No photos in this album yet.</p>}
        <p className="m-faint text-xs">Deleting an album keeps its photos in All photos.</p>
      </>}
    </div>;
  }
  return <div className="space-y-3">
    <button type="button" className="m-btn m-btn-primary" onClick={() => setNaming({ name: "" })} data-testid="memories-new-album"><FolderPlus size={16} />New album</button>
    {namer}
    {vault.albums.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {vault.albums.map((a) => { const c = coverOf(a); const src = c ? grid.thumbOf(c) : ""; return <button key={a.id} type="button" onClick={() => setOpenId(a.id)} className="text-left" data-testid="memories-album">
        <span className="m-tile">{src ? <img src={src} alt="" /> : <span className="m-faint flex h-full items-center justify-center"><Images size={32} /></span>}</span>
        <span className="mt-1.5 block truncate font-bold">{a.name}</span><span className="m-faint block text-xs">{inAlbum(a).length} photos</span>
      </button>; })}
    </div> : <Empty icon={<FolderPlus size={36} />} title="No albums yet" body="Make albums for trips, holidays and the kids' firsts. Everyone in the family can add to them." />}
  </div>;
}

function TodayTab({ vault, ...grid }: GridProps & { vault: MemoriesVault }) {
  const today = todayKey();
  const { groups, exact } = useMemo(() => onThisDay(vault.photos, today), [vault.photos, today]);
  if (!groups.length) return <Empty icon={<BookHeart size={40} />} title="Nothing from this day yet" body="On this day shows photos taken on today's date in earlier years. Add older photos and they'll come back to you here." />;
  return <div className="space-y-5" data-testid="memories-today">
    <p className="m-soft text-sm font-semibold">{exact ? `On ${dayText(today).replace(/,? \d{4}$/, "")} in earlier years` : "Nothing on this exact day, so here's this week in earlier years"}</p>
    {groups.map((g) => <section key={g.year} className="space-y-2">
      <h2 className="text-lg font-black">{yearsAgoText(g.yearsAgo)} <span className="m-faint text-sm font-bold">· {g.year}</span></h2>
      <Grid photos={g.photos} {...grid} />
    </section>)}
  </div>;
}

function YearbookTab({ vault, urls, call, ...grid }: Omit<GridProps, "open"> & { vault: MemoriesVault; urls: Record<string, string>; call: (path: string, body?: unknown) => Promise<any> }) {
  const years = photoYears(vault.photos);
  const [year, setYear] = useState(() => years.find((y) => y < new Date().getFullYear()) ?? years[0] ?? new Date().getFullYear());
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderInfo, setOrderInfo] = useState(false);
  const book = useMemo(() => buildYearbook(vault, year, { title }), [vault, year, title]);
  const byId = useMemo(() => new Map(vault.photos.map((p) => [p.id, p])), [vault.photos]);
  const pagePhotos = book.pages.flatMap((pg) => (pg.kind === "month" ? pg.photoIds : pg.kind === "cover" && pg.photoId ? [pg.photoId] : [])).map((id) => byId.get(id)).filter((p): p is MemoryPhoto => !!p);
  useEffect(() => { grid.want(pagePhotos.map((p) => p.thumbPath || p.path)); }); // eslint-disable-line react-hooks/exhaustive-deps
  if (!vault.photos.length) return <Empty icon={<BookHeart size={40} />} title="Your yearbook makes itself" body="Add a year's photos and Arise lays out a book for you: a cover, each month's best moments and who was there, ready to print." />;
  const print = async () => {
    setBusy(true);
    try {
      // Full-size photos for print, fetched fresh so no link runs out halfway.
      const d = await call("/api/memories/urls", { paths: pagePhotos.map((p) => p.path) });
      const src = (id?: string) => (id && byId.get(id) ? d.urls[byId.get(id)!.path] || urls[byId.get(id)!.path] || "" : "");
      const pages = book.pages.map((pg) => pg.kind === "cover"
        ? `<section class="pg cover">${pg.photoId && src(pg.photoId) ? `<img src="${esc(src(pg.photoId))}" alt="">` : ""}<h1>${esc(book.title)}</h1><p>${book.year}</p></section>`
        : pg.kind === "month" ? `<section class="pg"><h2>${esc(pg.title)}</h2><p class="note">${esc(pg.note)}</p><div class="g g${Math.min(pg.photoIds.length, 6)}">${pg.photoIds.map((id) => `<figure><img src="${esc(src(id))}" alt="">${byId.get(id)?.caption ? `<figcaption>${esc(byId.get(id)!.caption)}</figcaption>` : ""}</figure>`).join("")}</div></section>`
        : `<section class="pg end"><p>${esc(pg.note)}</p><p class="note">Made with Arise Memories</p></section>`).join("");
      printPage(book.title, pages, "@page{size:8in 8in;margin:0}body{margin:0}.pg{width:8in;height:8in;box-sizing:border-box;padding:.45in;page-break-after:always;display:flex;flex-direction:column;overflow:hidden}.cover{justify-content:flex-end;position:relative;color:#fff;padding:.6in}.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1;filter:brightness(.8)}.cover h1{font-size:44px;margin:0}.cover p{font-size:20px;margin:.1in 0 0}h2{font-size:30px;margin:0}.note{color:#6b5a4c;font-size:13px;margin:.05in 0 .2in}.g{display:grid;gap:.12in;flex:1;min-height:0}.g1{grid-template-columns:1fr}.g2{grid-template-columns:1fr 1fr}.g3,.g4{grid-template-columns:1fr 1fr}.g5,.g6{grid-template-columns:1fr 1fr 1fr}figure{margin:0;min-height:0;display:flex;flex-direction:column}figure img{width:100%;flex:1;min-height:0;object-fit:cover;border-radius:6px}figcaption{font-size:10px;color:#444;margin-top:3px}.end{justify-content:center;align-items:center;text-align:center;font-size:20px}");
    } catch (e: any) { window.alert(e?.message || "The book couldn't be made just now."); }
    setBusy(false);
  };
  return <div className="space-y-4" data-testid="memories-yearbook">
    <div className="m-card flex flex-wrap items-end gap-3 p-4">
      <label className="min-w-[8rem]"><span className="m-soft mb-1 block text-xs font-bold">Year</span>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="m-input" aria-label="Year">{years.map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
      <label className="min-w-0 flex-1"><span className="m-soft mb-1 block text-xs font-bold">Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="m-input" placeholder={`Our ${year}`} aria-label="Book title" /></label>
    </div>
    <p className="m-soft text-sm font-semibold" data-testid="memories-book-summary">{book.photoCount} photos on {book.pages.length} pages · prints as a {book.printPages}-page 8×8 book. Star photos to make sure they go in.</p>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {book.pages.map((pg, i) => <div key={i} className="m-book-page">
        {pg.kind === "cover" ? <div className="relative flex h-full flex-col justify-end p-3" style={{ background: "linear-gradient(135deg, #c2410c, #e11d48)" }}>
          {pg.photoId && byId.get(pg.photoId) && grid.thumbOf(byId.get(pg.photoId)!) && <img src={grid.thumbOf(byId.get(pg.photoId)!)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
          <span className="relative text-lg font-black leading-tight text-white drop-shadow">{book.title}</span><span className="relative text-xs font-bold text-white/90">{book.year}</span>
        </div> : pg.kind === "month" ? <div className="flex h-full flex-col p-2">
          <span className="text-sm font-black">{pg.title}</span><span className="m-faint truncate text-[10px]">{pg.note}</span>
          <div className="mt-1 grid min-h-0 flex-1 grid-cols-3 gap-0.5">{pg.photoIds.map((id) => { const p = byId.get(id); const s = p ? grid.thumbOf(p) : ""; return <span key={id} className="m-sunk min-h-0 overflow-hidden rounded">{s && <img src={s} alt="" className="h-full w-full object-cover" />}</span>; })}</div>
        </div> : <div className="m-soft flex h-full items-center justify-center p-3 text-center text-sm font-bold">{pg.note}</div>}
      </div>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="m-btn m-btn-primary" onClick={() => void print()} disabled={busy || !book.photoCount} data-testid="memories-print"><Printer size={16} />{busy ? "Making the book…" : "Print or save as PDF"}</button>
      <button type="button" className="m-btn" onClick={() => setOrderInfo((x) => !x)} data-testid="memories-order"><BookHeart size={16} />Order a printed book</button>
    </div>
    {orderInfo && <p className="m-card p-4 text-sm" data-testid="memories-order-note">Ordering a printed book from inside Arise is on its way. For now, choose <b>Print or save as PDF</b>, save the book as a PDF, and any photo-book printer can print it as an 8×8 book.</p>}
  </div>;
}

function Viewer({ night, list, index, setIndex, close, vault, people, urls, want, send, call, lookAt, canDelete }: {
  night: boolean; list: MemoryPhoto[]; index: number; setIndex: (i: number) => void; close: () => void; vault: MemoriesVault; people: string[]; urls: Record<string, string>;
  want: (paths: string[]) => void; send: (op: MemoryOp) => Promise<boolean>; call: (path: string, body?: unknown) => Promise<any>; lookAt: (ids: string[]) => Promise<void>; canDelete: (p: MemoryPhoto) => boolean;
}) {
  // The photo as it is now in the vault (edits show at once), from the list it was opened in.
  const p = vault.photos.find((x) => x.id === list[index]?.id);
  const [draft, setDraft] = useState({ caption: "", place: "", takenAt: "" });
  const [person, setPerson] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [looking, setLooking] = useState(false);
  useEffect(() => { if (p) { setDraft({ caption: p.caption, place: p.place, takenAt: p.takenAt }); setConfirm(false); want([p.path, ...(p.thumbPath ? [p.thumbPath] : [])]); } }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return; if (e.key === "Escape") close(); if (e.key === "ArrowRight" && index < list.length - 1) setIndex(index + 1); if (e.key === "ArrowLeft" && index > 0) setIndex(index - 1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [index, list.length, close, setIndex]);
  useEffect(() => { if (!p) close(); }, [p, close]);
  if (!p) return null;
  const edit = (patch: PhotoPatch) => send({ op: "edit", id: p.id, patch });
  const commit = () => { const patch: PhotoPatch = {}; if (draft.caption !== p.caption) patch.caption = draft.caption; if (draft.place !== p.place) patch.place = draft.place; if (draft.takenAt && draft.takenAt !== p.takenAt) patch.takenAt = draft.takenAt; if (Object.keys(patch).length) void edit(patch); };
  const addPerson = (name: string) => { const n = name.trim(); if (!n || p.people.some((x) => x.toLowerCase() === n.toLowerCase())) return; void edit({ people: [...p.people, n] }); setPerson(""); };
  const src = urls[p.path] || urls[p.thumbPath || ""] || "";
  const download = async () => { try { const d = await call("/api/memories/urls", { paths: [p.path], download: true }); if (d.urls[p.path]) window.open(d.urls[p.path], "_blank"); } catch { /* nothing to do */ } };
  return createPortal(<div className="memories-app" data-night={night ? "1" : undefined} style={{ background: "transparent" }}>
    <div className="m-overlay" onClick={close} role="dialog" aria-modal="true" aria-label="Photo" data-testid="memories-viewer">
      <div className="m-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="m-viewer-photo relative">
          {src ? <img src={src} alt={p.caption || p.aiCaption || ""} /> : <Loader2 size={28} className="animate-spin text-white" />}
          <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white"><X size={20} /></button>
          {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} aria-label="Previous photo" className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white"><ChevronLeft size={22} /></button>}
          {index < list.length - 1 && <button type="button" onClick={() => setIndex(index + 1)} aria-label="Next photo" className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white"><ChevronRight size={22} /></button>}
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-sm font-bold">{dayText(p.takenAt)}<span className="m-faint font-semibold"> · added by {p.addedByName || "someone"}</span></p>
            <button type="button" className="m-btn" aria-pressed={p.favorite} onClick={() => void edit({ favorite: !p.favorite })} data-testid="memories-fav"><Heart size={16} fill={p.favorite ? "currentColor" : "none"} style={{ color: p.favorite ? "var(--m-fav)" : undefined }} />{p.favorite ? "Favorite" : "Favorite"}</button>
            <button type="button" className="m-btn" onClick={() => void download()} aria-label="Download"><Download size={16} /></button>
            {canDelete(p) && (confirm ? <button type="button" className="m-btn m-btn-danger" onClick={async () => { if (await send({ op: "remove", ids: [p.id] })) close(); }}>Delete for everyone</button>
              : <button type="button" className="m-btn m-btn-danger" onClick={() => setConfirm(true)} aria-label="Delete"><Trash2 size={16} /></button>)}
          </div>
          <label className="block"><span className="m-soft mb-1 block text-xs font-bold">Caption</span>
            <textarea value={draft.caption} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} onBlur={commit} className="m-input" placeholder="What was happening?" /></label>
          <div>
            <span className="m-soft mb-1 flex items-center gap-1 text-xs font-bold"><Users size={13} />Who's in it</span>
            <div className="flex flex-wrap gap-1.5">
              {p.people.map((n) => <button key={n} type="button" className="m-chip" aria-pressed="true" onClick={() => void edit({ people: p.people.filter((x) => x !== n) })} aria-label={`Remove ${n}`}>{n}<X size={12} /></button>)}
              {people.filter((n) => !p.people.some((x) => x.toLowerCase() === n.toLowerCase())).slice(0, 10).map((n) => <button key={n} type="button" className="m-chip" onClick={() => addPerson(n)}><Plus size={12} />{n}</button>)}
            </div>
            <div className="mt-2 flex gap-2"><input value={person} onChange={(e) => setPerson(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addPerson(person); }} className="m-input" placeholder="Add a name, like Grandma or Mia" aria-label="Add a person" /><button type="button" className="m-btn" onClick={() => addPerson(person)}>Add</button></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="m-soft mb-1 flex items-center gap-1 text-xs font-bold"><MapPin size={13} />Place</span>
              <input value={draft.place} onChange={(e) => setDraft({ ...draft, place: e.target.value })} onBlur={commit} className="m-input" placeholder="Like Lake Tahoe or Grandma's house" /></label>
            <label className="block"><span className="m-soft mb-1 block text-xs font-bold">Date taken</span>
              <input type="date" value={draft.takenAt} onChange={(e) => setDraft({ ...draft, takenAt: e.target.value })} onBlur={commit} className="m-input" /></label>
          </div>
          {vault.albums.length > 0 && <div><span className="m-soft mb-1 block text-xs font-bold">Albums</span>
            <div className="flex flex-wrap gap-1.5">{vault.albums.map((a) => { const on = p.albumIds.includes(a.id); return <button key={a.id} type="button" className="m-chip" aria-pressed={on} onClick={() => void send({ op: on ? "album-take" : "album-add", albumId: a.id, ids: [p.id] })}>{on && <Check size={12} />}{a.name}</button>; })}</div></div>}
          <div className="m-card p-3">
            <p className="m-soft flex items-center gap-1 text-xs font-bold"><Sparkles size={13} />What Arise sees, for search</p>
            {p.aiCaption || p.tags.length ? <><p className="mt-1 text-sm">{p.aiCaption}</p><p className="m-faint mt-1 text-xs">{p.tags.join(" · ")}</p></>
              : <button type="button" className="m-btn mt-2" disabled={looking} onClick={async () => { setLooking(true); await lookAt([p.id]); setLooking(false); }}>{looking ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}Let AI look at this photo</button>}
          </div>
        </div>
      </div>
    </div>
  </div>, document.body);
}

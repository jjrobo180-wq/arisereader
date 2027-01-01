// The Drive app (App Store add-on, shared/driveApp.ts): keep photos, videos, PDFs and documents from a phone or
// computer. Metadata lives in family.drive; the bytes live in Supabase Storage (server/driveApp.ts), signed URLs only.
// Big files go straight to storage with a signed upload link (any size up to 5 GB, with progress); the account's
// storage space still applies. Search, kinds, folders, stars, sort, grid or list, a viewer, select-many.
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  Upload, Trash2, Sparkles, Search, LayoutGrid, List, Star, FolderPlus, Folder, Download, Share2, Pencil, X,
  ChevronLeft, ChevronRight, Film, Music, FileText, Presentation, Image as ImageIcon, File as FileIcon, Check, Camera, Loader2,
} from "lucide-react";
import {
  addDriveFile, removeDriveFile, updateDriveFile, driveBytesUsed, driveMeter, driveKind, driveFolders, formatBytes, daysLeft, dueForPurge, restoreDriveFiles, trashDriveFiles,
  FREE_STORAGE_BYTES, driveActivity, driveSpaceByKind, SPACE_KINDS, type DriveFile, type DriveKind,
} from "@shared/driveApp";
import { IosCard, IosCircle, IosEmpty, IosGroup, IosHeader, IosLarge, IosPage, IosRow, IosSeg, IosTabs, IosTile } from "@/components/ios/IosKit";

const DRIVE_ACCENT = { day: "#0064D2", night: "#0A84FF" };
import { API_BASE } from "@/lib/queryClient";

type Props = {
  /** WorkHub: read a document with AI (goals, reminders…) and link what it finds back to it. */
  onReadWithAI?: (file: DriveFile, blob: Blob) => void;
  files: DriveFile[];
  setFiles: (update: (all: DriveFile[]) => DriveFile[]) => void;
  say: (msg: string) => void;
  /** This account's own A.R.I.S.E. session token (see AuthContext): sent as a Bearer header. */
  token: string | null;
};

type Filter = "all" | "starred" | "photos" | "videos" | "docs" | "audio" | "trash";
type Sort = "new" | "old" | "name" | "size";
type Job = { key: string; name: string; size: number; sent: number; state: "up" | "done" | "error"; note?: string; abort?: () => void };

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" }, { id: "starred", label: "Starred" }, { id: "photos", label: "Photos" },
  { id: "videos", label: "Videos" }, { id: "docs", label: "Documents" }, { id: "audio", label: "Audio" }, { id: "trash", label: "Recently deleted" },
];
const inFilter = (k: DriveKind, f: Filter) =>
  f === "photos" ? k === "photo" : f === "videos" ? k === "video" : f === "audio" ? k === "audio" : f === "docs" ? ["pdf", "doc", "sheet", "slides", "zip", "other"].includes(k) : true;

const KIND_LOOK: Record<DriveKind, { tint: string; ink: string; label: string; icon: ReactNode }> = {
  photo: { tint: "#eef2ff", ink: "#4338ca", label: "Photo", icon: <ImageIcon className="h-6 w-6" /> },
  video: { tint: "#fdf2f8", ink: "#be185d", label: "Video", icon: <Film className="h-6 w-6" /> },
  audio: { tint: "#fff7ed", ink: "#c2410c", label: "Audio", icon: <Music className="h-6 w-6" /> },
  pdf: { tint: "#fef2f2", ink: "#b91c1c", label: "PDF", icon: <FileText className="h-6 w-6" /> },
  doc: { tint: "#eff6ff", ink: "#1d4ed8", label: "Document", icon: <FileText className="h-6 w-6" /> },
  sheet: { tint: "#ecfdf5", ink: "#047857", label: "Sheet", icon: <FileText className="h-6 w-6" /> },
  slides: { tint: "#fffbeb", ink: "#b45309", label: "Slides", icon: <Presentation className="h-6 w-6" /> },
  zip: { tint: "#f1f5f9", ink: "#334155", label: "Archive", icon: <FileIcon className="h-6 w-6" /> },
  other: { tint: "#f1f5f9", ink: "#334155", label: "File", icon: <FileIcon className="h-6 w-6" /> },
};
const ext = (name: string) => (name.match(/\.([A-Za-z0-9]{1,8})$/)?.[1] || "").toUpperCase();
const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(+d) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }); };

/** Sends one file straight to storage with progress; resolves when it has landed. */
function putFile(url: string, file: File, type: string, onProgress: (sent: number) => void, onAbort: (abort: () => void) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", type || "application/octet-stream");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "too-big" : `status ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(new Error("cancelled"));
    onAbort(() => xhr.abort());
    xhr.send(file);
  });
}

export default function DriveApp({ files, setFiles, say, token, onReadWithAI }: Props) {
  const pickRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const auth = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(FREE_STORAGE_BYTES);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [folder, setFolder] = useState<string>("");
  const [sort, setSort] = useState<Sort>("new");
  const [view, setView] = useState<"grid" | "list">(() => { try { return localStorage.getItem("drive-view") === "list" ? "list" : "grid"; } catch { return "grid"; } });
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState("");
  const [tab, setTab] = useState<"recents" | "activity" | "browse">("recents");
  const [range, setRange] = useState<"day" | "week" | "month">("week");
  const selecting = picked.size > 0;

  useEffect(() => { try { localStorage.setItem("drive-view", view); } catch { /* private mode */ } }, [view]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    fetch(`${API_BASE}/api/lifehub/drive/quota`, { headers: auth })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { if (live && Number(j?.limit) > 0) setLimit(Number(j.limit)); }).catch(() => {});
    return () => { live = false; };
  }, [token, auth]);

  const used = driveBytesUsed(files);
  const meter = driveMeter(used, limit);
  const folders = driveFolders(files.filter((f) => !f.deletedAt));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = files.filter((f) => (filter === "trash" ? !!f.deletedAt : !f.deletedAt) && (filter !== "starred" || f.starred) && inFilter(driveKind(f), filter)
      && (!folder || (f.folder || "") === folder) && (!q || f.name.toLowerCase().includes(q) || (f.folder || "").toLowerCase().includes(q)));
    const by: Record<Sort, (a: DriveFile, b: DriveFile) => number> = {
      new: (a, b) => (b.uploadedAt || "").localeCompare(a.uploadedAt || ""),
      old: (a, b) => (a.uploadedAt || "").localeCompare(b.uploadedAt || ""),
      name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      size: (a, b) => b.size - a.size,
    };
    return [...list].sort(by[sort]);
  }, [files, query, filter, folder, sort]);

  /** A short-lived signed link for a file, reusing one already held. */
  const linkFor = async (f: DriveFile): Promise<string | null> => {
    if (urls[f.id]) return urls[f.id];
    if (!token) return null;
    const res = await fetch(`${API_BASE}/api/lifehub/drive/url`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ path: f.path }) }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    if (!j?.url) return null;
    setUrls((u) => ({ ...u, [f.id]: j.url }));
    return j.url as string;
  };
  // Picture thumbnails for what is on screen (the first 60 pictures), fetched quietly.
  useEffect(() => {
    if (!token) return;
    const need = shown.filter((f) => driveKind(f) === "photo" && !urls[f.id]).slice(0, 60);
    need.forEach((f) => { void linkFor(f); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, token]);

  // ───────── Uploading ─────────
  const upload = async (list: FileList | File[] | null) => {
    const chosen = Array.from(list || []);
    if (!chosen.length) return;
    if (!token) { say("Sign in again to upload to Drive."); return; }
    let usedNow = driveBytesUsed(files);
    const add = chosen.map((file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, name: file.name, size: file.size, sent: 0, state: "up" as const }));
    setJobs((j) => [...add, ...j.filter((x) => x.state === "up")]);
    const patch = (key: string, p: Partial<Job>) => setJobs((all) => all.map((x) => (x.key === key ? { ...x, ...p } : x)));
    let landed = 0;
    for (const [i, file] of chosen.entries()) {
      const key = add[i].key;
      try {
        const res = await fetch(`${API_BASE}/api/lifehub/drive/upload-url`, {
          method: "POST", headers: { "Content-Type": "application/json", ...auth },
          body: JSON.stringify({ name: file.name, size: file.size, type: file.type, usedBytes: usedNow }),
        });
        const j = await res.json().catch(() => null);
        if (!res.ok || !j?.signedUrl) { patch(key, { state: "error", note: j?.message || "Couldn't start the upload." }); continue; }
        await putFile(j.signedUrl, file, j.contentType, (sent) => patch(key, { sent }), (abort) => patch(key, { abort }));
        const meta: DriveFile = { id: j.id, path: j.path, name: j.name || file.name, size: file.size, contentType: j.contentType, uploadedAt: j.uploadedAt || new Date().toISOString(), ...(folder ? { folder } : {}) };
        usedNow += file.size;
        landed++;
        setFiles((all) => addDriveFile(all, meta));
        patch(key, { state: "done", sent: file.size });
      } catch (e: any) {
        const why = e?.message === "cancelled" ? "Cancelled." : e?.message === "too-big" ? "Too big for your storage settings." : "Upload failed. Check your connection.";
        patch(key, { state: "error", note: why });
      }
    }
    if (landed) say(landed > 1 ? `${landed} files added to Drive.` : "Added to Drive.");
    // Finished rows clear themselves after a moment; failed ones stay so you can see why.
    setTimeout(() => setJobs((all) => all.filter((x) => x.state !== "done")), 2500);
    if (pickRef.current) pickRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); void upload(e.dataTransfer.files); };

  // ───────── File actions (asked in the page: the iPhone app and blocked pop-ups answer browser prompts "no") ─────────
  const [ask, setAsk] = useState<null | { kind: "rename" | "move" | "delete" | "folder"; ids: string[]; value: string }>(null);
  const [madeFolders, setMadeFolders] = useState<string[]>([]);
  const allFolders = [...new Set([...folders, ...madeFolders])];
  const reallyDelete = async (ids: string[]) => {
    const gone = files.filter((f) => ids.includes(f.id));
    if (!gone.length) return;
    setFiles((all) => ids.reduce((acc, id) => removeDriveFile(acc, id), all));
    setPicked(new Set()); setOpen(null);
    if (token) for (const f of gone) await fetch(`${API_BASE}/api/lifehub/drive/delete`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ path: f.path }) }).catch(() => {});
    say(gone.length > 1 ? `${gone.length} files deleted.` : "Deleted.");
  };
  // Deleting moves files to Recently deleted for 30 days; deleting from there is for good (and asks first).
  const del = (ids: string[]) => {
    if (!ids.length) return;
    if (filter === "trash") { setAsk({ kind: "delete", ids, value: "" }); return; }
    setFiles((all) => trashDriveFiles(all, ids)); setPicked(new Set()); setOpen(null);
    say(ids.length > 1 ? `${ids.length} files moved to Recently deleted. They stay 30 days.` : "Moved to Recently deleted. It stays 30 days.");
  };
  const restore = (ids: string[]) => { setFiles((all) => restoreDriveFiles(all, ids)); say(ids.length > 1 ? `${ids.length} files put back.` : "Put back."); };
  // Files past their 30 days go for good when Drive opens.
  useEffect(() => { const due = dueForPurge(files); if (due.length) void reallyDelete(due.map((f) => f.id)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const star = (f: DriveFile) => setFiles((all) => updateDriveFile(all, f.id, { starred: !f.starred }));
  const rename = (f: DriveFile) => setAsk({ kind: "rename", ids: [f.id], value: f.name });
  const move = (ids: string[]) => setAsk({ kind: "move", ids, value: "" });
  const moveTo = (ids: string[], to: string) => {
    const name = to.trim().slice(0, 60);
    setFiles((all) => ids.reduce((acc, id) => updateDriveFile(acc, id, { folder: name }), all));
    if (name) setMadeFolders((m) => (m.includes(name) ? m : [...m, name]));
    setPicked(new Set()); setAsk(null);
    say(name ? `Moved to ${name}.` : "Taken out of the folder.");
  };
  const newFolder = () => setAsk({ kind: "folder", ids: [], value: "" });
  const answer = () => {
    if (!ask) return;
    const v = ask.value.trim();
    if (ask.kind === "rename") { const f = files.find((x) => x.id === ask.ids[0]); if (f && v && v !== f.name) setFiles((all) => updateDriveFile(all, f.id, { name: v.slice(0, 200) })); setAsk(null); }
    else if (ask.kind === "folder") { const name = v.slice(0, 60); if (name) { setMadeFolders((m) => (m.includes(name) ? m : [...m, name])); setFolder(name); setFilter("all"); say(`Folder "${name}" made. Upload or move files into it.`); } setAsk(null); }
    else if (ask.kind === "move") moveTo(ask.ids, v);
    else if (ask.kind === "delete") { const ids = ask.ids; setAsk(null); void reallyDelete(ids); }
  };
  const download = async (f: DriveFile) => {
    const res = await fetch(`${API_BASE}/api/lifehub/drive/download`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ path: f.path, name: f.name }) }).catch(() => null);
    const j = res ? await res.json().catch(() => null) : null;
    const url = j?.url || (await linkFor(f));
    if (!url) { say("Couldn't download that file. Try again."); return; }
    window.open(url, "_blank", "noopener");
  };
  const share = async (f: DriveFile) => {
    const url = await linkFor(f);
    if (!url) { say("Couldn't make a link. Try again."); return; }
    try {
      if (navigator.share) await navigator.share({ title: f.name, url });
      else { await navigator.clipboard.writeText(url); say("Link copied. It works for one hour."); }
    } catch { /* closed the share sheet */ }
  };
  const readWithAI = async (f: DriveFile) => {
    if (!onReadWithAI || reading) return;
    setReading(f.id);
    try {
      const url = await linkFor(f);
      const res = url ? await fetch(url) : null;
      if (!res?.ok) throw new Error();
      onReadWithAI(f, await res.blob());
    } catch { say("Couldn't open that file to read it. Try again."); }
    setReading("");
  };
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const tap = (f: DriveFile) => (selecting ? toggle(f.id) : setOpen(f.id));

  const opened = open ? shown.find((f) => f.id === open) || files.find((f) => f.id === open) || null : null;
  const step = (d: number) => { if (!opened) return; const i = shown.findIndex((f) => f.id === opened.id); const n = shown[(i + d + shown.length) % shown.length]; if (n) setOpen(n.id); };

  const thumb = (f: DriveFile, small = false) => {
    const k = driveKind(f), look = KIND_LOOK[k];
    if (k === "photo" && urls[f.id]) return <img src={urls[f.id]} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />;
    // Not a photo: the kind's own colour, a small icon and the file type (Dec 2, 2026: smaller, not a big grey box).
    return <span className="relative flex h-full w-full items-center justify-center" style={{ background: look.tint, color: look.ink }}>
      <span className={small ? "[&>svg]:h-4 [&>svg]:w-4" : "[&>svg]:h-5 [&>svg]:w-5"}>{look.icon}</span>
      {!small && ext(f.name) && <span className="absolute bottom-1 right-1 rounded bg-white/80 px-1 text-[8.5px] font-bold tracking-wide" style={{ color: look.ink }}>{ext(f.name)}</span>}
    </span>;
  };
  const tabBtn = (on: boolean) => `inline-flex min-h-8 flex-none items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold transition ${on ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`;
  const count = (n: number, on: boolean) => <span className={on ? "text-white/60" : "text-slate-400"}>{n}</span>;

  // The owner's pick, "E and B" (Dec 31, 2026): Recents is B's dashboard (space by kind, upload status, recent items,
  // Recently Deleted); Activity is E's day by day (what was added and deleted, when); Browse is every file.
  const live = files.filter((f) => !f.deletedAt);
  const trashed = files.filter((f) => f.deletedAt);
  const byKind = driveSpaceByKind(live);
  const cap = limit > 0 ? limit : FREE_STORAGE_BYTES;
  const recent = [...live].sort((a, b) => (b.uploadedAt || "").localeCompare(a.uploadedAt || "")).slice(0, 12);
  const uploadingNow = jobs.filter((j) => j.state === "up").length;
  const ago = (iso?: string) => { if (!iso) return ""; const m = Math.round((Date.now() - Date.parse(iso)) / 60_000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : when(iso); };
  const days = driveActivity(files, range, new Date());
  const tile = (f: DriveFile, size: number) => <span style={{ width: size, height: size, borderRadius: 10, overflow: "hidden", display: "block", flex: "none" }}>{thumb(f, size < 60)}</span>;

  const recents = <div data-testid="drive-recents">
    <div className="ios-stack" style={{ paddingTop: 12 }}>
      <IosCard testId="drive-space">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><span style={{ fontSize: 17, fontWeight: 600 }}>Storage</span><span style={{ fontSize: 15, color: "var(--sec)" }}>{meter.used} of {meter.total}</span></div>
        <div style={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden", background: "var(--fill)", margin: "12px 0 10px", gap: 2 }} role="meter" aria-label="Storage used" aria-valuenow={meter.percent} aria-valuemin={0} aria-valuemax={100}>
          {SPACE_KINDS.map((k) => byKind[k.id] > 0 && <span key={k.id} style={{ width: `${Math.max(1, (byKind[k.id] / cap) * 100)}%`, background: k.color }} />)}
        </div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13, color: "var(--sec)" }}>{SPACE_KINDS.map((k) => <span key={k.id} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><i style={{ width: 8, height: 8, borderRadius: 4, background: k.color }} />{k.label}{byKind[k.id] ? ` ${formatBytes(byKind[k.id])}` : ""}</span>)}</div>
        {meter.nearlyFull && <div style={{ fontSize: 13, color: "var(--orange)", marginTop: 8 }}>Almost full. Delete what you don't need, or get more space.</div>}
      </IosCard>
      <IosCard testId="drive-status">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 20, background: uploadingNow ? "var(--a)" : "#34C759", color: "#fff", display: "grid", placeItems: "center", flex: "none" }}>{uploadingNow ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" strokeWidth={3} />}</span>
          <div style={{ minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 600 }}>{uploadingNow ? `Uploading ${uploadingNow} file${uploadingNow === 1 ? "" : "s"}` : live.length ? "Everything is uploaded" : "Nothing here yet"}</div>
            <div style={{ fontSize: 13, color: "var(--sec)" }}>{live.length ? `${live.length.toLocaleString()} item${live.length === 1 ? "" : "s"}${recent[0]?.uploadedAt ? ` · last added ${ago(recent[0].uploadedAt)}` : ""}` : "Photos, videos, PDFs and documents, up to 5 GB each"}</div></div>
        </div>
      </IosCard>
      {recent.length > 0 && <IosCard testId="drive-recent">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}><span style={{ fontSize: 17, fontWeight: 600 }}>Recent</span><button type="button" onClick={() => { setTab("browse"); setFilter("all"); setFolder(""); }} style={{ color: "var(--a)", fontSize: 15 }}>See All</button></div>
        <div style={{ display: "flex", gap: 10, overflowX: "auto", margin: "0 -16px", padding: "0 16px" }}>{recent.map((f) => <button key={f.id} type="button" onClick={() => setOpen(f.id)} style={{ width: 96, flex: "none", textAlign: "left" }} data-testid="drive-recent-item">
          {tile(f, 96)}<span style={{ display: "block", fontSize: 13, marginTop: 6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.name}</span></button>)}</div>
      </IosCard>}
    </div>
    <IosGroup style={{ marginTop: 12 }}>
      {allFolders.slice(0, 6).map((name) => <IosRow key={name} onClick={() => { setTab("browse"); setFolder(name); setFilter("all"); }} lead={<IosTile color="var(--a)"><Folder className="h-4 w-4" /></IosTile>} title={name} end={String(live.filter((f) => f.folder === name).length)} />)}
      <IosRow onClick={() => { setTab("browse"); setFolder(""); setFilter("starred"); }} lead={<IosTile color="#FF9500"><Star className="h-4 w-4" /></IosTile>} title="Starred" end={String(live.filter((f) => f.starred).length)} />
      <IosRow testId="drive-open-trash" onClick={() => { setTab("browse"); setFolder(""); setFilter("trash"); }} lead={<IosTile color="#8E8E93"><Trash2 className="h-4 w-4" /></IosTile>} title="Recently Deleted" sub={`${trashed.length} item${trashed.length === 1 ? "" : "s"} · kept 30 days`} />
    </IosGroup>
  </div>;

  const activity = <div data-testid="drive-activity">
    <div style={{ padding: "12px 16px 0" }}><IosSeg value={range} onChange={setRange} label="How far back" options={[["day", "Day"], ["week", "Week"], ["month", "Month"]]} /></div>
    {days.length ? days.map((d) => <div key={d.day}>
      <IosHeader>{d.label}</IosHeader>
      <IosGroup>{d.events.map((e, i) => <div key={i} className="ios-row" style={{ alignItems: "flex-start" }} data-testid="drive-event">
        <span style={{ display: "flex", flex: "none", paddingTop: 12 }}><IosTile color={e.kind === "deleted" ? "#8E8E93" : "var(--a)"} size={30} radius={15}>{e.kind === "deleted" ? <Trash2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}</IosTile></span>
        <span className="ios-row-body" style={{ flexDirection: "column", alignItems: "stretch", padding: "11px 16px 12px 0", gap: 8 }}>
          <span style={{ display: "flex", gap: 8 }}><span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 17, fontWeight: 600 }}>{e.title}</span><span style={{ display: "block", fontSize: 13, color: "var(--sec)" }}>{e.sub}</span></span>
            <span style={{ fontSize: 13, color: "var(--sec)", whiteSpace: "nowrap" }}>{new Date(e.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span></span>
          <span style={{ display: "flex", gap: 6 }}>{e.files.slice(0, 4).map((f) => <button key={f.id} type="button" onClick={() => (f.deletedAt ? (setTab("browse"), setFilter("trash")) : setOpen(f.id))} aria-label={`Open ${f.name}`}>{tile(f, 52)}</button>)}{e.files.length > 4 && <span style={{ width: 52, height: 52, borderRadius: 10, background: "var(--fill)", display: "grid", placeItems: "center", fontSize: 15, color: "var(--sec)" }}>+{e.files.length - 4}</span>}</span>
        </span>
      </div>)}</IosGroup>
    </div>) : <IosEmpty title={`Nothing ${range === "day" ? "today" : range === "week" ? "this week" : "this month"}`}>What you add and delete shows here, day by day.</IosEmpty>}
  </div>;

  return <IosPage accent={DRIVE_ACCENT} testId="drive-app"><div onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }} onDrop={onDrop}>
    <IosLarge title="Photo & File Storage" sub={<span data-testid="drive-meter">{meter.used} of {meter.total}{meter.nearlyFull ? " · almost full" : ""}</span>}
      actions={<IosCircle label="Take a photo or video" onClick={() => cameraRef.current?.click()} testId="drive-camera"><Camera className="h-[18px] w-[18px]" /></IosCircle>} />
    <IosTabs value={tab} onChange={setTab} label="Photo & File Storage pages" tabs={[{ id: "recents", label: "Recents", testId: "drive-tab-recents" }, { id: "activity", label: "Activity", testId: "drive-tab-activity" }, { id: "browse", label: "Browse", testId: "drive-tab-browse" }]} />
    <input ref={pickRef} type="file" multiple className="hidden" onChange={(e) => void upload(e.target.files)} />
    <input ref={cameraRef} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={(e) => void upload(e.target.files)} />
    <div className="ios-float"><button type="button" onClick={() => pickRef.current?.click()} data-testid="drive-upload"><Upload className="h-[18px] w-[18px]" />Upload</button></div>

    <div style={{ padding: jobs.length ? "12px 16px 0" : 0 }}>
    {/* Uploads in progress */}
    {jobs.length > 0 && <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3" aria-live="polite" data-testid="drive-uploads">
      {jobs.map((j) => { const pct = j.size ? Math.round((j.sent / j.size) * 100) : 0; return <div key={j.key} className="flex items-center gap-3">
        <span className={`grid h-7 w-7 flex-none place-items-center rounded-lg ${j.state === "error" ? "text-rose-600" : j.state === "done" ? "text-emerald-600" : "text-slate-500"}`}>
          {j.state === "up" ? <Loader2 className="h-4 w-4 animate-spin" /> : j.state === "done" ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}</span>
        <div className="min-w-0 flex-1">
          <div className="flex justify-between gap-2 text-sm"><span className="truncate text-slate-800">{j.name}</span><span className="flex-none text-xs tabular-nums text-slate-400">{j.state === "error" ? "" : `${pct}%`}</span></div>
          {j.state === "error" ? <p className="text-xs text-rose-700">{j.note}</p>
            : <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-slate-700 transition-[width]" style={{ width: `${pct}%` }} /></div>}
        </div>
        {j.state === "up" && j.abort ? <button type="button" onClick={j.abort} className="text-xs font-semibold text-slate-500 hover:text-slate-800">Cancel</button>
          : j.state === "error" && <button type="button" onClick={() => setJobs((all) => all.filter((x) => x.key !== j.key))} aria-label="Dismiss" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>}
      </div>; })}
    </section>}

    </div>
    {tab === "recents" && recents}
    {tab === "activity" && activity}
    {tab === "browse" && <div className="space-y-3" style={{ padding: "12px 16px 0" }}>
    {/* Folders (and Starred), search, view */}
    <div className="flex items-center gap-2">
      <div className="-mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="group" aria-label="Folders">
        <button type="button" onClick={() => { setFolder(""); setFilter("all"); }} aria-pressed={!folder && filter === "all"} className={tabBtn(!folder && filter === "all")}>All{count(files.length, !folder && filter === "all")}</button>
        <button type="button" onClick={() => { setFolder(""); setFilter("starred"); }} aria-pressed={filter === "starred"} className={tabBtn(filter === "starred")}><Star className="h-3.5 w-3.5" />Starred</button>
        {allFolders.map((name) => <button key={name} type="button" onClick={() => { setFolder(name); setFilter("all"); }} aria-pressed={folder === name} className={tabBtn(folder === name)}><Folder className="h-3.5 w-3.5" />{name}{count(files.filter((f) => f.folder === name).length, folder === name)}</button>)}
        <button type="button" onClick={newFolder} className="inline-flex min-h-8 flex-none items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold text-slate-500 hover:bg-slate-100" data-testid="drive-new-folder"><FolderPlus className="h-4 w-4" />New folder</button>
      </div>
      <button type="button" onClick={() => setView(view === "grid" ? "list" : "grid")} aria-label={view === "grid" ? "Show as a list" : "Show as a grid"} className="grid h-9 w-9 flex-none place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
        {view === "grid" ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}</button>
    </div>
    {files.length > 6 && <label className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-slate-400">
      <Search className="h-4 w-4 flex-none text-slate-400" />
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search your files" className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
      {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-slate-400"><X className="h-4 w-4" /></button>}
    </label>}

    {/* Select-many bar */}
    {selecting && <div className="sticky top-2 z-20 flex items-center gap-1 rounded-2xl bg-slate-900 p-1.5 pl-4 text-white shadow-lg">
      <span className="flex-1 text-sm font-semibold">{picked.size} selected</span>
      <button type="button" onClick={() => move([...picked])} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-white/10"><Folder className="h-4 w-4" />Move</button>
      <button type="button" onClick={() => del([...picked])} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-rose-300 hover:bg-white/10"><Trash2 className="h-4 w-4" />Delete</button>
      <button type="button" onClick={() => setPicked(new Set())} aria-label="Stop selecting" className="grid h-9 w-9 place-items-center rounded-xl hover:bg-white/10"><X className="h-4 w-4" /></button>
    </div>}

    {/* Files */}
    {files.length === 0
      ? <button type="button" onClick={() => pickRef.current?.click()} className={`flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-14 text-center transition ${dragging ? "border-slate-500 bg-slate-50" : "border-slate-300 bg-white hover:bg-slate-50"}`}>
          <Upload className="h-6 w-6 text-slate-400" />
          <span className="text-sm font-semibold text-slate-800">Drop files here, or tap to upload</span>
          <span className="text-xs text-slate-500">Photos, videos, PDFs, documents. Up to 5 GB a file.</span>
        </button>
      : filter === "trash"
        ? <div data-testid="drive-trash">
            <p className="mb-2 text-sm text-slate-500">Deleted files stay here for 30 days, then they're gone for good. They still count toward your storage until then.</p>
            {shown.length ? <>
              <div className="mb-2 flex flex-wrap gap-2"><button type="button" onClick={() => restore(shown.map((f) => f.id))} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50" data-testid="drive-restore-all">Put all back</button>
                <button type="button" onClick={() => setAsk({ kind: "delete", ids: shown.map((f) => f.id), value: "" })} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50" data-testid="drive-empty">Delete all now</button></div>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">{shown.map((f) => <li key={f.id} className="flex items-center gap-3 px-3 py-2.5" data-testid="drive-trashed">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{f.name}</span><span className="block text-xs text-slate-500">{formatBytes(f.size)} · {daysLeft(f)} day{daysLeft(f) === 1 ? "" : "s"} left</span></span>
                <button type="button" onClick={() => restore([f.id])} className="min-h-9 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100" data-testid="drive-restore">Put back</button>
                <button type="button" onClick={() => setAsk({ kind: "delete", ids: [f.id], value: "" })} aria-label={`Delete ${f.name} for good`} className="grid h-9 w-9 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
              </li>)}</ul></> : <p className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">Nothing deleted lately.</p>}
          </div>
      : shown.length === 0
        ? <p className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">{folder ? "Nothing in this folder yet. Upload here, or move files in." : filter === "starred" ? "Star a file to keep it here." : "No files match."}</p>
        : view === "grid"
          ? <ul className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7" data-testid="drive-grid">
              {shown.map((f) => <li key={f.id} className="group relative">
                <button type="button" onClick={() => tap(f)} onContextMenu={(e) => { e.preventDefault(); toggle(f.id); }} className="block w-full rounded-xl p-1 text-left transition hover:bg-slate-50">
                  <span className={`block aspect-[4/3] overflow-hidden rounded-lg ring-1 ring-black/5 ${picked.has(f.id) ? "ring-2 ring-slate-900" : ""}`}>{thumb(f)}</span>
                  <span className="mt-1 block truncate text-[12px] font-medium leading-tight text-slate-800" title={f.name}>{f.name}</span>
                  <span className="block truncate text-[10.5px] text-slate-400">{formatBytes(f.size)}{f.uploadedAt ? ` · ${when(f.uploadedAt)}` : ""}</span>
                </button>
                <button type="button" onClick={() => toggle(f.id)} aria-label={picked.has(f.id) ? `Unselect ${f.name}` : `Select ${f.name}`} aria-pressed={picked.has(f.id)}
                  className={`absolute left-2 top-2 grid h-5 w-5 place-items-center rounded-full border-2 transition ${picked.has(f.id) ? "border-slate-900 bg-slate-900 text-white" : "border-white bg-black/20 text-transparent opacity-0 group-hover:opacity-100"}`}><Check className="h-3.5 w-3.5" /></button>
                {f.starred && <Star className="absolute right-2 top-2 h-3.5 w-3.5 fill-amber-400 text-amber-400 drop-shadow" />}
              </li>)}
            </ul>
          : <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="drive-list">
              {shown.map((f) => <li key={f.id} className={`group flex items-center gap-3 px-3 py-2 ${picked.has(f.id) ? "bg-slate-50" : ""}`}>
                <button type="button" onClick={() => toggle(f.id)} aria-label={picked.has(f.id) ? `Unselect ${f.name}` : `Select ${f.name}`} aria-pressed={picked.has(f.id)}
                  className={`grid h-5 w-5 flex-none place-items-center rounded-full border-2 ${picked.has(f.id) ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 text-transparent"}`}><Check className="h-3 w-3" /></button>
                <button type="button" onClick={() => tap(f)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="block h-8 w-8 flex-none overflow-hidden rounded-lg">{thumb(f, true)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm text-slate-900">{f.name}</span>
                    <span className="block truncate text-xs text-slate-400">{formatBytes(f.size)}{f.uploadedAt ? ` · ${when(f.uploadedAt)}` : ""}{!folder && f.folder ? ` · ${f.folder}` : ""}</span></span>
                </button>
                <button type="button" onClick={() => star(f)} aria-label={f.starred ? "Unstar" : "Star"} className="grid h-8 w-8 place-items-center rounded-lg text-slate-300 hover:bg-slate-100 hover:text-slate-600"><Star className={`h-4 w-4 ${f.starred ? "fill-amber-400 text-amber-400" : ""}`} /></button>
              </li>)}
            </ul>}

    </div>}

    {/* Viewer */}
    {opened && <Viewer f={opened} url={urls[opened.id]} ensure={() => void linkFor(opened)} close={() => setOpen(null)} prev={() => step(-1)} next={() => step(1)} many={shown.length > 1}
      star={() => star(opened)} rename={() => rename(opened)} move={() => move([opened.id])} remove={() => del([opened.id])} download={() => void download(opened)} share={() => void share(opened)}
      readWithAI={onReadWithAI ? () => void readWithAI(opened) : undefined} reading={reading === opened.id} />}
    {dragging && <div className="pointer-events-none fixed inset-0 z-[70] grid place-items-center bg-slate-900/20 backdrop-blur-sm"><span className="rounded-2xl bg-white px-5 py-3 text-base font-semibold text-slate-800 shadow-xl">Drop to upload</span></div>}

    {/* Rename, move, new folder, delete: asked here */}
    {ask && <div className="fixed inset-0 kb-sheet z-[90] flex items-end justify-center bg-slate-950/40 p-4 sm:items-center" role="dialog" aria-modal="true" data-testid="drive-ask" onClick={() => setAsk(null)}>
      <form className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); answer(); }}>
        <h2 className="text-base font-bold text-slate-900">{ask.kind === "rename" ? "Rename" : ask.kind === "folder" ? "New folder" : ask.kind === "move" ? (ask.ids.length > 1 ? `Move ${ask.ids.length} files` : "Move to") : ask.ids.length > 1 ? `Delete ${ask.ids.length} files?` : `Delete "${files.find((f) => f.id === ask.ids[0])?.name ?? "this file"}"?`}</h2>
        {ask.kind === "delete" ? <p className="mt-1.5 text-sm text-slate-600">They're deleted for good. This can't be undone.</p>
          : ask.kind === "move" ? <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
              {["", ...allFolders].map((g) => <button key={g || "none"} type="button" onClick={() => moveTo(ask.ids, g)} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm hover:bg-slate-50"><Folder className="h-4 w-4 text-slate-400" />{g || "No folder"}</button>)}
              <div className="flex gap-1.5 pt-1"><input value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} placeholder="Or a new folder" maxLength={60} aria-label="New folder name" className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-slate-400" /><button type="submit" disabled={!ask.value.trim()} className="min-h-11 rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white disabled:opacity-40">Move</button></div>
            </div>
          : <input autoFocus value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} maxLength={ask.kind === "folder" ? 60 : 200} aria-label={ask.kind === "folder" ? "Folder name" : "File name"} placeholder={ask.kind === "folder" ? "Folder name" : ""} className="mt-3 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-slate-400" />}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setAsk(null)} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
          {ask.kind !== "move" && <button type="submit" data-testid="drive-ask-ok" className={`min-h-11 rounded-xl px-4 text-sm font-semibold text-white ${ask.kind === "delete" ? "bg-rose-600 hover:bg-rose-700" : "bg-slate-900 hover:bg-slate-800"}`}>{ask.kind === "delete" ? "Delete" : ask.kind === "folder" ? "Make folder" : "Save"}</button>}
        </div>
      </form>
    </div>}
  </div></IosPage>;
}

function Viewer({ f, url, ensure, close, prev, next, many, star, rename, move, remove, download, share, readWithAI, reading }: {
  f: DriveFile; url?: string; ensure: () => void; close: () => void; prev: () => void; next: () => void; many: boolean;
  star: () => void; rename: () => void; move: () => void; remove: () => void; download: () => void; share: () => void; readWithAI?: () => void; reading: boolean;
}) {
  useEffect(() => { ensure(); }, [f.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowLeft") prev(); if (e.key === "ArrowRight") next(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close, prev, next]);
  const k = driveKind(f), look = KIND_LOOK[k];
  const Act = ({ label, onClick, children, danger }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean }) =>
    <button type="button" onClick={onClick} className={`flex min-w-[4.2rem] flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold ${danger ? "text-rose-300 hover:bg-rose-500/15" : "text-white/85 hover:bg-white/10"}`}>{children}{label}</button>;
  return <div className="fixed inset-0 z-[80] flex flex-col bg-[#0b0a14] text-white" role="dialog" aria-modal="true" aria-label={f.name} data-testid="drive-viewer">
    <div className="flex items-center gap-2 px-3 pb-2 pt-[max(.75rem,var(--sat,env(safe-area-inset-top,0px)))]">
      <button type="button" onClick={close} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-bold">{f.name}</p><p className="truncate text-xs text-white/55">{look.label} · {formatBytes(f.size)}{f.folder ? ` · ${f.folder}` : ""}</p></div>
      <button type="button" onClick={star} aria-label={f.starred ? "Unstar" : "Star"} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"><Star className={`h-5 w-5 ${f.starred ? "fill-amber-400 text-amber-400" : ""}`} /></button>
    </div>
    <div className="relative min-h-0 flex-1">
      <div className="absolute inset-0 grid place-items-center overflow-auto p-3">
        {!url ? <Loader2 className="h-8 w-8 animate-spin text-white/60" />
          : k === "photo" ? <img src={url} alt={f.name} className="max-h-full max-w-full rounded-xl object-contain" />
          : k === "video" ? <video src={url} controls playsInline className="max-h-full max-w-full rounded-xl bg-black" />
          : k === "audio" ? <div className="w-full max-w-md rounded-3xl p-6 text-center" style={{ background: look.tint, color: look.ink }}><Music className="mx-auto mb-3 h-10 w-10" /><p className="mb-4 truncate font-bold">{f.name}</p><audio src={url} controls className="w-full" /></div>
          : k === "pdf" ? <iframe src={url} title={f.name} className="h-full w-full rounded-xl bg-white" />
          : <div className="grid w-full max-w-sm place-items-center gap-3 rounded-3xl p-8 text-center" style={{ background: look.tint, color: look.ink }}>
              <span className="scale-150">{look.icon}</span><p className="mt-2 font-black">{ext(f.name) || look.label}</p><p className="text-sm opacity-80">Open or download it to view.</p>
              <button type="button" onClick={() => window.open(url, "_blank", "noopener")} className="mt-1 rounded-full bg-white px-4 py-2 text-sm font-bold" style={{ color: look.ink }}>Open</button></div>}
      </div>
      {many && <>
        <button type="button" onClick={prev} aria-label="Previous file" className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 hover:bg-black/70"><ChevronLeft className="h-5 w-5" /></button>
        <button type="button" onClick={next} aria-label="Next file" className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 hover:bg-black/70"><ChevronRight className="h-5 w-5" /></button>
      </>}
    </div>
    <div className="flex justify-center gap-1 overflow-x-auto px-2 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-2">
      <Act label="Download" onClick={download}><Download className="h-5 w-5" /></Act>
      <Act label="Share" onClick={share}><Share2 className="h-5 w-5" /></Act>
      <Act label="Rename" onClick={rename}><Pencil className="h-5 w-5" /></Act>
      <Act label="Move" onClick={move}><Folder className="h-5 w-5" /></Act>
      {readWithAI && <Act label={reading ? "Opening…" : "Read with AI"} onClick={readWithAI}><Sparkles className="h-5 w-5" /></Act>}
      <Act label="Delete" onClick={remove} danger><Trash2 className="h-5 w-5" /></Act>
    </div>
  </div>;
}

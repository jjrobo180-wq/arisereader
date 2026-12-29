// Arise WorkHub Essentials: the home screen for Sheets, Docs and Slides — start a new file (blank or from a
// template), import one, and find files again (recent, starred, trash). Files live in the person's
// account (server/userDocs.ts), so they open on every device. Opening one shows its editor.
import { Suspense, useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  FileText, Folder, FolderPlus, Users, Lock, LayoutGrid, List as ListIcon, MoreVertical, Palette, Pin, Plus, Presentation, Search, Star, Trash2, Upload, RotateCcw, ArrowUpDown,
} from "lucide-react";
import { DOC_COLORS, DOC_COLOR_NAMES, dateGroups, type DocFolder } from "@shared/office/docOrganize";
import { Grid3x3 } from "./icons";
import { useAuth } from "@/context/AuthContext";
import { docsApi, isSharedId, sharedDocId, type DocEntry, type DocKind, type SharedDoc } from "@/lib/cloudDocs";
import { useSavedChoice } from "@/lib/useSavedChoice";
import { Floating, MenuList, downloadBlob, pickFile, safeName, type MenuItem } from "./officeUi";
import DesignHome from "./DesignHome";
import { OfficeGreeting } from "./OfficeGreeting";
import { lockPageScroll } from "@/lib/scrollLock";

export type OfficeTemplate = { id: string; name: string; blurb: string; emoji: string; color: string; make: () => unknown; /** A picture of it (Design) instead of the emoji tile. */ preview?: () => ReactNode };
export type OfficeKind = {
  kind: DocKind;
  title: string;
  noun: string;
  color: string;
  icon: ReactNode;
  blank: () => unknown;
  /** Blank files in different sizes to start from (Design: Instagram post, story, flyer…). */
  starts?: { id: string; label: string; sub: string; make: () => unknown }[];
  templates: OfficeTemplate[];
  importAccept: string;
  importFile: (f: File) => Promise<{ name: string; content: unknown }>;
  downloads: { label: string; run: (content: unknown, name: string) => void | Promise<void> }[];
  Editor: ComponentType<{ id: string; onBack: () => void; onOpen: (id: string) => void }>;
};

/** Older files kept in the hub itself (before files lived in the account), moved over on first open. */
export type LegacyFiles = { items: { id: string; name: string; content: unknown }[]; remove: (id: string) => void };

const ago = (iso: string) => {
  const t = new Date(iso).getTime(), d = Date.now() - t;
  if (d < 60_000) return "just now";
  if (d < 3_600_000) return `${Math.round(d / 60_000)} min ago`;
  if (d < 86_400_000) return `${Math.round(d / 3_600_000)} hr ago`;
  if (d < 7 * 86_400_000) return new Date(iso).toLocaleDateString(undefined, { weekday: "short" });
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};
const sizeText = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export default function OfficeApp({ config, legacy, say }: { config: OfficeKind; legacy?: LegacyFiles; say?: (m: string) => void }) {
  const [openId, setOpenId] = useState<string | null>(() => { try { return sessionStorage.getItem(`arise-office-open:${config.kind}`); } catch { return null; } });
  const open = (id: string | null) => { setOpenId(id); try { if (id) sessionStorage.setItem(`arise-office-open:${config.kind}`, id); else sessionStorage.removeItem(`arise-office-open:${config.kind}`); } catch { /* fine */ } if (id) window.scrollTo({ top: 0 }); };
  // Arise Intelligence opening a file while this app is already on screen (it sets the file and sends this).
  useEffect(() => {
    const go = (e: Event) => { const d = (e as CustomEvent).detail; if (d?.kind === config.kind && typeof d.id === "string") open(d.id); };
    window.addEventListener("arise-office-open", go);
    return () => window.removeEventListener("arise-office-open", go);
  }, [config.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const Editor = config.Editor;
  if (openId) return <FullScreen><Suspense fallback={<div className="flex h-full items-center justify-center text-sm font-semibold text-slate-500">Opening {config.title}…</div>}><Editor key={openId} id={openId} onBack={() => open(null)} onOpen={(id) => open(id)} /></Suspense></FullScreen>;
  // Arise Design has its own home, made for pictures rather than a file list.
  if (config.kind === "design") return <DesignHome config={config} onOpen={open} say={say} />;
  return <OfficeHome config={config} legacy={legacy} onOpen={open} say={say} />;
}

/** An open file takes the whole screen (above the hub's sidebar and tabs), on phones too, in Todo Super App,
 *  Arise Notes and Arise WorkHub Essentials alike, inside the iPhone's safe areas. The page behind stops scrolling. */
function FullScreen({ children }: { children: ReactNode }) {
  useEffect(() => {
    return lockPageScroll({ fixed: true }); // the shared lock: Notes or Ink open inside never leave the page locked
  }, []);
  return createPortal(<div className="fixed inset-0 z-[700] flex flex-col bg-white pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[var(--sat,env(safe-area-inset-top))]" data-testid="office-fullscreen">
    <div className="min-h-0 flex-1">{children}</div>
  </div>, document.body);
}

function OfficeHome({ config, legacy, onOpen, say: sayOut }: { config: OfficeKind; legacy?: LegacyFiles; onOpen: (id: string) => void; say?: (m: string) => void }) {
  const { token } = useAuth();
  const api = useMemo(() => docsApi(token), [token]);
  const [tab, setTab] = useSavedChoice<"recent" | "starred" | "shared" | "trash">(`office-${config.kind}-tab`, "recent", ["recent", "starred", "shared", "trash"]);
  // Files other people shared with me (Dec 13, 2026, ShareFile.tsx); a notification about one opens this list.
  const [sharedFiles, setSharedFiles] = useState<SharedDoc[] | null>(null);
  useEffect(() => { if (/[?&]shared=1/.test(window.location.hash)) setTab("shared"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [sort, setSort] = useSavedChoice<"modified" | "name">(`office-${config.kind}-sort`, "modified", ["modified", "name"]);
  const [view, setView] = useSavedChoice<"list" | "grid">(`office-${config.kind}-view`, "list", ["list", "grid"]);
  const [files, setFiles] = useState<DocEntry[] | null>(null);
  const [trash, setTrash] = useState<DocEntry[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [menu, setMenu] = useState<({ doc: DocEntry } | { folder: DocFolder }) & { el: HTMLElement } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [allTemplates, setAllTemplates] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [msg, setMsg] = useState("");
  // Folders (Dec 2, 2026): which one is open, and naming a new one or renaming one (shared/office/docOrganize.ts).
  const [folders, setFolders] = useState<DocFolder[]>([]);
  const [folderId, setFolderIdState] = useState<string | null>(() => { try { return localStorage.getItem(`office-${config.kind}-folder`); } catch { return null; } });
  const setFolderId = (id: string | null) => { setFolderIdState(id); try { if (id) localStorage.setItem(`office-${config.kind}-folder`, id); else localStorage.removeItem(`office-${config.kind}-folder`); } catch { /* fine */ } };
  const [naming, setNaming] = useState<{ id: string | null; moveDoc?: string } | null>(null);
  const folder = tab === "recent" ? folders.find((f) => f.id === folderId) || null : null;
  const say = (m: string) => { setMsg(m); sayOut?.(m); window.setTimeout(() => setMsg(""), 3000); };

  const load = async () => {
    api.shared(config.kind).then(setSharedFiles, () => setSharedFiles((f) => f || []));
    try { setErr(""); const [a, t] = await Promise.all([api.list(config.kind), api.list(config.kind, true)]); setFiles(a); setTrash(t); }
    catch (e: any) { setErr(e.message || "Your files couldn't be loaded."); setFiles((f) => f || []); setTrash((t) => t || []); }
  };
  useEffect(() => { void load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, config.kind]);
  useEffect(() => { if (token) api.folders().then(setFolders, () => {}); }, [api, token]);
  const saveFolders = async (next: DocFolder[]) => { const prev = folders; setFolders(next); try { setFolders(await api.saveFolders(next)); } catch (e: any) { setFolders(prev); say(e.message || "Couldn't save your folders."); } };
  const nameFolder = async (name: string) => {
    const n = name.trim(), was = naming; setNaming(null);
    if (!n || !was) return;
    if (was.id) return void saveFolders(folders.map((f) => (f.id === was.id ? { ...f, name: n } : f)));
    const f = { id: `f${Date.now().toString(36)}`, name: n };
    await saveFolders([...folders, f]);
    if (was.moveDoc) void act(() => api.save(was.moveDoc!, { folder: f.id }), `Moved to ${n}.`);
    else { setTab("recent"); setFolderId(f.id); }
  };

  // Older files saved inside the hub move into the account the first time Office opens.
  useEffect(() => {
    if (!legacy?.items.length || !token) return;
    let alive = true;
    (async () => {
      let moved = 0;
      for (const item of legacy.items) {
        const flag = `arise-office-moved:${item.id}`;
        try { if (localStorage.getItem(flag)) { legacy.remove(item.id); continue; } } catch { /* fine */ }
        try { await api.create(config.kind, item.name, item.content); moved++; try { localStorage.setItem(flag, "1"); } catch { /* fine */ } legacy.remove(item.id); } catch { break; }
        if (!alive) return;
      }
      if (moved && alive) { say(`Moved ${moved} older ${config.noun}${moved === 1 ? "" : "s"} into your files.`); void load(); }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legacy?.items.length, token]);

  const create = async (name: string, content: unknown) => {
    setBusy(name);
    try { const d = await api.create(config.kind, name, content); onOpen(d.id); }
    catch (e: any) { say(e.message || "Couldn't make the file."); } finally { setBusy(""); }
  };
  const importOne = async () => {
    const f = await pickFile(config.importAccept);
    if (!f) return;
    setBusy("import");
    try { const r = await config.importFile(f); await create(r.name, r.content); }
    catch (e: any) { say(e.message || "That file couldn't be opened."); } finally { setBusy(""); }
  };
  const act = async (fn: () => Promise<unknown>, done?: string) => { try { await fn(); if (done) say(done); await load(); } catch (e: any) { say(e.message || "That didn't work. Try again."); } };
  const docMenu = (d: DocEntry): MenuItem[] => tab === "trash" ? [
    { label: "Restore", icon: <RotateCcw size={14} />, onClick: () => void act(() => api.restore(d.id), "Restored.") },
  ] : [
    { label: "Open", onClick: () => onOpen(d.id) },
    { label: "Rename", onClick: () => setRenaming(d.id) },
    { label: d.starred ? "Remove star" : "Add star", icon: <Star size={14} />, onClick: () => void act(() => api.save(d.id, { starred: !d.starred })) },
    { label: d.pinned ? "Unpin" : "Pin to the top", icon: <Pin size={14} />, onClick: () => void act(() => api.save(d.id, { pinned: !d.pinned })) },
    { label: "Move to folder", icon: <Folder size={14} />, sub: [
      { label: "No folder", checked: !d.folder || !folders.some((f) => f.id === d.folder), onClick: () => void act(() => api.save(d.id, { folder: null }), "Taken out of its folder.") },
      ...folders.map((f): MenuItem => ({ label: f.name, checked: d.folder === f.id, onClick: () => void act(() => api.save(d.id, { folder: f.id }), `Moved to ${f.name}.`) })),
      { sep: true }, { label: "New folder…", icon: <FolderPlus size={14} />, onClick: () => setNaming({ id: null, moveDoc: d.id }) },
    ] },
    { label: "Color", icon: <span className="inline-block h-3 w-3 rounded-full" style={{ background: d.color ? DOC_COLORS[d.color] : "#cbd5e1" }} />, sub: [
      { label: "None", checked: !d.color, onClick: () => void act(() => api.save(d.id, { color: null })) },
      ...Object.keys(DOC_COLORS).map((c): MenuItem => ({ label: DOC_COLOR_NAMES[c], checked: d.color === c, icon: <span className="inline-block h-3 w-3 rounded-full" style={{ background: DOC_COLORS[c] }} />, onClick: () => void act(() => api.save(d.id, { color: c })) })),
    ] },
    { label: "Make a copy", onClick: () => void act(async () => { const full = await api.open(d.id); await api.create(config.kind, `Copy of ${d.name}`, full.content); }, "Copy made.") },
    ...config.downloads.map((dl): MenuItem => ({ label: `Download ${dl.label}`, onClick: () => void act(async () => { const full = await api.open(d.id); await dl.run(full.content, safeName(d.name)); }) })),
    { sep: true },
    { label: "Move to trash", danger: true, icon: <Trash2 size={14} />, onClick: () => void act(() => api.trash(d.id), "Moved to trash. Restore it from Trash for 30 days.") },
  ];

  const folderMenu = (f: DocFolder): MenuItem[] => [
    { label: "Rename folder", onClick: () => setNaming({ id: f.id }) },
    { label: "Delete folder", danger: true, icon: <Trash2 size={14} />, onClick: () => { setFolderId(null); void saveFolders(folders.filter((x) => x.id !== f.id)).then(() => say(`Folder deleted. Its ${config.noun}s are still in Recent.`)); } },
  ];
  const source = tab === "shared" ? (sharedFiles ? sharedFiles.map((d) => ({ ...d, id: sharedDocId(d.id, d.ownerId), name: d.name, folder: undefined, sharedBy: d.ownerName, access: d.access })) : null)
    : tab === "trash" ? trash : (files || []).filter((d) => (tab !== "starred" || d.starred) && (!folder || d.folder === folder.id));
  const shown = (source || []).filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.updatedAt.localeCompare(a.updatedAt)));
  // Grouped like Arise Notes: Pinned, Today, Yesterday, Previous 7 Days… (by name: pinned, then the rest).
  const groups = tab === "trash" ? [{ label: "", files: shown }]
    : sort === "modified" ? dateGroups(shown)
    : [{ label: "Pinned", files: shown.filter((d) => d.pinned) }, { label: shown.some((d) => d.pinned) ? "Everything else" : "", files: shown.filter((d) => !d.pinned) }].filter((g) => g.files.length);
  const inFolder = (id: string) => (files || []).filter((d) => d.folder === id).length;
  const places: { key: string; label: string; icon: ReactNode; on: boolean; go: () => void; count?: number }[] = [
    { key: "recent", label: "Recent", icon: <FileText size={15} />, on: tab === "recent" && !folder, go: () => { setTab("recent"); setFolderId(null); } },
    { key: "starred", label: "Starred", icon: <Star size={15} />, on: tab === "starred", go: () => setTab("starred") },
    { key: "shared", label: "Shared with me", icon: <Users size={15} />, on: tab === "shared", go: () => setTab("shared"), count: sharedFiles?.length || undefined },
    ...folders.map((f) => ({ key: `folder:${f.id}`, label: f.name, icon: <Folder size={15} />, on: tab === "recent" && folder?.id === f.id, go: () => { setTab("recent"); setFolderId(f.id); }, count: inFolder(f.id) })),
    { key: "trash", label: "Trash", icon: <Trash2 size={15} />, on: tab === "trash", go: () => setTab("trash"), count: trash?.length || undefined },
  ];
  const fileRow = (d: DocEntry) => <li key={d.id} className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50">
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: config.color }}>{config.icon}</span>
    {renaming === d.id ? <input autoFocus defaultValue={d.name} className="h-9 flex-1 rounded-md border border-sky-500 px-2 text-sm" aria-label="New name"
        onBlur={(e) => { const v = e.target.value.trim(); setRenaming(null); if (v && v !== d.name) void act(() => api.save(d.id, { name: v })); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); }} />
      : <button type="button" onClick={() => tab !== "trash" && onOpen(d.id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-bold">{d.color && <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: DOC_COLORS[d.color] }} aria-label={DOC_COLOR_NAMES[d.color]} />}{d.pinned && <Pin size={12} className="mr-1 inline text-slate-500" />}{d.locked && <Lock size={12} className="mr-1 inline text-slate-500" aria-label="Locked" />}{d.starred && <Star size={12} className="mr-1 inline fill-amber-400 text-amber-500" />}{d.name}</span><span className="block truncate text-xs text-slate-500">{"sharedBy" in d ? `From ${(d as any).sharedBy}${(d as any).access === "view" ? " · view only" : ""} · ` : ""}{tab === "trash" && d.trashedAt ? `Trashed ${ago(d.trashedAt)}` : `Changed ${ago(d.updatedAt)}`} · {sizeText(d.size)}{!folder && d.folder && folders.find((f) => f.id === d.folder) ? ` · ${folders.find((f) => f.id === d.folder)!.name}` : ""}</span></button>}
    <span className="hidden w-40 shrink-0 truncate text-sm text-slate-500 md:block" data-testid="office-row-folder">{folders.find((f) => f.id === d.folder)?.name || ""}</span>
    <span className="hidden w-32 shrink-0 text-sm text-slate-500 md:block">{ago(d.updatedAt)}</span>
    {isSharedId(d.id) ? <span className="w-9 shrink-0" /> : <button type="button" onClick={(e) => setMenu({ doc: d, el: e.currentTarget })} aria-label={`More for ${d.name}`} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><MoreVertical size={16} /></button>}
  </li>;
  const fileCard = (d: DocEntry) => <div key={d.id} className="group relative rounded-xl bg-white ring-1 ring-slate-200 hover:ring-2 hover:ring-sky-400">
    <button type="button" onClick={() => tab !== "trash" && onOpen(d.id)} className="block w-full text-left">
      <div className="flex aspect-[4/3] items-center justify-center rounded-t-xl" style={{ background: `${d.color ? DOC_COLORS[d.color] : config.color}1a` }}><span className="inline-flex h-12 w-12 items-center justify-center rounded-xl text-white" style={{ background: config.color }}>{config.icon}</span></div>
      <div className="p-2.5"><p className="truncate text-sm font-bold">{d.pinned && <Pin size={12} className="mr-1 inline text-slate-500" />}{d.name}</p><p className="text-xs text-slate-500">{ago(d.updatedAt)}</p></div>
    </button>
    {!isSharedId(d.id) && <button type="button" onClick={(e) => setMenu({ doc: d, el: e.currentTarget })} aria-label={`More for ${d.name}`} className="absolute bottom-2 right-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><MoreVertical size={15} /></button>}
  </div>;
  const templates = allTemplates ? config.templates : config.templates.slice(0, 5);

  return <div className="space-y-6 text-slate-900" data-testid={`office-home-${config.kind}`}>
    <OfficeGreeting title={config.title} icon={config.icon} color={config.color} noun={config.noun} q={q} setQ={setQ} busy={!!busy}
      onBlank={() => void create(`Untitled ${config.noun}`, config.blank())} onTemplates={() => setShowTemplates(!showTemplates)} templatesOn={showTemplates}
      onImport={() => void importOne()} importHint={config.kind === "sheet" ? "Excel or CSV" : config.kind === "slides" ? "PowerPoint" : "Word or a text file"} />

    {showTemplates && <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200" data-testid="office-templates">
      <div className="mb-3 flex items-center justify-between gap-2"><h3 className="text-[15px] font-bold">Templates</h3>
        {config.templates.length > 5 && <button type="button" onClick={() => setAllTemplates(!allTemplates)} className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-bold hover:bg-slate-50" style={{ color: config.color }}>{allTemplates ? "Fewer" : "All templates"}</button>}
      </div>
      {config.starts && <div className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]" data-testid="office-starts">{config.starts.map((st) => <button key={st.id} type="button" onClick={() => void create(`Untitled ${st.label}`, st.make())} disabled={!!busy}
        className="shrink-0 rounded-xl bg-white px-3 py-2 text-left ring-1 ring-slate-200 hover:ring-2 hover:ring-violet-400" data-testid={`office-start-${st.id}`}><span className="block whitespace-nowrap text-sm font-bold">{st.label}</span><span className="block whitespace-nowrap text-[11px] text-slate-500">{st.sub}</span></button>)}</div>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button type="button" onClick={() => void create(`Untitled ${config.noun}`, config.blank())} disabled={!!busy} className="group text-left" data-testid="office-new-blank">
          <div className="flex aspect-[4/3] items-center justify-center rounded-xl bg-white ring-1 ring-slate-200 transition group-hover:ring-2 group-hover:ring-sky-400"><Plus size={40} style={{ color: config.color }} /></div>
          <p className="mt-1.5 text-sm font-bold">Blank {config.noun}</p>
        </button>
        {templates.map((t) => <button key={t.id} type="button" onClick={() => void create(t.name, t.make())} disabled={!!busy} className="group text-left" data-testid={`office-template-${t.id}`}>
          {t.preview ? <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200 transition group-hover:ring-2 group-hover:ring-sky-400">{t.preview()}</div>
          : <div className="flex aspect-[4/3] flex-col justify-between overflow-hidden rounded-xl bg-white p-3 ring-1 ring-slate-200 transition group-hover:ring-2 group-hover:ring-sky-400">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-white" style={{ background: t.color }}>{config.icon}</span>
            <span className="line-clamp-3 text-xs leading-snug text-slate-600">{t.blurb}</span>
          </div>}
          <p className="mt-1.5 truncate text-sm font-bold">{busy === t.name ? "Making…" : t.name}</p>
        </button>)}
      </div>
    </section>}

    <section data-testid="office-files">
      <h3 className="mb-2 text-[17px] font-bold">{tab === "trash" ? "Trash" : tab === "starred" ? "Starred" : tab === "shared" ? "Shared with me" : folder ? folder.name : `Recent ${config.noun}s`}</h3>
      <div className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {/* The places scroll sideways and fade out at the edge (Dec 13, 2026: a pill cut in half there looked like an
            unclosed circle); a little room above and below so their outlines aren't shaved off. */}
        <div className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] pr-7" data-testid="office-folders-row">
          {places.map((p) => <button key={p.key} type="button" onClick={p.go} aria-pressed={p.on} className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition ${p.on ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"}`}>{p.label}{p.count && p.key === "trash" ? ` (${p.count})` : ""}</button>)}
          <button type="button" onClick={() => setNaming({ id: null })} aria-label="New folder" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"><FolderPlus size={16} /></button>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {folder && <button type="button" onClick={(e) => setMenu({ folder, el: e.currentTarget })} aria-label={`More for the ${folder.name} folder`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100" data-testid="office-folder-menu"><MoreVertical size={16} /></button>}
          {/* Sort as a pill like the rest of the row (a phone's dropdown is forced to 16px type, so it never matched). */}
          <button type="button" onClick={() => setSort(sort === "modified" ? "name" : "modified")} aria-label={`Sorted by ${sort === "modified" ? "last changed" : "name"}. Tap to sort by ${sort === "modified" ? "name" : "last changed"}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[14px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50" data-testid="office-sort"><ArrowUpDown size={15} className="text-slate-500" />{sort === "modified" ? "Newest" : "A–Z"}</button>
          <button type="button" onClick={() => setView(view === "list" ? "grid" : "list")} aria-label={view === "list" ? "Grid view" : "List view"} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">{view === "list" ? <LayoutGrid size={16} /> : <ListIcon size={16} />}</button>
        </div>
      </div>
      {naming && <form onSubmit={(e) => { e.preventDefault(); void nameFolder(String(new FormData(e.currentTarget).get("name") || "")); }} className="mb-2 flex items-center gap-2 rounded-xl bg-sky-50 p-2 ring-1 ring-sky-200" data-testid="office-folder-name">
        <Folder size={16} className="ml-1 shrink-0 text-sky-700" />
        <input name="name" autoFocus defaultValue={naming.id ? folders.find((f) => f.id === naming.id)?.name : ""} placeholder="Folder name" aria-label="Folder name" maxLength={60} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm" onKeyDown={(e) => { if (e.key === "Escape") setNaming(null); }} />
        <button type="submit" className="h-9 rounded-lg bg-slate-900 px-3 text-sm font-bold text-white">{naming.id ? "Rename" : "Make"}</button>
        <button type="button" onClick={() => setNaming(null)} className="h-9 rounded-lg px-2 text-sm font-semibold text-slate-600">Cancel</button>
      </form>}
      {err && <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err} <button type="button" className="font-bold underline" onClick={() => void load()}>Try again</button></p>}
      {msg && <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800" role="status">{msg}</p>}
      {files === null ? <p className="py-8 text-center text-sm text-slate-500">Loading your {config.noun}s…</p>
        : shown.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">{tab === "trash" ? "Trash is empty." : tab === "shared" ? `When someone shares a ${config.noun} with you, it shows up here.` : tab === "starred" ? `Star a ${config.noun} to keep it here.` : q ? "Nothing matches that search." : folder ? `This folder is empty. Use ⋮ → Move to folder on a ${config.noun} to put it here.` : `No ${config.noun}s yet. Start one above.`}</p>
        : <div className="space-y-4" data-testid="office-file-list">{groups.map((g) => <div key={g.label || "all"}>
            {g.label && <h4 className="mb-1.5 px-1 text-xs font-bold uppercase tracking-wide text-slate-500" data-testid="office-date-group">{g.label}</h4>}
            {view === "list" ? <div className="overflow-hidden rounded-xl bg-white ring-1 ring-slate-200"><div className="hidden items-center gap-3 border-b border-slate-100 px-3 py-2 text-[12.5px] font-semibold text-slate-500 md:flex" aria-hidden><span className="w-8" /><span className="flex-1">Name</span><span className="w-40">Folder</span><span className="w-32">Edited</span><span className="w-9" /></div><ul className="divide-y divide-slate-100">{g.files.map(fileRow)}</ul></div>
              : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{g.files.map(fileCard)}</div>}
          </div>)}</div>}
      {tab === "trash" && !!trash?.length && <p className="mt-2 text-xs text-slate-500">Files in the trash are deleted for good after 30 days.</p>}
      </div>
    </section>
    {menu && <Floating anchor={menu.el} onClose={() => setMenu(null)}><MenuList items={"doc" in menu ? docMenu(menu.doc) : folderMenu(menu.folder)} onDone={() => setMenu(null)} /></Floating>}
  </div>;
}

export const OfficeIcons = { sheet: <Grid3x3 size={18} />, doc: <FileText size={18} />, slides: <Presentation size={18} />, design: <Palette size={18} /> };

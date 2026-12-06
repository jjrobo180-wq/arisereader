// WorkHub Essentials' home (the owner picked prototype 1, "Launcher", Dec 6, 2026): the four apps up front as tiles,
// each with its own "+ New", one search over every file, and the files used most recently from all four apps.
// Opening a tile or a file goes into that app (pages/AriseOffice.tsx); its editor opens the file.
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { docsApi, type DocEntry, type DocKind } from "@/lib/cloudDocs";
import { OFFICE_KINDS } from "./officeKinds";

/** The four apps, in the launcher's order, with what each is for and its tile's colors (prototype 1). */
export const LAUNCHER_APPS: { kind: DocKind; title: string; blurb: string; newLabel: string; soft: string; line: string; ink: string }[] = [
  { kind: "doc", title: "Docs", blurb: "Letters, lesson plans, notes", newLabel: "New doc", soft: "#f3f7fe", line: "#e3ecfd", ink: "#1d4ed8" },
  { kind: "slides", title: "Slides", blurb: "Lessons, back to school night", newLabel: "New deck", soft: "#fffaf0", line: "#fcebc8", ink: "#a35f00" },
  { kind: "sheet", title: "Sheets", blurb: "Gradebooks, budgets, trackers", newLabel: "New sheet", soft: "#f2fbf6", line: "#d3efdf", ink: "#0a7a44" },
  { kind: "design", title: "Designs", blurb: "Flyers, posts, invites", newLabel: "New design", soft: "#f8f5ff", line: "#ebe2fd", ink: "#6d28d9" },
];
const KIND_NAME: Record<DocKind, string> = { doc: "Doc", slides: "Slides", sheet: "Sheet", design: "Design" };

/** "Today", "Yesterday", a weekday this week, else the date. */
export function editedLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

/** The files to show: not in the trash, newest first; with a search, every file whose name has it. */
export function launcherFiles(docs: DocEntry[], query: string, limit = 8): DocEntry[] {
  const q = query.trim().toLowerCase();
  const live = docs.filter((d) => !d.trashedAt).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return q ? live.filter((d) => d.name.toLowerCase().includes(q)) : live.slice(0, limit);
}

export default function EssentialsLauncher({ openApp, openFile }: {
  /** Opens an app's own screen (its templates and files). */ openApp: (kind: DocKind) => void;
  /** Opens one file in its app's editor. */ openFile: (kind: DocKind, id: string) => void;
}) {
  const { token } = useAuth();
  const api = useMemo(() => docsApi(token), [token]);
  const [docs, setDocs] = useState<DocEntry[] | null>(null);
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<DocKind | null>(null);
  useEffect(() => {
    let live = true;
    api.list().then((d) => { if (live) setDocs(d); }).catch((e: any) => { if (live) { setDocs([]); setErr(e?.message || "Your files couldn't load."); } });
    return () => { live = false; };
  }, [api]);

  // "+ New": a blank file, opened straight away. Designs start from a size, so that one opens the Design app.
  const startNew = async (kind: DocKind) => {
    if (kind === "design") { openApp("design"); return; }
    const k = OFFICE_KINDS[kind];
    setBusy(kind); setErr("");
    try { const d = await api.create(kind, `Untitled ${k.noun}`, k.blank()); openFile(kind, d.id); }
    catch (e: any) { setErr(e?.message || "Couldn't make the file."); }
    finally { setBusy(null); }
  };
  const files = docs ? launcherFiles(docs, query) : [];

  return <div className="space-y-6 sm:space-y-8" data-testid="essentials-launcher">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-[13px] font-semibold text-slate-500">WorkHub Essentials</p>
        <h2 className="text-[28px] font-extrabold leading-tight tracking-tight text-slate-950 sm:text-[30px]">Make something</h2>
      </div>
      <label className="flex h-11 w-full items-center gap-2 rounded-xl bg-slate-100 px-3 text-slate-500 sm:h-10 sm:w-80">
        <Search className="h-4 w-4 shrink-0" aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search all files" placeholder="Search docs, slides, sheets and designs"
          className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-500 sm:text-sm" data-testid="essentials-search" />
      </label>
    </header>

    <section aria-label="Start a new file" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {LAUNCHER_APPS.map((a) => <div key={a.kind} className="flex min-h-[108px] flex-col items-start gap-3 rounded-2xl border p-4 sm:gap-3.5 sm:p-5" style={{ background: a.soft, borderColor: a.line }} data-testid={`essentials-app-${a.kind}`}>
        <button type="button" onClick={() => openApp(a.kind)} className="flex w-full flex-col items-start gap-3 text-left" aria-label={`Open ${a.title}`}>
          <span className="grid h-10 w-10 place-items-center rounded-xl text-white sm:h-11 sm:w-11 [&_svg]:h-5 [&_svg]:w-5" style={{ background: OFFICE_KINDS[a.kind].color }} aria-hidden>{OFFICE_KINDS[a.kind].icon}</span>
          <span>
            <span className="block text-base font-bold text-slate-950 sm:text-[17px]">{a.title}</span>
            <span className="mt-0.5 hidden text-[13px] text-slate-600 sm:block">{a.blurb}</span>
          </span>
        </button>
        <button type="button" onClick={() => void startNew(a.kind)} disabled={!!busy} className="hidden min-h-9 items-center text-[13px] font-semibold disabled:opacity-60 sm:inline-flex" style={{ color: a.ink }} data-testid={`essentials-new-${a.kind}`}>
          {busy === a.kind ? "Making…" : `+ ${a.newLabel}`}
        </button>
      </div>)}
    </section>

    {err && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">{err}</p>}

    <section aria-label={query.trim() ? "Files found" : "Recent files"} className="space-y-2.5">
      <h3 className="text-base font-bold text-slate-950">{query.trim() ? "Files found" : "Recent"}</h3>
      {docs === null ? <p className="text-sm text-slate-500">Loading your files…</p>
        : !files.length ? <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500" data-testid="essentials-empty">{query.trim() ? `No files named "${query.trim()}".` : "Your files from Docs, Slides, Sheets and Designs will show here."}</p>
        : <ul className="overflow-hidden rounded-xl border border-slate-200 bg-white" data-testid="essentials-recent">
          <li className="hidden grid-cols-[32px_minmax(0,1fr)_120px_120px] gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-500 sm:grid" aria-hidden><span /><span>Name</span><span>Kind</span><span>Edited</span></li>
          {files.map((d) => <li key={d.id} className="border-b border-slate-100 last:border-b-0">
            <button type="button" onClick={() => openFile(d.kind, d.id)} className="grid min-h-[52px] w-full grid-cols-[32px_minmax(0,1fr)] items-center gap-3 px-4 py-2 text-left hover:bg-slate-50 sm:grid-cols-[32px_minmax(0,1fr)_120px_120px]" data-testid="essentials-file">
              <span className="h-6 w-6 rounded-md sm:h-6 sm:w-6" style={{ background: OFFICE_KINDS[d.kind].color }} aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-slate-950 sm:text-sm">{d.name}</span>
                <span className="block text-xs text-slate-600 sm:hidden">{KIND_NAME[d.kind]} · {editedLabel(d.updatedAt)}</span>
              </span>
              <span className="hidden text-sm text-slate-600 sm:block">{KIND_NAME[d.kind]}</span>
              <span className="hidden text-sm text-slate-600 sm:block">{editedLabel(d.updatedAt)}</span>
            </button>
          </li>)}
        </ul>}
    </section>
  </div>;
}

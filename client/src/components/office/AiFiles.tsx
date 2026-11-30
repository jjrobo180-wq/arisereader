// AI Files (Arise WorkHub Essentials, #/office?kind=ai, and the "AI Files" plugin in every hub): every Doc, Sheet and
// Slides deck Arise Intelligence made (server/userDocs.ts marks them), newest first. Tapping one opens it in its app.
import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { docsApi, type DocEntry, type DocKind } from "@/lib/cloudDocs";
import { OFFICE_KINDS } from "./officeKinds";

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function AiFiles({ onOpen }: { onOpen: (kind: DocKind, id: string) => void }) {
  const { token } = useAuth();
  const [files, setFiles] = useState<DocEntry[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { docsApi(token).list().then((all) => setFiles(all.filter((d) => d.ai && !d.trashedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)))).catch((e) => { setError(e.message); setFiles([]); }); }, [token]);
  if (!files) return <p className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>;
  return <div data-testid="ai-files">
    <div className="flex items-center gap-3 p-1 pb-4">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-violet-600 text-white"><Sparkles className="h-5 w-5" /></span>
      <div><h2 className="text-lg font-extrabold">AI Files</h2><p className="text-sm text-slate-500">Everything Arise Intelligence made for you, newest first.</p></div>
    </div>
    {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {!files.length && !error ? <div className="rounded-3xl border-2 border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">Nothing yet. Ask Arise Intelligence to make a document, a spreadsheet or slides ("make a missing assignments tracker") and it shows up here.</div>
      : <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">{files.map((f) => {
        const k = OFFICE_KINDS[f.kind];
        return <li key={f.id}><button type="button" onClick={() => onOpen(f.kind, f.id)} className="flex min-h-[64px] w-full items-center gap-3 px-4 text-left hover:bg-slate-50" data-testid="ai-file">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: k?.color || "#7c3aed" }}>{k?.icon}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-slate-900">{f.name}</span><span className="block text-xs text-slate-500">{k?.title || f.kind} · made {when(f.createdAt)}</span></span>
        </button></li>;
      })}</ul>}
  </div>;
}

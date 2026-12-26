// Arise Classroom: the pieces the teacher's side and the student portal share (rubric, files, statuses, comments).
import { useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Loader2, Paperclip, Plus, Trash2, X } from "lucide-react";
import { STATUS_LABEL, portalId, rubricMax, type Comment, type FileRef, type Rubric, type WorkStatus } from "@shared/classPortal";
import { agoText } from "@/lib/classApi";

export const STATUS_TONE: Record<WorkStatus, string> = {
  graded: "bg-emerald-50 text-emerald-700 ring-emerald-200", excused: "bg-slate-100 text-slate-600 ring-slate-200", submitted: "bg-sky-50 text-sky-700 ring-sky-200",
  late: "bg-amber-50 text-amber-700 ring-amber-200", missing: "bg-rose-50 text-rose-700 ring-rose-200", due: "bg-slate-100 text-slate-600 ring-slate-200", open: "bg-violet-50 text-violet-700 ring-violet-200",
};
export function StatusPill({ status }: { status: WorkStatus }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}

/** A rubric: a block for each criterion, its ratings side by side (two to a row on a phone). With onPick, a tap
 *  chooses the rating. */
export function RubricTable({ rubric, chosen = {}, onPick }: { rubric: Rubric; chosen?: Record<string, string>; onPick?: (criterionId: string, ratingId: string) => void }) {
  const total = rubric.criteria.reduce((n, c) => n + (c.ratings.find((r) => r.id === chosen[c.id])?.points ?? 0), 0);
  return <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200" data-testid="rubric">
    {rubric.criteria.map((c, i) => {
      const pick = c.ratings.find((r) => r.id === chosen[c.id]);
      const top = Math.max(0, ...c.ratings.map((r) => r.points));
      return <div key={c.id} className={`p-3 sm:p-4 ${i ? "border-t border-slate-200" : ""}`}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{c.title}</p>{c.description && <p className="mt-0.5 text-xs text-slate-500">{c.description}</p>}</div>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{pick ? pick.points : "–"}<span className="text-slate-400">/{top}</span></p>
        </div>
        <div className={`mt-2 grid grid-cols-2 gap-1.5 ${c.ratings.length >= 4 ? "sm:grid-cols-4" : c.ratings.length === 3 ? "sm:grid-cols-3" : ""}`}>
          {c.ratings.map((r) => {
            const on = pick?.id === r.id;
            const cls = `h-full rounded-xl p-2.5 text-left ring-1 transition ${on ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-slate-700 ring-slate-200"} ${onPick ? "hover:ring-violet-400" : ""}`;
            const inner = <><span className="flex items-baseline justify-between gap-2"><span className="text-xs font-semibold">{r.label}</span><span className="text-xs font-bold tabular-nums">{r.points}</span></span>{r.description && <span className={`mt-1 block text-[11px] leading-4 ${on ? "text-white/85" : "text-slate-500"}`}>{r.description}</span>}</>;
            return onPick ? <button key={r.id} type="button" aria-pressed={on} onClick={() => onPick(c.id, r.id)} className={cls}>{inner}</button> : <div key={r.id} className={cls}>{inner}</div>;
          })}
        </div>
      </div>;
    })}
    <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-sm"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total</span><b className="tabular-nums">{total}<span className="text-slate-400">/{rubricMax(rubric)}</span></b></div>
  </div>;
}

/** Building a rubric: criteria and their ratings, with points. */
export function RubricEditor({ value, onChange }: { value: Rubric | null; onChange: (r: Rubric | null) => void }) {
  const r = value ?? { criteria: [] };
  const set = (criteria: Rubric["criteria"]) => onChange(criteria.length ? { criteria } : null);
  const blankCriterion = () => ({ id: portalId(), title: "", description: "", ratings: [["Excellent", 4], ["Proficient", 3], ["Developing", 2], ["Beginning", 1]].map(([label, points]) => ({ id: portalId(), label: String(label), points: Number(points), description: "" })) });
  return <div className="space-y-3" data-testid="rubric-editor">
    {r.criteria.map((c, i) => <div key={c.id} className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="flex gap-2">
        <input value={c.title} onChange={(e) => set(r.criteria.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)))} placeholder={`Criterion ${i + 1}, like "Uses evidence"`} className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold" aria-label="Criterion" />
        <button type="button" onClick={() => set(r.criteria.filter((x) => x.id !== c.id))} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove criterion"><Trash2 size={16} /></button>
      </div>
      <input value={c.description} onChange={(e) => set(r.criteria.map((x) => (x.id === c.id ? { ...x, description: e.target.value } : x)))} placeholder="What it means (optional)" className="mt-2 min-h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" aria-label="Criterion description" />
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {c.ratings.map((x) => <div key={x.id} className="relative rounded-xl bg-white p-2 ring-1 ring-slate-200">
          <div className="flex items-center gap-1">
            <input type="number" min={0} step="any" value={x.points} onChange={(e) => set(r.criteria.map((y) => (y.id === c.id ? { ...y, ratings: y.ratings.map((z) => (z.id === x.id ? { ...z, points: Number(e.target.value) || 0 } : z)) } : y)))} className="h-8 w-14 rounded-lg border border-slate-200 px-1.5 text-sm font-bold" aria-label="Points" />
            <span className="text-xs text-slate-400">pts</span>
            {c.ratings.length > 1 && <button type="button" onClick={() => set(r.criteria.map((y) => (y.id === c.id ? { ...y, ratings: y.ratings.filter((z) => z.id !== x.id) } : y)))} className="ml-auto text-slate-300 hover:text-rose-500" aria-label="Remove rating"><X size={14} /></button>}
          </div>
          <input value={x.label} onChange={(e) => set(r.criteria.map((y) => (y.id === c.id ? { ...y, ratings: y.ratings.map((z) => (z.id === x.id ? { ...z, label: e.target.value } : z)) } : y)))} placeholder="Label" className="mt-1 h-8 w-full rounded-lg border border-slate-200 px-1.5 text-xs font-semibold" aria-label="Rating label" />
          <textarea value={x.description} onChange={(e) => set(r.criteria.map((y) => (y.id === c.id ? { ...y, ratings: y.ratings.map((z) => (z.id === x.id ? { ...z, description: e.target.value } : z)) } : y)))} placeholder="Looks like…" rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-1.5 py-1 text-[11px]" aria-label="Rating description" />
        </div>)}
        {c.ratings.length < 6 && <button type="button" onClick={() => set(r.criteria.map((y) => (y.id === c.id ? { ...y, ratings: [...y.ratings, { id: portalId(), label: "", points: 0, description: "" }] } : y)))} className="flex min-h-20 items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-xs font-semibold text-slate-500 hover:border-slate-300">+ Rating</button>}
      </div>
    </div>)}
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => set([...r.criteria, blankCriterion()])} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-slate-200 hover:bg-slate-50" data-testid="rubric-add"><Plus size={14} /> Add a criterion</button>
      {value && <span className="text-sm text-slate-500">Rubric total: <b className="text-slate-800">{rubricMax(value)} pts</b></span>}
    </div>
  </div>;
}

/** A file: tap to open it (fetched with the sign-in, so it stays private). Photos show a thumbnail. */
export function FileChip({ file, open, onRemove }: { file: FileRef; open: (fid: string) => Promise<Blob>; onRemove?: () => void }) {
  const [thumb, setThumb] = useState("");
  const [busy, setBusy] = useState(false);
  const isImg = file.type.startsWith("image/");
  useEffect(() => {
    if (!isImg) return;
    let url = "", live = true;
    open(file.id).then((b) => { url = URL.createObjectURL(b); if (live) setThumb(url); }).catch(() => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [file.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = async () => {
    setBusy(true);
    try { const b = await open(file.id); const u = URL.createObjectURL(b); const w = window.open(u, "_blank"); if (!w) { const a = document.createElement("a"); a.href = u; a.download = file.name; a.click(); } setTimeout(() => URL.revokeObjectURL(u), 60_000); } catch { /* the chip stays */ }
    setBusy(false);
  };
  return <span className="inline-flex max-w-full items-center gap-2 rounded-xl bg-white p-1.5 pr-2 text-sm ring-1 ring-slate-200">
    <button type="button" onClick={show} className="flex min-w-0 items-center gap-2" title={`Open ${file.name}`}>
      {thumb ? <img src={thumb} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{busy ? <Loader2 size={16} className="animate-spin" /> : isImg ? <ImageIcon size={16} /> : file.type === "application/pdf" ? <FileText size={16} /> : <Paperclip size={16} />}</span>}
      <span className="min-w-0 truncate font-medium text-slate-800">{file.name}</span>
      <span className="shrink-0 text-xs text-slate-400">{file.size > 1048576 ? `${(file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`}</span>
    </button>
    {onRemove && <button type="button" onClick={onRemove} className="text-slate-300 hover:text-rose-500" aria-label={`Remove ${file.name}`}><X size={14} /></button>}
  </span>;
}

export function Comments({ comments }: { comments: Comment[] }) {
  if (!comments.length) return null;
  return <ul className="space-y-2" data-testid="comments">
    {comments.map((c, i) => <li key={i} className={`rounded-2xl px-3 py-2 text-sm ${c.by === "teacher" ? "bg-violet-50 text-violet-950" : "bg-slate-100 text-slate-800"}`}>
      <p className="text-xs font-semibold opacity-70">{c.name} · {agoText(c.at)}</p>
      <p className="mt-0.5 whitespace-pre-wrap">{c.body}</p>
    </li>)}
  </ul>;
}

/** Plain text with links made tappable and line breaks kept. */
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return <div className={`whitespace-pre-wrap break-words ${className}`}>{parts.map((p, i) => (i % 2 ? <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="font-medium text-violet-700 underline">{p}</a> : p))}</div>;
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

// Arise Quizzes → Forms & surveys: make a form (from a starting point or blank), share its private link, and read the
// answers. Anyone with the link fills it in with no account (client/src/pages/FillForm.tsx). The rules are
// shared/hubForms.ts, the server is server/hubForms.ts. In every hub, the same as Arise Quizzes.
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, Copy, FileText, Loader2, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import {
  FORM_KIND_LABEL, FORM_LIMITS, FORM_TEMPLATES, answerText, responsesCsv, sortResponses,
  type FormQuestion, type FormQuestionKind, type HubForm,
} from "@shared/hubForms";

type Draft = Pick<HubForm, "title" | "intro" | "questions" | "open" | "sortBy">;
const panel = "rounded-2xl border border-slate-200 bg-white";
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold";
const primary = `${btn} bg-violet-700 text-white hover:bg-violet-800 disabled:opacity-50`;
const second = `${btn} border border-slate-200 bg-white text-slate-800 hover:bg-slate-50`;
const input = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] text-slate-900 outline-none focus:border-violet-600";
const linkOf = (t: string) => `${typeof window !== "undefined" && /^https?:/.test(window.location.origin) ? window.location.origin : "https://arisetodo.com"}/f/${t}`;
let seq = 0;
const qid = () => `q${Date.now().toString(36)}${(seq++).toString(36)}`;

export default function HubForms({ token }: { token: string | null }) {
  const [forms, setForms] = useState<HubForm[] | null>(null);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: string; draft: Draft } | null>(null);
  const [picking, setPicking] = useState(false);

  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(`${API_BASE}${path}`, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.message || "Something went wrong. Try again.");
    return d;
  };
  const say = (t: string) => { setNote(t); window.setTimeout(() => setNote((x) => (x === t ? "" : x)), 4000); };
  const load = async () => { try { setForms((await call("GET", "/api/hub-forms")).forms || []); } catch (e: any) { say(e.message); setForms([]); } };
  useEffect(() => { void load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (f: HubForm) => setForms((l) => (l || []).map((x) => (x.id === f.id ? f : x)));
  const current = open ? forms?.find((f) => f.id === open) : null;

  if (editing) return <FormEditor initial={editing.draft} isNew={!editing.id} onCancel={() => setEditing(null)} onSave={async (draft) => {
    const d = editing.id ? await call("PUT", `/api/hub-forms/${editing.id}`, draft) : await call("POST", "/api/hub-forms", draft);
    if (editing.id) put(d.form); else setForms((l) => [d.form, ...(l || [])]);
    setEditing(null); setOpen(d.form.id); say(editing.id ? "Saved." : "Your form is ready. Copy its link and send it.");
  }} />;
  if (current) return <FormResults form={current} note={note} call={call} say={say} put={put} onBack={() => setOpen(null)}
    onEdit={() => setEditing({ id: current.id, draft: { title: current.title, intro: current.intro, questions: current.questions, open: current.open, sortBy: current.sortBy } })}
    onDelete={async () => { if (!window.confirm(`Delete "${current.title}" and all its answers? The link stops working.`)) return; try { await call("DELETE", `/api/hub-forms/${current.id}`); setForms((l) => (l || []).filter((x) => x.id !== current.id)); setOpen(null); } catch (e: any) { say(e.message); } }} />;

  return (
    <section className={`${panel} p-5`} aria-labelledby="forms-head" data-testid="hub-forms">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="forms-head" className="text-xl font-extrabold text-slate-950">Forms &amp; surveys</h2>
          <p className="mt-0.5 max-w-xl text-sm text-slate-600">Make a form like the Academic Recovery referral: send the link, people fill it in with no account, and the answers come back here.</p>
        </div>
        <button type="button" className={primary} onClick={() => setPicking((v) => !v)} data-testid="form-new"><Plus className="h-4 w-4" />New form</button>
      </div>
      {note && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">{note}</p>}
      {picking && <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {FORM_TEMPLATES.map((t) => <button key={t.id} type="button" onClick={() => { setPicking(false); setEditing({ draft: structuredClone(t.draft) }); }} className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-left hover:border-violet-400">
          <b className="block text-slate-950">{t.name}</b><span className="text-sm text-slate-600">{t.blurb}</span></button>)}
      </div>}
      {forms === null ? <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Loading your forms…</p>
        : !forms.length ? <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">No forms yet. Tap New form to make one.</p>
        : <ul className="mt-4 grid gap-2 sm:grid-cols-2">{forms.map((f) => {
          const waiting = f.responses.filter((r) => r.status !== "done").length;
          return <li key={f.id}><button type="button" onClick={() => setOpen(f.id)} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-violet-300">
            <FileText className="h-5 w-5 shrink-0 text-violet-700" />
            <span className="min-w-0 flex-1"><b className="block truncate text-slate-950">{f.title}</b>
              <span className="text-xs font-semibold text-slate-600">{f.questions.length} questions · {f.responses.length} answers{waiting ? ` · ${waiting} new` : ""} · {f.open ? "Open" : "Closed"}</span></span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" /></button></li>;
        })}</ul>}
    </section>
  );
}

function FormResults({ form, note, call, say, put, onBack, onEdit, onDelete }: {
  form: HubForm; note: string; call: (m: string, p: string, b?: unknown) => Promise<any>; say: (t: string) => void; put: (f: HubForm) => void;
  onBack: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [showDone, setShowDone] = useState(false);
  const sortQ = form.questions.find((q) => q.id === form.sortBy);
  const list = useMemo(() => sortResponses(form).filter((r) => (showDone || r.status !== "done") && (!filter || !sortQ || r.answers[sortQ.id] === filter)), [form, filter, showDone, sortQ]);
  const link = linkOf(form.token);
  const copy = async (text: string, done: string) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say("Copy didn't work here. Select the text and copy it."); } };
  const act = async (fn: () => Promise<any>) => { try { const d = await fn(); if (d?.form) put(d.form); } catch (e: any) { say(e.message); } };
  const pill = (on: boolean) => `inline-flex min-h-10 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;

  return (
    <div className="space-y-4" data-testid="form-results">
      <button type="button" onClick={onBack} className={second}><ArrowLeft className="h-4 w-4" />All forms</button>
      <section className={`${panel} space-y-3 p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 text-xl font-extrabold text-slate-950">{form.title}</h2>
          <span className="flex flex-wrap gap-2"><button type="button" className={second} onClick={onEdit}>Edit questions</button>
            <button type="button" aria-label={`Delete ${form.title}`} className={`${second} text-rose-700`} onClick={onDelete}><Trash2 className="h-4 w-4" /></button></span>
        </div>
        {note && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">{note}</p>}
        <div className="rounded-xl bg-violet-50 p-3 text-sm">
          <p className="font-semibold text-slate-900">Send this link. No account needed.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input readOnly value={link} aria-label="Form link" onFocus={(e) => e.currentTarget.select()} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm" />
            <button type="button" className={pill(false)} onClick={() => copy(link, "Link copied.")}><Copy className="mr-1 h-4 w-4" />Copy link</button>
            <button type="button" className={pill(false)} onClick={() => { if (window.confirm("Make a new link? The old link stops working.")) void act(() => call("POST", `/api/hub-forms/${form.id}/link`)); }}><RefreshCw className="mr-1 h-4 w-4" />New link</button>
            <button type="button" aria-pressed={form.open} className={pill(form.open)} onClick={() => void act(() => call("PUT", `/api/hub-forms/${form.id}`, { ...form, open: !form.open }))}>{form.open ? "Taking answers" : "Closed"}</button>
          </div>
        </div>
      </section>

      <section className={`${panel} space-y-3 p-5`}>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-lg font-extrabold text-slate-950">Answers ({form.responses.length})</h3>
          {sortQ && <>{["", ...sortQ.options.map((o) => o.label)].map((v) => <button key={v || "all"} type="button" aria-pressed={filter === v} className={pill(filter === v)} onClick={() => setFilter(v)}>{v || "All"}</button>)}</>}
          <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Show done</label>
          <button type="button" className={pill(false)} onClick={() => copy(responsesCsv(form), "Copied. Paste it into a spreadsheet.")}><Copy className="mr-1 h-4 w-4" />Copy for spreadsheet</button>
        </div>
        {sortQ && <p className="text-xs text-slate-500">Sorted by “{sortQ.label}”, in the order of its choices.</p>}
        {!list.length ? <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-slate-600">No answers yet. When people use the link, they show up here.</p> : (
          <ul className="space-y-2">{list.map((r) => (
            <li key={r.id} className={`rounded-xl border border-slate-200 p-3 ${r.status === "done" ? "opacity-60" : ""}`}>
              <dl className="grid gap-1 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                {form.questions.filter((q) => answerText(r.answers[q.id])).map((q) => <div key={q.id} className="contents">
                  <dt className="font-semibold text-slate-600">{q.label}</dt><dd className="whitespace-pre-wrap break-words text-slate-900">{answerText(r.answers[q.id])}</dd></div>)}
              </dl>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500">{new Date(r.at).toLocaleString()}</span>
                <button type="button" aria-pressed={r.status === "done"} className={`${pill(r.status === "done")} ml-auto`} onClick={() => void act(() => call("PATCH", `/api/hub-forms/${form.id}/responses/${r.id}`, { status: r.status === "done" ? "new" : "done" }))}>{r.status === "done" && <Check className="mr-1 h-4 w-4" />}Done</button>
                <button type="button" aria-label="Delete this answer" className="inline-flex min-h-10 items-center rounded-full border border-slate-200 px-3 text-slate-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => { if (window.confirm("Delete this answer?")) void act(() => call("DELETE", `/api/hub-forms/${form.id}/responses/${r.id}`)); }}><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}

function FormEditor({ initial, isNew, onCancel, onSave }: { initial: Draft; isNew: boolean; onCancel: () => void; onSave: (d: Draft) => Promise<void> }) {
  const [d, setD] = useState<Draft>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const setQ = (i: number, patch: Partial<FormQuestion>) => setD((x) => ({ ...x, questions: x.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
  const move = (i: number, by: number) => setD((x) => { const qs = [...x.questions]; const j = i + by; if (j < 0 || j >= qs.length) return x; [qs[i], qs[j]] = [qs[j], qs[i]]; return { ...x, questions: qs }; });
  const add = (kind: FormQuestionKind) => setD((x) => ({ ...x, questions: [...x.questions, { id: qid(), kind, label: "", hint: "", required: false, options: kind === "choice" || kind === "checks" ? [{ label: "", detail: "" }, { label: "", detail: "" }] : [] }] }));
  const save = async () => {
    setError("");
    if (!d.title.trim()) return setError("Give the form a name.");
    const bad = d.questions.findIndex((q) => !q.label.trim() || ((q.kind === "choice" || q.kind === "checks") && q.options.filter((o) => o.label.trim()).length < 2));
    if (!d.questions.length) return setError("Add at least one question.");
    if (bad >= 0) return setError(`Question ${bad + 1} needs ${d.questions[bad].label.trim() ? "at least two choices" : "a question"}.`);
    setSaving(true);
    try { await onSave(d); } catch (e: any) { setError(e.message); }
    setSaving(false);
  };
  const pickOnes = d.questions.filter((q) => q.kind === "choice" && q.label.trim());

  return (
    <div className="space-y-4" data-testid="form-editor">
      <button type="button" onClick={onCancel} className={second}><ArrowLeft className="h-4 w-4" />Cancel</button>
      <section className={`${panel} space-y-3 p-5`}>
        <h2 className="text-xl font-extrabold text-slate-950">{isNew ? "New form" : "Edit form"}</h2>
        <label className="block"><span className="text-sm font-semibold text-slate-700">Name</span>
          <input className={input} value={d.title} maxLength={FORM_LIMITS.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Academic Recovery referral" /></label>
        <label className="block"><span className="text-sm font-semibold text-slate-700">What people read first <span className="font-normal text-slate-500">(optional)</span></span>
          <textarea className={`${input} min-h-24`} value={d.intro} maxLength={FORM_LIMITS.intro} onChange={(e) => setD({ ...d, intro: e.target.value })} placeholder="Why you're asking, and what happens next." /></label>
      </section>

      {d.questions.map((q, i) => (
        <section key={q.id} className={`${panel} space-y-3 p-4`} aria-label={`Question ${i + 1}`}>
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-slate-500">{i + 1}.</b>
            <select className={`${input} w-auto`} value={q.kind} aria-label="Kind of question" onChange={(e) => { const kind = e.target.value as FormQuestionKind; setQ(i, { kind, options: kind === "choice" || kind === "checks" ? (q.options.length >= 2 ? q.options : [{ label: "", detail: "" }, { label: "", detail: "" }]) : [] }); }}>
              {(Object.keys(FORM_KIND_LABEL) as FormQuestionKind[]).map((k) => <option key={k} value={k}>{FORM_KIND_LABEL[k]}</option>)}
            </select>
            <label className="flex min-h-10 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })} />Required</label>
            <span className="ml-auto flex gap-1">
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" aria-label="Move down" disabled={i === d.questions.length - 1} onClick={() => move(i, 1)} className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" aria-label={`Delete question ${i + 1}`} onClick={() => setD((x) => ({ ...x, questions: x.questions.filter((_, j) => j !== i), sortBy: x.sortBy === q.id ? "" : x.sortBy }))} className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
            </span>
          </div>
          <input className={input} value={q.label} maxLength={FORM_LIMITS.label} onChange={(e) => setQ(i, { label: e.target.value })} placeholder="The question" aria-label={`Question ${i + 1}`} />
          <input className={input} value={q.hint} maxLength={FORM_LIMITS.hint} onChange={(e) => setQ(i, { hint: e.target.value })} placeholder="A hint or example (optional)" aria-label={`Hint for question ${i + 1}`} />
          {(q.kind === "choice" || q.kind === "checks") && <div className="space-y-2">
            {q.options.map((o, k) => <div key={k} className="flex flex-wrap gap-2">
              <input className={`${input} min-w-0 flex-1`} value={o.label} maxLength={FORM_LIMITS.option} placeholder={`Choice ${k + 1}`} aria-label={`Choice ${k + 1}`} onChange={(e) => setQ(i, { options: q.options.map((x, m) => (m === k ? { ...x, label: e.target.value } : x)) })} />
              <input className={`${input} min-w-0 flex-[2]`} value={o.detail} maxLength={FORM_LIMITS.detail} placeholder="What it means (optional)" aria-label={`What choice ${k + 1} means`} onChange={(e) => setQ(i, { options: q.options.map((x, m) => (m === k ? { ...x, detail: e.target.value } : x)) })} />
              <button type="button" aria-label={`Remove choice ${k + 1}`} disabled={q.options.length <= 2} onClick={() => setQ(i, { options: q.options.filter((_, m) => m !== k) })} className="grid h-11 w-11 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 disabled:opacity-30"><X className="h-4 w-4" /></button>
            </div>)}
            {q.options.length < FORM_LIMITS.options && <button type="button" className={second} onClick={() => setQ(i, { options: [...q.options, { label: "", detail: "" }] })}><Plus className="h-4 w-4" />Add a choice</button>}
          </div>}
        </section>
      ))}

      <section className={`${panel} space-y-3 p-4`}>
        <p className="text-sm font-semibold text-slate-700">Add a question</p>
        <div className="flex flex-wrap gap-2">{(Object.keys(FORM_KIND_LABEL) as FormQuestionKind[]).map((k) => <button key={k} type="button" className={second} onClick={() => add(k)} disabled={d.questions.length >= FORM_LIMITS.questions}><Plus className="h-4 w-4" />{FORM_KIND_LABEL[k]}</button>)}</div>
        {pickOnes.length > 0 && <label className="block"><span className="text-sm font-semibold text-slate-700">Sort answers by <span className="font-normal text-slate-500">(first choice first, like highest need)</span></span>
          <select className={input} value={d.sortBy} onChange={(e) => setD({ ...d, sortBy: e.target.value })}><option value="">Newest first</option>{pickOnes.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}</select></label>}
      </section>

      {error && <p role="alert" className="font-semibold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={primary} disabled={saving} onClick={save}>{saving ? "Saving…" : isNew ? "Make the form" : "Save"}</button><button type="button" className={second} onClick={onCancel}>Cancel</button></div>
    </div>
  );
}
